import {
  CreateDateColumn,
  DeleteDateColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

/**
 * Base TypeORM entity providing auto-incrementing integer primary key and audit timestamps.
 */
export abstract class BaseOrmEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/**
 * Base TypeORM entity adding soft-delete support via `deleted_at`.
 */
export abstract class SoftDeletableOrmEntity extends BaseOrmEntity {
  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}

/**
 * Aggregate Root TypeORM entity adding automatic optimistic locking via `@VersionColumn`.
 */
export abstract class VersionedOrmEntity extends SoftDeletableOrmEntity {
  @VersionColumn({ default: 1 })
  version!: number;
}
