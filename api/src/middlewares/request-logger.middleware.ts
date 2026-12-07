import type { NextFunction, Request, Response } from 'express';
import { logger } from '@/config/logger';
import { requestContext } from '@/core/context/request-context';
import { metricsService } from '@/infrastructure/metrics/metrics.service';

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = requestContext.get()?.startTimeMs ?? performance.now();

  res.on('finish', () => {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    const routePattern = (req.route as { path?: string } | undefined)?.path
      ? `${req.baseUrl}${(req.route as { path: string }).path}`
      : req.path;

    metricsService.recordHttpRequest(req.method, routePattern, res.statusCode, durationMs);

    const logPayload = {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    };

    if (res.statusCode >= 500) {
      logger.error(logPayload, 'HTTP request failed');
    } else if (res.statusCode >= 400) {
      logger.warn(logPayload, 'HTTP request warning');
    } else {
      logger.info(logPayload, 'HTTP request completed');
    }
  });

  next();
}
