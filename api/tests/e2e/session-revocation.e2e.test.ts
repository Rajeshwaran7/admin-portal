import http from 'node:http';
import type { AddressInfo } from 'node:net';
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
import type { IUserRepository } from '@/modules/users/user.interface';

class SharedInMemoryUserStore implements IAuthRepository, IUserRepository {
  private users = new Map<number, UserEntity>();
  private tokens = new Map<string, RefreshTokenEntity>();
  private roles = new Map<number, RoleEntity>();
  private nextUserId = 1;
  private nextTokenId = 1;

  constructor() {
    const userRole = new RoleEntity();
    userRole.id = 1;
    userRole.name = 'USER';
    const prodRead = new PermissionEntity();
    prodRead.id = 1;
    prodRead.code = 'products:read';
    userRole.permissions = [prodRead];

    const adminRole = new RoleEntity();
    adminRole.id = 2;
    adminRole.name = 'ADMIN';
    const managePerm = new PermissionEntity();
    managePerm.id = 2;
    managePerm.code = 'users:manage';
    const readPerm = new PermissionEntity();
    readPerm.id = 3;
    readPerm.code = 'users:read';
    adminRole.permissions = [prodRead, readPerm, managePerm];

    this.roles.set(userRole.id, userRole);
    this.roles.set(adminRole.id, adminRole);
  }

  async findUserByEmailWithAccess(email: string): Promise<UserEntity | null> {
    for (const u of this.users.values()) {
      if (u.email === email && u.deletedAt === null) return u;
    }
    return null;
  }

  async findUserByIdWithAccess(id: number): Promise<UserEntity | null> {
    const u = this.users.get(id);
    return u && u.deletedAt === null ? u : null;
  }

  async createUserWithDefaultRole(data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
  }): Promise<UserEntity> {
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
    user.roles = [this.roles.get(1)!];
    this.users.set(user.id, user);
    return user;
  }

  async updateLastLogin(): Promise<void> {}

  async incrementTokenVersion(userId: number): Promise<number> {
    const u = this.users.get(userId);
    if (!u) return 1;
    u.tokenVersion = (u.tokenVersion ?? 1) + 1;
    return u.tokenVersion;
  }

  async updatePasswordHash(userId: number, passwordHash: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) {
      u.passwordHash = passwordHash;
      u.tokenVersion = (u.tokenVersion ?? 1) + 1;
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

  async findActiveById(id: number): Promise<UserEntity | null> {
    return this.findUserByIdWithAccess(id);
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.findUserByEmailWithAccess(email);
  }

  async findPaginated(): Promise<{ items: UserEntity[]; meta: never }> {
    return { items: Array.from(this.users.values()), meta: {} as never };
  }

  async listRoles(): Promise<RoleEntity[]> {
    return Array.from(this.roles.values());
  }

  async findRolesByIds(roleIds: number[]): Promise<RoleEntity[]> {
    return roleIds.map((id) => this.roles.get(id)).filter((r): r is RoleEntity => Boolean(r));
  }

  async createWithRoles(data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    isActive: boolean;
    roles: RoleEntity[];
  }): Promise<UserEntity> {
    const user = new UserEntity();
    user.id = this.nextUserId++;
    user.email = data.email;
    user.passwordHash = data.passwordHash;
    user.firstName = data.firstName;
    user.lastName = data.lastName;
    user.isActive = data.isActive;
    user.tokenVersion = 1;
    user.lastLoginAt = null;
    user.version = 1;
    user.createdAt = new Date();
    user.updatedAt = new Date();
    user.deletedAt = null;
    user.roles = data.roles;
    this.users.set(user.id, user);
    return user;
  }

  async updateWithOptimisticLock(
    id: number,
    data: {
      firstName?: string;
      lastName?: string;
      isActive?: boolean;
      roles?: RoleEntity[];
      version: number;
    },
  ): Promise<UserEntity> {
    const user = this.users.get(id);
    if (!user || user.deletedAt !== null) {
      throw new Error('User not found');
    }
    if (data.firstName !== undefined) user.firstName = data.firstName;
    if (data.lastName !== undefined) user.lastName = data.lastName;
    if (data.isActive !== undefined) user.isActive = data.isActive;
    if (data.roles !== undefined) user.roles = data.roles;
    user.version += 1;
    return user;
  }

  async softDeleteById(id: number): Promise<void> {
    const user = this.users.get(id);
    if (!user || user.deletedAt !== null) {
      throw new Error('User not found');
    }
    user.deletedAt = new Date();
  }
}

