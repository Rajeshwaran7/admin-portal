import { env } from '@/config/env';
import type { ICacheService } from './cache.interface';
import { InMemoryCacheService } from './memory.cache';
import { RedisCacheService } from './redis.cache';

/**
 * Factory creating the appropriate ICacheService adapter based on environment configuration.
 */
export class CacheFactory {
  static create(): ICacheService {
    if (env.REDIS_ENABLED) {
      return new RedisCacheService(env.REDIS_URL);
    }
    return new InMemoryCacheService();
  }
}
