import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '@/core/http/async-handler';
import { requirePermissions } from '@/middlewares/authorize.middleware';
import { validate } from '@/middlewares/validate.middleware';
import type { UserController } from './user.controller';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamsSchema,
} from './user.schema';

export function createUserRouter(
  controller: UserController,
  authMiddleware: RequestHandler,
  idempotencyMiddleware: RequestHandler,
): Router {
  const router = Router();

  router.use(authMiddleware);

  router.get(
    '/',
    requirePermissions('users:read'),
    validate({ query: listUsersQuerySchema }),
    asyncHandler((req, res) => controller.list(req, res)),
  );

  router.get(
    '/roles',
    requirePermissions('users:read'),
    asyncHandler((req, res) => controller.listRoles(req, res)),
  );

  router.post(
    '/',
    requirePermissions('users:manage'),
    idempotencyMiddleware,
    validate({ body: createUserSchema }),
    asyncHandler((req, res) => controller.create(req, res)),
  );

  router.get(
    '/:id',
    requirePermissions('users:read'),
    validate({ params: userIdParamsSchema }),
    asyncHandler((req, res) => controller.getById(req, res)),
  );

  router.patch(
    '/:id',
    requirePermissions('users:manage'),
    validate({ params: userIdParamsSchema, body: updateUserSchema }),
    asyncHandler((req, res) => controller.update(req, res)),
  );

  router.delete(
    '/:id',
    requirePermissions('users:manage'),
    validate({ params: userIdParamsSchema }),
    asyncHandler((req, res) => controller.delete(req, res)),
  );

  return router;
}
