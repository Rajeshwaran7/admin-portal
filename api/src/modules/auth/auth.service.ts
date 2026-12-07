import crypto from 'node:crypto';
import { BaseService } from '@/core/abstractions/base.service';
import { requestContext } from '@/core/context/request-context';
import { ConflictError, NotFoundError, UnauthorizedError } from '@/core/errors/http-errors';
import type { IPasswordHasher } from '@/core/security/password-hasher';
import type { ISessionRevocationService } from '@/core/security/session-revocation.service';
import type { ITokenService } from '@/core/security/token-service';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { AuditLogEntity } from '@/modules/audit/entities/audit-log.entity';
import { isExpired, normalizeEmail } from '@/utils';
import type { IAuthRepository, IAuthService } from './auth.interface';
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
import { authMapper } from './mappers/auth.mapper';

export class AuthService extends BaseService implements IAuthService {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService,
    private readonly unitOfWork: IUnitOfWork,
    private readonly sessionRevocationService?: ISessionRevocationService,
  ) {
    super('AuthService');
  }

  async register(input: RegisterRequestDto, meta: RequestMetadata = {}): Promise<AuthResponseDto> {
    const email = normalizeEmail(input.email);
    const existing = await this.authRepository.findUserByEmailWithAccess(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const familyId = crypto.randomUUID();

    const { userDto, tokens } = await this.unitOfWork.execute(async (manager) => {
      const userEntity = await this.authRepository.createUserWithDefaultRole(
        {
          email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
        },
        manager,
      );

      const tokenPair = this.tokenService.issueTokenPair({
        userId: userEntity.id,
        email: userEntity.email,
        roles: userEntity.roleNames,
        permissions: userEntity.permissionCodes,
        tokenVersion: userEntity.tokenVersion ?? 1,
        familyId,
      });

      await this.authRepository.saveRefreshToken(
        {
          userId: userEntity.id,
          tokenHash: this.tokenService.hashToken(tokenPair.refreshToken),
          familyId,
          expiresAt: tokenPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        manager,
      );

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId: userEntity.id,
          action: 'USER_REGISTERED',
          entityType: 'User',
          entityId: String(userEntity.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { email: userEntity.email },
        }),
      );

      return {
        userDto: authMapper.toResponseDto(userEntity),
        tokens: {
          accessToken: tokenPair.accessToken,
          refreshToken: tokenPair.refreshToken,
          accessTokenExpiresIn: tokenPair.accessTokenExpiresIn,
          refreshTokenExpiresIn: tokenPair.refreshTokenExpiresIn,
        },
      };
    });

    await this.sessionRevocationService?.syncUserState(userDto.id, {
      isActive: userDto.isActive,
      deleted: false,
      tokenVersion: 1,
    });

    this.log.info({ userId: userDto.id }, 'User registered');
    return { user: userDto, tokens };
  }

  async login(input: LoginRequestDto, meta: RequestMetadata = {}): Promise<AuthResponseDto> {
    const email = normalizeEmail(input.email);
    const userEntity = await this.authRepository.findUserByEmailWithAccess(email);
    if (!userEntity) {
      throw new UnauthorizedError('Invalid email or password');
    }

    userEntity.ensureActive();

    const isPasswordValid = await this.passwordHasher.verify(
      input.password,
      userEntity.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokenVersion = userEntity.tokenVersion ?? 1;
    const familyId = crypto.randomUUID();
    const tokenPair = this.tokenService.issueTokenPair({
      userId: userEntity.id,
      email: userEntity.email,
      roles: userEntity.roleNames,
      permissions: userEntity.permissionCodes,
      tokenVersion,
      familyId,
    });

    await this.unitOfWork.execute(async (manager) => {
      await this.authRepository.updateLastLogin(userEntity.id, manager);
      await this.authRepository.saveRefreshToken(
        {
          userId: userEntity.id,
          tokenHash: this.tokenService.hashToken(tokenPair.refreshToken),
          familyId,
          expiresAt: tokenPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        manager,
      );
    });

    await this.sessionRevocationService?.syncUserState(userEntity.id, {
      isActive: userEntity.isActive,
      deleted: false,
      tokenVersion,
    });

    this.log.info({ userId: userEntity.id }, 'User authenticated');

    return {
      user: authMapper.toResponseDto(userEntity),
      tokens: {
        accessToken: tokenPair.accessToken,
        refreshToken: tokenPair.refreshToken,
        accessTokenExpiresIn: tokenPair.accessTokenExpiresIn,
        refreshTokenExpiresIn: tokenPair.refreshTokenExpiresIn,
      },
    };
  }

  async refreshTokens(
    input: RefreshTokenRequestDto,
    meta: RequestMetadata = {},
  ): Promise<AuthResponseDto> {
    const decoded = this.tokenService.verifyRefreshToken(input.refreshToken);
    const tokenHash = this.tokenService.hashToken(input.refreshToken);
    const storedToken = await this.authRepository.findRefreshTokenByHash(tokenHash);

    if (!storedToken) {
      throw new UnauthorizedError('Refresh token not recognized');
    }

    if (storedToken.revokedAt !== null) {
      this.log.warn(
        { userId: storedToken.userId, familyId: storedToken.familyId },
        'Refresh token reuse detected; revoking entire token family',
      );
      await this.authRepository.revokeTokenFamily(storedToken.familyId);
      throw new UnauthorizedError('Refresh token reuse detected; session revoked');
    }

    if (isExpired(storedToken.expiresAt)) {
      throw new UnauthorizedError('Refresh token has expired');
    }

    const userEntity = await this.authRepository.findUserByIdWithAccess(decoded.sub);
    if (!userEntity) {
      throw new UnauthorizedError('User account is unavailable');
    }
    userEntity.ensureActive();

    const currentTokenVersion = userEntity.tokenVersion ?? 1;
    if ((decoded.tv ?? 1) !== currentTokenVersion) {
      throw new UnauthorizedError('Refresh token has been revoked');
    }

    const nextPair = this.tokenService.issueTokenPair({
      userId: userEntity.id,
      email: userEntity.email,
      roles: userEntity.roleNames,
      permissions: userEntity.permissionCodes,
      tokenVersion: currentTokenVersion,
      familyId: storedToken.familyId,
    });
    const nextTokenHash = this.tokenService.hashToken(nextPair.refreshToken);

    await this.unitOfWork.execute(async (manager) => {
      await this.authRepository.revokeAndReplaceRefreshToken(
        storedToken.id,
        nextTokenHash,
        manager,
      );
      await this.authRepository.saveRefreshToken(
        {
          userId: userEntity.id,
          tokenHash: nextTokenHash,
          familyId: storedToken.familyId,
          expiresAt: nextPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        manager,
      );
    });

    await this.sessionRevocationService?.syncUserState(userEntity.id, {
      isActive: userEntity.isActive,
      deleted: false,
      tokenVersion: currentTokenVersion,
    });

    return {
      user: authMapper.toResponseDto(userEntity),
      tokens: {
        accessToken: nextPair.accessToken,
        refreshToken: nextPair.refreshToken,
        accessTokenExpiresIn: nextPair.accessTokenExpiresIn,
        refreshTokenExpiresIn: nextPair.refreshTokenExpiresIn,
      },
    };
  }

  async logout(userId: number, input: LogoutRequestDto): Promise<void> {
    if (input.allSessions) {
      await this.authRepository.revokeAllUserTokens(userId);
      const nextTokenVersion = await this.authRepository.incrementTokenVersion(userId);
      await this.sessionRevocationService?.revokeUserAccess(userId, 'ALL_SESSIONS_REVOKED', {
        isActive: true,
        deleted: false,
        tokenVersion: nextTokenVersion,
      });
      return;
    }

    if (input.refreshToken) {
      const hash = this.tokenService.hashToken(input.refreshToken);
      await this.authRepository.revokeRefreshTokenByHash(hash);
    }
  }

  async getProfile(userId: number): Promise<AuthUserResponseDto> {
    const userEntity = await this.authRepository.findUserByIdWithAccess(userId);
    if (!userEntity) {
      throw new NotFoundError('User not found');
    }
    return authMapper.toResponseDto(userEntity);
  }

  async changePassword(userId: number, input: ChangePasswordRequestDto): Promise<void> {
    const userEntity = await this.authRepository.findUserByIdWithAccess(userId);
    if (!userEntity) {
      throw new NotFoundError('User not found');
    }

    const matches = await this.passwordHasher.verify(
      input.currentPassword,
      userEntity.passwordHash,
    );
    if (!matches) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    const newHash = await this.passwordHasher.hash(input.newPassword);
    const nextTokenVersion = (userEntity.tokenVersion ?? 1) + 1;

    await this.unitOfWork.execute(async (manager) => {
      await this.authRepository.updatePasswordHash(userId, newHash, manager);
      await this.authRepository.revokeAllUserTokens(userId, manager);
      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId: userId,
          action: 'USER_PASSWORD_CHANGED',
          entityType: 'User',
          entityId: String(userId),
          requestId: requestContext.getRequestId() ?? null,
        }),
      );
    });

    await this.sessionRevocationService?.revokeUserAccess(userId, 'PASSWORD_CHANGED', {
      isActive: userEntity.isActive,
      deleted: false,
      tokenVersion: nextTokenVersion,
    });
  }
}
