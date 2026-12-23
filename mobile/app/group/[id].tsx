import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { appAlert } from '@/components/AppDialog';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api, GroupMemberDto, SimplifiedDebtDto, UserDto } from '@/services/api';
import { useGroupRealtime } from '@/services/realtime';
import { DEMO_GROUP_EVENTS, GroupEventItem, SPLIT_TYPE_LABELS } from '@/constants/DemoEvents';
import { formatVnd, Theme, VIETNAM_BANKS } from '@/constants/Theme';
import { buildVietQrPayload } from '@/utils/vietqr';

const DEMO_DEBTS: SimplifiedDebtDto[] = [
  {
    fromMemberId: 'm2',
    fromName: 'Bình',
    toMemberId: 'm1',
    toName: 'An',
    amount: 150000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload:
      buildVietQrPayload({
        bankBin: '970436',
        accountNo: '1012345678',
        amount: 150000,
        description: 'SplitMate Da Lat 2026',
      }) || '',
  },
  {
    fromMemberId: 'm4',
    fromName: 'Dũng',
    toMemberId: 'm1',
    toName: 'An',
    amount: 200000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload:
      buildVietQrPayload({
        bankBin: '970436',
        accountNo: '1012345678',
        amount: 200000,
        description: 'SplitMate Da Lat 2026',
      }) || '',
  },
];

const MEMBERS_PREVIEW = ['An', 'Bình', 'Cường', 'Dũng'];

