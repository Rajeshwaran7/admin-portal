import { Column, Entity, ManyToMany, Unique } from 'typeorm';
import { BaseOrmEntity } from '@/core/abstractions/base.entity';
import type { RoleEntity } from './role.entity';

@Entity({ name: 'permissions' })
@Unique(['resource', 'action'])
export class PermissionEntity extends BaseOrmEntity {
  @Column({ type: 'varchar', length: 128, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 64 })
  resource!: string;

  @Column({ type: 'varchar', length: 64 })
  action!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description!: string | null;

  @ManyToMany('RoleEntity', 'permissions')
  roles?: RoleEntity[];
}
