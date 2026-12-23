import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { DraggableFab } from '@/components/DraggableFab';
import { LucianButton, LucianSegmentedControl } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { NotificationBellButton } from '@/components/NotificationBellButton';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api, GroupDto } from '@/services/api';
import { useGroupRealtime } from '@/services/realtime';
import { formatVnd } from '@/constants/Theme';

const TWILIGHT_HERO_BG = require('@/assets/images/twilight-hero-v5.png');

const DEMO_GROUPS: (GroupDto & { memberCount: number; balance: number })[] = [
  { id: 'demo-dalat', name: 'Đà Lạt 2026', emoji: 'airplane', inviteCode: 'DL2026', memberCount: 4, balance: 350000 },
  { id: 'demo-nhau', name: 'Team Nhậu T6', emoji: 'beer', inviteCode: 'T6CHILL', memberCount: 6, balance: -120000 },
  { id: 'demo-tro', name: 'Phòng trọ Q7', emoji: 'home', inviteCode: 'Q7ROOM', memberCount: 3, balance: 130000 },
  { id: 'demo-cafe', name: 'Cà phê Sáng', emoji: 'cafe', inviteCode: 'CF2026', memberCount: 5, balance: 85000 },
];

type FilterType = 'ALL' | 'POSITIVE' | 'NEGATIVE';