export default function GroupDetailScreen() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { token, user } = useAuth();
  const { colors, shadowStyle, isDark } = useAppTheme();
  const [tab, setTab] = useState<'expenses' | 'debts'>('expenses');
  const [events, setEvents] = useState<GroupEventItem[]>(DEMO_GROUP_EVENTS);
  const [debts, setDebts] = useState<SimplifiedDebtDto[]>(DEMO_DEBTS);
  const [members, setMembers] = useState<GroupMemberDto[]>([]);
  const [selectedDebt, setSelectedDebt] = useState<SimplifiedDebtDto | null>(null);
  const [groupTitle, setGroupTitle] = useState(name || 'Chi tiết nhóm');
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [availableUsers, setAvailableUsers] = useState<UserDto[]>([]);
  const [addingMember, setAddingMember] = useState(false);
  const [showManageGroup, setShowManageGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState(name || '');
  const [savingGroup, setSavingGroup] = useState(false);
  const [selectedMemberAction, setSelectedMemberAction] = useState<GroupMemberDto | null>(null);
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
    if (ev.type === 'GROUP_DELETED') {
      router.replace('/(tabs)');
      return;
    }
    if (
      ev.type === 'EXPENSE_CREATED' ||
      ev.type === 'EXPENSE_PHOTOS_UPDATED' ||
      ev.type === 'SETTLEMENT_UPDATED' ||
      ev.type === 'MEMBER_ADDED' ||
      ev.type === 'MEMBER_REMOVED' ||
      ev.type === 'GROUP_UPDATED' ||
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

  const isRealGroup = Boolean(id && !id.startsWith('demo-'));
  const isCurrentUserMember = useMemo(() => {
    if (!user) return false;
    return members.some(
      (m) =>
        (m.user?.id && m.user.id === user.id) ||
        m.displayName.trim().toLowerCase() === user.name.trim().toLowerCase()
    );
  }, [members, user]);

  const isGroupAdmin = useMemo(() => {
    if (!user) return false;
    return members.some(
      (m) =>
        m.role === 'ADMIN' &&
        ((m.user?.id && m.user.id === user.id) ||
          m.displayName.trim().toLowerCase() === user.name.trim().toLowerCase())
    );
  }, [members, user]);

  const handleJoinGroupSelf = async () => {
    if (!token || !id || !isRealGroup || addingMember) return;
    try {
      setAddingMember(true);
      await api.addMember(token, id, {
        displayName: user?.name || 'Thành viên',
        userId: user?.id,
      });
      playSfx('success');
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể tham gia', e instanceof Error ? e.message : 'Vui lòng thử lại');
    } finally {
      setAddingMember(false);
    }
  };

  const openAddMemberModal = () => {
    setShowAddMember(true);
    if (token) {
      api
        .listUsers(token)
        .then((users) => setAvailableUsers(users))
        .catch(() => {});
    }
  };

  const handleQuickAddUser = async (targetUser: UserDto) => {
    if (!token || !id || !isRealGroup || addingMember) return;
    try {
      setAddingMember(true);
      await api.addMember(token, id, {
        displayName: targetUser.name,
        userId: targetUser.id,
      });
      playSfx('success');
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể thêm thành viên', e instanceof Error ? e.message : 'Vui lòng thử lại');
    } finally {
      setAddingMember(false);
    }
  };

  const handleAddMemberByName = async () => {
    const clean = newMemberName.trim();
    const emailClean = newMemberEmail.trim();
    if (!clean || !token || !id || !isRealGroup || addingMember) return;
    try {
      setAddingMember(true);
      await api.addMember(token, id, {
        displayName: clean,
        ...(emailClean ? { email: emailClean } : {}),
      });
      playSfx('success');
      setNewMemberName('');
      setNewMemberEmail('');
      setShowAddMember(false);
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể thêm thành viên', e instanceof Error ? e.message : 'Chỉ trưởng nhóm mới có quyền thêm');
    } finally {
      setAddingMember(false);
    }
  };

  const handleToggleMemberRole = async (member: GroupMemberDto) => {
    if (!token || !id || !isGroupAdmin) return;
    const nextRole = member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN';
    try {
      await api.updateMemberRole(token, id, member.id, nextRole);
      playSfx('success');
      setSelectedMemberAction(null);
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể đổi quyền', e instanceof Error ? e.message : 'Vui lòng thử lại');
    }
  };

  const handleRemoveMember = async (member: GroupMemberDto) => {
    if (!token || !id || !isGroupAdmin) return;
    try {
      await api.removeMember(token, id, member.id);
      playSfx('pop');
      setSelectedMemberAction(null);
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể xoá thành viên', e instanceof Error ? e.message : 'Vui lòng thử lại');
    }
  };

  const handleSaveGroupName = async () => {
    const clean = editGroupName.trim();
    if (!clean || !token || !id || !isGroupAdmin || savingGroup) return;
    try {
      setSavingGroup(true);
      const updated = await api.updateGroup(token, id, { name: clean });
      setGroupTitle(updated.name);
      setShowManageGroup(false);
      playSfx('success');
      refreshGroupData();
    } catch (e: unknown) {
      appAlert('Không thể cập nhật nhóm', e instanceof Error ? e.message : 'Vui lòng thử lại');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = () => {
    if (!token || !id || !isGroupAdmin) return;
    appAlert('Xoá nhóm?', `Toàn bộ chi tiêu và dữ liệu của "${groupTitle}" sẽ bị xoá vĩnh viễn.`, [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Xoá nhóm',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteGroup(token, id);
            setShowManageGroup(false);
            router.replace('/(tabs)');
          } catch (e: unknown) {
            appAlert('Không thể xoá nhóm', e instanceof Error ? e.message : 'Vui lòng thử lại');
          }
        },
      },
    ]);
  };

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
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <Pressable
              onPress={() => router.back()}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text, flex: 1 }} numberOfLines={1}>
              {groupTitle}
            </Text>
          </View>
          <ThemeToggleButton size={36} />
        </View>

        {/* Group Summary Hero */}
        <Animated.View
          entering={FadeInDown.duration(280).springify()}
          style={[
            styles.heroWrap,
            shadowStyle,
            isDark && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
          ]}
        >
          {isDark ? (
            <Image
              source={require('@/assets/images/twilight-hero-v5.png')}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
              resizeMode="cover"
            />
          ) : (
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
          )}

          <View style={styles.heroInner}>
            <View style={styles.rowBetween}>
              <Text style={styles.heroKicker} numberOfLines={1}>
                TỔNG CHI TIÊU CẢ NHÓM
              </Text>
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

            <View style={styles.heroTotalRow}>
              <Text style={[styles.heroTotal, styles.tabular]}>{formatVnd(totalSpent)}</Text>
              {isRealGroup && isGroupAdmin ? (
                <Pressable
                  style={styles.adminPill}
                  onPress={() => {
                    setEditGroupName(groupTitle);
                    setShowManageGroup(true);
                  }}
                >
                  <MaterialCommunityIcons name="crown" size={12} color="#FDE68A" />
                  <Text style={styles.adminPillText}>Trưởng nhóm</Text>
                </Pressable>
              ) : isRealGroup && isCurrentUserMember ? (
                <View style={styles.memberRolePill}>
                  <Text style={styles.memberRolePillText}>Thành viên</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.heroActionsRow}>
              {isRealGroup ? (
                <Pressable
                  style={({ pressed }) => [styles.wheelShortcutBtn, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: '/(tabs)/wheel', params: { groupId: id } })}
                >
                  <Ionicons name="radio" size={14} color="#1E1B4B" />
                  <Text style={styles.wheelShortcutText}>Vòng quay trực tiếp</Text>
                </Pressable>
              ) : null}
              {isRealGroup && !isCurrentUserMember ? (
                <Pressable
                  style={({ pressed }) => [styles.joinHeroBtn, pressed && styles.pressed]}
                  onPress={handleJoinGroupSelf}
                >
                  <Ionicons name="person-add" size={14} color="#065F46" />
                  <Text style={styles.joinHeroBtnText}>{addingMember ? 'Đang vào...' : 'Tham gia nhóm'}</Text>
                </Pressable>
              ) : isRealGroup && isGroupAdmin ? (
                <Pressable
                  style={({ pressed }) => [styles.manageHeroBtn, pressed && styles.pressed]}
                  onPress={() => {
                    setEditGroupName(groupTitle);
                    setShowManageGroup(true);
                  }}
                >
                  <Ionicons name="settings-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.manageHeroBtnText}>Quản lý</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Animated.View>

        {/* Clean Members Card */}
        <Animated.View
          entering={FadeInDown.delay(45).duration(260).springify()}
          style={[styles.card, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Thành viên ({members.length > 0 ? members.length : memberNames.length})
              </Text>
              <Text style={[styles.sectionSub, { color: colors.textMuted }]} numberOfLines={1}>
                {isRealGroup
                  ? isGroupAdmin
                    ? 'Chạm vào thành viên để phân quyền hoặc xoá'
                    : 'Chỉ trưởng nhóm mới có quyền thêm hoặc sửa thành viên'
                  : 'Danh sách thành viên nhóm'}
              </Text>
            </View>
            {isRealGroup && isGroupAdmin ? (
              <Pressable
                style={({ pressed }) => [styles.addMemberBtn, { backgroundColor: colors.cardDark }, pressed && styles.pressed]}
                onPress={openAddMemberModal}
              >
                <Ionicons name="person-add-outline" size={14} color="#FFFFFF" />
                <Text style={styles.addMemberBtnText}>Thêm</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.memberGrid}>
            {(members.length > 0
              ? members
              : memberNames.map((mName, idx) => ({
                  id: `demo-${idx}`,
                  displayName: mName,
                  role: (idx === 0 ? 'ADMIN' : 'MEMBER') as 'ADMIN' | 'MEMBER',
                  user: undefined,
                }))
            ).map((m) => {
              const isMe = Boolean(
                (user?.id && m.user?.id === user.id) ||
                  (user?.name && m.displayName.trim().toLowerCase() === user.name.trim().toLowerCase())
              );
              const avatarUri = m.user?.avatarUrl || (isMe ? user?.avatarUrl : undefined);
              return (
                <Pressable
                  key={m.id}
                  style={({ pressed }) => [
                    styles.memberCardPill,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                    m.role === 'ADMIN' && {
                      backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#FFFBEB',
                      borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
                    },
                    pressed && isRealGroup && isGroupAdmin && styles.pressed,
                  ]}
                  onPress={() => {
                    if (isRealGroup && isGroupAdmin) {
                      setSelectedMemberAction(m);
                    }
                  }}
                >
                  <View style={styles.heroAvatarWrap}>
                    <UserAvatar
                      name={m.displayName}
                      avatarUrl={avatarUri}
                      size={36}
                      radius={18}
                      fontSize={14}
                    />
                    {m.role === 'ADMIN' ? (
                      <View style={styles.heroCrownDot}>
                        <MaterialCommunityIcons name="crown" size={9} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </View>
                  <View style={{ minWidth: 0, flexShrink: 1 }}>
                    <Text style={[styles.memberPillName, { color: colors.text }]} numberOfLines={1}>
                      {isMe ? `${m.displayName} (Bạn)` : m.displayName}
                    </Text>
                    <Text
                      style={[
                        styles.memberPillRole,
                        { color: m.role === 'ADMIN' ? '#D97706' : colors.textMuted },
                      ]}
                    >
                      {m.role === 'ADMIN' ? 'Trưởng nhóm' : 'Thành viên'}
                    </Text>
                  </View>
                  {isRealGroup && isGroupAdmin ? (
                    <Ionicons name="chevron-forward" size={14} color={colors.textLight} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {liveNotice ? (
          <View style={[styles.liveBanner, { backgroundColor: colors.primaryLight, borderColor: colors.primaryBorder }]}>
            <Ionicons name="flash" size={14} color={colors.primaryDark} />
            <Text style={[styles.liveBannerText, { color: colors.primaryDark }]} numberOfLines={2}>
              {liveNotice}
            </Text>
          </View>
        ) : null}

        {/* Segmented Tabs */}
        <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            style={[styles.tabBtn, tab === 'expenses' && { backgroundColor: colors.cardDark }]}
            onPress={() => setTab('expenses')}
          >
            <Text
              style={[
                styles.tabText,
                { color: tab === 'expenses' ? '#FFFFFF' : colors.textMuted },
              ]}
            >
              Các cuộc vui ({events.length})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, tab === 'debts' && { backgroundColor: colors.cardDark }]}
            onPress={() => setTab('debts')}
          >
            <Text
              style={[
                styles.tabText,
                { color: tab === 'debts' ? '#FFFFFF' : colors.textMuted },
              ]}
            >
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
                    style={({ pressed }) => [
                      styles.card,
                      shadowStyle,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      pressed && styles.pressed,
                    ]}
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
                                ev.splitType === 'WHEEL'
                                  ? isDark
                                    ? 'rgba(245, 158, 11, 0.2)'
                                    : '#FEF3C7'
                                  : colors.primaryLight,
                            },
                          ]}
                        >
                          <Ionicons
                            name={ev.splitType === 'WHEEL' ? 'aperture' : 'restaurant'}
                            size={19}
                            color={ev.splitType === 'WHEEL' ? '#F59E0B' : colors.primaryDark}
                          />
                        </View>
                        <View style={styles.titleWrap}>
                          <Text style={[styles.expTitle, { color: colors.text }]} numberOfLines={1}>
                            {ev.title}
                          </Text>
                          <Text style={[styles.expMeta, { color: colors.textMuted }]} numberOfLines={1}>
                            {ev.paidByName} ứng trước • {ev.dateLabel}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.amountCol}>
                        <Text style={[styles.expAmount, styles.tabular, { color: colors.primaryDark }]}>
                          {formatVnd(ev.totalAmount)}
                        </Text>
                        <View style={[styles.splitTag, { backgroundColor: colors.champagne100 }]}>
                          <Text style={[styles.splitTagText, { color: colors.champagne600 }]}>
                            {SPLIT_TYPE_LABELS[ev.splitType]}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Location snippet */}
                    {ev.location ? (
                      <View style={styles.locRow}>
                        <Ionicons name="location-outline" size={13} color={colors.textMuted} />
                        <Text style={[styles.locText, { color: colors.textMuted }]} numberOfLines={1}>
                          {ev.location}
                        </Text>
                      </View>
                    ) : null}

                    {/* Photo Thumbnails Strip */}
                    {allThumbs.length > 0 ? (
                      <View style={[styles.thumbStrip, { borderTopColor: colors.border }]}>
                        {allThumbs.slice(0, 3).map((th, tIdx) => (
                          <View
                            key={tIdx}
                            style={[
                              styles.thumbBox,
                              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                            ]}
                          >
                            <Image source={{ uri: th.uri }} style={styles.thumbImg} />
                            {th.isBill && (
                              <View style={styles.billMiniBadge}>
                                <Text style={styles.billMiniText}>Bill</Text>
                              </View>
                            )}
                          </View>
                        ))}
                        <View style={styles.detailHintWrap}>
                          <Text style={[styles.detailHintText, { color: colors.champagne600 }]} numberOfLines={1}>
                            Chi tiết ({allThumbs.length} ảnh)
                          </Text>
                          <Ionicons name="chevron-forward" size={14} color={colors.champagne600} />
                        </View>
                      </View>
                    ) : (
                      <View style={[styles.footerLinkRow, { borderTopColor: colors.border }]}>
                        <Text style={[styles.detailHintText, { color: colors.champagne600 }]}>
                          Xem chi tiết chia tiền
                        </Text>
                        <Ionicons name="chevron-forward" size={14} color={colors.champagne600} />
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
              <View
                style={[
                  styles.card,
                  shadowStyle,
                  styles.emptyBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="checkmark-done-circle" size={40} color={colors.success} />
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Cả nhóm đã thanh toán xong hết!
                </Text>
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
                      shadowStyle,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      role === 'RECEIVE' && {
                        borderColor: colors.primaryBorder,
                        backgroundColor: isDark ? 'rgba(45, 212, 191, 0.1)' : '#F0FDF8',
                      },
                      role === 'PAY' && {
                        borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
                      },
                    ]}
                  >
                    <View style={styles.roleRow}>
                      <View
                        style={[
                          styles.roleBadge,
                          role === 'PAY' && {
                            backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
                          },
                          role === 'RECEIVE' && { backgroundColor: colors.primaryLight },
                          role === 'OTHER' && { backgroundColor: colors.surfaceSubtle },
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
                              ? '#F59E0B'
                              : role === 'RECEIVE'
                              ? colors.primaryDark
                              : colors.textMuted
                          }
                        />
                        <Text
                          style={[
                            styles.roleBadgeText,
                            role === 'PAY' && { color: isDark ? '#FBBF24' : '#B45309' },
                            role === 'RECEIVE' && { color: colors.primaryDark },
                            role === 'OTHER' && { color: colors.textMuted },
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
                          {
                            color:
                              role === 'PAY'
                                ? '#F59E0B'
                                : role === 'RECEIVE'
                                ? colors.primaryDark
                                : colors.text,
                          },
                        ]}
                      >
                        {role === 'RECEIVE' ? '+' : role === 'PAY' ? '-' : ''}
                        {formatVnd(d.amount)}
                      </Text>
                    </View>

                    <View style={styles.routeRow}>
                      <Text style={[styles.debtRoute, { color: colors.text }]} numberOfLines={1}>
                        {role === 'PAY' ? 'Bạn' : d.fromName}
                      </Text>
                      <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
                      <Text style={[styles.debtRoute, { color: colors.text }]} numberOfLines={1}>
                        {role === 'RECEIVE' ? 'Bạn' : d.toName}
                      </Text>
                    </View>

                    {role === 'RECEIVE' ? (
                      <View style={styles.receiveActionRow}>
                        <Pressable
                          style={({ pressed }) => [
                            styles.qrGhostBtn,
                            { backgroundColor: colors.cardSolid, borderColor: colors.primary },
                            pressed && styles.pressed,
                          ]}
                          onPress={() => setSelectedDebt(d)}
                        >
                          <Ionicons name="qr-code-outline" size={16} color={colors.primaryDark} />
                          <Text style={[styles.qrGhostBtnText, { color: colors.primaryDark }]}>
                            Hiện QR nhận tiền
                          </Text>
                        </Pressable>
                        <Pressable
                          style={({ pressed }) => [
                            styles.receiveConfirmBtn,
                            { backgroundColor: colors.primary },
                            pressed && styles.pressed,
                          ]}
                          onPress={() => settleDebt(d)}
                        >
                          <Ionicons name="checkmark-circle-outline" size={16} color={isDark ? '#0B111E' : '#FFFFFF'} />
                          <Text style={[styles.receiveConfirmText, isDark && { color: '#0B111E' }]}>
                            Đã nhận tiền
                          </Text>
                        </Pressable>
                      </View>
                    ) : role === 'PAY' ? (
                      <Pressable
                        style={({ pressed }) => [
                          styles.qrBtn,
                          { backgroundColor: colors.cardDark },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => setSelectedDebt(d)}
                      >
                        <Ionicons name="qr-code-outline" size={16} color="#FDE68A" />
                        <Text style={styles.qrBtnText}>Quét VietQR trả ngay</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={({ pressed }) => [
                          styles.qrOtherBtn,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => setSelectedDebt(d)}
                      >
                        <Ionicons name="qr-code-outline" size={15} color={colors.textMuted} />
                        <Text style={[styles.qrOtherBtnText, { color: colors.textMuted }]}>Xem mã VietQR</Text>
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
        <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
          <Animated.View
            entering={ZoomIn.springify()}
            style={[styles.modalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            {selectedDebt ? (
              (() => {
                const modalRole = getDebtRole(selectedDebt);
                return (
                  <>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>
                      {modalRole === 'RECEIVE'
                        ? `Mã VietQR nhận từ ${selectedDebt.fromName}`
                        : modalRole === 'PAY'
                        ? `Chuyển VietQR cho ${selectedDebt.toName}`
                        : `VietQR: ${selectedDebt.fromName} → ${selectedDebt.toName}`}
                    </Text>
                    <View style={[styles.qrWrapper, { borderColor: colors.border }]}>
                      {(() => {
                        const matchedBank = VIETNAM_BANKS.find(
                          (b) => b.shortName.toLowerCase() === (selectedDebt.toBankShortName || '').trim().toLowerCase()
                        );
                        const resolvedPayload =
                          selectedDebt.vietQrPayload ||
                          (matchedBank && selectedDebt.toBankAccountNo
                            ? buildVietQrPayload({
                                bankBin: matchedBank.bin,
                                accountNo: selectedDebt.toBankAccountNo,
                                amount: selectedDebt.amount,
                                description: `SplitMate ${groupTitle}`,
                              })
                            : null);
                        if (!resolvedPayload) {
                          return (
                            <View style={{ width: 196, padding: 14, alignItems: 'center', gap: 8 }}>
                              <Ionicons name="alert-circle-outline" size={32} color="#F59E0B" />
                              <Text style={{ color: '#475569', fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>
                                {selectedDebt.toName} chưa thiết lập tài khoản ngân hàng ở tab Ngân hàng nên chưa tạo được mã VietQR.
                              </Text>
                            </View>
                          );
                        }
                        return (
                          <QRCode
                            value={resolvedPayload}
                            size={196}
                            backgroundColor="#FFFFFF"
                            color="#111827"
                            quietZone={8}
                            ecl="M"
                          />
                        );
                      })()}
                    </View>
                    <View style={[styles.bankPill, { backgroundColor: colors.surfaceSubtle }]}>
                      <Ionicons name="business-outline" size={14} color={colors.trustBlue} />
                      <Text style={[styles.qrMeta, { color: colors.text }]} numberOfLines={1}>
                        {selectedDebt.toName} • {selectedDebt.toBankShortName || 'Ngân hàng'} •{' '}
                        {selectedDebt.toBankAccountNo || 'Chưa có STK'}
                      </Text>
                    </View>
                    <Text style={[styles.qrAmount, styles.tabular, { color: colors.primaryDark }]}>
                      {formatVnd(selectedDebt.amount)}
                    </Text>
                    <View style={styles.modalActions}>
                      <Pressable
                        style={[styles.cancelBtn, { borderColor: colors.border }]}
                        onPress={() => setSelectedDebt(null)}
                      >
                        <Text style={[styles.cancelText, { color: colors.textMuted }]}>Đóng</Text>
                      </Pressable>
                      <Pressable
                        style={({ pressed }) => [
                          styles.paidBtn,
                          { backgroundColor: colors.primary },
                          pressed && styles.pressed,
                        ]}
                        onPress={handleMarkPaid}
                      >
                        <Ionicons name="checkmark-circle-outline" size={18} color={isDark ? '#0B111E' : '#FFFFFF'} />
                        <Text style={[styles.paidText, isDark && { color: '#0B111E' }]}>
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

      <Modal visible={showAddMember} transparent animationType="fade">
        <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
          <Animated.View
            entering={ZoomIn.springify()}
            style={[styles.modalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Thêm thành viên vào nhóm</Text>
            {(() => {
              const candidateUsers = availableUsers.filter(
                (u) => !members.some((m) => m.user?.id === u.id)
              );
              if (candidateUsers.length === 0) return null;
              return (
                <View style={styles.pickerSection}>
                  <Text style={[styles.pickerLabel, { color: colors.textMuted }]}>Chọn nhanh tài khoản SplitMate:</Text>
                  <ScrollView style={styles.pickerList} nestedScrollEnabled>
                    {candidateUsers.map((u) => (
                      <Pressable
                        key={u.id}
                        style={({ pressed }) => [
                          styles.userPickRow,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => handleQuickAddUser(u)}
                        disabled={addingMember}
                      >
                        <UserAvatar name={u.name} avatarUrl={u.avatarUrl} size={36} radius={18} fontSize={14} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.userPickName, { color: colors.text }]} numberOfLines={1}>{u.name}</Text>
                          <Text style={[styles.userPickEmail, { color: colors.textMuted }]} numberOfLines={1}>{u.email}</Text>
                        </View>
                        <View style={[styles.userPickBtn, { backgroundColor: colors.primary }]}>
                          <Ionicons name="add" size={14} color={isDark ? '#0B111E' : '#FFFFFF'} />
                          <Text style={[styles.userPickBtnText, isDark && { color: '#0B111E' }]}>Thêm</Text>
                        </View>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              );
            })()}
            <Text style={[styles.pickerLabel, { color: colors.textMuted }]}>Hoặc thêm thủ công:</Text>
            <TextInput
              style={[
                styles.memberInput,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Tên hiển thị (vd. Hiếu, Lan...)"
              placeholderTextColor={colors.textMuted}
              value={newMemberName}
              onChangeText={setNewMemberName}
            />
            <TextInput
              style={[
                styles.memberInput,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Email tài khoản (tuỳ chọn, để hiện avatar)"
              placeholderTextColor={colors.textMuted}
              value={newMemberEmail}
              onChangeText={setNewMemberEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <View style={styles.modalActions}>
              <Pressable style={[styles.cancelBtn, { borderColor: colors.border }]} onPress={() => setShowAddMember(false)}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>Đóng</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.paidBtn, { backgroundColor: colors.primary }, pressed && styles.pressed]}
                onPress={handleAddMemberByName}
              >
                <Ionicons name="person-add-outline" size={17} color={isDark ? '#0B111E' : '#FFFFFF'} />
                <Text style={[styles.paidText, isDark && { color: '#0B111E' }]}>
                  {addingMember ? 'Đang thêm...' : 'Thêm tên'}
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={showManageGroup} transparent animationType="fade">
        <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
          <Animated.View
            entering={ZoomIn.springify()}
            style={[styles.modalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Quản lý nhóm (Trưởng nhóm)</Text>
            <TextInput
              style={[
                styles.memberInput,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Tên nhóm"
              placeholderTextColor={colors.textMuted}
              value={editGroupName}
              onChangeText={setEditGroupName}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable style={[styles.cancelBtn, { borderColor: colors.border }]} onPress={() => setShowManageGroup(false)}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>Đóng</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.paidBtn, { backgroundColor: colors.primary }, pressed && styles.pressed]}
                onPress={handleSaveGroupName}
              >
                <Ionicons name="checkmark" size={17} color={isDark ? '#0B111E' : '#FFFFFF'} />
                <Text style={[styles.paidText, isDark && { color: '#0B111E' }]}>
                  {savingGroup ? 'Đang lưu...' : 'Lưu tên'}
                </Text>
              </Pressable>
            </View>
            <Pressable style={styles.deleteGroupBtn} onPress={handleDeleteGroup}>
              <Ionicons name="trash-outline" size={16} color="#DC2626" />
              <Text style={styles.deleteGroupText}>Xoá nhóm này</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={Boolean(selectedMemberAction)} transparent animationType="fade">
        <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
          <Animated.View
            entering={ZoomIn.springify()}
            style={[styles.modalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            {selectedMemberAction ? (
              <>
                <UserAvatar
                  name={selectedMemberAction.displayName}
                  avatarUrl={selectedMemberAction.user?.avatarUrl}
                  size={56}
                  radius={18}
                  fontSize={22}
                />
                <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedMemberAction.displayName}</Text>
                <Text style={[styles.qrMeta, { color: colors.textMuted }]}>
                  Vai trò hiện tại: {selectedMemberAction.role === 'ADMIN' ? 'Trưởng nhóm' : 'Thành viên'}
                </Text>
                <View style={styles.modalActions}>
                  <Pressable
                    style={[styles.cancelBtn, { borderColor: colors.border }]}
                    onPress={() => setSelectedMemberAction(null)}
                  >
                    <Text style={[styles.cancelText, { color: colors.textMuted }]}>Đóng</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.paidBtn, { backgroundColor: colors.primary }, pressed && styles.pressed]}
                    onPress={() => handleToggleMemberRole(selectedMemberAction)}
                  >
                    <MaterialCommunityIcons name="crown-outline" size={17} color={isDark ? '#0B111E' : '#FFFFFF'} />
                    <Text style={[styles.paidText, isDark && { color: '#0B111E' }]}>
                      {selectedMemberAction.role === 'ADMIN' ? 'Hạ thành viên' : 'Phong trưởng nhóm'}
                    </Text>
                  </Pressable>
                </View>
                <Pressable
                  style={styles.deleteGroupBtn}
                  onPress={() => handleRemoveMember(selectedMemberAction)}
                >
                  <Ionicons name="person-remove-outline" size={16} color="#DC2626" />
                  <Text style={styles.deleteGroupText}>Xoá khỏi nhóm</Text>
                </Pressable>
              </>
            ) : null}
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  heroWrap: { borderRadius: 24, overflow: 'hidden' },
  heroInner: { padding: 18, gap: 8 },
  heroKicker: { flex: 1, minWidth: 0, fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.84)', letterSpacing: 0.7 },
  heroRightPills: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  wheelShortcutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FDE68A',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
  },
  wheelShortcutText: { color: '#1E1B4B', fontSize: 12.5, fontWeight: '900' },
  joinHeroBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
  },
  joinHeroBtnText: { color: '#065F46', fontSize: 12.5, fontWeight: '900' },
  manageHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },
  manageHeroBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: Theme.text },
  sectionSub: { fontSize: 11.5, fontWeight: '600', color: Theme.textMuted, marginTop: 2 },
  addMemberBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
  },
  addMemberBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  memberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  memberCardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  memberCardPillAdmin: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  memberPillName: { fontSize: 13, fontWeight: '800', color: Theme.text, maxWidth: 150 },
  memberPillRole: { fontSize: 10.5, fontWeight: '700', color: Theme.textMuted },
  memberPillRoleAdmin: { color: '#B45309', fontWeight: '800' },
  pickerSection: { width: '100%', gap: 6 },
  pickerLabel: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', color: Theme.textMuted },
  pickerList: { maxHeight: 160, width: '100%' },
  userPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 14,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    marginBottom: 6,
  },
  userPickName: { fontSize: 13.5, fontWeight: '800', color: Theme.text },
  userPickEmail: { fontSize: 11, fontWeight: '600', color: Theme.textMuted },
  userPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  userPickBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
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
  adminPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.28)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  adminPillText: { color: '#FEF3C7', fontSize: 10.5, fontWeight: '900' },
  memberRolePill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  memberRolePillText: { color: '#E2E8F0', fontSize: 10.5, fontWeight: '800' },
  heroTotalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroAvatarWrap: { position: 'relative' },
  heroCrownDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#F59E0B',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: '100%',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  deleteGroupText: { fontSize: 12.5, fontWeight: '800', color: '#DC2626' },
  joinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  joinPillText: { color: '#1E1B4B', fontSize: 11, fontWeight: '900' },
  addMemberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
  },
  addMemberPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  memberInput: {
    width: '100%',
    borderWidth: 2,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: Theme.text,
    backgroundColor: Theme.background,
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 11 },
  tabBtnActive: { backgroundColor: Theme.cardDark },
  tabText: { fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: '#FFFFFF' },
  eventList: { gap: 12 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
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
    paddingVertical: 11,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiveConfirmText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  qrBtn: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBtnText: { color: '#FDE68A', fontSize: 13, fontWeight: '800' },
  qrOtherBtn: {
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    paddingVertical: 10,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrOtherBtnText: { fontSize: 12.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  qrWrapper: { padding: 14, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1 },
  bankPill: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  qrMeta: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  qrAmount: { fontSize: 22, fontWeight: '800' },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 13,
    borderWidth: 1,
  },
  cancelText: { fontWeight: '700' },
  paidBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  paidText: { fontWeight: '800', color: '#FFFFFF' },
  pressed: { opacity: 0.85 },
});
