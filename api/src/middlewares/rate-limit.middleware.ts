import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { env } from '@/config/env';
import { ErrorCode } from '@/core/errors/app-error';
import { ApiResponse } from '@/core/http/api-response';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import { RedisCacheService } from '@/infrastructure/cache/redis.cache';

export interface RateLimiterOptions {
  windowMs?: number;
  max?: number;
  prefix?: string;
  cacheService?: ICacheService;
}

/**
 * Factory creating rate limiters backed by Redis in clustered deployments
 * or in-memory store when Redis is disabled.
 */
export function createRateLimiter(options: RateLimiterOptions = {}): RateLimitRequestHandler {
  const windowMs = options.windowMs ?? env.RATE_LIMIT_WINDOW_MS;
  const max = options.max ?? env.RATE_LIMIT_MAX;

  const store =
    options.cacheService instanceof RedisCacheService
      ? new RedisStore({
          prefix: options.prefix ?? 'rl:api:',
          sendCommand: (...args: string[]) => {
            const client = (options.cacheService as RedisCacheService).getClient();
            return client.call(args[0]!, ...args.slice(1)) as Promise<number>;
          },
        })
      : undefined;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store,
    handler: (_req, res) => {
      res
        .status(429)
        .json(
          ApiResponse.error(
            ErrorCode.TOO_MANY_REQUESTS,
            'Rate limit exceeded. Please retry later.',
          ),
        );
    },
  });
}
