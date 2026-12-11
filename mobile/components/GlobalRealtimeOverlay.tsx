import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useSegments } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { api, GroupDto } from '@/services/api';
import { realtimeManager, useGroupRealtime } from '@/services/realtime';
import { playSfx } from '@/services/sound';
import { cardShadow, Theme } from '@/constants/Theme';

interface LiveWheelInvite {
  key: number;
  groupId: string;
  groupName: string;
  actorName: string;
  hostAvatarUrl?: string;
  isSpinningNow: boolean;
}

export function GlobalRealtimeOverlay() {
  const { token, user } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [invite, setInvite] = useState<LiveWheelInvite | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const translateY = useSharedValue(-160);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.94);

  const loadAllGroups = useCallback(() => {
    if (!token) {
      setGroups([]);
      return;
    }
    api
      .listGroups(token)
      .then((list) => setGroups(list))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    loadAllGroups();
  }, [loadAllGroups, segments]);

  useEffect(() => {
    if (!token) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') loadAllGroups();
    });
    const timer = setInterval(loadAllGroups, 15000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [token, loadAllGroups]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  const hideBanner = useCallback(() => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    translateY.value = withTiming(-160, { duration: 220, easing: Easing.in(Easing.cubic) });
    opacity.value = withTiming(0, { duration: 180 });
    hideTimerRef.current = setTimeout(() => {
      setInvite(null);
    }, 220);
  }, [opacity, translateY]);

  const showBanner = useCallback(
    (next: LiveWheelInvite) => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setInvite(next);
      playSfx('pop');

      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = setTimeout(() => {
        hideBanner();
      }, 12000);
    },
    [hideBanner]
  );

  useEffect(() => {
    if (!invite) return;
    translateY.value = -160;
    opacity.value = 0;
    scale.value = 0.94;
    const raf = requestAnimationFrame(() => {
      translateY.value = withSpring(0, { damping: 14, stiffness: 170, mass: 0.9 });
      opacity.value = withTiming(1, { duration: 220 });
      scale.value = withSpring(1, { damping: 13, stiffness: 190 });
    });
    return () => cancelAnimationFrame(raf);
  }, [invite?.key, opacity, scale, translateY]);

  const groupIds = useMemo(() => groups.map((g) => g.id), [groups]);
  const isOnWheelTab = (segments as readonly string[]).includes('wheel');

  useGroupRealtime(groupIds, (ev) => {
    if (!token || !user) return;
    if (
      ev.type === 'CONNECTED' ||
      ev.type === 'GROUP_CREATED' ||
      ev.type === 'GROUP_UPDATED' ||
      ev.type === 'GROUP_DELETED' ||
      ev.type === 'MEMBER_ADDED'
    ) {
      loadAllGroups();
      return;
    }

    if ((ev.type === 'WHEEL_INVITE' || ev.type === 'WHEEL_SPIN_START') && ev.groupId) {
      const watchingSameRoom = isOnWheelTab && realtimeManager.getActiveWheelGroupId() === ev.groupId;
      if (watchingSameRoom) return;

      const matchedGroup = groups.find((g) => g.id === ev.groupId);
      const groupName = ev.groupName || matchedGroup?.name || 'nhóm của bạn';
      const actorName = ev.actorName || 'Thành viên';

      showBanner({
        key: Date.now(),
        groupId: ev.groupId,
        groupName,
        actorName,
        hostAvatarUrl: ev.hostAvatarUrl,
        isSpinningNow: ev.type === 'WHEEL_SPIN_START',
      });

      if (!ev.hostAvatarUrl && token) {
        api
          .listMembers(token, ev.groupId)
          .then((members) => {
            const match = members.find(
              (m) => m.displayName.trim().toLowerCase() === actorName.trim().toLowerCase()
            );
            const avatar = match?.user?.avatarUrl;
            if (avatar) {
              setInvite((prev) =>
                prev && prev.groupId === ev.groupId && prev.actorName === actorName
                  ? { ...prev, hostAvatarUrl: avatar }
                  : prev
              );
            }
          })
          .catch(() => {});
      }
    }
  });

  const bannerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
    opacity: opacity.value,
  }));

  if (!user || !invite) return null;

  const handleWatch = () => {
    const targetId = invite.groupId;
    hideBanner();
    router.push({ pathname: '/(tabs)/wheel', params: { groupId: targetId } });
  };

  return (
    <View pointerEvents="box-none" style={[styles.hostOverlay, { top: Math.max(insets.top, 10) + 6 }]}>
      <Animated.View style={[styles.cardWrap, cardShadow, bannerAnimStyle]}>
        <Pressable style={styles.cardInner} onPress={handleWatch}>
          <UserAvatar
            name={invite.actorName}
            avatarUrl={invite.hostAvatarUrl || undefined}
            size={42}
            radius={21}
            fontSize={16}
          />
          <View style={styles.textCol}>
            <View style={styles.liveTag}>
              <View style={styles.liveDot} />
              <Text style={styles.liveTagText}>
                {invite.isSpinningNow ? 'ĐANG QUAY TRỰC TIẾP' : 'MỜI XEM VÒNG QUAY'}
              </Text>
            </View>
            <Text style={styles.title} numberOfLines={2}>
              {invite.actorName} vừa quay nhóm {invite.groupName}
            </Text>
            <Text style={styles.subHint} numberOfLines={1}>
              Chạm để vào xem live ngay
            </Text>
          </View>
          <View style={styles.watchBadge}>
            <Ionicons name="radio" size={14} color="#FFFFFF" />
            <Text style={styles.watchBadgeText}>Xem</Text>
          </View>
          <Pressable
            style={styles.closeBtn}
            onPress={(e) => {
              e.stopPropagation();
              hideBanner();
            }}
          >
            <Ionicons name="close" size={15} color="#CBD5E1" />
          </Pressable>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  hostOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 24,
  },
  cardWrap: {
    backgroundColor: '#1E1B4B',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#8B5CF6',
    overflow: 'hidden',
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textCol: { flex: 1, minWidth: 0, gap: 2 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#34D399' },
  liveTagText: { fontSize: 9.5, fontWeight: '900', color: '#6EE7B7', letterSpacing: 0.7 },
  title: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },
  subHint: { fontSize: 11, fontWeight: '600', color: '#C4B5FD' },
  watchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.primary,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 99,
  },
  watchBadgeText: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
