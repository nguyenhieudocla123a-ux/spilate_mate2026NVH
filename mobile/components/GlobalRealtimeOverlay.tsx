import React, { useCallback, useEffect, useRef } from 'react';
import { Image, ImageSourcePropType, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  AppNotificationItem,
  NotificationKind,
  useNotifications,
} from '@/context/NotificationContext';
import { useAppTheme } from '@/context/ThemeContext';

const NOTIF_STICKERS: Record<NotificationKind, ImageSourcePropType> = {
  WHEEL_INVITE: require('@/assets/images/stickers/capy-vip.png'),
  WHEEL_SPIN_START: require('@/assets/images/stickers/lightning-shock.png'),
  WHEEL_SPIN_RESULT: require('@/assets/images/stickers/crown-vip.png'),
  EXPENSE_CREATED: require('@/assets/images/stickers/cat-calc.png'),
  SETTLEMENT_UPDATED: require('@/assets/images/stickers/shiba-cash.png'),
  MEMBER_ADDED: require('@/assets/images/stickers/clover-angel.png'),
  GROUP_UPDATED: require('@/assets/images/stickers/octopus-boba.png'),
};

function getKindMeta(kind: NotificationKind, isDark: boolean) {
  switch (kind) {
    case 'WHEEL_SPIN_START':
      return {
        tag: 'ĐANG QUAY LIVE',
        cta: 'Xem live',
        accent: '#F43F5E',
        pillBg: isDark ? 'rgba(244, 63, 94, 0.2)' : '#FFE4E6',
        icon: 'radio' as const,
      };
    case 'WHEEL_INVITE':
      return {
        tag: 'MỜI XEM VÒNG QUAY',
        cta: 'Vào xem',
        accent: isDark ? '#A78BFA' : '#7C3AED',
        pillBg: isDark ? 'rgba(139, 92, 246, 0.2)' : 'rgba(124, 58, 237, 0.12)',
        icon: 'notifications' as const,
      };
    case 'WHEEL_SPIN_RESULT':
      return {
        tag: 'KẾT QUẢ VÒNG QUAY',
        cta: 'Xem ngay',
        accent: '#F59E0B',
        pillBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
        icon: 'trophy' as const,
      };
    case 'EXPENSE_CREATED':
      return {
        tag: 'HÓA ĐƠN MỚI',
        cta: 'Xem bill',
        accent: isDark ? '#2DD4BF' : '#00A87E',
        pillBg: isDark ? 'rgba(45, 212, 191, 0.2)' : 'rgba(0, 200, 150, 0.14)',
        icon: 'receipt' as const,
      };
    case 'SETTLEMENT_UPDATED':
      return {
        tag: 'THANH TOÁN MỚI',
        cta: 'Kiểm tra',
        accent: isDark ? '#2DD4BF' : '#00C896',
        pillBg: isDark ? 'rgba(45, 212, 191, 0.2)' : 'rgba(0, 200, 150, 0.14)',
        icon: 'checkmark-circle' as const,
      };
    case 'MEMBER_ADDED':
      return {
        tag: 'THÀNH VIÊN MỚI',
        cta: 'Xem nhóm',
        accent: isDark ? '#A78BFA' : '#7C3AED',
        pillBg: isDark ? 'rgba(139, 92, 246, 0.2)' : 'rgba(124, 58, 237, 0.12)',
        icon: 'person-add' as const,
      };
    case 'GROUP_UPDATED':
      return {
        tag: 'CẬP NHẬT NHÓM',
        cta: 'Mở nhóm',
        accent: '#0EA5E9',
        pillBg: isDark ? 'rgba(14, 165, 233, 0.2)' : '#E0F2FE',
        icon: 'notifications-outline' as const,
      };
  }
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 30) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return `${Math.floor(diffSec / 86400)} ngày trước`;
}

const BANNER_DURATION_MS = 9500;

