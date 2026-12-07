import crypto from 'node:crypto';
import type Redis from 'ioredis';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import type { ICacheService } from '@/infrastructure/cache/cache.interface';
import { RedisCacheService } from '@/infrastructure/cache/redis.cache';
import { parseDurationToMs } from '@/utils/date.util';

export type RevocationReason =
  | 'USER_DELETED'
  | 'USER_DEACTIVATED'
  | 'PASSWORD_CHANGED'
  | 'ALL_SESSIONS_REVOKED';

export interface UserAccessState {
  isActive: boolean;
  deleted: boolean;
  tokenVersion: number;
}

export interface SessionRealtimeEvent {
  type: 'SESSION_REVOKED' | 'PERMISSIONS_UPDATED';
  payload: {
    userId: number;
    reason?: RevocationReason;
  };
  timestamp: string;
}

export type SessionStreamListener = (event: SessionRealtimeEvent) => void;

export interface ISessionRevocationService {
  isTokenAuthorized(userId: number, tokenVersion: number): Promise<boolean>;
  isUserActive(userId: number): Promise<boolean>;
  syncUserState(userId: number, state: UserAccessState): Promise<void>;
  revokeUserAccess(
    userId: number,
    reason: RevocationReason,
    nextState?: UserAccessState,
  ): Promise<void>;
  notifyPermissionsUpdated(userId: number, nextState?: UserAccessState): Promise<void>;
  issueStreamTicket(userId: number): Promise<string>;
  consumeStreamTicket(ticket: string): Promise<number | null>;
  subscribeUserStream(userId: number, listener: SessionStreamListener): () => void;
  dispose(): Promise<void>;
}

const USER_STATE_KEY_PREFIX = 'auth:user_state:';
const STREAM_TICKET_PREFIX = 'auth:stream_ticket:';
const PUBSUB_CHANNEL = 'auth:session-events';
const STREAM_TICKET_TTL_SECONDS = 60;

export type UserStateLookup = (userId: number) => Promise<UserAccessState | null | undefined>;

/**
 * Coordinates immediate session revocation across API nodes and live browser SSE streams.
 * - Uses shared cache (Redis or in-memory) to validate tokenVersion & active status on every API call.
 * - Uses in-process listeners + Redis Pub/Sub (when Redis is enabled) to push instant logout events
 *   to every browser tab and device belonging to a revoked or deleted user.
 */
export class SessionRevocationService implements ISessionRevocationService {
  private readonly listeners = new Map<number, Set<SessionStreamListener>>();
  private readonly accessTtlSeconds: number;
  private subscriber: Redis | null = null;
  private pubSubInitialized = false;

