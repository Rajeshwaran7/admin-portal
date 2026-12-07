import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { createContainer } from '@/container';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type { IAuthRepository, SaveRefreshTokenInput } from '@/modules/auth/auth.interface';
import { PermissionEntity } from '@/modules/auth/entities/permission.entity';
import { RefreshTokenEntity } from '@/modules/auth/entities/refresh-token.entity';
import { RoleEntity } from '@/modules/auth/entities/role.entity';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import type { IProductRepository } from '@/modules/products/product.interface';

class InMemoryAuthRepo implements IAuthRepository {
  private users = new Map<number, UserEntity>();
  private tokens = new Map<string, RefreshTokenEntity>();
  private nextUserId = 1;
  private nextTokenId = 1;

  async findUserByEmailWithAccess(email: string): Promise<UserEntity | null> {
    for (const u of this.users.values()) {
      if (u.email === email) return u;
    }
    return null;
  }

  async findUserByIdWithAccess(id: number): Promise<UserEntity | null> {
    return this.users.get(id) ?? null;
  }

  async createUserWithDefaultRole(data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
  }): Promise<UserEntity> {
    const perm = new PermissionEntity();
    perm.id = 1;
    perm.code = 'products:read';

    const role = new RoleEntity();
    role.id = 1;
    role.name = 'USER';
    role.permissions = [perm];

    const user = new UserEntity();
    user.id = this.nextUserId++;
    user.email = data.email;
    user.passwordHash = data.passwordHash;
    user.firstName = data.firstName;
    user.lastName = data.lastName;
    user.isActive = true;
    user.tokenVersion = 1;
    user.lastLoginAt = null;
    user.version = 1;
    user.createdAt = new Date();
    user.updatedAt = new Date();
    user.deletedAt = null;
    user.roles = [role];

    this.users.set(user.id, user);
    return user;
  }

  async updateLastLogin(): Promise<void> {}

  async incrementTokenVersion(userId: number): Promise<number> {
    const existing = this.users.get(userId);
    if (!existing) return 1;
    existing.tokenVersion = (existing.tokenVersion ?? 1) + 1;
    return existing.tokenVersion;
  }

  async updatePasswordHash(userId: number, passwordHash: string): Promise<void> {
    const existing = this.users.get(userId);
    if (existing) {
      existing.passwordHash = passwordHash;
      existing.tokenVersion = (existing.tokenVersion ?? 1) + 1;
    }
  }

  async saveRefreshToken(data: SaveRefreshTokenInput): Promise<RefreshTokenEntity> {
    const rec = new RefreshTokenEntity();
    rec.id = this.nextTokenId++;
    rec.userId = data.userId;
    rec.tokenHash = data.tokenHash;
    rec.familyId = data.familyId;
    rec.expiresAt = data.expiresAt;
    rec.revokedAt = null;
    rec.replacedByTokenHash = null;
    rec.ipAddress = data.ipAddress ?? null;
    rec.userAgent = data.userAgent ?? null;
    rec.createdAt = new Date();
    rec.updatedAt = new Date();
    this.tokens.set(rec.tokenHash, rec);
    return rec;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    return this.tokens.get(tokenHash) ?? null;
  }

  async revokeAndReplaceRefreshToken(
    oldTokenId: number,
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

  async revokeAllUserTokens(userId: number): Promise<void> {
    for (const tok of this.tokens.values()) {
      if (tok.userId === userId && !tok.revokedAt) tok.revokedAt = new Date();
    }
  }
}

describe('Auth flow E2E', () => {
  function setup() {
    const auditRepo = {
      create: (data: unknown) => data,
      save: async () => ({}),
    };
    const uow: IUnitOfWork = {
      execute: async (work) => work({ getRepository: () => auditRepo } as never),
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
    expect(regRes.body.data.user.id).toBe(1);
    expect(regRes.body.data.user.roles).toEqual(['USER']);
    expect(regRes.body.data.user.fullName).toBe('Alice Smith');
    const initialRefresh = regRes.body.data.tokens.refreshToken as string;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.tokens.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@enterprise.local');

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(refreshRes.status).toBe(200);
    const rotatedRefresh = refreshRes.body.data.tokens.refreshToken as string;
    expect(rotatedRefresh).not.toBe(initialRefresh);

    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: initialRefresh });
    expect(reuseRes.status).toBe(401);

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
