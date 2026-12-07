import crypto from 'node:crypto';
import { logger } from '@/config/logger';
import type { IJobQueue, JobHandler, JobPayload } from './queue.interface';

/**
 * In-memory async queue adapter for tests and local runs without Redis/BullMQ.
 */
export class InMemoryJobQueue implements IJobQueue {
  private readonly handlers = new Map<string, JobHandler<unknown>>();

  registerHandler<T>(jobName: string, handler: JobHandler<T>): void {
    this.handlers.set(jobName, handler as JobHandler<unknown>);
  }

  enqueue<T>(payload: JobPayload<T>): Promise<string> {
    const jobId = payload.jobId ?? crypto.randomUUID();
    const handler = this.handlers.get(payload.name);

    if (handler) {
      queueMicrotask(() => {
        handler(payload.data).catch((err: unknown) => {
          logger.error({ err, jobName: payload.name, jobId }, 'In-memory job failed');
        });
      });
    }

    return Promise.resolve(jobId);
  }

  close(): Promise<void> {
    this.handlers.clear();
    return Promise.resolve();
  }
}
