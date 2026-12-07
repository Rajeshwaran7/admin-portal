import { describe, expect, it } from 'vitest';
import { BadRequestError } from '@/core/errors/http-errors';
import { CategoryEntity } from '@/modules/products/entities/category.entity';
import { ProductVariantEntity } from '@/modules/products/entities/product-variant.entity';
import { ProductEntity, ProductStatus } from '@/modules/products/entities/product.entity';
import { normalizeSku, omitUndefined, slugify } from '@/utils';

describe('TypeORM Domain Entities & Shared Utils', () => {
  it('normalizes SKUs, slugs, and omits undefined fields', () => {
    expect(normalizeSku(' ent cloud 001 ')).toBe('ENT-CLOUD-001');
    expect(slugify(' Cloud & Infrastructure ')).toBe('cloud-infrastructure');
    expect(omitUndefined({ a: 1, b: undefined, c: null })).toEqual({ a: 1, c: null });
  });

  it('computes totalStock, defaultVariant, and enforces activation invariant on ProductEntity', () => {
    const category = new CategoryEntity();
    category.id = 'c1';
    category.slug = 'cloud';
    category.name = 'Cloud';

    const v1 = new ProductVariantEntity();
    v1.id = 'v1';
    v1.productId = 'p1';
    v1.sku = 'SKU-1';
    v1.name = 'Standard';
    v1.attributes = { tier: 'std' };
    v1.priceCents = 1000;
    v1.stockQuantity = 15;
    v1.isDefault = false;
    v1.version = 1;
    v1.deletedAt = null;

    const v2 = new ProductVariantEntity();
    v2.id = 'v2';
    v2.productId = 'p1';
    v2.sku = 'SKU-2';
    v2.name = 'Pro';
    v2.attributes = { tier: 'pro' };
    v2.priceCents = 2000;
    v2.stockQuantity = 5;
    v2.isDefault = true;
    v2.version = 1;
    v2.deletedAt = null;

    const productWithVariants = new ProductEntity();
    productWithVariants.id = 'p1';
    productWithVariants.sku = 'SKU';
    productWithVariants.name = 'Suite';
    productWithVariants.description = null;
    productWithVariants.basePriceCents = 1000;
    productWithVariants.currency = 'USD';
    productWithVariants.status = ProductStatus.DRAFT;
    productWithVariants.version = 1;
    productWithVariants.category = category;
    productWithVariants.createdBy = null;
    productWithVariants.variants = [v1, v2];
    productWithVariants.createdAt = new Date();
    productWithVariants.updatedAt = new Date();
    productWithVariants.deletedAt = null;

    expect(productWithVariants.totalStock).toBe(20);
    expect(productWithVariants.defaultVariant?.id).toBe('v2');
    expect(() => productWithVariants.ensureCanActivate()).not.toThrow();

    productWithVariants.variants = [];
    expect(() => productWithVariants.ensureCanActivate()).toThrow(BadRequestError);
  });
});
