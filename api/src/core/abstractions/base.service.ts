import type { Logger } from 'pino';
import { logger } from '@/config/logger';

export abstract class BaseService {
  protected readonly log: Logger;

  protected constructor(serviceName: string) {
    this.log = logger.child({ component: serviceName });
  }
}
