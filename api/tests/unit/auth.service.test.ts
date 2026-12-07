import { describe, expect, it, vi } from 'vitest';
import { ConflictError, UnauthorizedError } from '@/core/errors/http-errors';
import { JwtTokenService } from '@/core/security/token-service';
import type { IPasswordHasher } from '@/core/security/password-hasher';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import type { IAuthRepository, UserWithRolesAndPermissions } from '@/modules/auth/auth.repository';
import { AuthService } from '@/modules/auth/auth.service';

function makeUser(): UserWithRolesAndPermissions {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'jane@enterprise.local',
    passwordHash: 'hashed-password',
    firstName: 'Jane',
    lastName: 'Doe',
    isActive: true,
    lastLoginAt: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    roles: [
      {
        role: {
          name: 'USER',
          permissions: [{ permission: { code: 'products:read' } }],
        },
      },
    ],
  };
}

function createMocks() {
  const auditCreate = vi.fn().mockResolvedValue({});
  const unitOfWork: IUnitOfWork = {
    execute: vi.fn(async (work) => work({ auditLog: { create: auditCreate } })),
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
  it('registers a new user and persists hashed refresh token', async () => {
    const mocks = createMocks();
    const user = makeUser();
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

    expect(result.user.email).toBe('jane@enterprise.local');
    expect(result.user.roles).toEqual(['USER']);
    expect(result.tokens.accessToken).toBeTruthy();
    expect(mocks.authRepository.saveRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('throws ConflictError when registering duplicate email', async () => {
    const mocks = createMocks();
    vi.mocked(mocks.authRepository.findUserByEmailWithAccess).mockResolvedValue(makeUser());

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
    const user = makeUser();
    const pair = mocks.tokenService.issueTokenPair({
      userId: user.id,
      email: user.email,
      roles: ['USER'],
      permissions: ['products:read'],
      familyId: '22222222-2222-4222-8222-222222222222',
    });

    vi.mocked(mocks.authRepository.findRefreshTokenByHash).mockResolvedValue({
      id: 'tok-1',
      userId: user.id,
      tokenHash: mocks.tokenService.hashToken(pair.refreshToken),
      familyId: '22222222-2222-4222-8222-222222222222',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
      replacedByTokenHash: 'some-next-hash',
      ipAddress: null,
      userAgent: null,
      createdAt: new Date(),
    });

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
