import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextData {
  requestId: string;
  userId?: number;
  correlationId?: string;
  startTimeMs: number;
}

class RequestContextManager {
  private readonly storage = new AsyncLocalStorage<RequestContextData>();

  run<T>(context: RequestContextData, fn: () => T): T {
    return this.storage.run(context, fn);
  }

  get(): RequestContextData | undefined {
    return this.storage.getStore();
  }

  setUserId(userId: number): void {
    const store = this.storage.getStore();
    if (store) {
      store.userId = userId;
    }
  }

  getRequestId(): string | undefined {
    return this.storage.getStore()?.requestId;
  }
}

export const requestContext = new RequestContextManager();
