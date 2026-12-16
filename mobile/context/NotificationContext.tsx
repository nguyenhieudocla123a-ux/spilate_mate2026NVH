import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSegments } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { api, GroupDto } from '@/services/api';
import { realtimeManager, useGroupRealtime } from '@/services/realtime';
import { playSfx } from '@/services/sound';

export type NotificationKind =
  | 'WHEEL_INVITE'
  | 'WHEEL_SPIN_START'
  | 'WHEEL_SPIN_RESULT'
  | 'EXPENSE_CREATED'
  | 'SETTLEMENT_UPDATED'
  | 'MEMBER_ADDED'
  | 'GROUP_UPDATED';

export interface AppNotificationItem {
  id: string;
  key: number;
  kind: NotificationKind;
  groupId: string;
  groupName: string;
  actorName: string;
  avatarUrl?: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

interface NotificationContextValue {
  notifications: AppNotificationItem[];
  unreadCount: number;
  activeBanner: AppNotificationItem | null;
  inboxVisible: boolean;
  openInbox: () => void;
  closeInbox: () => void;
  markAllRead: () => void;
  markRead: (id: string) => void;
  clearAll: () => void;
  dismissBanner: () => void;
  triggerPreviewBanner: () => void;
  refreshNotifications: () => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  activeBanner: null,
  inboxVisible: false,
  openInbox: () => {},
  closeInbox: () => {},
  markAllRead: () => {},
  markRead: () => {},
  clearAll: () => {},
  dismissBanner: () => {},
  triggerPreviewBanner: () => {},
  refreshNotifications: () => {},
});

function normalizeActionToKind(action: string): NotificationKind {
  switch (action) {
    case 'WHEEL_INVITE':
      return 'WHEEL_INVITE';
    case 'WHEEL_SPIN_START':
      return 'WHEEL_SPIN_START';
    case 'WHEEL_SPIN_RESULT':
      return 'WHEEL_SPIN_RESULT';
    case 'SETTLEMENT_CREATED':
    case 'SETTLEMENT_UPDATED':
      return 'SETTLEMENT_UPDATED';
    case 'MEMBER_ADDED':
      return 'MEMBER_ADDED';
    case 'GROUP_UPDATED':
      return 'GROUP_UPDATED';
    default:
      return 'EXPENSE_CREATED';
  }
}

