import type {
  ProductResponseDto,
  ProductSummaryDto,
  ProductVariantResponseDto,
} from '../dto/product.dto';
import type { ProductVariantEntity } from '../entities/product-variant.entity';
import type { ProductEntity } from '../entities/product.entity';

export class ProductMapper {
  variantToResponseDto(variant: ProductVariantEntity): ProductVariantResponseDto {
    return {
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      attributes: { ...variant.attributes },
      priceCents: variant.priceCents,
      stockQuantity: variant.stockQuantity,
      isDefault: variant.isDefault,
      inStock: variant.isInStock(),
      version: variant.version,
      createdAt: variant.createdAt.toISOString(),
      updatedAt: variant.updatedAt.toISOString(),
    };
  }

  toResponseDto(entity: ProductEntity): ProductResponseDto {
    const activeVariants = (entity.variants ?? []).filter(
      (v) => v.deletedAt === null || v.deletedAt === undefined,
    );

    return {
      id: entity.id,
      sku: entity.sku,
      name: entity.name,
      description: entity.description,
      basePriceCents: entity.basePriceCents,
      currency: entity.currency,
      status: entity.status,
      version: entity.version,
      totalStock: entity.totalStock,
      category: {
        id: entity.category.id,
        slug: entity.category.slug,
        name: entity.category.name,
      },
      createdBy: entity.createdBy
        ? {
            id: entity.createdBy.id,
            email: entity.createdBy.email,
            fullName: entity.createdBy.fullName,
          }
        : null,
      variants: activeVariants.map((v) => this.variantToResponseDto(v)),
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  toSummaryDto(entity: ProductEntity): ProductSummaryDto {
    const activeVariants = (entity.variants ?? []).filter(
      (v) => v.deletedAt === null || v.deletedAt === undefined,
    );

    return {
      id: entity.id,
      sku: entity.sku,
      name: entity.name,
      basePriceCents: entity.basePriceCents,
      currency: entity.currency,
      status: entity.status,
      version: entity.version,
      totalStock: entity.totalStock,
      variantCount: activeVariants.length,
      category: {
        id: entity.category.id,
        slug: entity.category.slug,
        name: entity.category.name,
      },
      createdAt: entity.createdAt.toISOString(),
    };
  }
}

export const productMapper = new ProductMapper();
