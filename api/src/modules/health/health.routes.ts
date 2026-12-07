import { Router } from 'express';
import { asyncHandler } from '@/core/http/async-handler';
import type { HealthController } from './health.controller';

export function createHealthRouter(controller: HealthController): Router {
  const router = Router();

  router.get('/live', (req, res) => controller.live(req, res));
  router.get(
    '/ready',
    asyncHandler((req, res) => controller.ready(req, res)),
  );
  router.get(
    '/metrics',
    asyncHandler((req, res) => controller.metrics(req, res)),
  );

  return router;
}
