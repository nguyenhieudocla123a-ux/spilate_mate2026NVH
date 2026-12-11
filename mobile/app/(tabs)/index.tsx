import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/context/AuthContext';
import { api, GroupDto } from '@/services/api';
import { useGroupRealtime } from '@/services/realtime';
import { cardShadow, formatVnd, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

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
  style?: object;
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
          scale.value = withSpring(0.95, { damping: 14, stiffness: 300 });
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
  const [groups, setGroups] = useState(DEMO_GROUPS);
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');

  const loadGroups = useCallback(async () => {
    if (!token) return;
    try {
      setRefreshing(true);
      const data = await api.listGroups(token);
      if (data.length > 0) {
        setGroups(data.map((g) => ({ ...g, memberCount: 4, balance: 0 })));
      }
    } catch {
      // Keep demo data if backend is not running yet
    } finally {
      setRefreshing(false);
    }
  }, [token]);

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
      emoji: 'sparkles',
      inviteCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      memberCount: 1,
      balance: 0,
    };

    if (token) {
      try {
        const res = await api.createGroup(token, {
          name: newName.trim(),
          emoji: 'sparkles',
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
    <View style={styles.root}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadGroups} />}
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
              size={44}
              radius={16}
              fontSize={18}
            />
            <View style={styles.helloTextWrap}>
              <Text style={styles.helloSub}>{user?.bio ? user.bio : 'Xin chào'}</Text>
              <Text style={styles.helloName} numberOfLines={1}>
                {user?.name || 'Nguyễn Văn An'}
              </Text>
            </View>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.bankQuickBtn, pressed && styles.pressed]}
            onPress={() => router.push('/(tabs)/bank')}
          >
            <Ionicons name="qr-code-outline" size={18} color={Theme.cardDark} />
          </Pressable>
        </View>

        {/* Soft Gradient Hero Wallet Card */}
        <Animated.View entering={FadeInDown.duration(300).springify()} style={[styles.heroWrap, cardShadow]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="heroGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#7C3AED" />
                <Stop offset="55%" stopColor="#6D28D9" />
                <Stop offset="100%" stopColor="#00A87E" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" rx={26} fill="url(#heroGrad)" />
            <Circle cx="88%" cy="18%" r="58" fill="#FFFFFF" fillOpacity="0.09" />
            <Circle cx="12%" cy="92%" r="44" fill="#FFFFFF" fillOpacity="0.07" />
          </Svg>

          <View style={styles.heroContent}>
            <View style={styles.heroTopRow}>
              <Text style={styles.heroLabel}>Số dư ròng của bạn</Text>
              <View style={styles.heroRightPills}>
                {wsConnected ? (
                  <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveBadgeText}>Live</Text>
                  </View>
                ) : null}
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>{groups.length} nhóm</Text>
                </View>
              </View>
            </View>

            <Text style={[styles.heroNetAmount, styles.tabular]}>
              {totals.net >= 0 ? '+' : ''}
              {formatVnd(totals.net)}
            </Text>

            {/* Interactive Receivable / Debt Mini Cards */}
            <View style={styles.heroSplitRow}>
              <Pressable
                style={({ pressed }) => [styles.heroSubTile, pressed && styles.pressed]}
                onPress={() => openFirstGroupByBalance(true)}
              >
                <View style={styles.subTileTop}>
                  <View style={[styles.subDot, { backgroundColor: '#34D399' }]} />
                  <Text style={styles.subLabel}>Được nhận</Text>
                  <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
                </View>
                <Text style={[styles.subAmount, styles.tabular]} numberOfLines={1} adjustsFontSizeToFit>
                  +{formatVnd(totals.receivable)}
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.heroSubTile, pressed && styles.pressed]}
                onPress={() => openFirstGroupByBalance(false)}
              >
                <View style={styles.subTileTop}>
                  <View style={[styles.subDot, { backgroundColor: '#FDA4AF' }]} />
                  <Text style={styles.subLabel} numberOfLines={1}>Đang nợ</Text>
                  <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
                </View>
                <Text style={[styles.subAmount, styles.tabular]} numberOfLines={1} adjustsFontSizeToFit>
                  -{formatVnd(totals.debt)}
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          {(
            [
              ['ALL', 'Tất cả'],
              ['POSITIVE', 'Được nhận'],
              ['NEGATIVE', 'Đang nợ'],
            ] as [FilterType, string][]
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* 2-Column Bento Group Grid */}
        <Animated.View layout={LinearTransition.springify()} style={styles.bentoGrid}>
          {filteredGroups.map((g, idx) => {
            const tileColor = LUXE_SLICE_COLORS[idx % LUXE_SLICE_COLORS.length];
            return (
              <Animated.View
                key={g.id}
                entering={FadeInDown.delay(idx * 55).duration(280).springify()}
                style={styles.bentoTileWrap}
              >
                <BouncyTile
                  style={[styles.bentoGroupCard, cardShadow]}
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id, name: g.name } })}
                >
                  <View style={styles.bentoTileTop}>
                    <View style={[styles.tileIcon, { backgroundColor: tileColor }]}>
                      <Ionicons
                        name={(g.emoji as keyof typeof Ionicons.glyphMap) || 'people'}
                        size={18}
                        color="#FFFFFF"
                      />
                    </View>
                    <View style={styles.memberPill}>
                      <Text style={styles.memberPillText}>{g.memberCount} TV</Text>
                    </View>
                  </View>

                  <Text style={styles.tileTitle} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text
                    style={[
                      styles.tileBalance,
                      styles.tabular,
                      { color: g.balance >= 0 ? Theme.success : Theme.error },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {g.balance >= 0 ? '+' : ''}
                    {formatVnd(g.balance)}
                  </Text>
                </BouncyTile>
              </Animated.View>
            );
          })}
        </Animated.View>
      </ScrollView>

      {/* Draggable Floating '+' Speed-Dial Button */}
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
            color: '#00C896',
            onPress: () => router.push('/(tabs)/add'),
          },
          {
            label: 'Quay chốt đơn',
            icon: 'aperture',
            color: '#FF9500',
            onPress: () => router.push('/(tabs)/wheel'),
          },
        ]}
      />

      {/* Create Group Modal */}
      <Modal visible={showCreate} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardShadow]}>
            <Text style={styles.modalTitle}>Tạo nhóm mới</Text>
            <TextInput
              style={styles.input}
              placeholder="Tên nhóm (vd: Phú Quốc 2026)"
              placeholderTextColor={Theme.textMuted}
              value={newName}
              onChangeText={setNewName}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.cancelBtn} onPress={() => setShowCreate(false)}>
                <Text style={styles.cancelBtnText}>Huỷ</Text>
              </Pressable>
              <Pressable style={styles.confirmBtn} onPress={handleCreateGroup}>
                <Text style={styles.confirmBtnText}>Tạo nhóm</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.background },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 16, paddingBottom: 108 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  userPill: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  helloTextWrap: { flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 16,
    backgroundColor: Theme.cardDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Theme.champagne300, fontSize: 18, fontWeight: '900' },
  helloSub: { fontSize: 12, color: Theme.textMuted, fontWeight: '600' },
  helloName: { fontSize: 16, fontWeight: '900', color: Theme.text },
  bankQuickBtn: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 14,
    backgroundColor: Theme.card,
    borderWidth: 2,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroWrap: {
    borderRadius: 26,
    overflow: 'hidden',
  },
  heroContent: {
    padding: 18,
    gap: 12,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  heroBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  heroRightPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6EE7B7' },
  liveBadgeText: { color: '#ECFDF5', fontSize: 10.5, fontWeight: '800' },
  heroBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heroNetAmount: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  heroSplitRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  heroSubTile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  subTileTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subDot: { width: 7, height: 7, borderRadius: 4 },
  subLabel: { flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.9)', fontWeight: '600' },
  subAmount: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: Theme.card,
    borderWidth: 1.5,
    borderColor: Theme.border,
  },
  filterPillActive: { backgroundColor: Theme.cardDark, borderColor: Theme.cardDark },
  filterText: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  filterTextActive: { color: '#FFFFFF' },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  bentoTileWrap: { width: '50%', paddingHorizontal: 5, marginBottom: 10 },
  bentoGroupCard: {
    backgroundColor: Theme.card,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
  },
  bentoTileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  memberPill: {
    backgroundColor: Theme.background,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  memberPillText: { fontSize: 10, fontWeight: '800', color: Theme.textMuted },
  tileTitle: { fontSize: 14, fontWeight: '800', color: Theme.text },
  tileBalance: { fontSize: 14, fontWeight: '900' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: Theme.card, borderRadius: 24, padding: 20, gap: 14 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Theme.text },
  input: {
    borderWidth: 2,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: Theme.text,
    backgroundColor: Theme.background,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  cancelBtnText: { color: Theme.textMuted, fontWeight: '700' },
  confirmBtn: {
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  confirmBtnText: { color: '#FFFFFF', fontWeight: '800' },
  pressed: { opacity: 0.85 },
});
