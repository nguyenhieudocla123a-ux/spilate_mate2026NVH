import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { API_BASE_URL } from './api';

export type RealtimeEventType =
  | 'CONNECTED'
  | 'PONG'
  | 'EXPENSE_CREATED'
  | 'EXPENSE_PHOTOS_UPDATED'
  | 'SETTLEMENT_UPDATED'
  | 'MEMBER_ADDED'
  | 'MEMBER_REMOVED'
  | 'GROUP_CREATED'
  | 'GROUP_UPDATED'
  | 'GROUP_DELETED'
  | 'WHEEL_INVITE'
  | 'WHEEL_VIEWERS_UPDATED'
  | 'WHEEL_SPIN_START'
  | 'WHEEL_SPIN_RESULT'
  | 'WHEEL_REACTION'
  | 'WHEEL_STATE_SYNC'
  | 'WHEEL_END';

export interface WheelViewer {
  sessionId: string;
  userId?: string;
  name: string;
  avatarUrl?: string;
}

export interface RealtimeEvent {
  type: RealtimeEventType;
  groupId?: string;
  groupName?: string;
  eventId?: string;
  eventTitle?: string;
  actorName?: string;
  hostAvatarUrl?: string;
  message?: string;
  billMode?: string;
  customPercent?: string;
  winnerName?: string;
  extraSpins?: number;
  stopAngleDeg?: number;
  durationMs?: number;
  elapsedMs?: number;
  weights?: Record<string, number>;
  excludedMembers?: string[];
  closeWinnerModal?: boolean;
  lockReason?: string;
  viewers?: WheelViewer[];
  emoji?: string;
  timestamp?: string;
}

export interface WheelReactionPayload {
  groupId: string;
  actorName: string;
  hostAvatarUrl?: string;
  emoji: string;
  message?: string;
}

export interface WheelSpinBroadcast {
  groupId: string;
  groupName?: string;
  eventId?: string;
  eventTitle?: string;
  hostAvatarUrl?: string;
  spinnerName: string;
  billMode: string;
  customPercent: string;
  winnerName: string;
  extraSpins: number;
  stopAngleDeg: number;
  durationMs?: number;
  weights?: Record<string, number>;
  excludedMembers?: string[];
}

export interface WheelInvitePayload {
  groupId: string;
  groupName: string;
  eventId?: string;
  eventTitle?: string;
  hostName: string;
  hostAvatarUrl?: string;
}

export interface WheelJoinPayload {
  groupId: string;
  userId?: string;
  userName: string;
  avatarUrl?: string;
}

function resolveWsUrl(): string {
  const wsOrigin = API_BASE_URL.replace(/^https:/i, 'wss:')
    .replace(/^http:/i, 'ws:')
    .replace(/\/api\/?$/, '');
  return `${wsOrigin}/ws/groups`;
}

type EventListener = (ev: RealtimeEvent) => void;
type ConnListener = (connected: boolean) => void;

function safeWsAvatar(avatarUrl?: string): string | undefined {
  if (!avatarUrl || avatarUrl.startsWith('data:') || avatarUrl.length > 1024) {
    return undefined;
  }
  return avatarUrl;
}

class GroupRealtimeManager {
  private ws: WebSocket | null = null;
  private connected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryDelayMs = 2000;
  private active = false;

  private readonly eventListeners = new Set<EventListener>();
  private readonly connListeners = new Set<ConnListener>();
  private readonly subRefCounts = new Map<string, number>();
  private activeWheelJoin: WheelJoinPayload | null = null;
  private recentSpins = new Map<string, { event: RealtimeEvent; receivedAt: number }>();

  isConnected(): boolean {
    return this.connected;
  }

  getActiveWheelGroupId(): string | null {
    return this.activeWheelJoin?.groupId ?? null;
  }

  consumeRecentSpin(groupId: string): { event: RealtimeEvent; elapsedMs: number } | null {
    const entry = this.recentSpins.get(groupId);
    if (!entry) return null;
    this.recentSpins.delete(groupId);
    const serverElapsed = typeof entry.event.elapsedMs === 'number' ? entry.event.elapsedMs : 0;
    const elapsedMs = serverElapsed + (Date.now() - entry.receivedAt);
    const maxWindow = Math.max(4500, (entry.event.durationMs || 3800) + 1200);
    if (elapsedMs > maxWindow) return null;
    return { event: entry.event, elapsedMs };
  }

  reconnectIfNeeded(): void {
    if (this.active) {
      this.ensureConnected();
    }
  }

  subscribeGroups(groupIds: string[]): () => void {
    const cleanIds = Array.from(new Set(groupIds.map((g) => g.trim()).filter(Boolean)));
    for (const id of cleanIds) {
      this.subRefCounts.set(id, (this.subRefCounts.get(id) || 0) + 1);
    }
    this.active = true;
    this.ensureConnected();
    this.flushSubscriptions();

    return () => {
      for (const id of cleanIds) {
        const next = (this.subRefCounts.get(id) || 1) - 1;
        if (next <= 0) {
          this.subRefCounts.delete(id);
        } else {
          this.subRefCounts.set(id, next);
        }
      }
    };
  }

  addEventListener(fn: EventListener): () => void {
    this.eventListeners.add(fn);
    return () => {
      this.eventListeners.delete(fn);
    };
  }

