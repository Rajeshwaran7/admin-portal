import type { DbClient } from '@/core/abstractions/base.repository';
import type { PaginatedResult } from '@/core/http/pagination';
import type {
  CategorySummaryDto,
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  ProductResponseDto,
  ProductSummaryDto,
  ProductVariantResponseDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import type { CategoryEntity } from './entities/category.entity';
import type { ProductVariantEntity } from './entities/product-variant.entity';
import type { ProductEntity } from './entities/product.entity';

export interface IProductRepository {
  listCategories(tx?: DbClient): Promise<CategoryEntity[]>;
  categoryExists(categoryId: number, tx?: DbClient): Promise<boolean>;
  findActiveById(id: number, tx?: DbClient): Promise<ProductEntity | null>;
  findBySku(sku: string, tx?: DbClient): Promise<ProductEntity | null>;
  findVariantBySku(sku: string, tx?: DbClient): Promise<ProductVariantEntity | null>;
  findPaginated(query: ProductQueryDto, tx?: DbClient): Promise<PaginatedResult<ProductEntity>>;
  createWithVariants(
    input: CreateProductDto,
    actorId: number,
    tx?: DbClient,
  ): Promise<ProductEntity>;
  updateWithOptimisticLock(
    id: number,
    data: UpdateProductDto,
    tx?: DbClient,
  ): Promise<ProductEntity>;
  softDeleteById(id: number, tx?: DbClient): Promise<void>;
  addVariant(
    productId: number,
    input: CreateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity>;
  updateVariantWithOptimisticLock(
    productId: number,
    variantId: number,
    input: UpdateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity>;
  softDeleteVariant(productId: number, variantId: number, tx?: DbClient): Promise<void>;
}

export interface IProductService {
  listCategories(): Promise<CategorySummaryDto[]>;
  create(input: CreateProductDto, actorId: number): Promise<ProductResponseDto>;
  list(query: ProductQueryDto): Promise<PaginatedResult<ProductSummaryDto>>;
  getById(id: number): Promise<ProductResponseDto>;
  update(id: number, input: UpdateProductDto, actorId: number): Promise<ProductResponseDto>;
  delete(id: number, actorId: number): Promise<void>;
  addVariant(
    productId: number,
    input: CreateProductVariantDto,
    actorId: number,
  ): Promise<ProductVariantResponseDto>;
  updateVariant(
    productId: number,
    variantId: number,
    input: UpdateProductVariantDto,
    actorId: number,
  ): Promise<ProductVariantResponseDto>;
  deleteVariant(productId: number, variantId: number, actorId: number): Promise<void>;
}
