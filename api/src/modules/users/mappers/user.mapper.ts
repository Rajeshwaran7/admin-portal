import type { RoleEntity } from '@/modules/auth/entities/role.entity';
import type { UserEntity } from '@/modules/auth/entities/user.entity';
import type { RoleOptionDto, UserResponseDto } from '../dto/user.dto';

export class UserMapper {
  roleToDto(role: RoleEntity): RoleOptionDto {
    return {
      id: role.id,
      name: role.name,
      description: role.description ?? null,
    };
  }

  toResponseDto(entity: UserEntity): UserResponseDto {
    return {
      id: entity.id,
      email: entity.email,
      firstName: entity.firstName,
      lastName: entity.lastName,
      fullName: entity.fullName,
      isActive: entity.isActive,
      roles: (entity.roles ?? []).map((r) => this.roleToDto(r)),
      permissions: entity.permissionCodes,
      version: entity.version,
      lastLoginAt: entity.lastLoginAt ? entity.lastLoginAt.toISOString() : null,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }
}

export const userMapper = new UserMapper();