  addConnectionListener(fn: ConnListener): () => void {
    this.connListeners.add(fn);
    fn(this.connected);
    return () => {
      this.connListeners.delete(fn);
    };
  }

  sendWheelSpinStart(payload: WheelSpinBroadcast): void {
    this.sendJson({
      type: 'WHEEL_SPIN_START',
      ...payload,
      hostAvatarUrl: safeWsAvatar(payload.hostAvatarUrl),
    });
  }

  sendWheelInvite(payload: WheelInvitePayload): void {
    this.sendJson({
      type: 'WHEEL_INVITE',
      ...payload,
      hostAvatarUrl: safeWsAvatar(payload.hostAvatarUrl),
    });
  }

  sendWheelReaction(payload: WheelReactionPayload): void {
    this.sendJson({
      type: 'WHEEL_REACTION',
      ...payload,
      hostAvatarUrl: safeWsAvatar(payload.hostAvatarUrl),
    });
  }

  joinWheelRoom(payload: WheelJoinPayload): void {
    const cleanPayload: WheelJoinPayload = {
      ...payload,
      avatarUrl: safeWsAvatar(payload.avatarUrl),
    };
    this.activeWheelJoin = cleanPayload;
    this.active = true;
    this.ensureConnected();
    this.sendJson({
      type: 'WHEEL_JOIN',
      ...cleanPayload,
    });
  }

  leaveWheelRoom(groupId: string): void {
    if (this.activeWheelJoin?.groupId === groupId) {
      this.activeWheelJoin = null;
    }
    this.sendJson({
      type: 'WHEEL_LEAVE',
      groupId,
    });
  }

  sendWheelEnd(groupId: string, actorName: string): void {
    if (this.activeWheelJoin?.groupId === groupId) {
      this.activeWheelJoin = null;
    }
    this.sendJson({
      type: 'WHEEL_END',
      groupId,
      actorName,
    });
  }

  sendWheelStateSync(payload: {
    groupId: string;
    eventId?: string;
    eventTitle?: string;
    excludedMembers: string[];
    weights: Record<string, number>;
    billMode: string;
    customPercent: string;
    closeWinnerModal?: boolean;
    lockReason?: string;
  }): void {
    this.sendJson({
      type: 'WHEEL_STATE_SYNC',
      ...payload,
    });
  }

  private ensureConnected(): void {
    if (!this.active) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const url = resolveWsUrl();
      console.log('[SplitMate-WS] connecting', url);
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        console.log('[SplitMate-WS] open', url);
        this.retryDelayMs = 2000;
        this.setConnected(true);
        this.flushSubscriptions();
        if (this.activeWheelJoin) {
          this.sendJson({
            type: 'WHEEL_JOIN',
            ...this.activeWheelJoin,
          });
        }
        this.startHeartbeat();
      };

      socket.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as RealtimeEvent;
          if (parsed?.type === 'WHEEL_SPIN_START' && parsed.groupId) {
            this.recentSpins.set(parsed.groupId, { event: parsed, receivedAt: Date.now() });
          }
          if (parsed?.type && parsed.type !== 'PONG') {
            this.eventListeners.forEach((fn) => fn(parsed));
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      socket.onerror = (err) => {
        console.warn('[SplitMate-WS] error', err);
      };

      socket.onclose = (evt) => {
        console.log('[SplitMate-WS] close', evt?.code, evt?.reason);
        this.stopHeartbeat();
        if (this.ws === socket) {
          this.ws = null;
        }
        this.setConnected(false);
        this.scheduleReconnect();
      };
    } catch {
      this.setConnected(false);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.active || this.eventListeners.size === 0 || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.retryDelayMs = Math.min(8000, this.retryDelayMs + 1500);
      this.ensureConnected();
    }, this.retryDelayMs);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => {
      this.sendJson({ type: 'PING' });
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private flushSubscriptions(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const ids = Array.from(this.subRefCounts.keys());
    if (ids.length === 0) return;
    this.sendJson({ type: 'SUBSCRIBE', groupIds: ids });
  }

  private sendJson(data: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(data));
      } catch {
        // Ignore transient send error
      }
    }
  }

  private setConnected(val: boolean): void {
    if (this.connected === val) return;
    this.connected = val;
    this.connListeners.forEach((fn) => fn(val));
  }
}

export const realtimeManager = new GroupRealtimeManager();

export function useGroupRealtime(
  groupIds: string[],
  onEvent?: (ev: RealtimeEvent) => void
): {
  connected: boolean;
  sendWheelSpinStart: (payload: WheelSpinBroadcast) => void;
} {
  const [connected, setConnected] = useState(realtimeManager.isConnected());
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  const idsKey = groupIds.join('|');

  useEffect(() => {
    const unsubConn = realtimeManager.addConnectionListener(setConnected);
    const unsubEvents = realtimeManager.addEventListener((ev) => {
      cbRef.current?.(ev);
    });
    const unsubGroups = realtimeManager.subscribeGroups(groupIds);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        realtimeManager.reconnectIfNeeded();
      }
    });

    return () => {
      unsubConn();
      unsubEvents();
      unsubGroups();
      appSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  return {
    connected,
    sendWheelSpinStart: (payload) => realtimeManager.sendWheelSpinStart(payload),
  };
}
