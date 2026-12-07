import crypto from 'node:crypto';
import { ProductStatus, type Product } from '@prisma/client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { createContainer } from '@/container';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import { buildOffsetPaginationMeta, type PaginatedResult } from '@/core/http/pagination';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type { IAuthRepository } from '@/modules/auth/auth.repository';
import type { IProductRepository } from '@/modules/products/product.repository';
import type { ProductQueryInput, UpdateProductInput } from '@/modules/products/product.types';

class InMemoryProductRepo implements IProductRepository {
  private items = new Map<string, Product>();

  async findById(id: string): Promise<Product | null> {
    return this.items.get(id) ?? null;
  }
  async findOne(): Promise<Product | null> {
    return null;
  }
  async count(): Promise<number> {
    return this.items.size;
  }
  async create(data: {
    sku: string;
    name: string;
    description?: string | null;
    priceCents: number;
    currency?: string;
    stockQuantity?: number;
    category: string;
    status?: ProductStatus;
  }): Promise<Product> {
    const product: Product = {
      id: crypto.randomUUID(),
      sku: data.sku,
      name: data.name,
      description: data.description ?? null,
      priceCents: data.priceCents,
      currency: data.currency ?? 'USD',
      stockQuantity: data.stockQuantity ?? 0,
      category: data.category,
      status: data.status ?? ProductStatus.DRAFT,
      version: 1,
      createdById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };
    this.items.set(product.id, product);
    return product;
  }
  async updateById(): Promise<Product> {
    throw new Error('Not used');
  }
  async deleteById(): Promise<void> {}

  async findActiveById(id: string): Promise<Product | null> {
    const item = this.items.get(id);
    return item && !item.deletedAt ? item : null;
  }

  async findBySku(sku: string): Promise<Product | null> {
    for (const item of this.items.values()) {
      if (item.sku === sku && !item.deletedAt) return item;
    }
    return null;
  }

  async findPaginated(query: ProductQueryInput): Promise<PaginatedResult<Product>> {
    const active = Array.from(this.items.values()).filter((p) => !p.deletedAt);
    return {
      items: active.slice((query.page - 1) * query.limit, query.page * query.limit),
      meta: buildOffsetPaginationMeta(query.page, query.limit, active.length),
    };
  }

  async updateWithOptimisticLock(id: string, data: UpdateProductInput): Promise<Product> {
    const existing = await this.findActiveById(id);
    if (!existing) throw new NotFoundError('Product not found');
    if (existing.version !== data.version) {
      throw new ConflictError('Version conflict');
    }
    const { version: _v, ...rest } = data;
    const updated: Product = {
      ...existing,
      ...rest,
      version: existing.version + 1,
      updatedAt: new Date(),
    };
    this.items.set(id, updated);
    return updated;
  }

  async softDeleteById(id: string): Promise<void> {
    const existing = await this.findActiveById(id);
    if (!existing) throw new NotFoundError('Product not found');
    existing.deletedAt = new Date();
  }
}

describe('Products CRUD & Concurrency E2E', () => {
  function setup() {
    const container = createContainer({
      cacheService: new InMemoryCacheService(),
      jobQueue: new InMemoryJobQueue(),
      unitOfWork: {
        execute: async (work) => work({ auditLog: { create: async () => ({}) } } as never),
      },
      authRepository: {} as IAuthRepository,
      productRepository: new InMemoryProductRepo(),
    });
    const app = createApp(container);
    const adminToken = container.tokenService.issueTokenPair({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'admin@enterprise.local',
      roles: ['ADMIN'],
      permissions: ['products:read', 'products:create', 'products:update', 'products:delete'],
    }).accessToken;

    const viewerToken = container.tokenService.issueTokenPair({
      userId: '22222222-2222-4222-8222-222222222222',
      email: 'viewer@enterprise.local',
      roles: ['USER'],
      permissions: ['products:read'],
    }).accessToken;

    return { app, adminToken, viewerToken };
  }

  it('creates, lists, updates with optimistic locking, and soft-deletes products', async () => {
    const { app, adminToken, viewerToken } = setup();

    // Viewer cannot create
    const forbiddenRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        sku: 'ENT-001',
        name: 'Forbidden Item',
        priceCents: 1000,
        category: 'Cloud',
      });
    expect(forbiddenRes.status).toBe(403);

    // Admin creates with Idempotency-Key
    const createRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', 'prod-create-key-001')
      .send({
        sku: 'ent-001',
        name: 'Enterprise Mesh',
        priceCents: 25000,
        category: 'Networking',
        status: 'ACTIVE',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.sku).toBe('ENT-001');
    expect(createRes.body.data.version).toBe(1);
    const productId = createRes.body.data.id as string;

    // List products
    const listRes = await request(app)
      .get('/api/v1/products?page=1&limit=10')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.pagination.total).toBe(1);

    // Update with current version (1 -> 2)
    const patchRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priceCents: 30000, version: 1 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.version).toBe(2);

    // Stale version update returns 409 Conflict
    const staleRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priceCents: 35000, version: 1 });
    expect(staleRes.status).toBe(409);

    // Delete
    const delRes = await request(app)
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    // Deleted item returns 404
    const getDeleted = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(getDeleted.status).toBe(404);
  });
});
