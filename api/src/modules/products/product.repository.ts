import type { DataSource, EntityManager, Repository } from 'typeorm';
import { BaseRepository, type DbClient } from '@/core/abstractions/base.repository';
import { ConflictError, NotFoundError } from '@/core/errors/http-errors';
import {
  buildCursorPaginationMeta,
  buildOffsetPaginationMeta,
  type PaginatedResult,
} from '@/core/http/pagination';
import { omitUndefined } from '@/utils';
import type {
  CreateProductDto,
  CreateProductVariantDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';
import { CategoryEntity } from './entities/category.entity';
import { ProductVariantEntity } from './entities/product-variant.entity';
import { ProductEntity } from './entities/product.entity';
import type { IProductRepository } from './product.interface';

const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  createdAt: 'product.createdAt',
  name: 'product.name',
  basePriceCents: 'product.basePriceCents',
};

export class ProductRepository extends BaseRepository<ProductEntity> implements IProductRepository {
  constructor(dataSource: DataSource) {
    super(dataSource, ProductEntity);
  }

  private manager(tx?: DbClient): EntityManager {
    return tx ?? this.dataSource.manager;
  }

  private categoryRepo(tx?: DbClient): Repository<CategoryEntity> {
    return this.manager(tx).getRepository(CategoryEntity);
  }

  private variantRepo(tx?: DbClient): Repository<ProductVariantEntity> {
    return this.manager(tx).getRepository(ProductVariantEntity);
  }

  async listCategories(tx?: DbClient): Promise<CategoryEntity[]> {
    return this.categoryRepo(tx).find({ order: { name: 'ASC' } });
  }

  async categoryExists(categoryId: number, tx?: DbClient): Promise<boolean> {
    const count = await this.categoryRepo(tx).count({ where: { id: categoryId } });
    return count > 0;
  }

  async findActiveById(id: number, tx?: DbClient): Promise<ProductEntity | null> {
    return this.getRepo(tx)
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.createdBy', 'createdBy')
      .leftJoinAndSelect('product.variants', 'variant', 'variant.deletedAt IS NULL')
      .where('product.id = :id', { id })
      .orderBy('variant.isDefault', 'DESC')
      .addOrderBy('variant.createdAt', 'ASC')
      .getOne();
  }

  async findBySku(sku: string, tx?: DbClient): Promise<ProductEntity | null> {
    return this.getRepo(tx)
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.createdBy', 'createdBy')
      .leftJoinAndSelect('product.variants', 'variant', 'variant.deletedAt IS NULL')
      .where('product.sku = :sku', { sku })
      .getOne();
  }

  async findVariantBySku(sku: string, tx?: DbClient): Promise<ProductVariantEntity | null> {
    return this.variantRepo(tx).findOne({ where: { sku } });
  }

