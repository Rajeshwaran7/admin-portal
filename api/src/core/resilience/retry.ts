import { logger } from '@/config/logger';

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitter?: boolean;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  operationName?: string;
}

const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  baseDelayMs: 100,
  maxDelayMs: 5000,
  jitter: true,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function calculateBackoffDelay(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  jitter = true,
): number {
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
  if (!jitter) return exponential;
  // Full jitter prevents thundering-herd retries across distributed workers
  return Math.floor(Math.random() * exponential);
}

/**
 * Executes an async operation with exponential backoff and optional full jitter.
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: Partial<RetryOptions> = {},
): Promise<T> {
  const config: RetryOptions = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: unknown;

  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const canRetry =
        attempt < config.maxAttempts &&
        (config.shouldRetry ? config.shouldRetry(error, attempt) : true);

      if (!canRetry) {
        throw error;
      }

      const delayMs = calculateBackoffDelay(
        attempt,
        config.baseDelayMs,
        config.maxDelayMs,
        config.jitter ?? true,
      );

      logger.warn(
        {
          operation: config.operationName ?? 'anonymous',
          attempt,
          maxAttempts: config.maxAttempts,
          delayMs,
        },
        'Transient failure; retrying with exponential backoff',
      );

      await sleep(delayMs);
    }
  }

  throw lastError;
}
