import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'SKU must be at least 3 characters')
    .regex(/^[A-Z0-9_-]+$/, 'SKU must be uppercase alphanumeric with - or _'),
  name: z.string().trim().min(2, 'Product name is required').max(200),
  description: z.string().trim().max(2000).optional(),
  basePriceCents: z.coerce.number().int().min(0, 'Price must be 0 or greater'),
  currency: z.string().trim().toUpperCase().length(3),
  categoryId: z.coerce.number().int().positive('Select a category'),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']),
  defaultVariantSku: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Default variant SKU is required')
    .regex(/^[A-Z0-9_-]+$/, 'Variant SKU must be uppercase alphanumeric with - or _'),
  defaultVariantName: z.string().trim().min(2, 'Default variant name is required'),
  defaultVariantStock: z.coerce.number().int().min(0),
});

export type CreateProductFormValues = z.infer<typeof createProductSchema>;
