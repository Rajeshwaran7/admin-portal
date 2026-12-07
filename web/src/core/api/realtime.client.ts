export interface RealtimeMessage<TPayload = unknown> {
  type: string;
  payload: TPayload;
  timestamp: string;
}

export type RealtimeListener<TPayload = unknown> = (message: RealtimeMessage<TPayload>) => void;

export interface IRealtimeClient {
  connect(): void;
  disconnect(): void;
  subscribe<TPayload = unknown>(listener: RealtimeListener<TPayload>): () => void;
}

/**
 * WebSocket / Server-Sent Events (SSE) adapter supporting automatic reconnect
 * and clean unsubscribe/teardown to prevent memory leaks.
 */
export class RealtimeClient implements IRealtimeClient {
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private listeners = new Set<RealtimeListener>();
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private isManuallyClosed = false;

  constructor(
    private readonly urlOrFactory: string | (() => Promise<string> | string),
    private readonly transport: 'ws' | 'sse' = 'ws',
  ) {}

  connect(): void {
    void this.openConnection();
  }

  private async openConnection(): Promise<void> {
    this.isManuallyClosed = false;
    let url = '';
    try {
      url = typeof this.urlOrFactory === 'function' ? await this.urlOrFactory() : this.urlOrFactory;
    } catch {
      if (!this.isManuallyClosed) {
        this.scheduleReconnect();
      }
      return;
    }

    if (!url || this.isManuallyClosed) return;

    if (this.transport === 'sse') {
      this.sse?.close();
      this.sse = new EventSource(url, { withCredentials: true });
      this.sse.onopen = () => {
        this.reconnectAttempts = 0;
      };
      this.sse.onmessage = (event) => {
        this.emitRaw(String(event.data));
      };
      this.sse.onerror = () => {
        this.sse?.close();
        this.sse = null;
        if (!this.isManuallyClosed) {
          this.scheduleReconnect();
        }
      };
      return;
    }

    this.ws?.close();
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
    };
    this.ws.onmessage = (event) => {
      this.emitRaw(String(event.data));
    };
    this.ws.onclose = () => {
      this.ws = null;
      if (!this.isManuallyClosed) {
        this.scheduleReconnect();
      }
    };
  }

  private emitRaw(raw: string): void {
    try {
      const parsed = JSON.parse(raw) as RealtimeMessage;
      for (const listener of this.listeners) {
        listener(parsed);
      }
    } catch {
      // Ignore malformed frames
    }
  }

  private scheduleReconnect(): void {
    if (this.isManuallyClosed || this.reconnectAttempts >= 5) return;
    const delayMs = Math.min(10_000, 500 * 2 ** this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => this.connect(), delayMs);
  }

  subscribe<TPayload = unknown>(listener: RealtimeListener<TPayload>): () => void {
    const wrapped = listener as RealtimeListener;
    this.listeners.add(wrapped);
    return () => {
      this.listeners.delete(wrapped);
    };
  }

  disconnect(): void {
    this.isManuallyClosed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.sse?.close();
    this.sse = null;
    this.listeners.clear();
  }
}
