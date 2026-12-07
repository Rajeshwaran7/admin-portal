import type { DbClient } from '@/core/abstractions/base.repository';
import type { PaginatedResult } from '@/core/http/pagination';
import type { RoleEntity } from '@/modules/auth/entities/role.entity';
import type { UserEntity } from '@/modules/auth/entities/user.entity';
import type {
  CreateUserDto,
  RoleOptionDto,
  UpdateUserDto,
  UserQueryDto,
  UserResponseDto,
} from './dto/user.dto';

export interface IUserRepository {
  findActiveById(id: number, tx?: DbClient): Promise<UserEntity | null>;
  findByEmail(email: string, tx?: DbClient): Promise<UserEntity | null>;
  findPaginated(query: UserQueryDto, tx?: DbClient): Promise<PaginatedResult<UserEntity>>;
  listRoles(tx?: DbClient): Promise<RoleEntity[]>;
  findRolesByIds(roleIds: number[], tx?: DbClient): Promise<RoleEntity[]>;
  createWithRoles(
    data: {
      email: string;
      passwordHash: string;
      firstName: string;
      lastName: string;
      isActive: boolean;
      roles: RoleEntity[];
    },
    tx?: DbClient,
  ): Promise<UserEntity>;
  updateWithOptimisticLock(
    id: number,
    data: {
      firstName?: string;
      lastName?: string;
      isActive?: boolean;
      roles?: RoleEntity[];
      version: number;
    },
    tx?: DbClient,
  ): Promise<UserEntity>;
  incrementTokenVersion(id: number, tx?: DbClient): Promise<number>;
  revokeAllUserTokens(userId: number, tx?: DbClient): Promise<void>;
  softDeleteById(id: number, tx?: DbClient): Promise<void>;
}

export interface IUserService {
  list(query: UserQueryDto): Promise<PaginatedResult<UserResponseDto>>;
  listRoles(): Promise<RoleOptionDto[]>;
  getById(id: number): Promise<UserResponseDto>;
  create(input: CreateUserDto, actorId: number): Promise<UserResponseDto>;
  update(id: number, input: UpdateUserDto, actorId: number): Promise<UserResponseDto>;
  delete(id: number, actorId: number): Promise<void>;
}