describe('Immediate Session Revocation & Live SSE Push E2E', () => {
  function setup() {
    const auditRepo = { create: (data: unknown) => data, save: async () => ({}) };
    const uow: IUnitOfWork = {
      execute: async (work) => work({ getRepository: () => auditRepo } as never),
    };
    const store = new SharedInMemoryUserStore();
    const adminEntity = new UserEntity();
    adminEntity.id = 999;
    adminEntity.email = 'admin@enterprise.local';
    adminEntity.passwordHash = 'hashed';
    adminEntity.firstName = 'Admin';
    adminEntity.lastName = 'User';
    adminEntity.isActive = true;
    adminEntity.tokenVersion = 1;
    adminEntity.lastLoginAt = null;
    adminEntity.version = 1;
    adminEntity.createdAt = new Date();
    adminEntity.updatedAt = new Date();
    adminEntity.deletedAt = null;
    adminEntity.roles = store['roles'].get(2) ? [store['roles'].get(2)!] : [];
    store['users'].set(999, adminEntity);
    const container = createContainer({
      cacheService: new InMemoryCacheService(),
      jobQueue: new InMemoryJobQueue(),
      unitOfWork: uow,
      authRepository: store,
      userRepository: store,
      productRepository: {} as IProductRepository,
    });
    const app = createApp(container);
    return { app, container, store };
  }

  it('rejects active JWTs immediately and pushes SESSION_REVOKED over SSE when an admin deletes a logged-in user', async () => {
    const { app, container } = setup();

    // 1. Register regular user (id=1) who stays logged in on another device/browser
    const targetReg = await request(app).post('/api/v1/auth/register').send({
      email: 'target@enterprise.local',
      password: 'Password#2026',
      firstName: 'Target',
      lastName: 'User',
    });
    expect(targetReg.status).toBe(201);
    const targetId = targetReg.body.data.user.id as number;
    const targetAccessToken = targetReg.body.data.tokens.accessToken as string;
    const targetRefreshToken = targetReg.body.data.tokens.refreshToken as string;

    // Confirm target user can hit /auth/me
    const initialMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${targetAccessToken}`);
    expect(initialMe.status).toBe(200);

    // Issue admin token & SSE ticket for target user
    const adminToken = container.tokenService.issueTokenPair({
      userId: 999,
      email: 'admin@enterprise.local',
      roles: ['ADMIN'],
      permissions: ['users:read', 'users:manage'],
    }).accessToken;

    const ticketRes = await request(app)
      .post('/api/v1/auth/stream-ticket')
      .set('Authorization', `Bearer ${targetAccessToken}`);
    expect(ticketRes.status).toBe(200);
    const ticket = ticketRes.body.data.ticket as string;

    // 2. Open live SSE stream as target user, then have admin delete target user
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const port = (server.address() as AddressInfo).port;
      let sseReq: http.ClientRequest | undefined;
      try {
        const receivedEvent = await new Promise<string>((resolve, reject) => {
          sseReq = http.get(
            `http://127.0.0.1:${port}/api/v1/auth/events?ticket=${encodeURIComponent(ticket)}`,
            (res) => {
              expect(res.statusCode).toBe(200);
              let buffer = '';
              res.setEncoding('utf8');
              res.on('data', (chunk: string) => {
                buffer += chunk;
                if (buffer.includes(': connected') && !buffer.includes('SESSION_REVOKED')) {
                  void request(app)
                    .delete(`/api/v1/users/${targetId}`)
                    .set('Authorization', `Bearer ${adminToken}`)
                    .then((delRes) => {
                      if (delRes.status !== 200) {
                        reject(new Error(`Unexpected delete status: ${delRes.status}`));
                      }
                    })
                    .catch(reject);
                }
                if (buffer.includes('SESSION_REVOKED')) {
                  resolve(buffer);
                }
              });
            },
          );
          sseReq.on('error', reject);
        });

        expect(receivedEvent).toContain('SESSION_REVOKED');
        expect(receivedEvent).toContain('USER_DELETED');
      } finally {
        sseReq?.destroy();
        server.closeAllConnections?.();
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // 3. Target user's existing unexpired JWT and refresh token are both rejected immediately
    const revokedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${targetAccessToken}`);
    expect(revokedMe.status).toBe(401);

    const revokedRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: targetRefreshToken });
    expect(revokedRefresh.status).toBe(401);

    await container.dispose();
  });

  it('rejects active JWTs immediately when an admin deactivates a user via PATCH /users/:id', async () => {
    const { app, container } = setup();

    const targetReg = await request(app).post('/api/v1/auth/register').send({
      email: 'deactivated@enterprise.local',
      password: 'Password#2026',
      firstName: 'Deactivated',
      lastName: 'User',
    });
    expect(targetReg.status).toBe(201);
    const targetId = targetReg.body.data.user.id as number;
    const targetAccessToken = targetReg.body.data.tokens.accessToken as string;

    const adminToken = container.tokenService.issueTokenPair({
      userId: 999,
      email: 'admin@enterprise.local',
      roles: ['ADMIN'],
      permissions: ['users:read', 'users:manage'],
    }).accessToken;

    const patchRes = await request(app)
      .patch(`/api/v1/users/${targetId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false, version: 1 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.isActive).toBe(false);

    const revokedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${targetAccessToken}`);
    expect(revokedMe.status).toBe(401);

    await container.dispose();
  });
});
