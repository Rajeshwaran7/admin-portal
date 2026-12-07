import { ProductStatus, type Product } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import type { IUnitOfWork } from '@/infrastructure/database/unit-of-work';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type { IProductRepository } from '@/modules/products/product.repository';
import { ProductService } from '@/modules/products/product.service';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    sku: 'ENT-TEST-001',
    name: 'Test Product',
    description: 'Enterprise widget',
    priceCents: 19900,
    currency: 'USD',
    stockQuantity: 10,
    category: 'Software',
    status: ProductStatus.ACTIVE,
    version: 1,
    createdById: '11111111-1111-4111-8111-111111111111',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

function createProductMocks() {
  const auditCreate = vi.fn().mockResolvedValue({});
  const unitOfWork: IUnitOfWork = {
    execute: vi.fn(async (work) => work({ auditLog: { create: auditCreate } })),
  };
  const repository: IProductRepository = {
    findById: vi.fn(),
    findOne: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    updateById: vi.fn(),
    deleteById: vi.fn(),
    findActiveById: vi.fn(),
    findBySku: vi.fn(),
    findPaginated: vi.fn(),
    updateWithOptimisticLock: vi.fn(),
    softDeleteById: vi.fn(),
  };

  return {
    repository,
    unitOfWork,
    cache: new InMemoryCacheService(),
    queue: new InMemoryJobQueue(),
    auditCreate,
  };
}

describe('ProductService', () => {
  it('creates product, writes audit log, caches entity, and enqueues sync job', async () => {
    const mocks = createProductMocks();
    const product = makeProduct();
    const enqueueSpy = vi.spyOn(mocks.queue, 'enqueue');
    vi.mocked(mocks.repository.findBySku).mockResolvedValue(null);
    vi.mocked(mocks.repository.create).mockResolvedValue(product);

    const service = new ProductService(
      mocks.repository,
      mocks.unitOfWork,
      mocks.cache,
      mocks.queue,
    );
    const created = await service.create(
      {
        sku: 'ENT-TEST-001',
        name: 'Test Product',
        priceCents: 19900,
        currency: 'USD',
        stockQuantity: 10,
        category: 'Software',
        status: ProductStatus.ACTIVE,
      },
      '11111111-1111-4111-8111-111111111111',
    );

    expect(created.sku).toBe('ENT-TEST-001');
    expect(mocks.auditCreate).toHaveBeenCalledTimes(1);
    expect(enqueueSpy).toHaveBeenCalledTimes(1);

    // Subsequent getById should hit cache without calling repository
    const fetched = await service.getById(product.id);
    expect(fetched.id).toBe(product.id);
    expect(mocks.repository.findActiveById).not.toHaveBeenCalled();
  });

  it('rejects duplicate SKU creation with ConflictError', async () => {
    const mocks = createProductMocks();
    vi.mocked(mocks.repository.findBySku).mockResolvedValue(makeProduct());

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
          priceCents: 100,
          currency: 'USD',
          stockQuantity: 1,
          category: 'Software',
          status: ProductStatus.DRAFT,
        },
        '11111111-1111-4111-8111-111111111111',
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
