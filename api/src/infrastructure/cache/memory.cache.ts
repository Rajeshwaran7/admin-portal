import type { ICacheService } from './cache.interface';

interface CacheEntry {
  value: string;
  expiresAtMs: number | null;
}

/**
 * In-memory cache adapter implementing ICacheService for local development
 * without Redis and deterministic unit/integration/e2e testing.
 */
export class InMemoryCacheService implements ICacheService {
  private readonly store = new Map<string, CacheEntry>();

  private isExpired(entry: CacheEntry): boolean {
    return entry.expiresAtMs !== null && Date.now() > entry.expiresAtMs;
  }

  get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return Promise.resolve(null);
    if (this.isExpired(entry)) {
      this.store.delete(key);
      return Promise.resolve(null);
    }
    return Promise.resolve(JSON.parse(entry.value) as T);
  }

  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const expiresAtMs = ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value: JSON.stringify(value), expiresAtMs });
    return Promise.resolve();
  }

  async setIfAbsent<T>(key: string, value: T, ttlSeconds: number): Promise<boolean> {
    const existing = this.store.get(key);
    if (existing && !this.isExpired(existing)) {
      return false;
    }
    await this.set(key, value, ttlSeconds);
    return true;
  }

  del(key: string): Promise<void> {
    this.store.delete(key);
    return Promise.resolve();
  }

  delByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
    return Promise.resolve();
  }

  ping(): Promise<boolean> {
    return Promise.resolve(true);
  }

  disconnect(): Promise<void> {
    this.store.clear();
    return Promise.resolve();
  }
}
