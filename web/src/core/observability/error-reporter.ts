import { env } from '@/config/env';

export interface IErrorReporter {
  captureException(error: unknown, context?: Record<string, unknown>): void;
  captureMessage(message: string, level?: 'info' | 'warning' | 'error'): void;
}

/**
 * Adapter for centralized error monitoring (console in dev; drop-in Sentry SDK hook in production).
 */
class ConsoleAndSentryErrorReporter implements IErrorReporter {
  captureException(error: unknown, context?: Record<string, unknown>): void {
    if (env.VITE_APP_ENV === 'test') return;
    if (env.VITE_APP_ENV !== 'production') {
      console.error('[ErrorReporter]', error, context);
    }
    // Production hook: if Sentry SDK is initialized with env.VITE_SENTRY_DSN, forward here.
  }

  captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info'): void {
    if (env.VITE_APP_ENV === 'test') return;
    if (env.VITE_APP_ENV !== 'production') {
      if (level === 'error') console.error('[ErrorReporter]', message);
      else if (level === 'warning') console.warn('[ErrorReporter]', message);
    }
  }
}

export const errorReporter: IErrorReporter = new ConsoleAndSentryErrorReporter();
