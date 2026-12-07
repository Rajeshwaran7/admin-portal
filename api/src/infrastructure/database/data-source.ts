import 'reflect-metadata';
import path from 'node:path';
import { DataSource } from 'typeorm';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import { AuditLogEntity } from '@/modules/audit/entities/audit-log.entity';
import { PermissionEntity } from '@/modules/auth/entities/permission.entity';
import { RefreshTokenEntity } from '@/modules/auth/entities/refresh-token.entity';
import { RoleEntity } from '@/modules/auth/entities/role.entity';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductVariantEntity } from '@/modules/products/entities/product-variant.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';

export const ORM_ENTITIES = [
  UserEntity,
  RoleEntity,
  PermissionEntity,
  RefreshTokenEntity,
  CategoryEntity,
  ProductEntity,
  ProductVariantEntity,
  AuditLogEntity,
];

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: env.DATABASE_URL,
  entities: ORM_ENTITIES,
  migrations: [path.join(__dirname, 'migrations', '*{.ts,.js}')],
  synchronize: false,
  logging: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  extra: {
    min: env.DB_POOL_MIN,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: env.DB_POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: 5000,
  },
});

export async function initializeDatabase(): Promise<DataSource> {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    logger.info('TypeORM DataSource initialized');
  }
  return AppDataSource;
}

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    await AppDataSource.query('SELECT 1');
    return true;
  } catch (error) {
    logger.error({ err: error }, 'Database health check failed');
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
    logger.info('TypeORM DataSource disconnected');
  }
}
