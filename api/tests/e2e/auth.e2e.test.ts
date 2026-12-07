import crypto from 'node:crypto';
import type { RefreshToken } from '@prisma/client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { createContainer } from '@/container';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type {
  IAuthRepository,
  SaveRefreshTokenInput,
  UserWithRolesAndPermissions,
} from '@/modules/auth/auth.repository';
import type { IProductRepository } from '@/modules/products/product.repository';

class InMemoryAuthRepo implements IAuthRepository {
  private users = new Map<string, UserWithRolesAndPermissions>();
  private tokens = new Map<string, RefreshToken>();

  async findUserByEmailWithAccess(email: string): Promise<UserWithRolesAndPermissions | null> {
    for (const u of this.users.values()) {
      if (u.email === email) return u;
    }
    return null;
  }

  async findUserByIdWithAccess(id: string): Promise<UserWithRolesAndPermissions | null> {
    return this.users.get(id) ?? null;
  }

  async createUserWithDefaultRole(data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
  }): Promise<UserWithRolesAndPermissions> {
    const user: UserWithRolesAndPermissions = {
      id: crypto.randomUUID(),
      email: data.email,
      passwordHash: data.passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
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
    this.users.set(user.id, user);
    return user;
  }

  async updateLastLogin(userId: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) u.lastLoginAt = new Date();
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) u.passwordHash = passwordHash;
  }

  async saveRefreshToken(data: SaveRefreshTokenInput): Promise<RefreshToken> {
    const rec: RefreshToken = {
      id: crypto.randomUUID(),
      userId: data.userId,
      tokenHash: data.tokenHash,
      familyId: data.familyId,
      expiresAt: data.expiresAt,
      revokedAt: null,
      replacedByTokenHash: null,
      ipAddress: data.ipAddress ?? null,
      userAgent: data.userAgent ?? null,
      createdAt: new Date(),
    };
    this.tokens.set(rec.tokenHash, rec);
    return rec;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshToken | null> {
    return this.tokens.get(tokenHash) ?? null;
  }

  async revokeAndReplaceRefreshToken(
    oldTokenId: string,
    replacedByTokenHash: string,
  ): Promise<void> {
    for (const tok of this.tokens.values()) {
      if (tok.id === oldTokenId) {
        tok.revokedAt = new Date();
        tok.replacedByTokenHash = replacedByTokenHash;
      }
    }
  }

  async revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
    const tok = this.tokens.get(tokenHash);
    if (tok) tok.revokedAt = new Date();
  }

  async revokeTokenFamily(familyId: string): Promise<void> {
    for (const tok of this.tokens.values()) {
      if (tok.familyId === familyId && !tok.revokedAt) tok.revokedAt = new Date();
    }
  }

  async revokeAllUserTokens(userId: string): Promise<void> {
    for (const tok of this.tokens.values()) {
      if (tok.userId === userId && !tok.revokedAt) tok.revokedAt = new Date();
    }
  }
}

describe('Auth flow E2E', () => {
  function setup() {
    const uow: IUnitOfWork = {
      execute: async (work) => work({ auditLog: { create: async () => ({}) } } as never),
    };
    const container = createContainer({
      cacheService: new InMemoryCacheService(),
      jobQueue: new InMemoryJobQueue(),
      unitOfWork: uow,
      authRepository: new InMemoryAuthRepo(),
      productRepository: {} as IProductRepository,
    });
    return createApp(container);
  }

  it('registers, logs in, reads profile, rotates refresh token, and blocks token reuse', async () => {
    const app = setup();

    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: 'alice@enterprise.local',
      password: 'Password#2026',
      firstName: 'Alice',
      lastName: 'Smith',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.roles).toEqual(['USER']);
    const initialRefresh = regRes.body.data.tokens.refreshToken as string;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.tokens.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@enterprise.local');

    // Rotate refresh token
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(refreshRes.status).toBe(200);
    const rotatedRefresh = refreshRes.body.data.tokens.refreshToken as string;
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Reusing initialRefresh should be detected and revoke the entire family
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(reuseRes.status).toBe(401);

    // Rotated token should now also be revoked because family was compromised
    const compromisedRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedRefresh });
    expect(compromisedRes.status).toBe(401);
  });

  it('rejects weak passwords with 422 validation error', async () => {
    const app = setup();
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'bad@enterprise.local',
      password: 'weak',
      firstName: 'Bad',
      lastName: 'User',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
