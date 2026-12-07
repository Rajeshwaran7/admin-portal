import type { PrismaClient, RefreshToken, User } from '@prisma/client';
import type { DbClient } from '@/core/abstractions/base.repository';

export interface UserWithRolesAndPermissions extends User {
  roles: Array<{
    role: {
      name: string;
      permissions: Array<{
        permission: {
          code: string;
        };
      }>;
    };
  }>;
}

export interface SaveRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface IAuthRepository {
  findUserByEmailWithAccess(
    email: string,
    tx?: DbClient,
  ): Promise<UserWithRolesAndPermissions | null>;
  findUserByIdWithAccess(id: string, tx?: DbClient): Promise<UserWithRolesAndPermissions | null>;
  createUserWithDefaultRole(
    data: { email: string; passwordHash: string; firstName: string; lastName: string },
    tx?: DbClient,
  ): Promise<UserWithRolesAndPermissions>;
  updateLastLogin(userId: string, tx?: DbClient): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string, tx?: DbClient): Promise<void>;
  saveRefreshToken(data: SaveRefreshTokenInput, tx?: DbClient): Promise<RefreshToken>;
  findRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<RefreshToken | null>;
  revokeAndReplaceRefreshToken(
    oldTokenId: string,
    replacedByTokenHash: string,
    tx?: DbClient,
  ): Promise<void>;
  revokeRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<void>;
  revokeTokenFamily(familyId: string, tx?: DbClient): Promise<void>;
  revokeAllUserTokens(userId: string, tx?: DbClient): Promise<void>;
}

const accessInclude = {
  roles: {
    include: {
      role: {
        include: {
          permissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  },
} as const;

export class AuthRepository implements IAuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private client(tx?: DbClient): PrismaClient | DbClient {
    return tx ?? this.prisma;
  }

  async findUserByEmailWithAccess(
    email: string,
    tx?: DbClient,
  ): Promise<UserWithRolesAndPermissions | null> {
    return this.client(tx).user.findFirst({
      where: { email, deletedAt: null },
      include: accessInclude,
    });
  }

  async findUserByIdWithAccess(
    id: string,
    tx?: DbClient,
  ): Promise<UserWithRolesAndPermissions | null> {
    return this.client(tx).user.findFirst({
      where: { id, deletedAt: null },
      include: accessInclude,
    });
  }

  async createUserWithDefaultRole(
    data: { email: string; passwordHash: string; firstName: string; lastName: string },
    tx?: DbClient,
  ): Promise<UserWithRolesAndPermissions> {
    const db = this.client(tx);
    const defaultRole = await db.role.upsert({
      where: { name: 'USER' },
      update: {},
      create: { name: 'USER', description: 'Standard user role' },
    });

    return db.user.create({
      data: {
        email: data.email,
        passwordHash: data.passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        roles: {
          create: {
            roleId: defaultRole.id,
          },
        },
      },
      include: accessInclude,
    });
  }

  async updateLastLogin(userId: string, tx?: DbClient): Promise<void> {
    await this.client(tx).user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }

  async updatePasswordHash(userId: string, passwordHash: string, tx?: DbClient): Promise<void> {
    await this.client(tx).user.update({
      where: { id: userId },
      data: {
        passwordHash,
        version: { increment: 1 },
      },
    });
  }

  async saveRefreshToken(data: SaveRefreshTokenInput, tx?: DbClient): Promise<RefreshToken> {
    return this.client(tx).refreshToken.create({
      data: {
        userId: data.userId,
        tokenHash: data.tokenHash,
        familyId: data.familyId,
        expiresAt: data.expiresAt,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
    });
  }

  async findRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<RefreshToken | null> {
    return this.client(tx).refreshToken.findUnique({
      where: { tokenHash },
    });
  }

  async revokeAndReplaceRefreshToken(
    oldTokenId: string,
    replacedByTokenHash: string,
    tx?: DbClient,
  ): Promise<void> {
    await this.client(tx).refreshToken.update({
      where: { id: oldTokenId },
      data: {
        revokedAt: new Date(),
        replacedByTokenHash,
      },
    });
  }

  async revokeRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<void> {
    await this.client(tx).refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeTokenFamily(familyId: string, tx?: DbClient): Promise<void> {
    await this.client(tx).refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserTokens(userId: string, tx?: DbClient): Promise<void> {
    await this.client(tx).refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
