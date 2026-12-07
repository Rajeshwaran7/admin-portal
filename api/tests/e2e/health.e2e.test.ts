import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { createContainer } from '@/container';
import { InMemoryCacheService } from '@/infrastructure/cache/memory.cache';
import { InMemoryJobQueue } from '@/infrastructure/queue/memory.queue';
import type { IAuthRepository } from '@/modules/auth/auth.repository';
import type { IProductRepository } from '@/modules/products/product.repository';

function buildTestContainer(dbHealthy: boolean) {
  return createContainer({
    cacheService: new InMemoryCacheService(),
    jobQueue: new InMemoryJobQueue(),
    unitOfWork: { execute: async (w) => w({} as never) },
    authRepository: {} as IAuthRepository,
    productRepository: {} as IProductRepository,
    dbHealthCheck: async () => dbHealthy,
  });
}

describe('Health & Observability E2E', () => {
  it('returns 200 on /health/live and sets X-Request-Id header', async () => {
    const app = createApp(buildTestContainer(true));
    const res = await request(app).get('/health/live');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('UP');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('returns 200 on /health/ready when DB & Cache are up and 503 when DB is down', async () => {
    const healthyApp = createApp(buildTestContainer(true));
    const okRes = await request(healthyApp).get('/health/ready');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.status).toBe('READY');

    const degradedApp = createApp(buildTestContainer(false));
    const failRes = await request(degradedApp).get('/health/ready');
    expect(failRes.status).toBe(503);
    expect(failRes.body.data.status).toBe('DEGRADED');
  });

  it('exposes Prometheus metrics at /health/metrics and OpenAPI JSON at /api-docs.json', async () => {
    const app = createApp(buildTestContainer(true));
    await request(app).get('/health/live');

    const metricsRes = await request(app).get('/health/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('http_requests_total');

    const specRes = await request(app).get('/api-docs.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.0.3');
  });
});
