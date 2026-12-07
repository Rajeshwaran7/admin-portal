import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { BadRequestError, ConflictError } from '@/core/errors/http-errors';
import { asyncHandler } from '@/core/http/async-handler';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';

interface StoredIdempotentResponse {
  statusCode: number;
  body: unknown;
  requestHash: string;
}

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const LOCK_TTL_SECONDS = 30;

function computeRequestHash(req: Request): string {
  const rawBody: unknown = req.body ?? null;
  const payload = JSON.stringify({
    method: req.method,
    path: req.originalUrl,
    body: rawBody,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Enforces idempotency on mutating endpoints when the client supplies an `Idempotency-Key` header.
 * Prevents duplicate writes from network retries and concurrent identical submissions.
 */
export function createIdempotencyMiddleware(
  cache: ICacheService,
  ttlSeconds = DEFAULT_TTL_SECONDS,
): RequestHandler {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const idempotencyKey = req.header('idempotency-key')?.trim();
    if (!idempotencyKey) {
      next();
      return;
    }

    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      next(new BadRequestError('Idempotency-Key must be between 8 and 128 characters'));
      return;
    }

    const scope = req.user?.id ?? req.ip ?? 'anonymous';
    const cacheKey = `idemp:${scope}:${req.method}:${req.baseUrl}${req.path}:${idempotencyKey}`;
    const lockKey = `${cacheKey}:lock`;
    const requestHash = computeRequestHash(req);

    const cached = await cache.get<StoredIdempotentResponse>(cacheKey);
    if (cached) {
      if (cached.requestHash !== requestHash) {
        next(new ConflictError('Idempotency-Key already used with a different request payload'));
        return;
      }
      res.setHeader('X-Idempotent-Replayed', 'true');
      res.status(cached.statusCode).json(cached.body);
      return;
    }

    const lockAcquired = await cache.setIfAbsent(
      lockKey,
      { lockedAt: Date.now() },
      LOCK_TTL_SECONDS,
    );
    if (!lockAcquired) {
      next(new ConflictError('A request with this Idempotency-Key is currently in progress'));
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown): Response => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const entry: StoredIdempotentResponse = {
          statusCode: res.statusCode,
          body,
          requestHash,
        };
        void cache.set(cacheKey, entry, ttlSeconds).finally(() => cache.del(lockKey));
      } else {
        void cache.del(lockKey);
      }
      return originalJson(body);
    }) as Response['json'];

    res.on('close', () => {
      if (!res.writableEnded) {
        void cache.del(lockKey);
      }
    });

    next();
  });
}
