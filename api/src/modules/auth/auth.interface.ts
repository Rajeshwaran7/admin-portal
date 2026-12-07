import type { DbClient } from '@/core/abstractions/base.repository';
import type {
  AuthResponseDto,
  AuthUserResponseDto,
  ChangePasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RefreshTokenRequestDto,
  RegisterRequestDto,
  RequestMetadata,
} from './dto/auth.dto';
import type { RefreshTokenEntity } from './entities/refresh-token.entity';
import type { UserEntity } from './entities/user.entity';

export interface SaveRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface IAuthRepository {
  findUserByEmailWithAccess(email: string, tx?: DbClient): Promise<UserEntity | null>;
  findUserByIdWithAccess(id: string, tx?: DbClient): Promise<UserEntity | null>;
  createUserWithDefaultRole(
    data: { email: string; passwordHash: string; firstName: string; lastName: string },
    tx?: DbClient,
  ): Promise<UserEntity>;
  updateLastLogin(userId: string, tx?: DbClient): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string, tx?: DbClient): Promise<void>;
  saveRefreshToken(data: SaveRefreshTokenInput, tx?: DbClient): Promise<RefreshTokenEntity>;
  findRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<RefreshTokenEntity | null>;
  revokeAndReplaceRefreshToken(
    oldTokenId: string,
    replacedByTokenHash: string,
    tx?: DbClient,
  ): Promise<void>;
  revokeRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<void>;
  revokeTokenFamily(familyId: string, tx?: DbClient): Promise<void>;
  revokeAllUserTokens(userId: string, tx?: DbClient): Promise<void>;
}

export interface IAuthService {
  register(input: RegisterRequestDto, meta?: RequestMetadata): Promise<AuthResponseDto>;
  login(input: LoginRequestDto, meta?: RequestMetadata): Promise<AuthResponseDto>;
  refreshTokens(input: RefreshTokenRequestDto, meta?: RequestMetadata): Promise<AuthResponseDto>;
  logout(userId: string, input: LogoutRequestDto): Promise<void>;
  getProfile(userId: string): Promise<AuthUserResponseDto>;
  changePassword(userId: string, input: ChangePasswordRequestDto): Promise<void>;
}
