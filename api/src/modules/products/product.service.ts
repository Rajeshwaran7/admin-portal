import { BaseService } from '@/core/abstractions/base.service';
import { requestContext } from '@/core/context/request-context';
import { LogExecution } from '@/core/decorators/log-execution.decorator';
import { BadRequestError, ConflictError, NotFoundError } from '@/core/errors/http-errors';
import type { PaginatedResult } from '@/core/http/pagination';
import { withRetry } from '@/core/resilience/retry';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import type { IJobQueue } from '@/infrastructure/queue/queue.interface';
import { AuditLogEntity } from '@/modules/audit/entities/audit-log.entity';
import { normalizeSku } from '@/utils';
import type {
  CategorySummaryDto,
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  ProductResponseDto,
  ProductSummaryDto,
  ProductVariantResponseDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import { ProductStatus } from './entities/product.entity';
import { productMapper } from './mappers/product.mapper';
import type { IProductRepository, IProductService } from './product.interface';

const PRODUCT_CACHE_PREFIX = 'product:';
const PRODUCT_CACHE_TTL_SECONDS = 60;

export const PRODUCT_SYNC_JOB = 'product.audit-sync';

export interface ProductSyncJobData {
  productId: number;
  sku: string;
  action: 'CREATED' | 'UPDATED' | 'DELETED' | 'VARIANT_UPDATED';
  actorId: number;
}

export class ProductService extends BaseService implements IProductService {
  constructor(
    private readonly productRepository: IProductRepository,
    private readonly unitOfWork: IUnitOfWork,
    private readonly cache: ICacheService,
    private readonly jobQueue: IJobQueue,
  ) {
    super('ProductService');
  }

  private cacheKey(id: number): string {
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

  async listCategories(): Promise<CategorySummaryDto[]> {
    const categories = await this.productRepository.listCategories();
    return categories.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
  }

  @LogExecution('ProductService.create')
  async create(input: CreateProductDto, actorId: number): Promise<ProductResponseDto> {
    const normalizedSku = normalizeSku(input.sku);
    const existingSku = await this.productRepository.findBySku(normalizedSku);
    if (existingSku) {
      throw new ConflictError(`Product with SKU '${normalizedSku}' already exists`);
    }

    const categoryExists = await this.productRepository.categoryExists(input.categoryId);
    if (!categoryExists) {
      throw new BadRequestError(`Category '${input.categoryId}' does not exist`);
    }

    if (input.status === ProductStatus.ACTIVE && (!input.variants || input.variants.length === 0)) {
      throw new BadRequestError(
        'A product must have at least one variant before it can be activated',
      );
    }

    const normalizedVariants = input.variants?.map((v) => ({
      ...v,
      sku: normalizeSku(v.sku),
    }));

    const productEntity = await this.unitOfWork.execute(async (manager) => {
      const created = await this.productRepository.createWithVariants(
        {
          ...input,
          sku: normalizedSku,
          variants: normalizedVariants,
        },
        actorId,
        manager,
      );

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_CREATED',
          entityType: 'Product',
          entityId: String(created.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: {
            sku: created.sku,
            categoryId: created.category.id,
            variantCount: created.variants.length,
          },
        }),
      );

      return created;
    });

    const dto = productMapper.toResponseDto(productEntity);
    await this.cache.set(this.cacheKey(dto.id), dto, PRODUCT_CACHE_TTL_SECONDS);
    await this.enqueueSyncJob({
      productId: dto.id,
      sku: dto.sku,
      action: 'CREATED',
      actorId,
    });

    return dto;
  }

  @LogExecution('ProductService.list')
  async list(query: ProductQueryDto): Promise<PaginatedResult<ProductSummaryDto>> {
    const result = await this.productRepository.findPaginated(query);
    return {
      items: result.items.map((entity) => productMapper.toSummaryDto(entity)),
      meta: result.meta,
    };
  }

  @LogExecution('ProductService.getById')
  async getById(id: number): Promise<ProductResponseDto> {
    const cached = await this.cache.get<ProductResponseDto>(this.cacheKey(id));
    if (cached) {
      return cached;
    }

    const productEntity = await this.productRepository.findActiveById(id);
    if (!productEntity) {
      throw new NotFoundError('Product not found');
    }

    const dto = productMapper.toResponseDto(productEntity);
    await this.cache.set(this.cacheKey(id), dto, PRODUCT_CACHE_TTL_SECONDS);
    return dto;
  }

  @LogExecution('ProductService.update')
  async update(id: number, input: UpdateProductDto, actorId: number): Promise<ProductResponseDto> {
    if (input.categoryId) {
      const categoryExists = await this.productRepository.categoryExists(input.categoryId);
      if (!categoryExists) {
        throw new BadRequestError(`Category '${input.categoryId}' does not exist`);
      }
    }

    if (input.status === ProductStatus.ACTIVE) {
      const current = await this.productRepository.findActiveById(id);
      if (!current) {
        throw new NotFoundError('Product not found');
      }
      current.ensureCanActivate();
    }

    const updatedEntity = await this.unitOfWork.execute(async (manager) => {
      const product = await this.productRepository.updateWithOptimisticLock(id, input, manager);

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_UPDATED',
          entityType: 'Product',
          entityId: String(product.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { version: product.version },
        }),
      );

      return product;
    });

    const dto = productMapper.toResponseDto(updatedEntity);
    await this.cache.set(this.cacheKey(id), dto, PRODUCT_CACHE_TTL_SECONDS);
    await this.enqueueSyncJob({
      productId: dto.id,
      sku: dto.sku,
      action: 'UPDATED',
      actorId,
    });

    return dto;
  }

  @LogExecution('ProductService.delete')
  async delete(id: number, actorId: number): Promise<void> {
    await this.unitOfWork.execute(async (manager) => {
      await this.productRepository.softDeleteById(id, manager);

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_DELETED',
          entityType: 'Product',
          entityId: String(id),
          requestId: requestContext.getRequestId() ?? null,
        }),
      );
    });

    await this.cache.del(this.cacheKey(id));
    await this.enqueueSyncJob({
      productId: id,
      sku: 'N/A',
      action: 'DELETED',
      actorId,
    });
  }

  @LogExecution('ProductService.addVariant')
  async addVariant(
    productId: number,
    input: CreateProductVariantDto,
    actorId: number,
  ): Promise<ProductVariantResponseDto> {
    const product = await this.productRepository.findActiveById(productId);
    if (!product) {
      throw new NotFoundError('Product not found');
    }

    const normalizedSku = normalizeSku(input.sku);
    const existingVariant = await this.productRepository.findVariantBySku(normalizedSku);
    if (existingVariant) {
      throw new ConflictError(`Variant with SKU '${normalizedSku}' already exists`);
    }

    const variantEntity = await this.unitOfWork.execute(async (manager) => {
      const created = await this.productRepository.addVariant(
        productId,
        { ...input, sku: normalizedSku },
        manager,
      );

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_VARIANT_ADDED',
          entityType: 'ProductVariant',
          entityId: String(created.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { productId, sku: created.sku },
        }),
      );

      return created;
    });

    await this.cache.del(this.cacheKey(productId));
    await this.enqueueSyncJob({
      productId,
      sku: variantEntity.sku,
      action: 'VARIANT_UPDATED',
      actorId,
    });

    return productMapper.variantToResponseDto(variantEntity);
  }

  @LogExecution('ProductService.updateVariant')
  async updateVariant(
    productId: number,
    variantId: number,
    input: UpdateProductVariantDto,
    actorId: number,
  ): Promise<ProductVariantResponseDto> {
    const variantEntity = await this.unitOfWork.execute(async (manager) => {
      const updated = await this.productRepository.updateVariantWithOptimisticLock(
        productId,
        variantId,
        input,
        manager,
      );

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_VARIANT_UPDATED',
          entityType: 'ProductVariant',
          entityId: String(updated.id),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { productId, version: updated.version },
        }),
      );

      return updated;
    });

    await this.cache.del(this.cacheKey(productId));
    await this.enqueueSyncJob({
      productId,
      sku: variantEntity.sku,
      action: 'VARIANT_UPDATED',
      actorId,
    });

    return productMapper.variantToResponseDto(variantEntity);
  }

  @LogExecution('ProductService.deleteVariant')
  async deleteVariant(productId: number, variantId: number, actorId: number): Promise<void> {
    await this.unitOfWork.execute(async (manager) => {
      await this.productRepository.softDeleteVariant(productId, variantId, manager);

      const auditRepo = manager.getRepository(AuditLogEntity);
      await auditRepo.save(
        auditRepo.create({
          actorId,
          action: 'PRODUCT_VARIANT_DELETED',
          entityType: 'ProductVariant',
          entityId: String(variantId),
          requestId: requestContext.getRequestId() ?? null,
          metadata: { productId },
        }),
      );
    });

    await this.cache.del(this.cacheKey(productId));
  }
}
