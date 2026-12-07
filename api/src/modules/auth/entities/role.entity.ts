import { Column, Entity, JoinTable, ManyToMany } from 'typeorm';
import { BaseOrmEntity } from '@/core/abstractions/base.entity';
import { PermissionEntity } from './permission.entity';
import type { UserEntity } from './user.entity';

@Entity({ name: 'roles' })
export class RoleEntity extends BaseOrmEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description!: string | null;

  @ManyToMany('UserEntity', 'roles')
  users?: UserEntity[];

  @ManyToMany(() => PermissionEntity, (permission) => permission.roles, {
    cascade: false,
  })
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'role_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
  })
  permissions!: PermissionEntity[];
}
