import { logger } from '@/config/logger';

/**
 * Legacy TypeScript method decorator (`experimentalDecorators: true`) that logs
 * execution duration and failures for instrumented service or job methods.
 */
export function LogExecution(operationName?: string): MethodDecorator {
  return (
    _target: object,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor,
  ): PropertyDescriptor => {
    const originalMethod = descriptor.value as (...args: unknown[]) => Promise<unknown>;
    const label = operationName ?? String(propertyKey);

    descriptor.value = async function (this: unknown, ...args: unknown[]): Promise<unknown> {
      const start = performance.now();
      try {
        const result = await originalMethod.apply(this, args);
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        logger.debug({ operation: label, durationMs }, 'Operation completed');
        return result;
      } catch (error) {
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        logger.warn({ operation: label, durationMs, err: error }, 'Operation failed');
        throw error;
      }
    };

    return descriptor;
  };
}
