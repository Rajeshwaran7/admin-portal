import compression from 'compression';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from '@/config/env';
import { openApiSpec } from '@/config/swagger';
import type { AppContainer } from '@/container';
import { createAuthMiddleware } from '@/middlewares/auth.middleware';
import { errorHandlerMiddleware, notFoundHandler } from '@/middlewares/error-handler.middleware';
import { createIdempotencyMiddleware } from '@/middlewares/idempotency.middleware';
import { createRateLimiter } from '@/middlewares/rate-limit.middleware';
import { requestContextMiddleware } from '@/middlewares/request-context.middleware';
import { requestLoggerMiddleware } from '@/middlewares/request-logger.middleware';
import { createAuthRouter } from '@/modules/auth/auth.routes';
import { createHealthRouter } from '@/modules/health/health.routes';
import { createProductRouter } from '@/modules/products/product.routes';
import { createUserRouter } from '@/modules/users/user.routes';

export function createApp(container: AppContainer): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // OWASP security headers & CORS
  app.use(helmet());
  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'Idempotency-Key'],
    }),
  );

  // Request tracing, compression, and strict payload bounds
  app.use(requestContextMiddleware);
  app.use(requestLoggerMiddleware);
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // Rate limiting
  const globalLimiter = createRateLimiter({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    prefix: 'rl:global:',
    cacheService: container.cacheService,
  });

  const authLimiter = createRateLimiter({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    prefix: 'rl:auth:',
    cacheService: container.cacheService,
  });

  app.use(env.API_PREFIX, globalLimiter);

  // Operational endpoints (Health & Metrics)
  app.use('/health', createHealthRouter(container.healthController));

  // OpenAPI / Swagger Documentation
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api-docs.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });

  // Versioned API v1 routes
  const authMiddleware = createAuthMiddleware(
    container.tokenService,
    container.sessionRevocationService,
  );
  const idempotencyMiddleware = createIdempotencyMiddleware(container.cacheService);

  app.use(
    `${env.API_PREFIX}/v1/auth`,
    createAuthRouter(container.authController, authMiddleware, authLimiter),
  );

  app.use(
    `${env.API_PREFIX}/v1/products`,
    createProductRouter(container.productController, authMiddleware, idempotencyMiddleware),
  );

  app.use(
    `${env.API_PREFIX}/v1/users`,
    createUserRouter(container.userController, authMiddleware, idempotencyMiddleware),
  );

  // Centralized 404 and Error Handling
  app.use(notFoundHandler);
  app.use(errorHandlerMiddleware);

  return app;
}
