import { describe, expect, it, vi } from 'vitest';
import { ConflictError, UnauthorizedError } from '@/core/errors/http-errors';
import type { IPasswordHasher } from '@/core/security/password-hasher';
import { JwtTokenService } from '@/core/security/token-service';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import type { IAuthRepository } from '@/modules/auth/auth.interface';
import { AuthService } from '@/modules/auth/auth.service';
import { PermissionEntity } from '@/modules/auth/entities/permission.entity';
import { RefreshTokenEntity } from '@/modules/auth/entities/refresh-token.entity';
import { RoleEntity } from '@/modules/auth/entities/role.entity';
import { UserEntity } from '@/modules/auth/entities/user.entity';

function makeUserEntity(): UserEntity {
  const perm = new PermissionEntity();
  perm.id = 1;
  perm.code = 'products:read';
  perm.resource = 'products';
  perm.action = 'read';

  const role = new RoleEntity();
  role.id = 1;
  role.name = 'USER';
  role.permissions = [perm];

  const user = new UserEntity();
  user.id = 1;
  user.email = 'jane@enterprise.local';
  user.passwordHash = 'hashed-password';
  user.firstName = 'Jane';
  user.lastName = 'Doe';
  user.isActive = true;
  user.lastLoginAt = null;
  user.version = 1;
  user.createdAt = new Date();
  user.updatedAt = new Date();
  user.deletedAt = null;
  user.roles = [role];
  return user;
}

function createMocks() {
  const auditRepo = {
    create: vi.fn((data: unknown) => data),
    save: vi.fn().mockResolvedValue({}),
  };
  const unitOfWork: IUnitOfWork = {
    execute: vi.fn(async (work) => work({ getRepository: () => auditRepo })),
  };
  const passwordHasher: IPasswordHasher = {
    hash: vi.fn().mockResolvedValue('hashed-password'),
    verify: vi.fn().mockResolvedValue(true),
  };
  const authRepository: IAuthRepository = {
    findUserByEmailWithAccess: vi.fn(),
    findUserByIdWithAccess: vi.fn(),
    createUserWithDefaultRole: vi.fn(),
    updateLastLogin: vi.fn(),
    incrementTokenVersion: vi.fn().mockResolvedValue(2),
    updatePasswordHash: vi.fn(),
    saveRefreshToken: vi.fn(),
    findRefreshTokenByHash: vi.fn(),
    revokeAndReplaceRefreshToken: vi.fn(),
    revokeRefreshTokenByHash: vi.fn(),
    revokeTokenFamily: vi.fn(),
    revokeAllUserTokens: vi.fn(),
  };

  return {
    authRepository,
    passwordHasher,
    tokenService: new JwtTokenService(),
    unitOfWork,
  };
}

describe('AuthService', () => {
  it('registers a new user, maps AuthUserResponseDto, and persists hashed refresh token', async () => {
    const mocks = createMocks();
    const user = makeUserEntity();
    vi.mocked(mocks.authRepository.findUserByEmailWithAccess).mockResolvedValue(null);
    vi.mocked(mocks.authRepository.createUserWithDefaultRole).mockResolvedValue(user);

    const service = new AuthService(
      mocks.authRepository,
      mocks.passwordHasher,
      mocks.tokenService,
      mocks.unitOfWork,
    );

    const result = await service.register({
      email: 'jane@enterprise.local',
      password: 'Password#123',
      firstName: 'Jane',
      lastName: 'Doe',
    });

    expect(result.user.id).toBe(1);
    expect(result.user.email).toBe('jane@enterprise.local');
    expect(result.user.fullName).toBe('Jane Doe');
    expect(result.user.roles).toEqual(['USER']);
    expect(result.tokens.accessToken).toBeTruthy();
    expect(mocks.authRepository.saveRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('throws ConflictError when registering duplicate email', async () => {
    const mocks = createMocks();
    vi.mocked(mocks.authRepository.findUserByEmailWithAccess).mockResolvedValue(makeUserEntity());

    const service = new AuthService(
      mocks.authRepository,
      mocks.passwordHasher,
      mocks.tokenService,
      mocks.unitOfWork,
    );

    await expect(
      service.register({
        email: 'jane@enterprise.local',
        password: 'Password#123',
        firstName: 'Jane',
        lastName: 'Doe',
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('detects refresh token reuse and revokes entire token family', async () => {
    const mocks = createMocks();
    const user = makeUserEntity();
    const pair = mocks.tokenService.issueTokenPair({
      userId: user.id,
      email: user.email,
      roles: ['USER'],
      permissions: ['products:read'],
      familyId: '22222222-2222-4222-8222-222222222222',
    });

    const tokenEntity = new RefreshTokenEntity();
    tokenEntity.id = 10;
    tokenEntity.userId = user.id;
    tokenEntity.tokenHash = mocks.tokenService.hashToken(pair.refreshToken);
    tokenEntity.familyId = '22222222-2222-4222-8222-222222222222';
    tokenEntity.expiresAt = new Date(Date.now() + 60_000);
    tokenEntity.revokedAt = new Date();
    tokenEntity.replacedByTokenHash = 'some-next-hash';
    tokenEntity.ipAddress = null;
    tokenEntity.userAgent = null;
    tokenEntity.createdAt = new Date();

    vi.mocked(mocks.authRepository.findRefreshTokenByHash).mockResolvedValue(tokenEntity);

    const service = new AuthService(
      mocks.authRepository,
      mocks.passwordHasher,
      mocks.tokenService,
      mocks.unitOfWork,
    );

    await expect(service.refreshTokens({ refreshToken: pair.refreshToken })).rejects.toThrow(
      UnauthorizedError,
    );
    expect(mocks.authRepository.revokeTokenFamily).toHaveBeenCalledWith(
      '22222222-2222-4222-8222-222222222222',
    );
  });
});