function buildTitleForKind(kind: NotificationKind, groupName: string): string {
  switch (kind) {
    case 'WHEEL_INVITE':
      return `Mời xem vòng quay · ${groupName}`;
    case 'WHEEL_SPIN_START':
      return `Đang quay trực tiếp · ${groupName}`;
    case 'WHEEL_SPIN_RESULT':
      return `Chốt kết quả vòng quay · ${groupName}`;
    case 'EXPENSE_CREATED':
      return `Hóa đơn mới · ${groupName}`;
    case 'SETTLEMENT_UPDATED':
      return `Thanh toán mới · ${groupName}`;
    case 'MEMBER_ADDED':
      return `Thành viên mới · ${groupName}`;
    case 'GROUP_UPDATED':
      return `Cập nhật nhóm · ${groupName}`;
  }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const segments = useSegments();
  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [activeBanner, setActiveBanner] = useState<AppNotificationItem | null>(null);
  const [inboxVisible, setInboxVisible] = useState(false);

  const readIdsRef = useRef<Set<string>>(new Set());
  const recentFingerprintsRef = useRef<Map<string, number>>(new Map());
  const initialHydratedRef = useRef(false);

  const loadGroupsAndHistory = useCallback(async () => {
    if (!token || !user) {
      setGroups([]);
      setNotifications([]);
      setActiveBanner(null);
      initialHydratedRef.current = false;
      return;
    }

    try {
      const groupList = await api.listGroups(token);
      setGroups(groupList);

      let mapped: AppNotificationItem[] = [];
      try {
        const list = await api.listNotifications(token);
        mapped = list.map((item, idx) => {
          const kind = normalizeActionToKind(item.action);
          return {
            id: item.id,
            key: idx + 1,
            kind,
            groupId: item.groupId,
            groupName: item.groupName || 'Nhóm',
            actorName: item.actorName || 'Thành viên',
            title: buildTitleForKind(kind, item.groupName || 'Nhóm'),
            message: item.message,
            createdAt: item.createdAt,
            read: initialHydratedRef.current ? readIdsRef.current.has(item.id) : true,
          };
        });
      } catch {
        // Fallback when backend hasn't restarted yet: aggregate per-group /activities
        const perGroup = await Promise.all(
          groupList.slice(0, 8).map(async (g) => {
            try {
              const acts = await api.listGroupActivities(token, g.id);
              return acts.slice(0, 6).map((a, idx) => {
                const kind = normalizeActionToKind(a.action);
                return {
                  id: a.id,
                  key: idx + 1,
                  kind,
                  groupId: g.id,
                  groupName: g.name,
                  actorName: a.actorName || 'Thành viên',
                  title: buildTitleForKind(kind, g.name),
                  message: a.description,
                  createdAt: a.createdAt,
                  read: initialHydratedRef.current ? readIdsRef.current.has(a.id) : true,
                };
              });
            } catch {
              return [];
            }
          })
        );
        mapped = perGroup
          .flat()
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 30);
      }

      if (!initialHydratedRef.current) {
        mapped.forEach((m) => readIdsRef.current.add(m.id));
        initialHydratedRef.current = true;
      }

      setNotifications((prev) => {
        const liveOnly = prev.filter((p) => p.id.startsWith('live-'));
        const existingIds = new Set(liveOnly.map((p) => p.id));
        const merged = [...liveOnly, ...mapped.filter((m) => !existingIds.has(m.id))];
        return merged
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 35);
      });
    } catch {
      // Keep current notifications on transient network error
    }
  }, [token, user]);

  useEffect(() => {
    loadGroupsAndHistory();
  }, [loadGroupsAndHistory]);

  useEffect(() => {
    if (!token || !user) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') loadGroupsAndHistory();
    });
    const timer = setInterval(loadGroupsAndHistory, 18000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [token, user, loadGroupsAndHistory]);

  const groupIds = useMemo(() => groups.map((g) => g.id), [groups]);
  const isOnWheelTab = (segments as readonly string[]).includes('wheel');

  useGroupRealtime(groupIds, (ev) => {
    if (!token || !user) return;
    if (
      ev.type === 'CONNECTED' ||
      ev.type === 'GROUP_CREATED' ||
      ev.type === 'GROUP_DELETED'
    ) {
      loadGroupsAndHistory();
      return;
    }

    const supported: RealtimeEventToKind | null = mapRealtimeType(ev.type);
    if (!supported || !ev.groupId) return;

    if (ev.type === 'MEMBER_ADDED' || ev.type === 'GROUP_UPDATED') {
      loadGroupsAndHistory();
    }

    const matchedGroup = groups.find((g) => g.id === ev.groupId);
    const groupName = ev.groupName || matchedGroup?.name || 'nhóm của bạn';
    const actorName = ev.actorName || 'Thành viên';
    const rawPayload = (ev as unknown as { payload?: Record<string, unknown> }).payload;
    const payloadAvatar =
      typeof rawPayload?.hostAvatarUrl === 'string' && rawPayload.hostAvatarUrl
        ? rawPayload.hostAvatarUrl
        : undefined;

    const fingerprint = `${supported}|${ev.groupId}|${actorName}|${ev.winnerName || ''}`;
    const now = Date.now();
    const prevTime = recentFingerprintsRef.current.get(fingerprint) || 0;
    if (now - prevTime < 2500) {
      return;
    }
    recentFingerprintsRef.current.set(fingerprint, now);

    const defaultMsg =
      supported === 'WHEEL_SPIN_START'
        ? `${actorName} đang quay vòng quay trực tiếp ở ${groupName}! Chạm để vào xem ngay!`
        : supported === 'WHEEL_INVITE'
        ? `${actorName} mời bạn vào xem vòng quay trực tiếp ở ${groupName}!`
        : ev.message || `${actorName} vừa cập nhật trong nhóm ${groupName}`;

    const isSelf =
      Boolean(user.name) && actorName.trim().toLowerCase() === user.name.trim().toLowerCase();

    const item: AppNotificationItem = {
      id: `live-${now}-${Math.random().toString(36).slice(2, 6)}`,
      key: now,
      kind: supported,
      groupId: ev.groupId,
      groupName,
      actorName,
      avatarUrl: ev.hostAvatarUrl || payloadAvatar,
      title: buildTitleForKind(supported, groupName),
      message: defaultMsg,
      createdAt: ev.timestamp || new Date().toISOString(),
      read: isSelf,
    };

    if (isSelf) {
      readIdsRef.current.add(item.id);
    }

    setNotifications((prev) => [item, ...prev].slice(0, 35));

    // Hydrate sender avatar asynchronously if missing
    if (!item.avatarUrl && token) {
      api
        .listMembers(token, ev.groupId)
        .then((members) => {
          const match = members.find(
            (m) => m.displayName.trim().toLowerCase() === actorName.trim().toLowerCase()
          );
          const avatar = match?.user?.avatarUrl;
          if (avatar) {
            setNotifications((prev) =>
              prev.map((n) => (n.id === item.id ? { ...n, avatarUrl: avatar } : n))
            );
            setActiveBanner((prev) => (prev && prev.id === item.id ? { ...prev, avatarUrl: avatar } : prev));
          }
        })
        .catch(() => {});
    }

    // Decide whether to pop the bouncy drop-down banner from top
    const watchingSameWheelRoom =
      (supported === 'WHEEL_INVITE' || supported === 'WHEEL_SPIN_START' || supported === 'WHEEL_SPIN_RESULT') &&
      isOnWheelTab &&
      realtimeManager.getActiveWheelGroupId() === ev.groupId;

    if (!isSelf && !watchingSameWheelRoom) {
      playSfx('pop');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setActiveBanner(item);
    }
  });

  const markRead = useCallback((id: string) => {
    readIdsRef.current.add(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => {
      prev.forEach((n) => readIdsRef.current.add(n.id));
      return prev.map((n) => ({ ...n, read: true }));
    });
  }, []);

  const clearAll = useCallback(() => {
    setNotifications((prev) => {
      prev.forEach((n) => readIdsRef.current.add(n.id));
      return [];
    });
  }, []);

  const openInbox = useCallback(() => {
    playSfx('pop');
    setInboxVisible(true);
  }, []);

  const closeInbox = useCallback(() => {
    setInboxVisible(false);
  }, []);

  const dismissBanner = useCallback(() => {
    setActiveBanner(null);
  }, []);

  const triggerPreviewBanner = useCallback(() => {
    const firstGroup = groups[0];
    const gId = firstGroup?.id || 'demo-dalat';
    const gName = firstGroup?.name || 'Đà Lạt 2026';
    const now = Date.now();
    const sample: AppNotificationItem = {
      id: `live-preview-${now}`,
      key: now,
      kind: 'WHEEL_INVITE',
      groupId: gId,
      groupName: gName,
      actorName: 'Matey 🐱',
      title: `Mời xem vòng quay · ${gName}`,
      message: `Cả nhóm đang tụ họp ở phòng quay ${gName}! Chạm để vào xem trực tiếp ngay!`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    setInboxVisible(false);
    setNotifications((prev) => [sample, ...prev].slice(0, 35));
    playSfx('pop');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTimeout(() => {
      setActiveBanner(sample);
    }, 180);
  }, [groups]);

  const unreadCount = useMemo(
    () => notifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      activeBanner,
      inboxVisible,
      openInbox,
      closeInbox,
      markAllRead,
      markRead,
      clearAll,
      dismissBanner,
      triggerPreviewBanner,
      refreshNotifications: loadGroupsAndHistory,
    }),
    [
      notifications,
      unreadCount,
      activeBanner,
      inboxVisible,
      openInbox,
      closeInbox,
      markAllRead,
      markRead,
      clearAll,
      dismissBanner,
      triggerPreviewBanner,
      loadGroupsAndHistory,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

type RealtimeEventToKind = NotificationKind;

function mapRealtimeType(type: string): RealtimeEventToKind | null {
  switch (type) {
    case 'WHEEL_INVITE':
      return 'WHEEL_INVITE';
    case 'WHEEL_SPIN_START':
      return 'WHEEL_SPIN_START';
    case 'WHEEL_SPIN_RESULT':
      return 'WHEEL_SPIN_RESULT';
    case 'EXPENSE_CREATED':
      return 'EXPENSE_CREATED';
    case 'SETTLEMENT_UPDATED':
      return 'SETTLEMENT_UPDATED';
    case 'MEMBER_ADDED':
      return 'MEMBER_ADDED';
    case 'GROUP_UPDATED':
      return 'GROUP_UPDATED';
    default:
      return null;
  }
}

export function useNotifications() {
  return useContext(NotificationContext);
}
