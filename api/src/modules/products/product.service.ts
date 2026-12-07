import type { Product } from '@prisma/client';
import { BaseService } from '@/core/abstractions/base.service';
import { requestContext } from '@/core/context/request-context';
import { LogExecution } from '@/core/decorators/log-execution.decorator';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import type { PaginatedResult } from '@/core/http/pagination';
import { withRetry } from '@/core/resilience/retry';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import type { IJobQueue } from '@/infrastructure/queue/queue.interface';
import type { IProductRepository } from './product.repository';
import type { CreateProductInput, ProductQueryInput, UpdateProductInput } from './product.types';

const PRODUCT_CACHE_PREFIX = 'product:';
const PRODUCT_CACHE_TTL_SECONDS = 60;

export const PRODUCT_SYNC_JOB = 'product.audit-sync';

export interface ProductSyncJobData {
  productId: string;
  sku: string;
  action: 'CREATED' | 'UPDATED' | 'DELETED';
  actorId: string;
}

export class ProductService extends BaseService {
  constructor(
    private readonly productRepository: IProductRepository,
    private readonly unitOfWork: IUnitOfWork,
    private readonly cache: ICacheService,
    private readonly jobQueue: IJobQueue,
  ) {
    super('ProductService');
  }

  private cacheKey(id: string): string {
    return `${PRODUCT_CACHE_PREFIX}${id}`;
  }

  private async enqueueSyncJob(data: ProductSyncJobData): Promise<void> {
    await withRetry(
      () =>
        this.jobQueue.enqueue<ProductSyncJobData>({
          name: PRODUCT_SYNC_JOB,
          data,
        }),
      {
        maxAttempts: 3,
        baseDelayMs: 50,
        maxDelayMs: 500,
        operationName: 'enqueueProductSyncJob',
      },
    );
  }

  @LogExecution('ProductService.create')
  async create(input: CreateProductInput, actorId: string): Promise<Product> {
    const existingSku = await this.productRepository.findBySku(input.sku);
    if (existingSku) {
      throw new ConflictError(`Product with SKU '${input.sku}' already exists`);
    }

    const product = await this.unitOfWork.execute(async (tx) => {
      const created = await this.productRepository.create(
        {
          sku: input.sku,
          name: input.name,
          description: input.description ?? null,
          priceCents: input.priceCents,
          currency: input.currency,
          stockQuantity: input.stockQuantity,
          category: input.category,
          status: input.status,
          createdBy: { connect: { id: actorId } },
        },
        tx,
      );

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PRODUCT_CREATED',
          entityType: 'Product',
          entityId: created.id,
          requestId: requestContext.getRequestId(),
          metadata: { sku: created.sku, priceCents: created.priceCents },
        },
      });

      return created;
    });

    await this.cache.set(this.cacheKey(product.id), product, PRODUCT_CACHE_TTL_SECONDS);
    await this.enqueueSyncJob({
      productId: product.id,
      sku: product.sku,
      action: 'CREATED',
      actorId,
    });

    return product;
  }

  @LogExecution('ProductService.list')
  async list(query: ProductQueryInput): Promise<PaginatedResult<Product>> {
    return this.productRepository.findPaginated(query);
  }

  @LogExecution('ProductService.getById')
  async getById(id: string): Promise<Product> {
    const cached = await this.cache.get<Product>(this.cacheKey(id));
    if (cached) {
      return cached;
    }

    const product = await this.productRepository.findActiveById(id);
    if (!product) {
      throw new NotFoundError('Product not found');
    }

    await this.cache.set(this.cacheKey(id), product, PRODUCT_CACHE_TTL_SECONDS);
    return product;
  }

  @LogExecution('ProductService.update')
  async update(id: string, input: UpdateProductInput, actorId: string): Promise<Product> {
    const updated = await this.unitOfWork.execute(async (tx) => {
      const product = await this.productRepository.updateWithOptimisticLock(id, input, tx);

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PRODUCT_UPDATED',
          entityType: 'Product',
          entityId: product.id,
          requestId: requestContext.getRequestId(),
          metadata: { version: product.version },
        },
      });

      return product;
    });

    await this.cache.set(this.cacheKey(id), updated, PRODUCT_CACHE_TTL_SECONDS);
    await this.enqueueSyncJob({
      productId: updated.id,
      sku: updated.sku,
      action: 'UPDATED',
      actorId,
    });

    return updated;
  }

  @LogExecution('ProductService.delete')
  async delete(id: string, actorId: string): Promise<void> {
    await this.unitOfWork.execute(async (tx) => {
      await this.productRepository.softDeleteById(id, tx);

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PRODUCT_DELETED',
          entityType: 'Product',
          entityId: id,
          requestId: requestContext.getRequestId(),
        },
      });
    });

    await this.cache.del(this.cacheKey(id));
    await this.enqueueSyncJob({
      productId: id,
      sku: 'N/A',
      action: 'DELETED',
      actorId,
    });
  }
}