function BouncyTile({
  children,
  onPress,
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  style?: object | object[];
}) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View style={animStyle}>
      <Pressable
        style={style}
        onPressIn={() => {
          scale.value = withSpring(0.96, { damping: 14, stiffness: 300 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 12, stiffness: 240 });
        }}
        onPress={onPress}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export default function GroupsScreen() {
  const router = useRouter();
  const { token, user } = useAuth();
  const { colors, sliceColors, shadowStyle, isDark } = useAppTheme();
  const [groups, setGroups] = useState<(GroupDto & { memberCount: number; balance: number })[]>(
    token ? [] : DEMO_GROUPS
  );
  const [initialLoading, setInitialLoading] = useState(Boolean(token));
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');

  const loadGroups = useCallback(async () => {
    if (!token) {
      setGroups(DEMO_GROUPS);
      setInitialLoading(false);
      return;
    }
    try {
      setRefreshing(true);
      const data = await api.listGroups(token);
      if (data.length > 0) {
        const hydrated = await Promise.all(
          data.map(async (g) => {
            try {
              const [members, debts] = await Promise.all([
                api.listMembers(token, g.id),
                api.getSimplifiedDebts(token, g.id).catch(() => []),
              ]);
              const me = members.find(
                (m) =>
                  (user?.id && m.user?.id === user.id) ||
                  (user?.email && m.user?.email?.toLowerCase() === user.email.toLowerCase())
              );
              let myBalance = 0;
              if (me) {
                for (const d of debts) {
                  if (d.toMemberId === me.id) myBalance += d.amount;
                  if (d.fromMemberId === me.id) myBalance -= d.amount;
                }
              }
              return {
                ...g,
                memberCount: members.length,
                balance: Math.round(myBalance),
              };
            } catch {
              return { ...g, memberCount: 1, balance: 0 };
            }
          })
        );
        setGroups(hydrated);
      } else {
        setGroups([]);
      }
    } catch {
      setGroups((prev) => (prev.length > 0 ? prev : DEMO_GROUPS));
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [token, user?.id, user?.email]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups])
  );

  const groupIds = useMemo(() => groups.map((g) => g.id), [groups]);
  const { connected: wsConnected } = useGroupRealtime(groupIds, (ev) => {
    if (
      ev.type === 'EXPENSE_CREATED' ||
      ev.type === 'SETTLEMENT_UPDATED' ||
      ev.type === 'MEMBER_ADDED' ||
      ev.type === 'WHEEL_SPIN_RESULT'
    ) {
      loadGroups();
    }
  });

  const totals = useMemo(() => {
    let receivable = 0;
    let debt = 0;
    for (const g of groups) {
      if (g.balance > 0) receivable += g.balance;
      if (g.balance < 0) debt += Math.abs(g.balance);
    }
    return { receivable, debt, net: receivable - debt };
  }, [groups]);

  const filteredGroups = useMemo(() => {
    if (filter === 'POSITIVE') return groups.filter((g) => g.balance >= 0);
    if (filter === 'NEGATIVE') return groups.filter((g) => g.balance < 0);
    return groups;
  }, [groups, filter]);

  const openFirstGroupByBalance = (positive: boolean) => {
    const target = groups.find((g) => (positive ? g.balance > 0 : g.balance < 0)) || groups[0];
    if (target) {
      router.push({ pathname: '/group/[id]', params: { id: target.id, name: target.name } });
    }
  };

  const handleCreateGroup = async () => {
    if (!newName.trim()) return;
    playSfx('success');
    const created: GroupDto & { memberCount: number; balance: number } = {
      id: `local-${Date.now()}`,
      name: newName.trim(),
      emoji: 'people',
      inviteCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      memberCount: 1,
      balance: 0,
    };

    if (token) {
      try {
        const res = await api.createGroup(token, {
          name: newName.trim(),
          emoji: 'people',
          creatorUserId: user?.id,
          creatorName: user?.name || 'Tôi',
        });
        created.id = res.id;
        created.inviteCode = res.inviteCode;
      } catch {
        // Fallback to local state
      }
    }

    setGroups([created, ...groups]);
    setNewName('');
    setShowCreate(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadGroups} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Greeting Bar */}
          <View style={styles.topBar}>
            <Pressable
              sfx="pop"
              style={styles.userPill}
              onPress={() => router.push('/(tabs)/settings')}
            >
              <UserAvatar
                name={user?.name || 'Nguyễn Văn An'}
                avatarUrl={user?.avatarUrl}
                size={42}
                radius={21}
                fontSize={17}
              />
              <View style={styles.helloTextWrap}>
                <Text style={[styles.helloSub, { color: colors.textMuted }]} numberOfLines={1}>
                  {user?.bio ? user.bio : 'Xin chào,'}
                </Text>
                <Text style={[styles.helloName, { color: colors.text }]} numberOfLines={1}>
                  {user?.name || 'Nguyễn Văn An'}
                </Text>
              </View>
            </Pressable>

            <View style={styles.topActions}>
              <ThemeToggleButton size={38} />
              <NotificationBellButton size={38} />
              <Pressable
                style={({ pressed }) => [
                  styles.iconCircleBtn,
                  shadowStyle,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
                onPress={() => router.push('/(tabs)/bank')}
              >
                <Ionicons name="qr-code-outline" size={17} color={isDark ? '#E2E8F0' : colors.champagne600} />
              </Pressable>
            </View>
          </View>

          {/* Option C / Option A Hero Wallet Card with Big 3D Matey tucked inside right */}
          <Animated.View
            entering={FadeInDown.duration(300).springify()}
            style={[
              styles.heroWrap,
              shadowStyle,
              isDark && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
            ]}
          >
            {isDark ? (
              <Image
                source={TWILIGHT_HERO_BG}
                style={styles.heroBgImg}
                resizeMode="cover"
              />
            ) : (
              <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
                <Defs>
                  <LinearGradient id="heroGradLight" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor="#7C3AED" />
                    <Stop offset="55%" stopColor="#5B3FD9" />
                    <Stop offset="100%" stopColor="#00B894" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" rx={24} fill="url(#heroGradLight)" />
                <Circle cx="12%" cy="92%" r="44" fill="#FFFFFF" fillOpacity="0.07" />
              </Svg>
            )}

            <View style={styles.heroContent}>
              <View style={styles.heroTopRow}>
                <Text style={styles.heroLabel}>Số dư ròng</Text>
                {wsConnected ? (
                  <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveBadgeText}>Live</Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.heroNetAmount, styles.tabular]} numberOfLines={1} adjustsFontSizeToFit>
                {totals.net >= 0 ? '+' : ''}
                {formatVnd(totals.net)}
              </Text>

              {/* Compact interactive Receivable / Debt chips on left */}
              <View style={styles.heroCompactStats}>
                <Pressable
                  style={({ pressed }) => [styles.statChip, pressed && styles.pressed]}
                  onPress={() => openFirstGroupByBalance(true)}
                >
                  <View style={[styles.subDot, { backgroundColor: '#34D399' }]} />
                  <Text style={[styles.statChipText, styles.tabular]} numberOfLines={1}>
                    +{formatVnd(totals.receivable)}
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.statChip, pressed && styles.pressed]}
                  onPress={() => openFirstGroupByBalance(false)}
                >
                  <View style={[styles.subDot, { backgroundColor: '#FB7185' }]} />
                  <Text style={[styles.statChipText, styles.tabular]} numberOfLines={1}>
                    -{formatVnd(totals.debt)}
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.heroFooterMeta}>
                {groups.length} nhóm đang hoạt động
              </Text>
            </View>
          </Animated.View>

          {/* Lucian Sliding Filter Bar */}
          <LucianSegmentedControl<FilterType>
            compact
            accent="mint"
            style={{ backgroundColor: colors.card, borderColor: colors.border }}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'POSITIVE', label: 'Được nhận' },
              { value: 'NEGATIVE', label: 'Đang nợ' },
            ]}
          />

          {/* 2-Column Option C Bento Group Grid (Skeleton while initial loading) */}
          <Animated.View layout={LinearTransition.springify()} style={styles.bentoGrid}>
            {initialLoading ? (
              [0, 1].map((sk) => (
                <View key={`sk-${sk}`} style={styles.bentoTileWrap}>
                  <View
                    style={[
                      styles.bentoGroupCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        gap: 12,
                      },
                    ]}
                  >
                    <View style={styles.bentoTileTop}>
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)',
                        }}
                      />
                      <View
                        style={{
                          width: 44,
                          height: 22,
                          borderRadius: 99,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
                        }}
                      />
                    </View>
                    <View style={{ gap: 6 }}>
                      <View
                        style={{
                          width: '68%',
                          height: 15,
                          borderRadius: 8,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)',
                        }}
                      />
                      <View
                        style={{
                          width: '45%',
                          height: 13,
                          borderRadius: 7,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
                        }}
                      />
                    </View>
                  </View>
                </View>
              ))
            ) : filteredGroups.map((g, idx) => {
              const tileColor = sliceColors[idx % sliceColors.length];
              return (
                <Animated.View
                  key={g.id}
                  entering={FadeInDown.delay(idx * 55).duration(280).springify()}
                  style={styles.bentoTileWrap}
                >
                  <BouncyTile
                    style={[
                      styles.bentoGroupCard,
                      shadowStyle,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                    onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id, name: g.name } })}
                  >
                    <View style={styles.bentoTileTop}>
                      {/* Option C Glowing Tinted Squircle Icon */}
                      <View
                        style={[
                          styles.tileIcon,
                          isDark
                            ? {
                                backgroundColor: `${tileColor}22`,
                                borderWidth: 1,
                                borderColor: `${tileColor}55`,
                              }
                            : { backgroundColor: tileColor },
                        ]}
                      >
                        <Ionicons
                          name={(g.emoji as keyof typeof Ionicons.glyphMap) || 'people'}
                          size={18}
                          color={isDark ? tileColor : '#FFFFFF'}
                        />
                      </View>
                      <View
                        style={[
                          styles.memberPill,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.memberPillText, { color: colors.textMuted }]}>
                          {g.memberCount} TV
                        </Text>
                      </View>
                    </View>

                    <View style={{ gap: 4, marginTop: 2 }}>
                      <Text style={[styles.tileTitle, { color: colors.text }]} numberOfLines={1}>
                        {g.name}
                      </Text>
                      <Text
                        style={[
                          styles.tileBalance,
                          styles.tabular,
                          { color: g.balance >= 0 ? colors.success : colors.error },
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {g.balance >= 0 ? '+' : ''}
                        {formatVnd(g.balance)}
                      </Text>
                    </View>
                  </BouncyTile>
                </Animated.View>
              );
            })}
          </Animated.View>
        </ScrollView>

        {/* Draggable Floating '+' Speed-Dial Button with Matey */}
        <DraggableFab
          actions={[
            {
              label: 'Tạo nhóm mới',
              icon: 'people',
              color: '#7C3AED',
              onPress: () => setShowCreate(true),
            },
            {
              label: 'Thêm Bill nhanh',
              icon: 'receipt',
              color: '#18C49E',
              onPress: () => router.push('/(tabs)/add'),
            },
            {
              label: 'Quay chốt đơn',
              icon: 'aperture',
              color: '#F59E0B',
              onPress: () => router.push('/(tabs)/wheel'),
            },
          ]}
        />

        {/* Create Group Modal */}
        <Modal visible={showCreate} transparent animationType="fade">
          <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
            <View
              style={[
                styles.modalCard,
                shadowStyle,
                { backgroundColor: colors.modalBg, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>Tạo nhóm mới</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="Tên nhóm (vd: Phú Quốc 2026)"
                placeholderTextColor={colors.textMuted}
                value={newName}
                onChangeText={setNewName}
              />
              <View style={styles.modalActions}>
                <Pressable style={styles.cancelBtn} onPress={() => setShowCreate(false)}>
                  <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Huỷ</Text>
                </Pressable>
                <LucianButton
                  compact
                  variant="primary"
                  label="Tạo nhóm"
                  onPress={handleCreateGroup}
                />
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 14, paddingBottom: 108 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  userPill: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  helloTextWrap: { flex: 1, minWidth: 0 },
  helloSub: { fontSize: 11.5, fontWeight: '500' },
  helloName: { fontSize: 16.5, fontWeight: '800' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroWrap: {
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 158,
  },
  heroBgImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroContent: {
    padding: 18,
    gap: 8,
    zIndex: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroLabel: { color: 'rgba(226, 232, 240, 0.85)', fontSize: 13, fontWeight: '600' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.24)',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6EE7B7' },
  liveBadgeText: { color: '#ECFDF5', fontSize: 10, fontWeight: '700' },
  heroNetAmount: { color: '#FFFFFF', fontSize: 29, fontWeight: '800', letterSpacing: -0.5 },
  heroCompactStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 10,
  },
  subDot: { width: 6, height: 6, borderRadius: 3 },
  statChipText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  heroFooterMeta: {
    fontSize: 11.5,
    fontWeight: '500',
    color: 'rgba(226, 232, 240, 0.72)',
    marginTop: 2,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  bentoTileWrap: { width: '50%', paddingHorizontal: 6, marginBottom: 12 },
  bentoGroupCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
  },
  bentoTileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tileIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  memberPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  memberPillText: { fontSize: 10, fontWeight: '700' },
  tileTitle: { fontSize: 14.5, fontWeight: '700' },
  tileBalance: { fontSize: 14.5, fontWeight: '800' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  cancelBtnText: { fontWeight: '700' },
  confirmBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 13,
  },
  confirmBtnText: { color: '#FFFFFF', fontWeight: '800' },
  pressed: { opacity: 0.82 },
});
