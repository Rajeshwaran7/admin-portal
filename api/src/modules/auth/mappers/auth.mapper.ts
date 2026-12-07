import type { AuthUserResponseDto } from '../dto/auth.dto';
import type { UserEntity } from '../entities/user.entity';

export class AuthMapper {
  toResponseDto(entity: UserEntity): AuthUserResponseDto {
    return {
      id: entity.id,
      email: entity.email,
      firstName: entity.firstName,
      lastName: entity.lastName,
      fullName: entity.fullName,
      isActive: entity.isActive,
      roles: entity.roleNames,
      permissions: entity.permissionCodes,
      createdAt: entity.createdAt.toISOString(),
    };
  }
}

export const authMapper = new AuthMapper();
