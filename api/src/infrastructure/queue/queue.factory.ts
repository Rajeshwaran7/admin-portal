import { env } from '@/config/env';
import { BullMQJobQueue } from './bullmq.queue';
import { InMemoryJobQueue } from './memory.queue';
import type { IJobQueue } from './queue.interface';

export class QueueFactory {
  static create(queueName = 'enterprise-jobs'): IJobQueue {
    if (env.QUEUE_ENABLED && env.REDIS_ENABLED) {
      return new BullMQJobQueue(queueName, env.REDIS_URL);
    }
    return new InMemoryJobQueue();
  }
}
