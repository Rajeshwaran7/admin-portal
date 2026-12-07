import type { VariantAttributes } from '../entities/product-variant.entity';
import type { ProductStatus } from '../entities/product.entity';

export interface CreateProductVariantDto {
  sku: string;
  name: string;
  attributes?: VariantAttributes;
  priceCents: number;
  stockQuantity: number;
  isDefault?: boolean;
}

export interface UpdateProductVariantDto {
  name?: string;
  attributes?: VariantAttributes;
  priceCents?: number;
  stockQuantity?: number;
  isDefault?: boolean;
  version: number;
}

export interface CreateProductDto {
  sku: string;
  name: string;
  description?: string | null;
  basePriceCents: number;
  currency: string;
  categoryId: string;
  status: ProductStatus;
  variants?: CreateProductVariantDto[];
}

export interface UpdateProductDto {
  name?: string;
  description?: string | null;
  basePriceCents?: number;
  currency?: string;
  categoryId?: string;
  status?: ProductStatus;
  version: number;
}

export interface ProductQueryDto {
  page: number;
  limit: number;
  cursor?: string;
  search?: string;
  categoryId?: string;
  categorySlug?: string;
  status?: ProductStatus;
  minPriceCents?: number;
  maxPriceCents?: number;
  sortBy?: 'createdAt' | 'name' | 'basePriceCents';
  sortOrder: 'asc' | 'desc';
}

export interface CategorySummaryDto {
  id: string;
  slug: string;
  name: string;
}

export interface AuthorSummaryDto {
  id: string;
  email: string;
  fullName: string;
}

export interface ProductVariantResponseDto {
  id: string;
  sku: string;
  name: string;
  attributes: VariantAttributes;
  priceCents: number;
  stockQuantity: number;
  isDefault: boolean;
  inStock: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductResponseDto {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  basePriceCents: number;
  currency: string;
  status: ProductStatus;
  version: number;
  totalStock: number;
  category: CategorySummaryDto;
  createdBy: AuthorSummaryDto | null;
  variants: ProductVariantResponseDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductSummaryDto {
  id: string;
  sku: string;
  name: string;
  basePriceCents: number;
  currency: string;
  status: ProductStatus;
  version: number;
  totalStock: number;
  variantCount: number;
  category: CategorySummaryDto;
  createdAt: string;
}
