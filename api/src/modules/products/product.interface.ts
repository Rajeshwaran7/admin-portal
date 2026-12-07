import type { DbClient } from '@/core/abstractions/base.repository';
import type { PaginatedResult } from '@/core/http/pagination';
import type {
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  ProductResponseDto,
  ProductSummaryDto,
  ProductVariantResponseDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import type { ProductVariantEntity } from './entities/product-variant.entity';
import type { ProductEntity } from './entities/product.entity';

export interface IProductRepository {
  categoryExists(categoryId: string, tx?: DbClient): Promise<boolean>;
  findActiveById(id: string, tx?: DbClient): Promise<ProductEntity | null>;
  findBySku(sku: string, tx?: DbClient): Promise<ProductEntity | null>;
  findVariantBySku(sku: string, tx?: DbClient): Promise<ProductVariantEntity | null>;
  findPaginated(query: ProductQueryDto, tx?: DbClient): Promise<PaginatedResult<ProductEntity>>;
  createWithVariants(
    input: CreateProductDto,
    actorId: string,
    tx?: DbClient,
  ): Promise<ProductEntity>;
  updateWithOptimisticLock(
    id: string,
    data: UpdateProductDto,
    tx?: DbClient,
  ): Promise<ProductEntity>;
  softDeleteById(id: string, tx?: DbClient): Promise<void>;
  addVariant(
    productId: string,
    input: CreateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity>;
  updateVariantWithOptimisticLock(
    productId: string,
    variantId: string,
    input: UpdateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity>;
  softDeleteVariant(productId: string, variantId: string, tx?: DbClient): Promise<void>;
}

export interface IProductService {
  create(input: CreateProductDto, actorId: string): Promise<ProductResponseDto>;
  list(query: ProductQueryDto): Promise<PaginatedResult<ProductSummaryDto>>;
  getById(id: string): Promise<ProductResponseDto>;
  update(id: string, input: UpdateProductDto, actorId: string): Promise<ProductResponseDto>;
  delete(id: string, actorId: string): Promise<void>;
  addVariant(
    productId: string,
    input: CreateProductVariantDto,
    actorId: string,
  ): Promise<ProductVariantResponseDto>;
  updateVariant(
    productId: string,
    variantId: string,
    input: UpdateProductVariantDto,
    actorId: string,
  ): Promise<ProductVariantResponseDto>;
  deleteVariant(productId: string, variantId: string, actorId: string): Promise<void>;
}
