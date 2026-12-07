import { IsNull, type DataSource, type EntityManager, type Repository } from 'typeorm';
import type { DbClient } from '@/core/abstractions/base.repository';
import type { IAuthRepository, SaveRefreshTokenInput } from './auth.interface';
import { RefreshTokenEntity } from './entities/refresh-token.entity';
import { RoleEntity } from './entities/role.entity';
import { UserEntity } from './entities/user.entity';

export class AuthRepository implements IAuthRepository {
  constructor(private readonly dataSource: DataSource) {}

  private manager(tx?: DbClient): EntityManager {
    return tx ?? this.dataSource.manager;
  }

  private userRepo(tx?: DbClient): Repository<UserEntity> {
    return this.manager(tx).getRepository(UserEntity);
  }

  private roleRepo(tx?: DbClient): Repository<RoleEntity> {
    return this.manager(tx).getRepository(RoleEntity);
  }

  private tokenRepo(tx?: DbClient): Repository<RefreshTokenEntity> {
    return this.manager(tx).getRepository(RefreshTokenEntity);
  }

  async findUserByEmailWithAccess(email: string, tx?: DbClient): Promise<UserEntity | null> {
    return this.userRepo(tx).findOne({
      where: { email },
      relations: { roles: { permissions: true } },
    });
  }

  async findUserByIdWithAccess(id: number, tx?: DbClient): Promise<UserEntity | null> {
    return this.userRepo(tx).findOne({
      where: { id },
      relations: { roles: { permissions: true } },
    });
  }

  async createUserWithDefaultRole(
    data: { email: string; passwordHash: string; firstName: string; lastName: string },
    tx?: DbClient,
  ): Promise<UserEntity> {
    const roles = this.roleRepo(tx);
    let defaultRole = await roles.findOne({
      where: { name: 'USER' },
      relations: { permissions: true },
    });
    if (!defaultRole) {
      defaultRole = await roles.save(
        roles.create({ name: 'USER', description: 'Standard user role', permissions: [] }),
      );
    }

    const users = this.userRepo(tx);
    const created = users.create({
      email: data.email,
      passwordHash: data.passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      roles: [defaultRole],
    });

    const saved = await users.save(created);
    const reloaded = await this.findUserByIdWithAccess(saved.id, tx);
    return reloaded ?? saved;
  }

  async updateLastLogin(userId: number, tx?: DbClient): Promise<void> {
    await this.userRepo(tx).update({ id: userId }, { lastLoginAt: new Date() });
  }

  async incrementTokenVersion(userId: number, tx?: DbClient): Promise<number> {
    const repo = this.userRepo(tx);
    await repo.increment({ id: userId }, 'tokenVersion', 1);
    const updated = await repo.findOne({ where: { id: userId }, withDeleted: true });
    return updated?.tokenVersion ?? 1;
  }

  async updatePasswordHash(userId: number, passwordHash: string, tx?: DbClient): Promise<void> {
    await this.userRepo(tx).increment({ id: userId }, 'version', 1);
    await this.userRepo(tx).increment({ id: userId }, 'tokenVersion', 1);
    await this.userRepo(tx).update({ id: userId }, { passwordHash });
  }

  async saveRefreshToken(data: SaveRefreshTokenInput, tx?: DbClient): Promise<RefreshTokenEntity> {
    const repo = this.tokenRepo(tx);
    const entity = repo.create({
      userId: data.userId,
      tokenHash: data.tokenHash,
      familyId: data.familyId,
      expiresAt: data.expiresAt,
      ipAddress: data.ipAddress ?? null,
      userAgent: data.userAgent ?? null,
    });
    return repo.save(entity);
  }

  async findRefreshTokenByHash(
    tokenHash: string,
    tx?: DbClient,
  ): Promise<RefreshTokenEntity | null> {
    return this.tokenRepo(tx).findOne({ where: { tokenHash } });
  }

  async revokeAndReplaceRefreshToken(
    oldTokenId: number,
    replacedByTokenHash: string,
    tx?: DbClient,
  ): Promise<void> {
    await this.tokenRepo(tx).update(
      { id: oldTokenId },
      { revokedAt: new Date(), replacedByTokenHash },
    );
  }

  async revokeRefreshTokenByHash(tokenHash: string, tx?: DbClient): Promise<void> {
    await this.tokenRepo(tx).update({ tokenHash, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async revokeTokenFamily(familyId: string, tx?: DbClient): Promise<void> {
    await this.tokenRepo(tx).update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  async revokeAllUserTokens(userId: number, tx?: DbClient): Promise<void> {
    await this.tokenRepo(tx).update({ userId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }
}
