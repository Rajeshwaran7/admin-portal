import type { Prisma, PrismaClient, Product } from '@prisma/client';
import {
  BaseRepository,
  type DbClient,
  type IRepository,
  type PrismaDelegate,
} from '@/core/abstractions/base.repository';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import {
  buildCursorPaginationMeta,
  buildOffsetPaginationMeta,
  resolveSortOrder,
  type PaginatedResult,
} from '@/core/http/pagination';
import type { ProductQueryInput, UpdateProductInput } from './product.types';

export interface IProductRepository extends IRepository<
  Product,
  Prisma.ProductCreateInput,
  Prisma.ProductUpdateInput,
  Prisma.ProductWhereInput
> {
  findActiveById(id: string, tx?: DbClient): Promise<Product | null>;
  findBySku(sku: string, tx?: DbClient): Promise<Product | null>;
  findPaginated(query: ProductQueryInput, tx?: DbClient): Promise<PaginatedResult<Product>>;
  updateWithOptimisticLock(id: string, data: UpdateProductInput, tx?: DbClient): Promise<Product>;
  softDeleteById(id: string, tx?: DbClient): Promise<void>;
}

const ALLOWED_SORT_FIELDS = ['createdAt', 'name', 'priceCents', 'stockQuantity'] as const;

export class ProductRepository
  extends BaseRepository<
    Product,
    Prisma.ProductCreateInput,
    Prisma.ProductUpdateInput,
    Prisma.ProductWhereInput
  >
  implements IProductRepository
{
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  protected getDelegate(
    tx?: DbClient,
  ): PrismaDelegate<
    Product,
    Prisma.ProductCreateInput,
    Prisma.ProductUpdateInput,
    Prisma.ProductWhereInput
  > {
    return (tx ?? this.prisma).product;
  }

  private client(tx?: DbClient): PrismaClient | DbClient {
    return tx ?? this.prisma;
  }

  async findActiveById(id: string, tx?: DbClient): Promise<Product | null> {
    return this.client(tx).product.findFirst({
      where: { id, deletedAt: null },
    });
  }

  async findBySku(sku: string, tx?: DbClient): Promise<Product | null> {
    return this.client(tx).product.findFirst({
      where: { sku, deletedAt: null },
    });
  }

  async findPaginated(query: ProductQueryInput, tx?: DbClient): Promise<PaginatedResult<Product>> {
    const db = this.client(tx);
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.minPriceCents !== undefined || query.maxPriceCents !== undefined
        ? {
            priceCents: {
              ...(query.minPriceCents !== undefined ? { gte: query.minPriceCents } : {}),
              ...(query.maxPriceCents !== undefined ? { lte: query.maxPriceCents } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy = resolveSortOrder(
      query.sortBy,
      ALLOWED_SORT_FIELDS,
      'createdAt',
      query.sortOrder,
    );

    // Cursor-based pagination for deep-scroll / million-row scalability
    if (query.cursor) {
      const items = await db.product.findMany({
        where,
        orderBy: [orderBy, { id: 'asc' }],
        take: query.limit + 1,
        skip: 1,
        cursor: { id: query.cursor },
      });
      const { trimmedItems, meta } = buildCursorPaginationMeta(items, query.limit);
      return { items: trimmedItems, meta };
    }

    // Offset-based pagination
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      db.product.findMany({
        where,
        orderBy: [orderBy, { id: 'asc' }],
        skip,
        take: query.limit,
      }),
      db.product.count({ where }),
    ]);

    return {
      items,
      meta: buildOffsetPaginationMeta(query.page, query.limit, total),
    };
  }

  async updateWithOptimisticLock(
    id: string,
    data: UpdateProductInput,
    tx?: DbClient,
  ): Promise<Product> {
    const db = this.client(tx);
    const { version, ...fields } = data;

    const result = await db.product.updateMany({
      where: {
        id,
        version,
        deletedAt: null,
      },
      data: {
        ...fields,
        version: { increment: 1 },
      },
    });

    if (result.count === 0) {
      const existing = await this.findActiveById(id, tx);
      if (!existing) {
        throw new NotFoundError('Product not found');
      }
      throw new ConflictError(
        'Product was modified by another request. Refresh and retry with the latest version.',
        { expectedVersion: version, currentVersion: existing.version },
      );
    }

    const updated = await this.findActiveById(id, tx);
    if (!updated) {
      throw new NotFoundError('Product not found after update');
    }
    return updated;
  }

  async softDeleteById(id: string, tx?: DbClient): Promise<void> {
    const db = this.client(tx);
    const result = await db.product.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    if (result.count === 0) {
      throw new NotFoundError('Product not found');
    }
  }
}
