import { In, IsNull, type DataSource, type EntityManager, type Repository } from 'typeorm';
import { BaseRepository, type DbClient } from '@/core/abstractions/base.repository';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import {
  buildCursorPaginationMeta,
  buildOffsetPaginationMeta,
  type PaginatedResult,
} from '@/core/http/pagination';
import { RefreshTokenEntity } from '@/modules/auth/entities/refresh-token.entity';
import { RoleEntity } from '@/modules/auth/entities/role.entity';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import type { UserQueryDto } from './dto/user.dto';
import type { IUserRepository } from './user.interface';

const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  createdAt: 'user.createdAt',
  firstName: 'user.firstName',
  email: 'user.email',
};

export class UserRepository extends BaseRepository<UserEntity> implements IUserRepository {
  constructor(dataSource: DataSource) {
    super(dataSource, UserEntity);
  }

  private manager(tx?: DbClient): EntityManager {
    return tx ?? this.dataSource.manager;
  }

  private roleRepo(tx?: DbClient): Repository<RoleEntity> {
    return this.manager(tx).getRepository(RoleEntity);
  }

  async findActiveById(id: number, tx?: DbClient): Promise<UserEntity | null> {
    return this.getRepo(tx).findOne({
      where: { id },
      relations: { roles: { permissions: true } },
    });
  }

  async findByEmail(email: string, tx?: DbClient): Promise<UserEntity | null> {
    return this.getRepo(tx).findOne({
      where: { email },
      relations: { roles: { permissions: true } },
    });
  }

  async findPaginated(query: UserQueryDto, tx?: DbClient): Promise<PaginatedResult<UserEntity>> {
    const qb = this.getRepo(tx)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('role.permissions', 'permission');

    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.role) {
      qb.andWhere('role.name = :roleName', { roleName: query.role });
    }

    if (query.search) {
      qb.andWhere(
        '(user.email ILIKE :search OR user.firstName ILIKE :search OR user.lastName ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const sortColumn =
      (query.sortBy ? ALLOWED_SORT_COLUMNS[query.sortBy] : undefined) ?? 'user.createdAt';
    const sortDir = query.sortOrder === 'asc' ? 'ASC' : 'DESC';

    qb.orderBy(sortColumn, sortDir).addOrderBy('user.id', 'ASC');

    if (query.cursor) {
      qb.andWhere('user.id > :cursorId', { cursorId: query.cursor });
      const rows = await qb.take(query.limit + 1).getMany();
      const { trimmedItems, meta } = buildCursorPaginationMeta(rows, query.limit);
      return { items: trimmedItems, meta };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await qb.skip(skip).take(query.limit).getManyAndCount();

    return {
      items,
      meta: buildOffsetPaginationMeta(query.page, query.limit, total),
    };
  }

  async listRoles(tx?: DbClient): Promise<RoleEntity[]> {
    return this.roleRepo(tx).find({ order: { name: 'ASC' } });
  }

  async findRolesByIds(roleIds: number[], tx?: DbClient): Promise<RoleEntity[]> {
    if (roleIds.length === 0) return [];
    return this.roleRepo(tx).find({
      where: { id: In(roleIds) },
      relations: { permissions: true },
    });
  }

  async createWithRoles(
    data: {
      email: string;
      passwordHash: string;
      firstName: string;
      lastName: string;
      isActive: boolean;
      roles: RoleEntity[];
    },
    tx?: DbClient,
  ): Promise<UserEntity> {
    const repo = this.getRepo(tx);
    const created = repo.create({
      email: data.email,
      passwordHash: data.passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      isActive: data.isActive,
      roles: data.roles,
    });
    const saved = await repo.save(created);
    const reloaded = await this.findActiveById(saved.id, tx);
    return reloaded ?? saved;
  }

  async updateWithOptimisticLock(
    id: number,
    data: {
      firstName?: string;
      lastName?: string;
      isActive?: boolean;
      roles?: RoleEntity[];
      version: number;
    },
    tx?: DbClient,
  ): Promise<UserEntity> {
    const existing = await this.findActiveById(id, tx);
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    if (existing.version !== data.version) {
      throw new ConflictError(
        'User was modified by another request. Refresh and retry with the latest version.',
        { expectedVersion: data.version, currentVersion: existing.version },
      );
    }

    if (data.firstName !== undefined) existing.firstName = data.firstName;
    if (data.lastName !== undefined) existing.lastName = data.lastName;
    if (data.isActive !== undefined) existing.isActive = data.isActive;
    if (data.roles !== undefined) existing.roles = data.roles;

    const saved = await this.getRepo(tx).save(existing);
    const reloaded = await this.findActiveById(saved.id, tx);
    return reloaded ?? saved;
  }

  async incrementTokenVersion(id: number, tx?: DbClient): Promise<number> {
    const repo = this.getRepo(tx);
    await repo.increment({ id }, 'tokenVersion', 1);
    const user = await repo.findOne({ where: { id }, withDeleted: true });
    return user?.tokenVersion ?? 1;
  }

  async revokeAllUserTokens(userId: number, tx?: DbClient): Promise<void> {
    await this.manager(tx)
      .getRepository(RefreshTokenEntity)
      .update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  override async softDeleteById(id: number, tx?: DbClient): Promise<void> {
    const result = await this.getRepo(tx).softDelete(id);
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundError('User not found');
    }
  }
}
