import { describe, expect, it, vi } from 'vitest';
import { BadRequestError, ConflictError, NotFoundError } from '@/core/errors/http-errors';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductVariantEntity } from '@/modules/products/entities/product-variant.entity';
import { ProductEntity, ProductStatus } from '@/modules/products/entities/product.entity';
import type { IProductRepository } from '@/modules/products/product.interface';
import { ProductService } from '@/modules/products/product.service';

const CATEGORY_ID = '55555555-5555-4555-8555-555555555555';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const USER_ID = '11111111-1111-4111-8111-111111111111';

function makeProductEntity(withVariant = true): ProductEntity {
  const category = new CategoryEntity();
  category.id = CATEGORY_ID;
  category.slug = 'software';
  category.name = 'Software';

  const author = new UserEntity();
  author.id = USER_ID;
  author.email = 'admin@enterprise.local';
  author.firstName = 'Admin';
  author.lastName = 'User';

  const variant = new ProductVariantEntity();
  variant.id = '66666666-6666-4666-8666-666666666666';
  variant.productId = PRODUCT_ID;
  variant.sku = 'ENT-TEST-001-STD';
  variant.name = 'Standard';
  variant.attributes = { tier: 'standard' };
  variant.priceCents = 19900;
  variant.stockQuantity = 10;
  variant.isDefault = true;
  variant.version = 1;
  variant.createdAt = new Date();
  variant.updatedAt = new Date();
  variant.deletedAt = null;

  const product = new ProductEntity();
  product.id = PRODUCT_ID;
  product.sku = 'ENT-TEST-001';
  product.name = 'Test Product';
  product.description = 'Enterprise widget';
  product.basePriceCents = 19900;
  product.currency = 'USD';
  product.status = withVariant ? ProductStatus.ACTIVE : ProductStatus.DRAFT;
  product.version = 1;
  product.categoryId = CATEGORY_ID;
  product.createdById = USER_ID;
  product.category = category;
  product.createdBy = author;
  product.variants = withVariant ? [variant] : [];
  product.createdAt = new Date();
  product.updatedAt = new Date();
  product.deletedAt = null;
  return product;
}

function createProductMocks() {
  const auditRepo = {
    create: vi.fn((data: unknown) => data),
    save: vi.fn().mockResolvedValue({}),
  };
  const unitOfWork: IUnitOfWork = {
    execute: vi.fn(async (work) => work({ getRepository: () => auditRepo })),
  };
  const repository: IProductRepository = {
    categoryExists: vi.fn().mockResolvedValue(true),
    findActiveById: vi.fn(),
    findBySku: vi.fn(),
    findVariantBySku: vi.fn(),
    findPaginated: vi.fn(),
    createWithVariants: vi.fn(),
    updateWithOptimisticLock: vi.fn(),
    softDeleteById: vi.fn(),
    addVariant: vi.fn(),
    updateVariantWithOptimisticLock: vi.fn(),
    softDeleteVariant: vi.fn(),
  };

  return {
    repository,
    unitOfWork,
    cache: new InMemoryCacheService(),
    queue: new InMemoryJobQueue(),
    auditRepo,
  };
}

describe('ProductService', () => {
  it('creates product with variants, returns mapped DTO, caches it, and enqueues sync job', async () => {
    const mocks = createProductMocks();
    const entity = makeProductEntity(true);
    const enqueueSpy = vi.spyOn(mocks.queue, 'enqueue');
    vi.mocked(mocks.repository.findBySku).mockResolvedValue(null);
    vi.mocked(mocks.repository.createWithVariants).mockResolvedValue(entity);

    const service = new ProductService(
      mocks.repository,
      mocks.unitOfWork,
      mocks.cache,
      mocks.queue,
    );
    const created = await service.create(
      {
        sku: 'ent-test-001',
        name: 'Test Product',
        basePriceCents: 19900,
        currency: 'USD',
        categoryId: CATEGORY_ID,
        status: ProductStatus.ACTIVE,
        variants: [
          {
            sku: 'ent-test-001-std',
            name: 'Standard',
            priceCents: 19900,
            stockQuantity: 10,
          },
        ],
      },
      USER_ID,
    );

    expect(created.sku).toBe('ENT-TEST-001');
    expect(created.totalStock).toBe(10);
    expect(created.category.slug).toBe('software');
    expect(created.variants).toHaveLength(1);
    expect(mocks.auditRepo.save).toHaveBeenCalledTimes(1);
    expect(enqueueSpy).toHaveBeenCalledTimes(1);

    const fetched = await service.getById(entity.id);
    expect(fetched.id).toBe(entity.id);
    expect(mocks.repository.findActiveById).not.toHaveBeenCalled();
  });

  it('rejects activating a product without any variants', async () => {
    const mocks = createProductMocks();
    vi.mocked(mocks.repository.findActiveById).mockResolvedValue(makeProductEntity(false));

    const service = new ProductService(
      mocks.repository,
      mocks.unitOfWork,
      mocks.cache,
      mocks.queue,
    );

    await expect(
      service.update(PRODUCT_ID, { status: ProductStatus.ACTIVE, version: 1 }, USER_ID),
    ).rejects.toThrow(BadRequestError);
  });

  it('rejects duplicate SKU creation with ConflictError', async () => {
    const mocks = createProductMocks();
    vi.mocked(mocks.repository.findBySku).mockResolvedValue(makeProductEntity(true));

    const service = new ProductService(
      mocks.repository,
      mocks.unitOfWork,
      mocks.cache,
      mocks.queue,
    );

    await expect(
      service.create(
        {
          sku: 'ENT-TEST-001',
          name: 'Duplicate',
          basePriceCents: 100,
          currency: 'USD',
          categoryId: CATEGORY_ID,
          status: ProductStatus.DRAFT,
        },
        USER_ID,
      ),
    ).rejects.toThrow(ConflictError);
  });

  it('throws NotFoundError when product does not exist', async () => {
    const mocks = createProductMocks();
    vi.mocked(mocks.repository.findActiveById).mockResolvedValue(null);

    const service = new ProductService(
      mocks.repository,
      mocks.unitOfWork,
      mocks.cache,
      mocks.queue,
    );

    await expect(service.getById('44444444-4444-4444-8444-444444444444')).rejects.toThrow(
      NotFoundError,
    );
  });
});
