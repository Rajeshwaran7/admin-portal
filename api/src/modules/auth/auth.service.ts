import crypto from 'node:crypto';
import { BaseService } from '@/core/abstractions/base.service';
import { requestContext } from '@/core/context/request-context';
import { ConflictError, NotFoundError, UnauthorizedError } from '@/core/errors/http-errors';
import type { IPasswordHasher } from '@/core/security/password-hasher';
import type { ITokenService } from '@/core/security/token-service';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import type { IAuthRepository, UserWithRolesAndPermissions } from './auth.repository';
import type {
  AuthResult,
  AuthUserView,
  ChangePasswordInput,
  LoginInput,
  LogoutInput,
  RefreshInput,
  RegisterInput,
  RequestMetadata,
} from './auth.types';

export class AuthService extends BaseService {
  constructor(
    private readonly authRepository: IAuthRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService,
    private readonly unitOfWork: IUnitOfWork,
  ) {
    super('AuthService');
  }

  private mapUserToView(user: UserWithRolesAndPermissions): AuthUserView {
    const roles = user.roles.map((ur) => ur.role.name);
    const permissionSet = new Set<string>();
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isActive: user.isActive,
      roles,
      permissions: Array.from(permissionSet),
      createdAt: user.createdAt,
    };
  }

  async register(input: RegisterInput, meta: RequestMetadata = {}): Promise<AuthResult> {
    const existing = await this.authRepository.findUserByEmailWithAccess(input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const familyId = crypto.randomUUID();

    const { userView, tokens } = await this.unitOfWork.execute(async (tx) => {
      const createdUser = await this.authRepository.createUserWithDefaultRole(
        {
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
        },
        tx,
      );

      const userView = this.mapUserToView(createdUser);
      const tokenPair = this.tokenService.issueTokenPair({
        userId: userView.id,
        email: userView.email,
        roles: userView.roles,
        permissions: userView.permissions,
        familyId,
      });

      await this.authRepository.saveRefreshToken(
        {
          userId: userView.id,
          tokenHash: this.tokenService.hashToken(tokenPair.refreshToken),
          familyId,
          expiresAt: tokenPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      await tx.auditLog.create({
        data: {
          actorId: userView.id,
          action: 'USER_REGISTERED',
          entityType: 'User',
          entityId: userView.id,
          requestId: requestContext.getRequestId(),
          metadata: { email: userView.email },
        },
      });

      return {
        userView,
        tokens: {
          accessToken: tokenPair.accessToken,
          refreshToken: tokenPair.refreshToken,
          accessTokenExpiresIn: tokenPair.accessTokenExpiresIn,
          refreshTokenExpiresIn: tokenPair.refreshTokenExpiresIn,
        },
      };
    });

    this.log.info({ userId: userView.id }, 'User registered');
    return { user: userView, tokens };
  }

  async login(input: LoginInput, meta: RequestMetadata = {}): Promise<AuthResult> {
    const user = await this.authRepository.findUserByEmailWithAccess(input.email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('User account is deactivated');
    }

    const isPasswordValid = await this.passwordHasher.verify(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const userView = this.mapUserToView(user);
    const familyId = crypto.randomUUID();
    const tokenPair = this.tokenService.issueTokenPair({
      userId: userView.id,
      email: userView.email,
      roles: userView.roles,
      permissions: userView.permissions,
      familyId,
    });

    await this.unitOfWork.execute(async (tx) => {
      await this.authRepository.updateLastLogin(userView.id, tx);
      await this.authRepository.saveRefreshToken(
        {
          userId: userView.id,
          tokenHash: this.tokenService.hashToken(tokenPair.refreshToken),
          familyId,
          expiresAt: tokenPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    this.log.info({ userId: userView.id }, 'User authenticated');
    return {
      user: userView,
      tokens: {
        accessToken: tokenPair.accessToken,
        refreshToken: tokenPair.refreshToken,
        accessTokenExpiresIn: tokenPair.accessTokenExpiresIn,
        refreshTokenExpiresIn: tokenPair.refreshTokenExpiresIn,
      },
    };
  }

  /**
   * Rotates a valid refresh token and detects token reuse.
   * If a previously rotated/revoked token is replayed, the entire token family is revoked.
   */
  async refreshTokens(input: RefreshInput, meta: RequestMetadata = {}): Promise<AuthResult> {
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

    if (storedToken.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('Refresh token has expired');
    }

    const user = await this.authRepository.findUserByIdWithAccess(decoded.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account is unavailable');
    }

    const userView = this.mapUserToView(user);
    const nextPair = this.tokenService.issueTokenPair({
      userId: userView.id,
      email: userView.email,
      roles: userView.roles,
      permissions: userView.permissions,
      familyId: storedToken.familyId,
    });
    const nextTokenHash = this.tokenService.hashToken(nextPair.refreshToken);

    await this.unitOfWork.execute(async (tx) => {
      await this.authRepository.revokeAndReplaceRefreshToken(storedToken.id, nextTokenHash, tx);
      await this.authRepository.saveRefreshToken(
        {
          userId: userView.id,
          tokenHash: nextTokenHash,
          familyId: storedToken.familyId,
          expiresAt: nextPair.refreshTokenExpiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return {
      user: userView,
      tokens: {
        accessToken: nextPair.accessToken,
        refreshToken: nextPair.refreshToken,
        accessTokenExpiresIn: nextPair.accessTokenExpiresIn,
        refreshTokenExpiresIn: nextPair.refreshTokenExpiresIn,
      },
    };
  }

  async logout(userId: string, input: LogoutInput): Promise<void> {
    if (input.allSessions) {
      await this.authRepository.revokeAllUserTokens(userId);
      return;
    }

    if (input.refreshToken) {
      const hash = this.tokenService.hashToken(input.refreshToken);
      await this.authRepository.revokeRefreshTokenByHash(hash);
    }
  }

  async getProfile(userId: string): Promise<AuthUserView> {
    const user = await this.authRepository.findUserByIdWithAccess(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return this.mapUserToView(user);
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.authRepository.findUserByIdWithAccess(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const matches = await this.passwordHasher.verify(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    const newHash = await this.passwordHasher.hash(input.newPassword);

    await this.unitOfWork.execute(async (tx) => {
      await this.authRepository.updatePasswordHash(userId, newHash, tx);
      await this.authRepository.revokeAllUserTokens(userId, tx);
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'USER_PASSWORD_CHANGED',
          entityType: 'User',
          entityId: userId,
          requestId: requestContext.getRequestId(),
        },
      });
    });
  }
}
