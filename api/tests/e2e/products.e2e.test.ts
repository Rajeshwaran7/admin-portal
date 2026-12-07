import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { createContainer } from '@/container';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import { buildOffsetPaginationMeta, type PaginatedResult } from '@/core/http/pagination';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type { IAuthRepository } from '@/modules/auth/auth.interface';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import type {
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from '@/modules/products/dto/product.dto';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductVariantEntity } from '@/modules/products/entities/product-variant.entity';
import { ProductEntity } from '@/modules/products/entities/product.entity';
import type { IProductRepository } from '@/modules/products/product.interface';

const CATEGORY_ID = 1;

class InMemoryProductRepo implements IProductRepository {
  private items = new Map<number, ProductEntity>();
  private nextProductId = 1;
  private nextVariantId = 1;

  async listCategories(): Promise<CategoryEntity[]> {
    const c = new CategoryEntity();
    c.id = CATEGORY_ID;
    c.slug = 'networking';
    c.name = 'Networking';
    return [c];
  }

  async categoryExists(categoryId: number): Promise<boolean> {
    return categoryId === CATEGORY_ID;
  }

  async findActiveById(id: number): Promise<ProductEntity | null> {
    const item = this.items.get(id);
    if (!item || item.deletedAt) return null;
    return item;
  }

  async findBySku(sku: string): Promise<ProductEntity | null> {
    for (const item of this.items.values()) {
      if (item.sku === sku && !item.deletedAt) return item;
    }
    return null;
  }

  async findVariantBySku(sku: string): Promise<ProductVariantEntity | null> {
    for (const item of this.items.values()) {
      if (item.deletedAt) continue;
      const found = item.variants.find((v) => v.sku === sku && !v.deletedAt);
      if (found) return found;
    }
    return null;
  }

  async findPaginated(query: ProductQueryDto): Promise<PaginatedResult<ProductEntity>> {
    const active = Array.from(this.items.values()).filter((p) => !p.deletedAt);
    return {
      items: active.slice((query.page - 1) * query.limit, query.page * query.limit),
      meta: buildOffsetPaginationMeta(query.page, query.limit, active.length),
    };
  }

  async createWithVariants(input: CreateProductDto, actorId: number): Promise<ProductEntity> {
    const productId = this.nextProductId++;
    const now = new Date();

    const category = new CategoryEntity();
    category.id = input.categoryId;
    category.slug = 'networking';
    category.name = 'Networking';

    const author = new UserEntity();
    author.id = actorId;
    author.email = 'admin@enterprise.local';
    author.firstName = 'Admin';
    author.lastName = 'User';

    const variants = (input.variants ?? []).map((v, idx) => {
      const variant = new ProductVariantEntity();
      variant.id = this.nextVariantId++;
      variant.productId = productId;
      variant.sku = v.sku;
      variant.name = v.name;
      variant.attributes = v.attributes ?? {};
      variant.priceCents = v.priceCents;
      variant.stockQuantity = v.stockQuantity;
      variant.isDefault = v.isDefault ?? idx === 0;
      variant.version = 1;
      variant.createdAt = now;
      variant.updatedAt = now;
      variant.deletedAt = null;
      return variant;
    });

    const entity = new ProductEntity();
    entity.id = productId;
    entity.sku = input.sku;
    entity.name = input.name;
    entity.description = input.description ?? null;
    entity.basePriceCents = input.basePriceCents;
    entity.currency = input.currency;
    entity.status = input.status;
    entity.version = 1;
    entity.categoryId = input.categoryId;
    entity.createdById = actorId;
    entity.category = category;
    entity.createdBy = author;
    entity.variants = variants;
    entity.createdAt = now;
    entity.updatedAt = now;
    entity.deletedAt = null;

    this.items.set(entity.id, entity);
    return entity;
  }

  async updateWithOptimisticLock(id: number, data: UpdateProductDto): Promise<ProductEntity> {
    const existing = await this.findActiveById(id);
    if (!existing) throw new NotFoundError('Product not found');
    if (existing.version !== data.version) throw new ConflictError('Version conflict');

    existing.name = data.name ?? existing.name;
    if (data.description !== undefined) existing.description = data.description;
    existing.basePriceCents = data.basePriceCents ?? existing.basePriceCents;
    existing.currency = data.currency ?? existing.currency;
    existing.status = data.status ?? existing.status;
    existing.version += 1;
    existing.updatedAt = new Date();
    return existing;
  }

  async softDeleteById(id: number): Promise<void> {
    const existing = await this.findActiveById(id);
    if (!existing) throw new NotFoundError('Product not found');
    existing.deletedAt = new Date();
  }

