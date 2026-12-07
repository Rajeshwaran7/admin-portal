import { ProductStatus } from '@prisma/client';
import { z } from 'zod';
import { basePaginationQuerySchema } from '@/core/http/pagination';

export const productIdParamsSchema = z.object({
  id: z.string().uuid('Invalid product ID format'),
});

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(3)
    .max(64)
    .regex(
      /^[A-Z0-9_-]+$/,
      'SKU must contain only uppercase letters, numbers, hyphens, or underscores',
    ),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  priceCents: z.number().int().min(0),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .length(3, 'Currency must be a 3-letter ISO code')
    .default('USD'),
  stockQuantity: z.number().int().min(0).default(0),
  category: z.string().trim().min(2).max(100),
  status: z.nativeEnum(ProductStatus).default(ProductStatus.DRAFT),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  stockQuantity: z.number().int().min(0).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  version: z.number().int().min(1, 'Current entity version is required for optimistic locking'),
});

export const listProductsQuerySchema = basePaginationQuerySchema.extend({
  category: z.string().trim().max(100).optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  minPriceCents: z.coerce.number().int().min(0).optional(),
  maxPriceCents: z.coerce.number().int().min(0).optional(),
  sortBy: z.enum(['createdAt', 'name', 'priceCents', 'stockQuantity']).optional(),
});
