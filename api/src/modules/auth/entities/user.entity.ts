import { Column, Entity, Index, JoinTable, ManyToMany, OneToMany } from 'typeorm';
import { VersionedOrmEntity } from '@/core/abstractions/base.entity';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { AuditLogEntity } from '@/modules/audit/entities/audit-log.entity';
import type { ProductEntity } from '@/modules/products/entities/product.entity';
import type { RefreshTokenEntity } from './refresh-token.entity';
import { RoleEntity } from './role.entity';

@Entity({ name: 'users' })
@Index(['deletedAt'])
@Index(['createdAt'])
export class UserEntity extends VersionedOrmEntity {
  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash!: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'token_version', type: 'integer', default: 1 })
  tokenVersion = 1;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @ManyToMany(() => RoleEntity, (role) => role.users)
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'user_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'role_id', referencedColumnName: 'id' },
  })
  roles!: RoleEntity[];

  @OneToMany('RefreshTokenEntity', 'user')
  refreshTokens?: RefreshTokenEntity[];

  @OneToMany('ProductEntity', 'createdBy')
  products?: ProductEntity[];

  @OneToMany('AuditLogEntity', 'actor')
  auditLogs?: AuditLogEntity[];

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`.trim();
  }

  get roleNames(): string[] {
    return (this.roles ?? []).map((r) => r.name);
  }

  get permissionCodes(): string[] {
    const codes = new Set<string>();
    for (const role of this.roles ?? []) {
      for (const perm of role.permissions ?? []) {
        codes.add(perm.code);
      }
    }
    return Array.from(codes);
  }

  hasRole(roleName: string): boolean {
    return (this.roles ?? []).some((r) => r.name === roleName);
  }

  hasPermission(permissionCode: string): boolean {
    return this.permissionCodes.includes(permissionCode);
  }

  ensureActive(): void {
    if (!this.isActive || this.deletedAt !== null) {
      throw new UnauthorizedError('User account is deactivated or unavailable');
    }
  }
}
