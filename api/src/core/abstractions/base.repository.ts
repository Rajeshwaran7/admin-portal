import type { Prisma } from '@prisma/client';

export type DbClient = Prisma.TransactionClient;

export interface IReadRepository<TEntity, TFilter = Record<string, unknown>> {
  findById(id: string, tx?: DbClient): Promise<TEntity | null>;
  findOne(where: TFilter, tx?: DbClient): Promise<TEntity | null>;
  count(where?: TFilter, tx?: DbClient): Promise<number>;
}

export interface IWriteRepository<TEntity, TCreateInput, TUpdateInput> {
  create(data: TCreateInput, tx?: DbClient): Promise<TEntity>;
  updateById(id: string, data: TUpdateInput, tx?: DbClient): Promise<TEntity>;
  softDeleteById?(id: string, tx?: DbClient): Promise<void>;
  deleteById?(id: string, tx?: DbClient): Promise<void>;
}

export interface IRepository<TEntity, TCreateInput, TUpdateInput, TFilter = Record<string, unknown>>
  extends
    IReadRepository<TEntity, TFilter>,
    IWriteRepository<TEntity, TCreateInput, TUpdateInput> {}

export interface PrismaDelegate<TEntity, TCreateInput, TUpdateInput, TWhere> {
  findFirst(args: { where: TWhere }): Promise<TEntity | null>;
  count(args: { where?: TWhere }): Promise<number>;
  create(args: { data: TCreateInput }): Promise<TEntity>;
  update(args: { where: { id: string }; data: TUpdateInput }): Promise<TEntity>;
  delete(args: { where: { id: string } }): Promise<TEntity>;
}

/**
 * Generic repository base class providing consistent CRUD and transaction-aware
 * delegate resolution without duplicating boilerplate across domain repositories.
 */
export abstract class BaseRepository<
  TEntity,
  TCreateInput,
  TUpdateInput,
  TWhere extends Record<string, unknown> = Record<string, unknown>,
> implements IRepository<TEntity, TCreateInput, TUpdateInput, TWhere> {
  protected abstract getDelegate(
    tx?: DbClient,
  ): PrismaDelegate<TEntity, TCreateInput, TUpdateInput, TWhere>;

  async findById(id: string, tx?: DbClient): Promise<TEntity | null> {
    return this.getDelegate(tx).findFirst({
      where: { id } as unknown as TWhere,
    });
  }

  async findOne(where: TWhere, tx?: DbClient): Promise<TEntity | null> {
    return this.getDelegate(tx).findFirst({ where });
  }

  async count(where?: TWhere, tx?: DbClient): Promise<number> {
    return this.getDelegate(tx).count({ where });
  }

  async create(data: TCreateInput, tx?: DbClient): Promise<TEntity> {
    return this.getDelegate(tx).create({ data });
  }

  async updateById(id: string, data: TUpdateInput, tx?: DbClient): Promise<TEntity> {
    return this.getDelegate(tx).update({
      where: { id },
      data,
    });
  }

  async deleteById(id: string, tx?: DbClient): Promise<void> {
    await this.getDelegate(tx).delete({ where: { id } });
  }
}
