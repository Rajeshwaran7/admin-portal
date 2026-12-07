import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '@/core/http/async-handler';
import { requirePermissions } from '@/middlewares/authorize.middleware';
import { validate } from '@/middlewares/validate.middleware';
import type { ProductController } from './product.controller';
import {
  createProductSchema,
  createProductVariantSchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  updateProductSchema,
  updateProductVariantSchema,
  variantParamsSchema,
} from './product.schema';

export function createProductRouter(
  controller: ProductController,
  authMiddleware: RequestHandler,
  idempotencyMiddleware: RequestHandler,
): Router {
  const router = Router();

  router.use(authMiddleware);

  router.get(
    '/',
    requirePermissions('products:read'),
    validate({ query: listProductsQuerySchema }),
    asyncHandler((req, res) => controller.list(req, res)),
  );

  router.get(
    '/categories',
    requirePermissions('products:read'),
    asyncHandler((req, res) => controller.listCategories(req, res)),
  );

  router.post(
    '/',
    requirePermissions('products:create'),
    idempotencyMiddleware,
    validate({ body: createProductSchema }),
    asyncHandler((req, res) => controller.create(req, res)),
  );

  router.get(
    '/:id',
    requirePermissions('products:read'),
    validate({ params: productIdParamsSchema }),
    asyncHandler((req, res) => controller.getById(req, res)),
  );

  router.patch(
    '/:id',
    requirePermissions('products:update'),
    validate({ params: productIdParamsSchema, body: updateProductSchema }),
    asyncHandler((req, res) => controller.update(req, res)),
  );

  router.delete(
    '/:id',
    requirePermissions('products:delete'),
    validate({ params: productIdParamsSchema }),
    asyncHandler((req, res) => controller.delete(req, res)),
  );

  // Nested ProductVariant resource routes
  router.post(
    '/:id/variants',
    requirePermissions('products:update'),
    idempotencyMiddleware,
    validate({ params: productIdParamsSchema, body: createProductVariantSchema }),
    asyncHandler((req, res) => controller.addVariant(req, res)),
  );

  router.patch(
    '/:id/variants/:variantId',
    requirePermissions('products:update'),
    validate({ params: variantParamsSchema, body: updateProductVariantSchema }),
    asyncHandler((req, res) => controller.updateVariant(req, res)),
  );

  router.delete(
    '/:id/variants/:variantId',
    requirePermissions('products:update'),
    validate({ params: variantParamsSchema }),
    asyncHandler((req, res) => controller.deleteVariant(req, res)),
  );

  return router;
}
