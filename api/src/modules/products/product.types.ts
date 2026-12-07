import type { ProductStatus } from '@prisma/client';

export interface CreateProductInput {
  sku: string;
  name: string;
  description?: string | null;
  priceCents: number;
  currency: string;
  stockQuantity: number;
  category: string;
  status: ProductStatus;
}

export interface UpdateProductInput {
  name?: string;
  description?: string | null;
  priceCents?: number;
  currency?: string;
  stockQuantity?: number;
  category?: string;
  status?: ProductStatus;
  version: number;
}

export interface ProductQueryInput {
  page: number;
  limit: number;
  cursor?: string;
  search?: string;
  category?: string;
  status?: ProductStatus;
  minPriceCents?: number;
  maxPriceCents?: number;
  sortBy?: 'createdAt' | 'name' | 'priceCents' | 'stockQuantity';
  sortOrder: 'asc' | 'desc';
}
