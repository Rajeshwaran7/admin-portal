import type { BaseListParams } from '@/shared/types/api.types';

export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export interface CategorySummary {
  id: number;
  slug: string;
  name: string;
}

export interface ProductVariant {
  id: number;
  sku: string;
  name: string;
  attributes: Record<string, string | number | boolean>;
  priceCents: number;
  stockQuantity: number;
  isDefault: boolean;
  inStock: boolean;
  version: number;
}

export interface ProductSummary {
  id: number;
  sku: string;
  name: string;
  basePriceCents: number;
  currency: string;
  status: ProductStatus;
  version: number;
  totalStock: number;
  variantCount: number;
  category: CategorySummary;
  createdAt: string;
}

export interface ProductDetail extends ProductSummary {
  description: string | null;
  variants: ProductVariant[];
}

export interface ProductListParams extends BaseListParams {
  categoryId?: number;
  status?: ProductStatus;
  sortBy?: 'createdAt' | 'name' | 'basePriceCents';
}

export interface CreateProductPayload {
  sku: string;
  name: string;
  description?: string;
  basePriceCents: number;
  currency: string;
  categoryId: number;
  status: ProductStatus;
  variants?: Array<{
    sku: string;
    name: string;
    priceCents: number;
    stockQuantity: number;
    isDefault: boolean;
  }>;
}
