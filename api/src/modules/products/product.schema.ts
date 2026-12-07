import { z } from 'zod';
import { basePaginationQuerySchema } from '@/core/http/pagination';
import { ProductStatus } from './entities/product.entity';

const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3)
  .max(64)
  .regex(
    /^[A-Z0-9_-]+$/,
    'SKU must contain only uppercase letters, numbers, hyphens, or underscores',
  );

const variantAttributesSchema = z
  .record(z.union([z.string(), z.number(), z.boolean()]))
  .optional()
  .default({});

const positiveIntId = (label: string): z.ZodNumber =>
  z.coerce.number().int().positive(`Invalid ${label} ID format`);

export const productIdParamsSchema = z.object({
  id: positiveIntId('product'),
});

export const variantParamsSchema = z.object({
  id: positiveIntId('product'),
  variantId: positiveIntId('variant'),
});

export const createProductVariantSchema = z.object({
  sku: skuSchema,
  name: z.string().trim().min(2).max(150),
  attributes: variantAttributesSchema,
  priceCents: z.number().int().min(0),
  stockQuantity: z.number().int().min(0).default(0),
  isDefault: z.boolean().optional().default(false),
});

export const updateProductVariantSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  attributes: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  priceCents: z.number().int().min(0).optional(),
  stockQuantity: z.number().int().min(0).optional(),
  isDefault: z.boolean().optional(),
  version: z.number().int().min(1, 'Current variant version is required for optimistic locking'),
});

export const createProductSchema = z.object({
  sku: skuSchema,
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  basePriceCents: z.number().int().min(0),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, 'Currency must be a 3-letter ISO code')
    .default('USD'),
  categoryId: positiveIntId('category'),
  status: z.nativeEnum(ProductStatus).default(ProductStatus.DRAFT),
  variants: z.array(createProductVariantSchema).max(50).optional(),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  basePriceCents: z.number().int().min(0).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  categoryId: positiveIntId('category').optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  version: z.number().int().min(1, 'Current entity version is required for optimistic locking'),
});

export const listProductsQuerySchema = basePaginationQuerySchema.extend({
  categoryId: positiveIntId('category').optional(),
  categorySlug: z.string().trim().max(100).optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  minPriceCents: z.coerce.number().int().min(0).optional(),
  maxPriceCents: z.coerce.number().int().min(0).optional(),
  sortBy: z.enum(['createdAt', 'name', 'basePriceCents']).optional(),
});