  async findPaginated(
    query: ProductQueryDto,
    tx?: DbClient,
  ): Promise<PaginatedResult<ProductEntity>> {
    const qb = this.getRepo(tx)
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.createdBy', 'createdBy')
      .leftJoinAndSelect('product.variants', 'variant', 'variant.deletedAt IS NULL');

    if (query.categoryId) {
      qb.andWhere('product.categoryId = :categoryId', { categoryId: query.categoryId });
    }

    if (query.categorySlug) {
      qb.andWhere('category.slug = :categorySlug', { categorySlug: query.categorySlug });
    }

    if (query.status) {
      qb.andWhere('product.status = :status', { status: query.status });
    }

    if (query.minPriceCents !== undefined) {
      qb.andWhere('product.basePriceCents >= :minPriceCents', {
        minPriceCents: query.minPriceCents,
      });
    }

    if (query.maxPriceCents !== undefined) {
      qb.andWhere('product.basePriceCents <= :maxPriceCents', {
        maxPriceCents: query.maxPriceCents,
      });
    }

    if (query.search) {
      qb.andWhere(
        '(product.name ILIKE :search OR product.sku ILIKE :search OR product.description ILIKE :search OR variant.sku ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const sortColumn =
      (query.sortBy ? ALLOWED_SORT_COLUMNS[query.sortBy] : undefined) ?? 'product.createdAt';
    const sortDir = query.sortOrder === 'asc' ? 'ASC' : 'DESC';

    qb.orderBy(sortColumn, sortDir).addOrderBy('product.id', 'ASC');

    if (query.cursor) {
      qb.andWhere('product.id > :cursorId', { cursorId: query.cursor });
      const rows = await qb.take(query.limit + 1).getMany();
      const { trimmedItems, meta } = buildCursorPaginationMeta(rows, query.limit);
      return { items: trimmedItems, meta };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await qb.skip(skip).take(query.limit).getManyAndCount();

    return {
      items,
      meta: buildOffsetPaginationMeta(query.page, query.limit, total),
    };
  }

  async createWithVariants(
    input: CreateProductDto,
    actorId: number,
    tx?: DbClient,
  ): Promise<ProductEntity> {
    const repo = this.getRepo(tx);
    const variantsRepo = this.variantRepo(tx);

    const product = repo.create({
      sku: input.sku,
      name: input.name,
      description: input.description ?? null,
      basePriceCents: input.basePriceCents,
      currency: input.currency,
      status: input.status,
      categoryId: input.categoryId,
      createdById: actorId,
      variants: (input.variants ?? []).map((variant, index) =>
        variantsRepo.create({
          sku: variant.sku,
          name: variant.name,
          attributes: variant.attributes ?? {},
          priceCents: variant.priceCents,
          stockQuantity: variant.stockQuantity,
          isDefault: variant.isDefault ?? index === 0,
        }),
      ),
    });

    const saved = await repo.save(product);
    const reloaded = await this.findActiveById(saved.id, tx);
    return reloaded ?? saved;
  }

  async updateWithOptimisticLock(
    id: number,
    data: UpdateProductDto,
    tx?: DbClient,
  ): Promise<ProductEntity> {
    const { version, ...fields } = data;
    const cleanFields = omitUndefined(fields);
    const repo = this.getRepo(tx);

    const result = await repo
      .createQueryBuilder()
      .update(ProductEntity)
      .set({
        ...cleanFields,
        version: () => '"version" + 1',
      })
      .where('id = :id AND version = :version AND deleted_at IS NULL', { id, version })
      .execute();

    if ((result.affected ?? 0) === 0) {
      const existing = await this.findActiveById(id, tx);
      if (!existing) {
        throw new NotFoundError('Product not found');
      }
      throw new ConflictError(
        'Product was modified by another request. Refresh and retry with the latest version.',
        { expectedVersion: version, currentVersion: existing.version },
      );
    }

    const updated = await this.findActiveById(id, tx);
    if (!updated) {
      throw new NotFoundError('Product not found after update');
    }
    return updated;
  }

  override async softDeleteById(id: number, tx?: DbClient): Promise<void> {
    const result = await this.getRepo(tx).softDelete(id);
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundError('Product not found');
    }
  }

  async addVariant(
    productId: number,
    input: CreateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity> {
    const repo = this.variantRepo(tx);

    if (input.isDefault) {
      await repo.update({ productId, isDefault: true }, { isDefault: false });
    }

    const variant = repo.create({
      productId,
      sku: input.sku,
      name: input.name,
      attributes: input.attributes ?? {},
      priceCents: input.priceCents,
      stockQuantity: input.stockQuantity,
      isDefault: input.isDefault ?? false,
    });

    return repo.save(variant);
  }

  async updateVariantWithOptimisticLock(
    productId: number,
    variantId: number,
    input: UpdateProductVariantDto,
    tx?: DbClient,
  ): Promise<ProductVariantEntity> {
    const repo = this.variantRepo(tx);
    const { version, ...fields } = input;
    const cleanFields = omitUndefined(fields);

    if (cleanFields.isDefault) {
      await repo
        .createQueryBuilder()
        .update(ProductVariantEntity)
        .set({ isDefault: false })
        .where('product_id = :productId AND is_default = true AND id != :variantId', {
          productId,
          variantId,
        })
        .execute();
    }

    const result = await repo
      .createQueryBuilder()
      .update(ProductVariantEntity)
      .set({
        ...cleanFields,
        version: () => '"version" + 1',
      })
      .where(
        'id = :variantId AND product_id = :productId AND version = :version AND deleted_at IS NULL',
        {
          variantId,
          productId,
          version,
        },
      )
      .execute();

    if ((result.affected ?? 0) === 0) {
      const existing = await repo.findOne({ where: { id: variantId, productId } });
      if (!existing) {
        throw new NotFoundError('Product variant not found');
      }
      throw new ConflictError(
        'Product variant was modified by another request. Refresh and retry with the latest version.',
        { expectedVersion: version, currentVersion: existing.version },
      );
    }

    const updated = await repo.findOne({ where: { id: variantId, productId } });
    if (!updated) {
      throw new NotFoundError('Product variant not found after update');
    }
    return updated;
  }

  async softDeleteVariant(productId: number, variantId: number, tx?: DbClient): Promise<void> {
    const result = await this.variantRepo(tx).softDelete({ id: variantId, productId });
    if ((result.affected ?? 0) === 0) {
      throw new NotFoundError('Product variant not found');
    }
  }
}
