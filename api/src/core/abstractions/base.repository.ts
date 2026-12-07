import type {
  DataSource,
  DeepPartial,
  EntityManager,
  EntityTarget,
  FindOptionsWhere,
  ObjectLiteral,
  Repository,
} from 'typeorm';

export type DbClient = EntityManager;

export interface IReadRepository<TEntity extends ObjectLiteral> {
  findById(id: number, tx?: DbClient): Promise<TEntity | null>;
  findOne(where: FindOptionsWhere<TEntity>, tx?: DbClient): Promise<TEntity | null>;
  count(where?: FindOptionsWhere<TEntity>, tx?: DbClient): Promise<number>;
}

export interface IWriteRepository<TEntity extends ObjectLiteral> {
  create(data: DeepPartial<TEntity>, tx?: DbClient): Promise<TEntity>;
  save(entity: TEntity, tx?: DbClient): Promise<TEntity>;
  softDeleteById(id: number, tx?: DbClient): Promise<void>;
  deleteById(id: number, tx?: DbClient): Promise<void>;
}

export interface IRepository<TEntity extends ObjectLiteral>
  extends IReadRepository<TEntity>, IWriteRepository<TEntity> {}

/**
 * Generic TypeORM repository base class providing transaction-aware
 * Repository<T> resolution and reusable CRUD primitives.
 */
export abstract class BaseRepository<
  TEntity extends ObjectLiteral & { id: number },
> implements IRepository<TEntity> {
  protected constructor(
    protected readonly dataSource: DataSource,
    private readonly entityTarget: EntityTarget<TEntity>,
  ) {}

  protected getRepo(tx?: DbClient): Repository<TEntity> {
    const manager = tx ?? this.dataSource.manager;
    return manager.getRepository(this.entityTarget);
  }

  async findById(id: number, tx?: DbClient): Promise<TEntity | null> {
    return this.getRepo(tx).findOne({
      where: { id } as FindOptionsWhere<TEntity>,
    });
  }

  async findOne(where: FindOptionsWhere<TEntity>, tx?: DbClient): Promise<TEntity | null> {
    return this.getRepo(tx).findOne({ where });
  }

  async count(where?: FindOptionsWhere<TEntity>, tx?: DbClient): Promise<number> {
    return this.getRepo(tx).count({ where });
  }

  async create(data: DeepPartial<TEntity>, tx?: DbClient): Promise<TEntity> {
    const repo = this.getRepo(tx);
    const entity = repo.create(data);
    return repo.save(entity);
  }

  async save(entity: TEntity, tx?: DbClient): Promise<TEntity> {
    return this.getRepo(tx).save(entity);
  }

  async softDeleteById(id: number, tx?: DbClient): Promise<void> {
    await this.getRepo(tx).softDelete(id);
  }

  async deleteById(id: number, tx?: DbClient): Promise<void> {
    await this.getRepo(tx).delete(id);
  }
}