  async addVariant(
    productId: number,
    input: CreateProductVariantDto,
  ): Promise<ProductVariantEntity> {
    const existing = await this.findActiveById(productId);
    if (!existing) throw new NotFoundError('Product not found');
    const now = new Date();

    const variant = new ProductVariantEntity();
    variant.id = this.nextVariantId++;
    variant.productId = productId;
    variant.sku = input.sku;
    variant.name = input.name;
    variant.attributes = input.attributes ?? {};
    variant.priceCents = input.priceCents;
    variant.stockQuantity = input.stockQuantity;
    variant.isDefault = input.isDefault ?? false;
    variant.version = 1;
    variant.createdAt = now;
    variant.updatedAt = now;
    variant.deletedAt = null;

    existing.variants.push(variant);
    return variant;
  }

  async updateVariantWithOptimisticLock(
    productId: number,
    variantId: number,
    input: UpdateProductVariantDto,
  ): Promise<ProductVariantEntity> {
    const existing = await this.findActiveById(productId);
    if (!existing) throw new NotFoundError('Product not found');
    const variant = existing.variants.find((v) => v.id === variantId && !v.deletedAt);
    if (!variant) throw new NotFoundError('Product variant not found');
    if (variant.version !== input.version) throw new ConflictError('Variant version conflict');

    variant.name = input.name ?? variant.name;
    variant.priceCents = input.priceCents ?? variant.priceCents;
    variant.stockQuantity = input.stockQuantity ?? variant.stockQuantity;
    variant.version += 1;
    variant.updatedAt = new Date();
    return variant;
  }

  async softDeleteVariant(productId: number, variantId: number): Promise<void> {
    const existing = await this.findActiveById(productId);
    if (!existing) throw new NotFoundError('Product not found');
    const variant = existing.variants.find((v) => v.id === variantId && !v.deletedAt);
    if (!variant) throw new NotFoundError('Product variant not found');
    variant.deletedAt = new Date();
  }
}

describe('Products, Categories & Variants E2E', () => {
  function setup() {
    const auditRepo = {
      create: (data: unknown) => data,
      save: async () => ({}),
    };
    const container = createContainer({
      cacheService: new InMemoryCacheService(),
      jobQueue: new InMemoryJobQueue(),
      unitOfWork: {
        execute: async (work) => work({ getRepository: () => auditRepo } as never),
      },
      authRepository: {} as IAuthRepository,
      productRepository: new InMemoryProductRepo(),
    });
    const app = createApp(container);
    const adminToken = container.tokenService.issueTokenPair({
      userId: 1,
      email: 'admin@enterprise.local',
      roles: ['ADMIN'],
      permissions: ['products:read', 'products:create', 'products:update', 'products:delete'],
    }).accessToken;

    const viewerToken = container.tokenService.issueTokenPair({
      userId: 2,
      email: 'viewer@enterprise.local',
      roles: ['USER'],
      permissions: ['products:read'],
    }).accessToken;

    return { app, adminToken, viewerToken };
  }

  it('creates product with nested variants, manages variants, enforces optimistic locking, and maps DTOs', async () => {
    const { app, adminToken, viewerToken } = setup();

    const forbiddenRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        sku: 'ENT-001',
        name: 'Forbidden Item',
        basePriceCents: 1000,
        categoryId: CATEGORY_ID,
      });
    expect(forbiddenRes.status).toBe(403);

    const createRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'prod-create-key-001')
      .send({
        sku: 'ent-001',
        name: 'Enterprise Mesh',
        basePriceCents: 25000,
        categoryId: CATEGORY_ID,
        status: 'ACTIVE',
        variants: [
          {
            sku: 'ent-001-std',
            name: 'Standard Mesh',
            attributes: { nodes: 3 },
            priceCents: 25000,
            stockQuantity: 40,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.id).toBe(1);
    expect(createRes.body.data.sku).toBe('ENT-001');
    expect(createRes.body.data.totalStock).toBe(40);
    expect(createRes.body.data.category.slug).toBe('networking');
    expect(createRes.body.data.variants).toHaveLength(1);
    expect(createRes.body.data.deletedAt).toBeUndefined();
    const productId = createRes.body.data.id as number;

    const addVariantRes = await request(app)
      .post(`/api/v1/products/${productId}/variants`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'ent-001-pro',
        name: 'Pro Mesh',
        attributes: { nodes: 12 },
        priceCents: 75000,
        stockQuantity: 15,
      });
    expect(addVariantRes.status).toBe(201);
    const proVariantId = addVariantRes.body.data.id as number;

    const listRes = await request(app)
      .get('/api/v1/products?page=1&limit=10')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data[0].variantCount).toBe(2);
    expect(listRes.body.data[0].totalStock).toBe(55);

    const patchVariantRes = await request(app)
      .patch(`/api/v1/products/${productId}/variants/${proVariantId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priceCents: 80000, version: 1 });
    expect(patchVariantRes.status).toBe(200);
    expect(patchVariantRes.body.data.version).toBe(2);

    const patchRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ basePriceCents: 30000, version: 1 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.version).toBe(2);

    const staleRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ basePriceCents: 35000, version: 1 });
    expect(staleRes.status).toBe(409);

    const delRes = await request(app)
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    const getDeleted = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(getDeleted.status).toBe(404);
  });
});
