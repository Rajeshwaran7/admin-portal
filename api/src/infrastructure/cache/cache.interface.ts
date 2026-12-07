export interface ICacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  setIfAbsent<T>(key: string, value: T, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  ping(): Promise<boolean>;
  disconnect(): Promise<void>;
}
