export type AuthBroadcastEvent =
  | { type: 'LOGOUT'; sourceId: string }
  | { type: 'REVOKED'; reason?: string; sourceId: string }
  | { type: 'PERMISSIONS_UPDATED'; sourceId: string };

const CHANNEL_NAME = 'enterprise-auth';
const STORAGE_KEY = 'enterprise_auth_broadcast';

const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

export function broadcastAuthEvent(
  event:
    { type: 'LOGOUT' } | { type: 'REVOKED'; reason?: string } | { type: 'PERMISSIONS_UPDATED' },
): void {
  const payload: AuthBroadcastEvent = { ...event, sourceId: TAB_ID };

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
      return;
    } catch {
      // Fall back to storage event
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...payload, ts: Date.now() }));
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function subscribeAuthBroadcast(listener: (event: AuthBroadcastEvent) => void): () => void {
  let channel: BroadcastChannel | null = null;

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (msg: MessageEvent<AuthBroadcastEvent>) => {
        if (!msg.data || msg.data.sourceId === TAB_ID) return;
        listener(msg.data);
      };
    } catch {
      channel = null;
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as AuthBroadcastEvent;
      if (parsed.sourceId === TAB_ID) return;
      listener(parsed);
    } catch {
      // Ignore malformed payload
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    channel?.close();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
