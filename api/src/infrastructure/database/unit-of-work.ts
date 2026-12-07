import type { DataSource, EntityManager } from 'typeorm';
import type { IsolationLevel } from 'typeorm/driver/types/IsolationLevel';

export interface TransactionOptions {
  isolationLevel?: IsolationLevel;
}

/**
 * Unit of Work abstraction ensuring multi-repository operations execute
 * inside a single atomic TypeORM EntityManager transaction.
 */
export interface IUnitOfWork {
  execute<T>(
    work: (manager: EntityManager) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T>;
}

export class TypeOrmUnitOfWork implements IUnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  async execute<T>(
    work: (manager: EntityManager) => Promise<T>,
    options: TransactionOptions = {},
  ): Promise<T> {
    return this.dataSource.transaction(
      options.isolationLevel ?? 'READ COMMITTED',
      async (manager) => work(manager),
    );
  }
}
