import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { logger } from '@/config/logger';
import type { IJobQueue, JobHandler, JobPayload } from './queue.interface';

export class BullMQJobQueue implements IJobQueue {
  private readonly queue: Queue;
  private readonly worker: Worker;
  private readonly handlers = new Map<string, JobHandler<unknown>>();

  constructor(queueName: string, redisUrl: string) {
    const parsed = new URL(redisUrl);
    const connection: ConnectionOptions = {
      host: parsed.hostname,
      port: Number(parsed.port || 6379),
      password: parsed.password || undefined,
      maxRetriesPerRequest: null,
    };

    this.queue = new Queue(queueName, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });

    this.worker = new Worker(
      queueName,
      async (job) => {
        const handler = this.handlers.get(job.name);
        if (!handler) {
          logger.warn({ jobName: job.name, jobId: job.id }, 'No handler registered for job');
          return;
        }
        await handler(job.data);
      },
      { connection, concurrency: 5 },
    );

    this.worker.on('failed', (job, err) => {
      logger.error({ err, jobName: job?.name, jobId: job?.id }, 'Background job failed');
    });
  }

  registerHandler<T>(jobName: string, handler: JobHandler<T>): void {
    this.handlers.set(jobName, handler as JobHandler<unknown>);
  }

  async enqueue<T>(payload: JobPayload<T>): Promise<string> {
    const job = await this.queue.add(payload.name, payload.data, {
      jobId: payload.jobId,
      delay: payload.delayMs,
      attempts: payload.attempts,
    });
    return job.id ?? payload.name;
  }

  async close(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
  }
}
