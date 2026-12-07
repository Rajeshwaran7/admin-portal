import type { Request, Response } from 'express';
import { Autobind } from '@/core/decorators/autobind.decorator';
import { ApiResponse } from '@/core/http/api-response';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import { checkDatabaseHealth } from '@/infrastructure/database/prisma.client';
import { metricsService } from '@/infrastructure/metrics/metrics.service';

export class HealthController {
  constructor(
    private readonly cache: ICacheService,
    private readonly dbHealthCheck: () => Promise<boolean> = checkDatabaseHealth,
  ) {}

  @Autobind
  live(_req: Request, res: Response): void {
    res.status(200).json(
      ApiResponse.success({
        status: 'UP',
        uptimeSeconds: Math.round(process.uptime()),
      }),
    );
  }

  @Autobind
  async ready(_req: Request, res: Response): Promise<void> {
    const [databaseHealthy, cacheHealthy] = await Promise.all([
      this.dbHealthCheck(),
      this.cache.ping(),
    ]);

    const isHealthy = databaseHealthy && cacheHealthy;
    const statusCode = isHealthy ? 200 : 503;

    res.status(statusCode).json(
      ApiResponse.success({
        status: isHealthy ? 'READY' : 'DEGRADED',
        checks: {
          database: databaseHealthy ? 'UP' : 'DOWN',
          cache: cacheHealthy ? 'UP' : 'DOWN',
        },
      }),
    );
  }

  @Autobind
  async metrics(_req: Request, res: Response): Promise<void> {
    const text = await metricsService.getMetricsText();
    res.setHeader('Content-Type', metricsService.getContentType());
    res.status(200).send(text);
  }
}
