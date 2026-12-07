import { logger } from '@/config/logger';

/**
 * Stage-3 ECMAScript method decorator that logs execution duration and failures
 * for instrumented service or job methods.
 */
export function LogExecution(operationName?: string) {
  return function <This, Args extends unknown[], Return>(
    target: (this: This, ...args: Args) => Promise<Return>,
    context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Promise<Return>>,
  ): (this: This, ...args: Args) => Promise<Return> {
    const label = operationName ?? String(context.name);

    return async function (this: This, ...args: Args): Promise<Return> {
      const start = performance.now();
      try {
        const result = await target.apply(this, args);
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        logger.debug({ operation: label, durationMs }, 'Operation completed');
        return result;
      } catch (error) {
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        logger.warn({ operation: label, durationMs, err: error }, 'Operation failed');
        throw error;
      }
    };
  };
}
