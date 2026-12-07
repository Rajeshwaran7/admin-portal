import { Router, type RequestHandler } from 'express';
import { asyncHandler } from '@/core/http/async-handler';
import { validate } from '@/middlewares/validate.middleware';
import type { AuthController } from './auth.controller';
import {
  changePasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from './auth.schema';

export function createAuthRouter(
  controller: AuthController,
  authMiddleware: RequestHandler,
  authRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/register',
    authRateLimiter,
    validate({ body: registerSchema }),
    asyncHandler((req, res) => controller.register(req, res)),
  );

  router.post(
    '/login',
    authRateLimiter,
    validate({ body: loginSchema }),
    asyncHandler((req, res) => controller.login(req, res)),
  );

  router.post(
    '/refresh',
    authRateLimiter,
    validate({ body: refreshSchema }),
    asyncHandler((req, res) => controller.refresh(req, res)),
  );

  router.post(
    '/logout',
    authMiddleware,
    validate({ body: logoutSchema }),
    asyncHandler((req, res) => controller.logout(req, res)),
  );

  router.get(
    '/me',
    authMiddleware,
    asyncHandler((req, res) => controller.me(req, res)),
  );

  router.post(
    '/change-password',
    authMiddleware,
    validate({ body: changePasswordSchema }),
    asyncHandler((req, res) => controller.changePassword(req, res)),
  );

  router.post(
    '/stream-ticket',
    authMiddleware,
    asyncHandler((req, res) => controller.streamTicket(req, res)),
  );

  router.get(
    '/events',
    asyncHandler((req, res) => controller.events(req, res)),
  );

  return router;
}
