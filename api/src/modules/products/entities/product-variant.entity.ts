import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VersionedOrmEntity } from '@/core/abstractions/base.entity';
import type { ProductEntity } from './product.entity';

export type VariantAttributes = Record<string, string | number | boolean>;

@Entity({ name: 'product_variants' })
@Index(['productId', 'deletedAt'])
export class ProductVariantEntity extends VersionedOrmEntity {
  @Column({ name: 'product_id', type: 'integer' })
  productId!: number;

  @Column({ type: 'varchar', length: 64, unique: true })
  sku!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ type: 'jsonb', default: {} })
  attributes!: VariantAttributes;

  @Column({ name: 'price_cents', type: 'integer' })
  priceCents!: number;

  @Column({ name: 'stock_quantity', type: 'integer', default: 0 })
  stockQuantity!: number;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault!: boolean;

  @ManyToOne('ProductEntity', 'variants', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product?: ProductEntity;

  isInStock(): boolean {
    return this.stockQuantity > 0 && (this.deletedAt === null || this.deletedAt === undefined);
  }
}
