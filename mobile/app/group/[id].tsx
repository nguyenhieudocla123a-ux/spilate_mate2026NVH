import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '@/context/AuthContext';
import { api, GroupMemberDto, SimplifiedDebtDto } from '@/services/api';
import { useGroupRealtime } from '@/services/realtime';
import { DEMO_GROUP_EVENTS, GroupEventItem, SPLIT_TYPE_LABELS } from '@/constants/DemoEvents';
import { cardShadow, formatVnd, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

const DEMO_DEBTS: SimplifiedDebtDto[] = [
  {
    fromMemberId: 'm2',
    fromName: 'Bình',
    toMemberId: 'm1',
    toName: 'An',
    amount: 150000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload: '00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454061500005802VN62180814SplitMate DaLat6304ABCD',
  },
  {
    fromMemberId: 'm4',
    fromName: 'Dũng',
    toMemberId: 'm1',
    toName: 'An',
    amount: 200000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload: '00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454062000005802VN62180814SplitMate DaLat6304EF12',
  },
];

const MEMBERS_PREVIEW = ['An', 'Bình', 'Cường', 'Dũng'];

export default function GroupDetailScreen() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { token, user } = useAuth();
  const [tab, setTab] = useState<'expenses' | 'debts'>('expenses');
  const [events, setEvents] = useState<GroupEventItem[]>(DEMO_GROUP_EVENTS);
  const [debts, setDebts] = useState<SimplifiedDebtDto[]>(DEMO_DEBTS);
  const [members, setMembers] = useState<GroupMemberDto[]>([]);
  const [selectedDebt, setSelectedDebt] = useState<SimplifiedDebtDto | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshGroupData = useCallback(() => {
    if (!token || !id) return;
    api.listMembers(token, id).then(setMembers).catch(() => {});
    api
      .listExpenses(token, id)
      .then((list) => {
        if (list.length > 0) {
          setEvents(
            list.map((e) => ({
              id: e.id,
              groupId: id,
              title: e.title,
              totalAmount: e.totalAmount,
              splitType: e.splitType,
              paidByName: e.paidByMember?.displayName || 'Thành viên',
              dateLabel: new Date(e.createdAt).toLocaleDateString('vi-VN'),
              location: e.location || 'Chưa gắn địa điểm',
              note: e.note || '',
              receiptUrl: e.receiptUrl,
              photoUrls: [],
              splits: [],
            }))
          );
        }
      })
      .catch(() => {});
    api.getSimplifiedDebts(token, id).then(setDebts).catch(() => {});
  }, [id, token]);

  useEffect(() => {
    refreshGroupData();
  }, [refreshGroupData]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const { connected: wsConnected } = useGroupRealtime(id ? [id] : [], (ev) => {
    if (ev.groupId !== id) return;
    if (
      ev.type === 'EXPENSE_CREATED' ||
      ev.type === 'EXPENSE_PHOTOS_UPDATED' ||
      ev.type === 'SETTLEMENT_UPDATED' ||
      ev.type === 'WHEEL_SPIN_RESULT'
    ) {
      refreshGroupData();
      if (ev.message) {
        setLiveNotice(ev.message);
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = setTimeout(() => setLiveNotice(null), 4000);
      }
    }
  });

  const totalSpent = useMemo(
    () => events.reduce((sum, ev) => sum + ev.totalAmount, 0),
    [events]
  );

  const memberNames = useMemo(
    () => (members.length > 0 ? members.map((m) => m.displayName) : MEMBERS_PREVIEW),
    [members]
  );

  const getDebtRole = (d: SimplifiedDebtDto): 'PAY' | 'RECEIVE' | 'OTHER' => {
    if (user?.id && members.length > 0) {
      const myMemberIds = members.filter((m) => m.user?.id === user.id).map((m) => m.id);
      if (myMemberIds.length > 0) {
        if (myMemberIds.includes(d.fromMemberId)) return 'PAY';
        if (myMemberIds.includes(d.toMemberId)) return 'RECEIVE';
        return 'OTHER';
      }
    }
    const myName = (user?.name || '').trim().toLowerCase();
    if (myName) {
      if (d.fromName.trim().toLowerCase() === myName) return 'PAY';
      if (d.toName.trim().toLowerCase() === myName) return 'RECEIVE';
    }
    return 'OTHER';
  };

  const settleDebt = async (debt: SimplifiedDebtDto) => {
    if (token && id) {
      try {
        await api.createSettlement(token, id, {
          fromMemberId: debt.fromMemberId,
          toMemberId: debt.toMemberId,
          amount: debt.amount,
          autoConfirm: true,
        });
      } catch {
        // Ignore in demo
      }
    }
    playSfx('success');
    setDebts((prev) => prev.filter((item) => item !== debt));
    setSelectedDebt((prev) => (prev === debt ? null : prev));
  };

  const handleMarkPaid = async () => {
    if (!selectedDebt) return;
    await settleDebt(selectedDebt);
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <Stack.Screen
        options={{
          title: name || 'Chi tiết nhóm',
          headerStyle: { backgroundColor: Theme.background },
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '900', color: Theme.text },
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Group Summary Hero */}
        <Animated.View entering={FadeInDown.duration(280).springify()} style={[styles.heroWrap, cardShadow]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="grpHero" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#7C3AED" />
                <Stop offset="100%" stopColor="#00A87E" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" rx={24} fill="url(#grpHero)" />
            <Circle cx="90%" cy="15%" r="54" fill="#FFFFFF" fillOpacity="0.1" />
          </Svg>

          <View style={styles.heroInner}>
            <View style={styles.rowBetween}>
              <Text style={styles.heroKicker}>TỔNG CHI TIÊU CẢ NHÓM</Text>
              <View style={styles.heroRightPills}>
                {wsConnected ? (
                  <View style={styles.livePill}>
                    <View style={styles.liveDot} />
                    <Text style={styles.livePillText}>Live</Text>
                  </View>
                ) : null}
                <View style={styles.countPill}>
                  <Text style={styles.countPillText}>{events.length} cuộc vui</Text>
                </View>
              </View>
            </View>
            <Text style={[styles.heroTotal, styles.tabular]}>{formatVnd(totalSpent)}</Text>

            <View style={styles.memberBar}>
              <View style={styles.avatarStack}>
                {memberNames.slice(0, 5).map((m, i) => (
                  <View
                    key={`${m}-${i}`}
                    style={[
                      styles.miniAvatar,
                      {
                        backgroundColor: LUXE_SLICE_COLORS[i % LUXE_SLICE_COLORS.length],
                        marginLeft: i === 0 ? 0 : -8,
                      },
                    ]}
                  >
                    <Text style={styles.miniAvatarText}>{m[0] || '?'}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.memberNamesText} numberOfLines={1}>
                {memberNames.join(', ')}
              </Text>
            </View>
          </View>
        </Animated.View>

        {liveNotice ? (
          <View style={styles.liveBanner}>
            <Ionicons name="flash" size={14} color={Theme.primaryDark} />
            <Text style={styles.liveBannerText} numberOfLines={2}>
              {liveNotice}
            </Text>
          </View>
        ) : null}

        {/* Segmented Tabs */}
        <View style={styles.tabBar}>
          <Pressable
            style={[styles.tabBtn, tab === 'expenses' && styles.tabBtnActive]}
            onPress={() => setTab('expenses')}
          >
            <Text style={[styles.tabText, tab === 'expenses' && styles.tabTextActive]}>
              Các cuộc vui ({events.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, tab === 'debts' && styles.tabBtnActive]}
            onPress={() => setTab('debts')}
          >
            <Text style={[styles.tabText, tab === 'debts' && styles.tabTextActive]}>
              Thanh toán ({debts.length})
            </Text>
          </Pressable>
        </View>

        {tab === 'expenses' ? (
          <View style={styles.eventList}>
            {events.map((ev, idx) => {
              const allThumbs = [
                ...(ev.receiptUrl ? [{ uri: ev.receiptUrl, isBill: true }] : []),
                ...ev.photoUrls.map((u) => ({ uri: u, isBill: false })),
              ];
              return (
                <Animated.View
                  key={ev.id}
                  entering={FadeInDown.delay(idx * 60).duration(280).springify()}
                >
                  <Pressable
                    style={({ pressed }) => [styles.card, cardShadow, pressed && styles.pressed]}
                    onPress={() =>
                      router.push({
                        pathname: '/group/event/[eventId]',
                        params: { eventId: ev.id, groupId: id || 'demo-dalat' },
                      })
                    }
                  >
                    {/* Top Row: Icon + Title + Amount */}
                    <View style={styles.rowBetween}>
                      <View style={styles.expLeft}>
                        <View
                          style={[
                            styles.iconBadge,
                            {
                              backgroundColor:
                                ev.splitType === 'WHEEL' ? '#FEF3C7' : Theme.primaryLight,
                            },
                          ]}
                        >
                          <Ionicons
                            name={ev.splitType === 'WHEEL' ? 'aperture' : 'restaurant'}
                            size={19}
                            color={ev.splitType === 'WHEEL' ? '#D97706' : Theme.primaryDark}
                          />
                        </View>
                        <View style={styles.titleWrap}>
                          <Text style={styles.expTitle} numberOfLines={1}>
                            {ev.title}
                          </Text>
                          <Text style={styles.expMeta} numberOfLines={1}>
                            {ev.paidByName} ứng trước • {ev.dateLabel}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.amountCol}>
                        <Text style={[styles.expAmount, styles.tabular]}>
                          {formatVnd(ev.totalAmount)}
                        </Text>
                        <View style={styles.splitTag}>
                          <Text style={styles.splitTagText}>{SPLIT_TYPE_LABELS[ev.splitType]}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Location snippet */}
                    {ev.location ? (
                      <View style={styles.locRow}>
                        <Ionicons name="location-outline" size={13} color={Theme.textMuted} />
                        <Text style={styles.locText} numberOfLines={1}>
                          {ev.location}
                        </Text>
                      </View>
                    ) : null}

                    {/* Photo Thumbnails Strip */}
                    {allThumbs.length > 0 ? (
                      <View style={styles.thumbStrip}>
                        {allThumbs.slice(0, 3).map((th, tIdx) => (
                          <View key={tIdx} style={styles.thumbBox}>
                            <Image source={{ uri: th.uri }} style={styles.thumbImg} />
                            {th.isBill && (
                              <View style={styles.billMiniBadge}>
                                <Text style={styles.billMiniText}>Bill</Text>
                              </View>
                            )}
                          </View>
                        ))}
                        <View style={styles.detailHintWrap}>
                          <Text style={styles.detailHintText} numberOfLines={1}>
                            Chi tiết ({allThumbs.length} ảnh)
                          </Text>
                          <Ionicons name="chevron-forward" size={14} color={Theme.champagne600} />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.footerLinkRow}>
                        <Text style={styles.detailHintText}>Xem chi tiết chia tiền</Text>
                        <Ionicons name="chevron-forward" size={14} color={Theme.champagne600} />
                      </View>
                    )}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        ) : (
          <View style={styles.debtList}>
            {debts.length === 0 ? (
              <View style={[styles.card, cardShadow, styles.emptyBox]}>
                <Ionicons name="checkmark-done-circle" size={40} color={Theme.success} />
                <Text style={styles.emptyText}>Cả nhóm đã thanh toán xong hết!</Text>
              </View>
            ) : (
              debts.map((d, idx) => {
                const role = getDebtRole(d);
                return (
                  <Animated.View
                    key={`${d.fromMemberId}-${d.toMemberId}-${idx}`}
                    entering={FadeInDown.delay(idx * 60).duration(260).springify()}
                    style={[
                      styles.card,
                      cardShadow,
                      role === 'RECEIVE' && styles.cardReceive,
                      role === 'PAY' && styles.cardPay,
                    ]}
                  >
                    <View style={styles.roleRow}>
                      <View
                        style={[
                          styles.roleBadge,
                          role === 'PAY' && styles.roleBadgePay,
                          role === 'RECEIVE' && styles.roleBadgeReceive,
                          role === 'OTHER' && styles.roleBadgeOther,
                        ]}
                      >
                        <Ionicons
                          name={
                            role === 'PAY'
                              ? 'arrow-up-circle'
                              : role === 'RECEIVE'
                              ? 'arrow-down-circle'
                              : 'people-outline'
                          }
                          size={13}
                          color={
                            role === 'PAY'
                              ? '#B45309'
                              : role === 'RECEIVE'
                              ? Theme.primaryDark
                              : Theme.textMuted
                          }
                        />
                        <Text
                          style={[
                            styles.roleBadgeText,
                            role === 'PAY' && { color: '#B45309' },
                            role === 'RECEIVE' && { color: Theme.primaryDark },
                            role === 'OTHER' && { color: Theme.textMuted },
                          ]}
                        >
                          {role === 'PAY'
                            ? 'Bạn cần trả'
                            : role === 'RECEIVE'
                            ? 'Bạn sắp nhận'
                            : 'Xem hộ'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.debtAmount,
                          styles.tabular,
                          role === 'PAY' && { color: '#D97706' },
                          role === 'OTHER' && { color: Theme.text },
                        ]}
                      >
                        {role === 'RECEIVE' ? '+' : role === 'PAY' ? '-' : ''}
                        {formatVnd(d.amount)}
                      </Text>
                    </View>

                    <View style={styles.routeRow}>
                      <Text style={styles.debtRoute} numberOfLines={1}>
                        {role === 'PAY' ? 'Bạn' : d.fromName}
                      </Text>
                      <Ionicons name="arrow-forward" size={16} color={Theme.textMuted} />
                      <Text style={styles.debtRoute} numberOfLines={1}>
                        {role === 'RECEIVE' ? 'Bạn' : d.toName}
                      </Text>
                    </View>

                    {role === 'RECEIVE' ? (
                      <View style={styles.receiveActionRow}>
                        <Pressable
                          style={({ pressed }) => [styles.qrGhostBtn, pressed && styles.pressed]}
                          onPress={() => setSelectedDebt(d)}
                        >
                          <Ionicons name="qr-code-outline" size={16} color={Theme.primaryDark} />
                          <Text style={styles.qrGhostBtnText}>Hiện QR nhận tiền</Text>
                        </Pressable>
                        <Pressable
                          style={({ pressed }) => [styles.receiveConfirmBtn, pressed && styles.pressed]}
                          onPress={() => settleDebt(d)}
                        >
                          <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                          <Text style={styles.receiveConfirmText}>Đã nhận tiền</Text>
                        </Pressable>
                      </View>
                    ) : role === 'PAY' ? (
                      <Pressable
                        style={({ pressed }) => [styles.qrBtn, pressed && styles.pressed]}
                        onPress={() => setSelectedDebt(d)}
                      >
                        <Ionicons name="qr-code-outline" size={16} color={Theme.champagne300} />
                        <Text style={styles.qrBtnText}>Quét VietQR trả ngay</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={({ pressed }) => [styles.qrOtherBtn, pressed && styles.pressed]}
                        onPress={() => setSelectedDebt(d)}
                      >
                        <Ionicons name="qr-code-outline" size={15} color={Theme.textMuted} />
                        <Text style={styles.qrOtherBtnText}>Xem mã VietQR</Text>
                      </Pressable>
                    )}
                  </Animated.View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* VietQR Modal */}
      <Modal visible={!!selectedDebt} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Animated.View entering={ZoomIn.springify()} style={[styles.modalCard, cardShadow]}>
            {selectedDebt ? (
              (() => {
                const modalRole = getDebtRole(selectedDebt);
                return (
                  <>
                    <Text style={styles.modalTitle}>
                      {modalRole === 'RECEIVE'
                        ? `Mã VietQR nhận từ ${selectedDebt.fromName}`
                        : modalRole === 'PAY'
                        ? `Chuyển VietQR cho ${selectedDebt.toName}`
                        : `VietQR: ${selectedDebt.fromName} → ${selectedDebt.toName}`}
                    </Text>
                    <View style={styles.qrWrapper}>
                      <QRCode
                        value={
                          selectedDebt.vietQrPayload ||
                          `${selectedDebt.toBankShortName}:${selectedDebt.toBankAccountNo}:${selectedDebt.amount}`
                        }
                        size={190}
                      />
                    </View>
                    <View style={styles.bankPill}>
                      <Ionicons name="business-outline" size={14} color={Theme.trustBlue} />
                      <Text style={styles.qrMeta} numberOfLines={1}>
                        {selectedDebt.toName} • {selectedDebt.toBankShortName || 'Ngân hàng'} •{' '}
                        {selectedDebt.toBankAccountNo || 'Chưa có STK'}
                      </Text>
                    </View>
                    <Text style={[styles.qrAmount, styles.tabular]}>{formatVnd(selectedDebt.amount)}</Text>
                    <View style={styles.modalActions}>
                      <Pressable style={styles.cancelBtn} onPress={() => setSelectedDebt(null)}>
                        <Text style={styles.cancelText}>Đóng</Text>
                      </Pressable>
                      <Pressable
                        style={({ pressed }) => [styles.paidBtn, pressed && styles.pressed]}
                        onPress={handleMarkPaid}
                      >
                        <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.paidText}>
                          {modalRole === 'RECEIVE' ? 'Đã nhận tiền' : 'Đã chuyển khoản'}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                );
              })()
            ) : null}
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  heroWrap: { borderRadius: 24, overflow: 'hidden' },
  heroInner: { padding: 18, gap: 8 },
  heroKicker: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.8 },
  heroRightPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6EE7B7' },
  livePillText: { color: '#ECFDF5', fontSize: 10.5, fontWeight: '800' },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.primaryLight,
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  liveBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: Theme.primaryDark },
  countPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  countPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heroTotal: { fontSize: 28, fontWeight: '900', color: '#FFFFFF' },
  memberBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  miniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  memberNamesText: { flex: 1, color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    backgroundColor: Theme.card,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Theme.border,
  },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 12 },
  tabBtnActive: { backgroundColor: Theme.cardDark },
  tabText: { fontSize: 13, fontWeight: '800', color: Theme.textMuted },
  tabTextActive: { color: '#FFFFFF' },
  eventList: { gap: 12 },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  expLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleWrap: { flex: 1, minWidth: 0 },
  iconBadge: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expTitle: { fontSize: 15, fontWeight: '800', color: Theme.text },
  expMeta: { fontSize: 12, color: Theme.textMuted, marginTop: 2, fontWeight: '600' },
  amountCol: { alignItems: 'flex-end', flexShrink: 0, gap: 4 },
  expAmount: { fontSize: 15, fontWeight: '900', color: Theme.primaryDark },
  splitTag: {
    backgroundColor: Theme.champagne100,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  splitTagText: { fontSize: 10, fontWeight: '800', color: Theme.champagne600 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locText: { flex: 1, fontSize: 12, color: Theme.textMuted, fontWeight: '500' },
  thumbStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  thumbBox: {
    width: 46,
    height: 46,
    flexShrink: 0,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Theme.background,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  thumbImg: { width: '100%', height: '100%' },
  billMiniBadge: {
    position: 'absolute',
    bottom: 2,
    left: 2,
    right: 2,
    backgroundColor: 'rgba(18,19,22,0.75)',
    borderRadius: 4,
    alignItems: 'center',
    paddingVertical: 1,
  },
  billMiniText: { color: '#FDE047', fontSize: 9, fontWeight: '900' },
  detailHintWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  footerLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  detailHintText: { flexShrink: 1, fontSize: 12, fontWeight: '800', color: Theme.champagne600 },
  tabular: { fontVariant: ['tabular-nums'] },
  debtList: { gap: 10 },
  cardReceive: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F4FBF8',
  },
  cardPay: {
    borderColor: '#FDE68A',
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  roleBadgePay: { backgroundColor: '#FEF3C7' },
  roleBadgeReceive: { backgroundColor: Theme.primaryLight },
  roleBadgeOther: { backgroundColor: '#F1F5F9' },
  roleBadgeText: { fontSize: 11, fontWeight: '800' },
  emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyText: { fontSize: 14, fontWeight: '700', color: Theme.textMuted },
  routeRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  debtRoute: { flexShrink: 1, fontSize: 15, fontWeight: '800', color: Theme.text },
  debtAmount: { flexShrink: 0, fontSize: 16, fontWeight: '900', color: Theme.primaryDark },
  receiveActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  qrGhostBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Theme.primary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrGhostBtnText: { color: Theme.primaryDark, fontSize: 12.5, fontWeight: '800' },
  receiveConfirmBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiveConfirmText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  qrBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Theme.cardDark,
    borderBottomWidth: 3,
    borderBottomColor: '#5B21B6',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBtnText: { color: Theme.champagne300, fontSize: 13, fontWeight: '800' },
  qrOtherBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrOtherBtnText: { color: Theme.textMuted, fontSize: 12.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Theme.card,
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: Theme.text },
  qrWrapper: { padding: 14, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 2, borderColor: Theme.border },
  bankPill: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.background,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  qrMeta: { flexShrink: 1, fontSize: 12, color: Theme.text, fontWeight: '700' },
  qrAmount: { fontSize: 22, fontWeight: '900', color: Theme.primaryDark },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Theme.border,
  },
  cancelText: { fontWeight: '700', color: Theme.textMuted },
  paidBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
  },
  paidText: { fontWeight: '800', color: '#FFFFFF' },
  pressed: { opacity: 0.85 },
});
