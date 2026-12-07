import { Prisma, type PrismaClient } from '@prisma/client';
import type { DbClient } from '@/core/abstractions/base.repository';

export interface TransactionOptions {
  maxWaitMs?: number;
  timeoutMs?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * Unit of Work abstraction ensuring multi-repository operations execute
 * inside a single atomic database transaction.
 */
export interface IUnitOfWork {
  execute<T>(work: (tx: DbClient) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

export class PrismaUnitOfWork implements IUnitOfWork {
  constructor(private readonly prisma: PrismaClient) {}

  async execute<T>(
    work: (tx: DbClient) => Promise<T>,
    options: TransactionOptions = {},
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => work(tx), {
      maxWait: options.maxWaitMs ?? 5000,
      timeout: options.timeoutMs ?? 15000,
      isolationLevel: options.isolationLevel ?? Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }
}