  constructor(
    private readonly cacheService: ICacheService,
    private readonly lookupUserState: UserStateLookup,
  ) {
    this.accessTtlSeconds = Math.max(
      60,
      Math.ceil(parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN) / 1000),
    );
  }

  private stateKey(userId: number): string {
    return `${USER_STATE_KEY_PREFIX}${userId}`;
  }

  private ticketKey(ticket: string): string {
    return `${STREAM_TICKET_PREFIX}${ticket}`;
  }

  private ensurePubSubSubscribed(): void {
    if (this.pubSubInitialized || !(this.cacheService instanceof RedisCacheService)) {
      return;
    }
    this.pubSubInitialized = true;

    try {
      const sub = this.cacheService.getClient().duplicate();
      this.subscriber = sub;
      sub.on('message', (channel, raw) => {
        if (channel !== PUBSUB_CHANNEL) return;
        try {
          const event = JSON.parse(raw) as SessionRealtimeEvent;
          this.dispatchLocal(event);
        } catch {
          // Ignore malformed pubsub payload
        }
      });
      sub.on('error', (err) => {
        logger.warn({ err }, 'Redis session pubsub subscriber error');
      });
      void sub.subscribe(PUBSUB_CHANNEL).catch((err) => {
        logger.warn({ err }, 'Failed to subscribe to auth session pubsub channel');
      });
    } catch (err) {
      logger.warn({ err }, 'Failed to initialize Redis pubsub subscriber');
    }
  }

  private dispatchLocal(event: SessionRealtimeEvent): void {
    const userListeners = this.listeners.get(event.payload.userId);
    if (!userListeners) return;
    for (const listener of userListeners) {
      listener(event);
    }
  }

  private async publishEvent(event: SessionRealtimeEvent): Promise<void> {
    if (this.cacheService instanceof RedisCacheService) {
      try {
        await this.cacheService.getClient().publish(PUBSUB_CHANNEL, JSON.stringify(event));
        return;
      } catch (err) {
        logger.warn({ err }, 'Failed to publish session event to Redis; falling back locally');
      }
    }
    this.dispatchLocal(event);
  }

  private async resolveUserState(userId: number): Promise<UserAccessState | undefined> {
    const cached = await this.cacheService.get<UserAccessState>(this.stateKey(userId));
    if (cached) return cached;

    const lookedUp = await this.lookupUserState(userId);
    if (lookedUp === undefined) {
      // Synthetic unit/E2E container without a user store
      return undefined;
    }

    const state: UserAccessState = lookedUp ?? {
      isActive: false,
      deleted: true,
      tokenVersion: 0,
    };
    await this.cacheService.set(
      this.stateKey(userId),
      state,
      state.deleted ? 60 : this.accessTtlSeconds,
    );
    return state;
  }

  async isTokenAuthorized(userId: number, tokenVersion: number): Promise<boolean> {
    const state = await this.resolveUserState(userId);
    if (state === undefined) return true;
    return state.isActive && !state.deleted && state.tokenVersion === tokenVersion;
  }

  async isUserActive(userId: number): Promise<boolean> {
    const state = await this.resolveUserState(userId);
    if (state === undefined) return true;
    return state.isActive && !state.deleted;
  }

  async syncUserState(userId: number, state: UserAccessState): Promise<void> {
    await this.cacheService.set(this.stateKey(userId), state, this.accessTtlSeconds);
  }

  async revokeUserAccess(
    userId: number,
    reason: RevocationReason,
    nextState?: UserAccessState,
  ): Promise<void> {
    const resolvedState: UserAccessState = nextState ?? {
      isActive: false,
      deleted: reason === 'USER_DELETED',
      tokenVersion: 0,
    };

    await this.cacheService.set(this.stateKey(userId), resolvedState, this.accessTtlSeconds);

    await this.publishEvent({
      type: 'SESSION_REVOKED',
      payload: { userId, reason },
      timestamp: new Date().toISOString(),
    });
  }

  async notifyPermissionsUpdated(userId: number, nextState?: UserAccessState): Promise<void> {
    if (nextState) {
      await this.cacheService.set(this.stateKey(userId), nextState, this.accessTtlSeconds);
    } else {
      await this.cacheService.del(this.stateKey(userId));
    }

    await this.publishEvent({
      type: 'PERMISSIONS_UPDATED',
      payload: { userId },
      timestamp: new Date().toISOString(),
    });
  }

  async issueStreamTicket(userId: number): Promise<string> {
    const ticket = crypto.randomUUID();
    await this.cacheService.set(this.ticketKey(ticket), { userId }, STREAM_TICKET_TTL_SECONDS);
    return ticket;
  }

  async consumeStreamTicket(ticket: string): Promise<number | null> {
    if (!ticket) return null;
    const key = this.ticketKey(ticket);
    const data = await this.cacheService.get<{ userId: number }>(key);
    if (!data || typeof data.userId !== 'number') {
      return null;
    }
    await this.cacheService.del(key);
    return data.userId;
  }

  subscribeUserStream(userId: number, listener: SessionStreamListener): () => void {
    this.ensurePubSubSubscribed();
    let set = this.listeners.get(userId);
    if (!set) {
      set = new Set();
      this.listeners.set(userId, set);
    }
    set.add(listener);

    return () => {
      const current = this.listeners.get(userId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(userId);
      }
    };
  }

  async dispose(): Promise<void> {
    this.listeners.clear();
    if (this.subscriber) {
      try {
        await this.subscriber.quit();
      } catch {
        // Ignore quit failures on shutdown
      }
      this.subscriber = null;
    }
  }
}