export function GlobalRealtimeOverlay() {
  const { user } = useAuth();
  const { colors, shadowStyle, isDark } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    activeBanner,
    inboxVisible,
    closeInbox,
    markAllRead,
    markRead,
    clearAll,
    dismissBanner,
    triggerPreviewBanner,
  } = useNotifications();

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bouncy "Nhảy Từ Trên Xuống" shared values
  const dropY = useSharedValue(-210);
  const opacity = useSharedValue(0);
  const squashX = useSharedValue(0.92);
  const squashY = useSharedValue(1.06);
  const tiltDeg = useSharedValue(0);
  const bellShake = useSharedValue(0);
  const timerProgress = useSharedValue(1);

  const animateHideBanner = useCallback(() => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    dropY.value = withSequence(
      withTiming(10, { duration: 85, easing: Easing.out(Easing.quad) }),
      withTiming(-220, { duration: 220, easing: Easing.in(Easing.back(1.4)) })
    );
    opacity.value = withDelay(70, withTiming(0, { duration: 170 }));
    hideTimerRef.current = setTimeout(() => {
      dismissBanner();
    }, 305);
  }, [dismissBanner, dropY, opacity]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!activeBanner) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);

    dropY.value = -210;
    opacity.value = 0;
    squashX.value = 0.9;
    squashY.value = 1.08;
    tiltDeg.value = -3.6;
    bellShake.value = 0;
    timerProgress.value = 1;

    const raf = requestAnimationFrame(() => {
      opacity.value = withTiming(1, { duration: 150 });
      dropY.value = withSpring(0, {
        damping: 9.2,
        stiffness: 205,
        mass: 0.85,
      });
      squashX.value = withSequence(
        withDelay(110, withTiming(1.04, { duration: 95 })),
        withSpring(1, { damping: 10, stiffness: 240 })
      );
      squashY.value = withSequence(
        withDelay(110, withTiming(0.94, { duration: 95 })),
        withSpring(1, { damping: 10, stiffness: 240 })
      );
      tiltDeg.value = withSequence(
        withTiming(2.4, { duration: 160 }),
        withTiming(-1.2, { duration: 130 }),
        withSpring(0, { damping: 11, stiffness: 220 })
      );
      bellShake.value = withDelay(
        130,
        withSequence(
          withTiming(-20, { duration: 65 }),
          withTiming(20, { duration: 65 }),
          withTiming(-14, { duration: 65 }),
          withTiming(14, { duration: 65 }),
          withSpring(0, { damping: 10, stiffness: 260 })
        )
      );
      timerProgress.value = withTiming(0, {
        duration: BANNER_DURATION_MS,
        easing: Easing.linear,
      });
    });

    dismissTimerRef.current = setTimeout(() => {
      animateHideBanner();
    }, BANNER_DURATION_MS);

    return () => cancelAnimationFrame(raf);
  }, [
    activeBanner?.key,
    animateHideBanner,
    bellShake,
    dropY,
    opacity,
    squashX,
    squashY,
    tiltDeg,
    timerProgress,
  ]);

  const dropAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: dropY.value },
      { rotate: `${tiltDeg.value}deg` },
      { scaleX: squashX.value },
      { scaleY: squashY.value },
    ],
  }));

  const avatarShakeStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${bellShake.value}deg` }],
  }));

  const progressAnimStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, timerProgress.value * 100))}%`,
  }));

  const navigateForNotification = (item: AppNotificationItem) => {
    markRead(item.id);
    if (
      item.kind === 'WHEEL_INVITE' ||
      item.kind === 'WHEEL_SPIN_START' ||
      item.kind === 'WHEEL_SPIN_RESULT'
    ) {
      router.push({
        pathname: '/(tabs)/wheel',
        params: {
          groupId: item.groupId,
          live: '1',
          liveTs: String(Date.now()),
        },
      });
    } else {
      router.push({
        pathname: '/group/[id]',
        params: { id: item.groupId, name: item.groupName },
      });
    }
  };

  if (!user) return null;

  const bannerMeta = activeBanner ? getKindMeta(activeBanner.kind, isDark) : null;

  return (
    <>
      {/* Bouncy Drop-Down Notification Toast ("Nhảy từ trên xuống") */}
      {activeBanner && bannerMeta ? (
        <View
          pointerEvents="box-none"
          style={[styles.hostOverlay, { top: Math.max(insets.top, 10) + 6 }]}
        >
          <Animated.View
            style={[
              styles.dropCard,
              shadowStyle,
              {
                backgroundColor: colors.modalBg,
                borderColor: isDark ? bannerMeta.accent : 'rgba(124, 58, 237, 0.22)',
              },
              dropAnimStyle,
            ]}
          >
            <Pressable
              style={styles.dropInner}
              onPress={() => {
                const target = activeBanner;
                animateHideBanner();
                navigateForNotification(target);
              }}
            >
              <Animated.View
                style={[
                  styles.stickerBox,
                  { backgroundColor: bannerMeta.pillBg, borderColor: 'transparent' },
                  avatarShakeStyle,
                ]}
              >
                {activeBanner.avatarUrl ? (
                  <UserAvatar
                    name={activeBanner.actorName}
                    avatarUrl={activeBanner.avatarUrl}
                    size={42}
                    radius={14}
                    fontSize={16}
                  />
                ) : (
                  <Image
                    source={NOTIF_STICKERS[activeBanner.kind]}
                    style={styles.stickerImg}
                    resizeMode="contain"
                  />
                )}
                <View style={[styles.miniCornerIcon, { backgroundColor: bannerMeta.accent }]}>
                  <Ionicons name={bannerMeta.icon} size={10} color="#FFFFFF" />
                </View>
              </Animated.View>

              <View style={styles.textCol}>
                <View style={styles.tagRow}>
                  <View style={[styles.kindPill, { backgroundColor: bannerMeta.pillBg }]}>
                    <View style={[styles.kindDot, { backgroundColor: bannerMeta.accent }]} />
                    <Text style={[styles.kindPillText, { color: bannerMeta.accent }]}>
                      {bannerMeta.tag}
                    </Text>
                  </View>
                  <Text style={[styles.groupTinyText, { color: colors.textMuted }]} numberOfLines={1}>
                    {activeBanner.groupName}
                  </Text>
                </View>

                <Text style={[styles.dropMessage, { color: colors.text }]} numberOfLines={2}>
                  {activeBanner.message}
                </Text>
              </View>

              <View style={styles.rightCol}>
                <View style={[styles.ctaPill, { backgroundColor: bannerMeta.accent }]}>
                  <Text style={styles.ctaPillText}>{bannerMeta.cta}</Text>
                </View>
              </View>

              <Pressable
                hitSlop={10}
                style={[styles.closeFloatBtn, { backgroundColor: colors.surfaceSubtle }]}
                onPress={(e) => {
                  e.stopPropagation();
                  animateHideBanner();
                }}
              >
                <Ionicons name="close" size={13} color={colors.textMuted} />
              </Pressable>
            </Pressable>

            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
              <Animated.View
                style={[
                  styles.progressFill,
                  { backgroundColor: bannerMeta.accent },
                  progressAnimStyle,
                ]}
              />
            </View>
          </Animated.View>
        </View>
      ) : null}

      {/* Notification Center Modal */}
      <Modal
        visible={inboxVisible}
        transparent
        animationType="fade"
        onRequestClose={closeInbox}
      >
        <Pressable style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]} onPress={closeInbox}>
          <Pressable
            style={[
              styles.inboxSheet,
              shadowStyle,
              { backgroundColor: colors.modalBg, borderColor: colors.border },
            ]}
            onPress={() => {}}
          >
            <View style={styles.inboxHeader}>
              <View style={styles.inboxTitleRow}>
                <Text style={[styles.inboxTitle, { color: colors.text }]}>Thông báo</Text>
                {unreadCount > 0 ? (
                  <View
                    style={[
                      styles.unreadCountPill,
                      { backgroundColor: isDark ? 'rgba(244,63,94,0.22)' : '#FFE4E6' },
                    ]}
                  >
                    <Text style={styles.unreadCountText}>{unreadCount} mới</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.inboxHeaderActions}>
                <Pressable
                  hitSlop={6}
                  style={[
                    styles.testDropBtn,
                    { backgroundColor: colors.champagne100, borderColor: 'transparent' },
                  ]}
                  onPress={triggerPreviewBanner}
                >
                  <Ionicons name="eye-outline" size={12} color={colors.champagne600} />
                  <Text style={[styles.testDropText, { color: colors.champagne600 }]}>Xem thử</Text>
                </Pressable>
                <Pressable hitSlop={8} onPress={closeInbox}>
                  <Ionicons name="close-circle" size={24} color={colors.textLight} />
                </Pressable>
              </View>
            </View>

            {notifications.length > 0 ? (
              <View style={styles.inboxSubActions}>
                <Pressable hitSlop={6} onPress={markAllRead}>
                  <Text style={[styles.subActionLink, { color: colors.primaryDark }]}>Đánh dấu đã đọc</Text>
                </Pressable>
                <Pressable hitSlop={6} onPress={clearAll}>
                  <Text style={[styles.subActionClear, { color: colors.textLight }]}>Xoá tất cả</Text>
                </Pressable>
              </View>
            ) : null}

            <ScrollView
              style={styles.inboxScroll}
              contentContainerStyle={styles.inboxList}
              showsVerticalScrollIndicator={false}
            >
              {notifications.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Image
                    source={NOTIF_STICKERS.MEMBER_ADDED}
                    style={styles.emptySticker}
                    resizeMode="contain"
                  />
                  <Text style={[styles.emptyTitle, { color: colors.text }]}>Chưa có thông báo mới</Text>
                  <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                    Khi ai đó mời quay Wheel, thêm hóa đơn hoặc thanh toán, thông báo sẽ nhảy từ trên xuống ngay!
                  </Text>
                </View>
              ) : (
                notifications.map((item, idx) => {
                  const meta = getKindMeta(item.kind, isDark);
                  return (
                    <Animated.View
                      key={item.id}
                      entering={FadeInDown.delay(Math.min(idx * 35, 220)).duration(220)}
                    >
                      <Pressable
                        style={({ pressed }) => [
                          styles.notifRow,
                          {
                            backgroundColor: !item.read ? colors.champagne100 : colors.surfaceSubtle,
                            borderColor: !item.read
                              ? isDark
                                ? 'rgba(139,92,246,0.35)'
                                : '#DDD6FE'
                              : colors.border,
                          },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => {
                          closeInbox();
                          navigateForNotification(item);
                        }}
                      >
                        <View style={[styles.notifIconWrap, { backgroundColor: meta.pillBg }]}>
                          {item.avatarUrl ? (
                            <UserAvatar
                              name={item.actorName}
                              avatarUrl={item.avatarUrl}
                              size={36}
                              radius={12}
                              fontSize={14}
                            />
                          ) : (
                            <Image
                              source={NOTIF_STICKERS[item.kind]}
                              style={styles.notifRowSticker}
                              resizeMode="contain"
                            />
                          )}
                        </View>

                        <View style={styles.notifBody}>
                          <View style={styles.notifTopMeta}>
                            <Text style={[styles.notifTag, { color: meta.accent }]} numberOfLines={1}>
                              {meta.tag} · {item.groupName}
                            </Text>
                            <Text style={[styles.notifTime, { color: colors.textLight }]}>
                              {formatRelativeTime(item.createdAt)}
                            </Text>
                          </View>
                          <Text style={[styles.notifMessage, { color: colors.text }]} numberOfLines={2}>
                            {item.message}
                          </Text>
                        </View>

                        {!item.read ? (
                          <View style={[styles.unreadDot, { backgroundColor: colors.cardDark }]} />
                        ) : null}
                      </Pressable>
                    </Animated.View>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  hostOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 28,
  },
  dropCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  dropInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 11,
    paddingRight: 28,
    paddingVertical: 11,
    position: 'relative',
  },
  stickerBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stickerImg: { width: 38, height: 38 },
  miniCornerIcon: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1, minWidth: 0, gap: 3 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kindPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  kindDot: { width: 6, height: 6, borderRadius: 3 },
  kindPillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  groupTinyText: { flex: 1, fontSize: 10.5, fontWeight: '700' },
  dropMessage: { fontSize: 12.5, fontWeight: '700', lineHeight: 16.5 },
  rightCol: { flexShrink: 0, alignItems: 'flex-end', justifyContent: 'center' },
  ctaPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
  },
  ctaPillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  closeFloatBtn: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 3,
    width: '100%',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 12,
  },
  inboxSheet: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    maxHeight: '80%',
  },
  inboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inboxTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inboxTitle: { fontSize: 18, fontWeight: '800' },
  unreadCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  unreadCountText: { fontSize: 10.5, fontWeight: '800', color: '#F43F5E' },
  inboxHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  testDropBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  testDropText: { fontSize: 11, fontWeight: '700' },
  inboxSubActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  subActionLink: { fontSize: 12, fontWeight: '700' },
  subActionClear: { fontSize: 12, fontWeight: '600' },
  inboxScroll: { maxHeight: 420 },
  inboxList: { gap: 8, paddingVertical: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 18, gap: 8 },
  emptySticker: { width: 84, height: 84 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  emptySub: { fontSize: 12.5, fontWeight: '500', textAlign: 'center', lineHeight: 18 },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
  },
  notifIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifRowSticker: { width: 32, height: 32 },
  notifBody: { flex: 1, minWidth: 0, gap: 3 },
  notifTopMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  notifTag: { flex: 1, fontSize: 10, fontWeight: '800' },
  notifTime: { fontSize: 10, fontWeight: '600' },
  notifMessage: { fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pressed: { opacity: 0.84 },
});
