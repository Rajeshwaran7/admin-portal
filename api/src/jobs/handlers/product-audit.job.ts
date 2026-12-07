import { logger } from '@/config/logger';
import type { JobHandler } from '@/infrastructure/queue/queue.interface';
import type { ProductSyncJobData } from '@/modules/products/product.service';

/**
 * Sample asynchronous worker handler for post-mutation product events
 * (e.g., search index synchronization, ERP webhook dispatch, analytics export).
 */
export const handleProductAuditSyncJob: JobHandler<ProductSyncJobData> = async (data) => {
  logger.info(
    {
      productId: data.productId,
      sku: data.sku,
      action: data.action,
      actorId: data.actorId,
    },
    'Processed background product sync event',
  );
  await Promise.resolve();
};
