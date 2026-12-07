import { BaseService } from '@/core/abstractions/base.service';
import { requestContext } from '@/core/context/request-context';
import { BadRequestError, ConflictError, NotFoundError } from '@/core/errors/http-errors';
import type { PaginatedResult } from '@/core/http/pagination';
import type { IPasswordHasher } from '@/core/security/password-hasher';
import type { ISessionRevocationService } from '@/core/security/session-revocation.service';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { AuditLogEntity } from '@/modules/audit/entities/audit-log.entity';
import type { RoleEntity } from '@/modules/auth/entities/role.entity';
import { normalizeEmail } from '@/utils';
import type {
  CreateUserDto,
  RoleOptionDto,
  UpdateUserDto,
  UserQueryDto,
  UserResponseDto,
} from './dto/user.dto';
import { userMapper } from './mappers/user.mapper';
import type { IUserRepository, IUserService } from './user.interface';

export class UserService extends BaseService implements IUserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly unitOfWork: IUnitOfWork,
    private readonly sessionRevocationService?: ISessionRevocationService,
  ) {
    super('UserService');
  }

  async list(query: UserQueryDto): Promise<PaginatedResult<UserResponseDto>> {
    const result = await this.userRepository.findPaginated(query);
    return {
      items: result.items.map((entity) => userMapper.toResponseDto(entity)),
      meta: result.meta,
    };
  }

  async listRoles(): Promise<RoleOptionDto[]> {
    const roles = await this.userRepository.listRoles();
    return roles.map((r) => userMapper.roleToDto(r));
  }

  async getById(id: number): Promise<UserResponseDto> {
    const user = await this.userRepository.findActiveById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return userMapper.toResponseDto(user);
  }

  async create(input: CreateUserDto, actorId: number): Promise<UserResponseDto> {
    const email = normalizeEmail(input.email);
    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const roles = await this.userRepository.findRolesByIds(input.roleIds);
    if (roles.length !== new Set(input.roleIds).size) {
      throw new BadRequestError('One or more specified roles do not exist');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);

    const created = await this.unitOfWork.execute(async (manager) => {
      const entity = await this.userRepository.createWithRoles(
        {
          email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          isActive: input.isActive,
          roles,
        },
        manager,
      );

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: String(entity.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { email: entity.email },
        }),
      );

      return entity;
    });

    return userMapper.toResponseDto(created);
  }

  async update(id: number, input: UpdateUserDto, actorId: number): Promise<UserResponseDto> {
    let roles: RoleEntity[] | undefined;
    if (input.roleIds !== undefined) {
      roles = await this.userRepository.findRolesByIds(input.roleIds);
      if (roles.length !== new Set(input.roleIds).size) {
        throw new BadRequestError('One or more specified roles do not exist');
      }
    }

    const rolesChanged = input.roleIds !== undefined;
    const deactivated = input.isActive === false;

    const { updated, nextTokenVersion } = await this.unitOfWork.execute(async (manager) => {
      const entity = await this.userRepository.updateWithOptimisticLock(
        id,
        {
          firstName: input.firstName,
          lastName: input.lastName,
          isActive: input.isActive,
          roles,
          version: input.version,
        },
        manager,
      );

      let tokenVersion = entity.tokenVersion ?? 1;
      if (deactivated || rolesChanged) {
        tokenVersion = await this.userRepository.incrementTokenVersion(id, manager);
      }

      if (deactivated) {
        await this.userRepository.revokeAllUserTokens(id, manager);
      }

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'USER_UPDATED',
          entityType: 'User',
          entityId: String(entity.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { version: entity.version },
        }),
      );

      return { updated: entity, nextTokenVersion: tokenVersion };
    });

    if (!updated.isActive) {
      await this.sessionRevocationService?.revokeUserAccess(id, 'USER_DEACTIVATED', {
        isActive: false,
        deleted: false,
        tokenVersion: nextTokenVersion,
      });
    } else if (rolesChanged || input.isActive === true) {
      await this.sessionRevocationService?.notifyPermissionsUpdated(id, {
        isActive: true,
        deleted: false,
        tokenVersion: nextTokenVersion,
      });
    }

    return userMapper.toResponseDto(updated);
  }

  async delete(id: number, actorId: number): Promise<void> {
    if (id === actorId) {
      throw new BadRequestError('You cannot delete your own active account');
    }

    const nextTokenVersion = await this.unitOfWork.execute(async (manager) => {
      const tokenVersion = await this.userRepository.incrementTokenVersion(id, manager);
      await this.userRepository.revokeAllUserTokens(id, manager);
      await this.userRepository.softDeleteById(id, manager);

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'USER_DELETED',
          entityType: 'User',
          entityId: String(id),
          requestId: requestContext.getRequestId() ?? null,
        }),
      );

      return tokenVersion;
    });

    await this.sessionRevocationService?.revokeUserAccess(id, 'USER_DELETED', {
      isActive: false,
      deleted: true,
      tokenVersion: nextTokenVersion,
    });
  }
}
