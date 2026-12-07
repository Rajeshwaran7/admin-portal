import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { VersionedOrmEntity } from '@/core/abstractions/base.entity';
import { BadRequestError } from '@/core/errors/http-errors';
import { UserEntity } from '@/modules/auth/entities/user.entity';
import { CategoryEntity } from './category.entity';
import { ProductVariantEntity } from './product-variant.entity';

export enum ProductStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

@Entity({ name: 'products' })
@Index(['status', 'categoryId'])
@Index(['deletedAt', 'createdAt'])
@Index(['name'])
export class ProductEntity extends VersionedOrmEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  sku!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'base_price_cents', type: 'integer' })
  basePriceCents!: number;

  @Column({ type: 'char', length: 3, default: 'USD' })
  currency!: string;

  @Column({
    type: 'enum',
    enum: ProductStatus,
    enumName: 'product_status',
    default: ProductStatus.DRAFT,
  })
  status!: ProductStatus;

  @Column({ name: 'category_id', type: 'integer' })
  categoryId!: number;

  @Column({ name: 'created_by_id', type: 'integer', nullable: true })
  createdById!: number | null;

  @ManyToOne(() => CategoryEntity, (category) => category.products, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: CategoryEntity;

  @ManyToOne(() => UserEntity, (user) => user.products, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: UserEntity | null;

  @OneToMany(() => ProductVariantEntity, (variant) => variant.product, { cascade: ['insert'] })
  variants!: ProductVariantEntity[];

  get totalStock(): number {
    return (this.variants ?? [])
      .filter((variant) => variant.deletedAt === null || variant.deletedAt === undefined)
      .reduce((sum, variant) => sum + variant.stockQuantity, 0);
  }

  get defaultVariant(): ProductVariantEntity | null {
    const activeVariants = (this.variants ?? []).filter(
      (variant) => variant.deletedAt === null || variant.deletedAt === undefined,
    );
    return activeVariants.find((v) => v.isDefault) ?? activeVariants[0] ?? null;
  }

  ensureCanActivate(): void {
    const activeVariants = (this.variants ?? []).filter(
      (variant) => variant.deletedAt === null || variant.deletedAt === undefined,
    );
    if (activeVariants.length === 0) {
      throw new BadRequestError(
        'A product must have at least one variant before it can be activated',
      );
    }
  }
}
