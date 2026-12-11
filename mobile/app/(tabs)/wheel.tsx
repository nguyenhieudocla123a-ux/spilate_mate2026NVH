import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Image, ImageSourcePropType, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { UserAvatar } from '@/components/UserAvatar';
import { playSfx, useSoundEnabled } from '@/services/sound';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polygon, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/context/AuthContext';
import { api, GroupMemberDto } from '@/services/api';
import { realtimeManager, useGroupRealtime, WheelViewer } from '@/services/realtime';
import { cardShadow, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

type WheelGroupItem = {
  id: string;
  name: string;
  members: string[];
  memberDtos?: GroupMemberDto[];
};

const DEMO_WHEEL_GROUPS: WheelGroupItem[] = [
  { id: 'demo-dalat', name: 'Đà Lạt 2026', members: ['An', 'Bình', 'Cường', 'Dũng'] },
  { id: 'demo-nhau', name: 'Team Nhậu T6', members: ['An', 'Bình', 'Cường', 'Dũng', 'Hùng', 'Lan'] },
  { id: 'demo-tro', name: 'Phòng trọ Q7', members: ['An', 'Minh', 'Tuấn'] },
  { id: 'demo-cafe', name: 'Cà phê Sáng', members: ['An', 'Bình', 'Lan', 'Minh', 'Trang'] },
];

const SCREEN_W = Dimensions.get('window').width;
const STAGE_W = Math.min(360, SCREEN_W - 20);
const STAGE_H = STAGE_W + 22;
const SIZE = Math.min(218, Math.max(186, STAGE_W - 130));
const RADIUS = SIZE / 2;
const WHEEL_R = RADIUS - 14;
const ORBIT_R = RADIUS + 35;
const STAGE_CX = STAGE_W / 2;
const STAGE_CY = STAGE_H / 2 - 4;

type BillMode = '100' | '50' | '0' | 'CUSTOM';
type MciName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const STICKERS = {
  shibaCash: require('@/assets/images/stickers/shiba-cash.png'),
  walletCry: require('@/assets/images/stickers/wallet-cry.png'),
  piggySmash: require('@/assets/images/stickers/piggy-smash.png'),
  crownVip: require('@/assets/images/stickers/crown-vip.png'),
  lightningShock: require('@/assets/images/stickers/lightning-shock.png'),
  cloverAngel: require('@/assets/images/stickers/clover-angel.png'),
  pirateCat: require('@/assets/images/stickers/pirate-cat.png'),
  duckBoba: require('@/assets/images/stickers/duck-boba.png'),
  alienCoin: require('@/assets/images/stickers/alien-coin.png'),
  shibaDizzy: require('@/assets/images/stickers/shiba-dizzy.png'),
  capyVip: require('@/assets/images/stickers/capy-vip.png'),
  ghostBye: require('@/assets/images/stickers/ghost-bye.png'),
  chickDrumstick: require('@/assets/images/stickers/chick-drumstick.png'),
  catCalc: require('@/assets/images/stickers/cat-calc.png'),
  bunnyCool: require('@/assets/images/stickers/bunny-cool.png'),
  octopusBoba: require('@/assets/images/stickers/octopus-boba.png'),
  dinoShock: require('@/assets/images/stickers/dino-shock.png'),
  pandaNoodle: require('@/assets/images/stickers/panda-noodle.png'),
};

interface WinnerJoke {
  sticker: ImageSourcePropType;
  badgeIcon: MciName;
  color: string;
  tag: string;
  line: string;
}

const JOKES_FULL: ((name: string) => WinnerJoke)[] = [
  (name) => ({
    sticker: STICKERS.shibaCash,
    badgeIcon: 'diamond-stone',
    color: '#FFB800',
    tag: 'CHỦ TỊCH LỘ DIỆN',
    line: `${name} ơi, ví dày thế này không bao cả bàn hơi phí!`,
  }),
  (name) => ({
    sticker: STICKERS.capyVip,
    badgeIcon: 'crown',
    color: '#7C3AED',
    tag: 'ĐẠI GIA BAO SÂN',
    line: `Chủ tịch ${name} quẹt thẻ đen tài trợ toàn bộ kèo hôm nay!`,
  }),
  (name) => ({
    sticker: STICKERS.walletCry,
    badgeIcon: 'emoticon-cry-outline',
    color: '#F43F5E',
    tag: 'VÍ BAY MÀU RỒI',
    line: `Xin vĩnh biệt ví tiền của ${name}, hẹn tháng sau tái ngộ!`,
  }),
  (name) => ({
    sticker: STICKERS.lightningShock,
    badgeIcon: 'lightning-bolt',
    color: '#F59E0B',
    tag: 'SÉT ĐÁNH NGANG VÍ',
    line: `Bàn bên cạnh cảm ơn ${name} rất nhiều vì pha chốt đơn huyền thoại!`,
  }),
  (name) => ({
    sticker: STICKERS.shibaDizzy,
    badgeIcon: 'skull-outline',
    color: '#EF4444',
    tag: 'XỈU NGANG TẠI CHỖ',
    line: `${name} nhìn tổng bill xong quay mòng mòng luôn rồi!`,
  }),
  (name) => ({
    sticker: STICKERS.piggySmash,
    badgeIcon: 'emoticon-lol-outline',
    color: '#EC4899',
    tag: 'ĐẬP HEO KHẨN CẤP',
    line: `${name} chuẩn bị rút hết tiền heo đất ra quét VietQR nha!`,
  }),
  (name) => ({
    sticker: STICKERS.pandaNoodle,
    badgeIcon: 'wallet-outline',
    color: '#0F172A',
    tag: 'CUỐI THÁNG ĂN MÌ TÔM',
    line: `Bao xong bữa này ${name} chính thức kết thân với mì ly cả tuần!`,
  }),
  (name) => ({
    sticker: STICKERS.ghostBye,
    badgeIcon: 'cash-multiple',
    color: '#0EA5E9',
    tag: 'TIỀN ƠI Ở LẠI',
    line: `${name} đứng vẫy tay chào tạm biệt lương tháng này trong nước mắt!`,
  }),
  (name) => ({
    sticker: STICKERS.dinoShock,
    badgeIcon: 'fire',
    color: '#00C896',
    tag: 'HÚ HỒN CHƯA!',
    line: `${name} làm rớt luôn túi tiền khi thấy kim chỉ trúng tên mình!`,
  }),
  (name) => ({
    sticker: STICKERS.crownVip,
    badgeIcon: 'diamond-stone',
    color: '#6D28D9',
    tag: 'HOÀNG THƯỢNG TRẢ BILL',
    line: `${name} gật đầu một cái là anh em đỡ mất ngủ cả tuần!`,
  }),
];

const JOKES_PARTIAL: ((name: string, pct: string) => WinnerJoke)[] = [
  (name, pct) => ({
    sticker: STICKERS.catCalc,
    badgeIcon: 'scale-balance',
    color: '#F97316',
    tag: 'TÍNH TOÁN HOA MẮT',
    line: `${name} gánh đỡ anh em ${pct}, phần còn lại cưa đều nhẹ nhàng!`,
  }),
  (name, pct) => ({
    sticker: STICKERS.octopusBoba,
    badgeIcon: 'handshake-outline',
    color: '#00C896',
    tag: 'CHIA KÈO CHUYÊN NGHIỆP',
    line: `${name} đỡ ${pct} siêu mượt, vừa đủ tiền nhâm nhi ly trà sữa!`,
  }),
  (name, pct) => ({
    sticker: STICKERS.pirateCat,
    badgeIcon: 'cash-multiple',
    color: '#7C3AED',
    tag: 'GÓP QUỸ KHO BÁU',
    line: `${name} mở rương góp ${pct} cho cả đội vượt bão cuối tháng!`,
  }),
  (name, pct) => ({
    sticker: STICKERS.chickDrumstick,
    badgeIcon: 'food-drumstick-outline',
    color: '#FFB800',
    tag: 'NO BỤNG ĐỠ VÍ',
    line: `${name} chịu ${pct} thôi, vừa được gặm đùi gà vừa đỡ xót!`,
  }),
];

const JOKES_FREE: ((name: string) => WinnerJoke)[] = [
  (name) => ({
    sticker: STICKERS.cloverAngel,
    badgeIcon: 'clover',
    color: '#00C896',
    tag: 'NHÂN PHẨM VÔ CỰC',
    line: `${name} hôm nay ăn free 100%, anh em nhìn mà học hỏi!`,
  }),
  (name) => ({
    sticker: STICKERS.bunnyCool,
    badgeIcon: 'emoticon-cool-outline',
    color: '#7C3AED',
    tag: 'CHẤT CHƠI ĂN CHÙA',
    line: `${name} đeo kính râm bước đi không tốn một xu nào!`,
  }),
  (name) => ({
    sticker: STICKERS.duckBoba,
    badgeIcon: 'party-popper',
    color: '#0EA5E9',
    tag: 'CHILL HẾT NẤC',
    line: `${name} đeo tai nghe hút trà sữa miễn phí, mặc kệ thế sự!`,
  }),
  (name) => ({
    sticker: STICKERS.alienCoin,
    badgeIcon: 'diamond-stone',
    color: '#EC4899',
    tag: 'CON CƯNG VŨ TRỤ',
    line: `Người ngoài hành tinh vừa cấp thẻ bài miễn chi cho ${name}!`,
  }),
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function buildWheelSegments(members: string[], weightsMap: Record<string, number>) {
  const safeMembers = members.length > 0 ? members : ['Thành viên'];
  const totalWeight = safeMembers.reduce((sum, m) => sum + (weightsMap[m] || 1), 0);
  let cursor = 0;
  return safeMembers.map((name, i) => {
    const w = weightsMap[name] || 1;
    const pct = Math.round((w / totalWeight) * 100);
    const sweep = (w / totalWeight) * 360;
    const seg = {
      name,
      weight: w,
      percent: pct,
      start: cursor,
      end: cursor + sweep,
      mid: cursor + sweep / 2,
      color: LUXE_SLICE_COLORS[i % LUXE_SLICE_COLORS.length],
    };
    cursor += sweep;
    return seg;
  });
}

function getOrbitAngleDeg(index: number, total: number): number {
  if (total <= 1) return 52;
  if (total === 2) return index === 0 ? -56 : 56;
  if (total === 3) return [-58, 58, 180][index] ?? 180;
  return 42 + (index * 276) / (total - 1);
}

function OrbitMemberBubble({
  name,
  avatarUrl,
  isAdmin,
  isWatching,
  isWinner,
  isMe,
  weight,
  accentColor,
  left,
  top,
  index,
  onPress,
}: {
  name: string;
  avatarUrl?: string;
  isAdmin: boolean;
  isWatching: boolean;
  isWinner: boolean;
  isMe: boolean;
  weight: number;
  accentColor: string;
  left: number;
  top: number;
  index: number;
  onPress: () => void;
}) {
  const bob = useSharedValue(0);

  useEffect(() => {
    const duration = 1450 + (index % 3) * 260;
    bob.value = withRepeat(
      withSequence(
        withTiming(-3.5, { duration, easing: Easing.inOut(Easing.ease) }),
        withTiming(3.5, { duration, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [bob, index]);

  const bobStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { scale: isWinner ? 1.12 : 1 }],
  }));

  const shortName = name.trim().split(/\s+/).slice(-1)[0] || name;
  const label = isMe ? `${shortName} (Bạn)` : shortName;

  return (
    <Animated.View style={[styles.orbitItemPos, { left, top }, bobStyle]}>
      <Pressable style={styles.orbitPress} onPress={onPress}>
        <View
          style={[
            styles.orbitRing,
            { borderColor: isWinner ? Theme.warning : isWatching ? Theme.primary : accentColor },
            isWatching && styles.orbitRingLive,
            isWinner && styles.orbitRingWinner,
          ]}
        >
          <UserAvatar name={name} avatarUrl={avatarUrl} size={40} radius={20} fontSize={16} />
          {isAdmin ? (
            <View style={styles.adminCrownBadge}>
              <MaterialCommunityIcons name="crown" size={10} color="#FFFFFF" />
            </View>
          ) : null}
          {isWatching ? <View style={styles.watchingDot} /> : null}
          {weight > 1 ? (
            <View style={styles.orbitMultBadge}>
              <Text style={styles.orbitMultText}>{weight}x</Text>
            </View>
          ) : null}
        </View>
        <View
          style={[
            styles.orbitNamePill,
            isWatching && styles.orbitNamePillLive,
            isWinner && styles.orbitNamePillWinner,
          ]}
        >
          <Text style={styles.orbitNameText} numberOfLines={1}>
            {label}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export default function WheelScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ groupId?: string }>();
  const { token, user } = useAuth();
  const [wheelGroups, setWheelGroups] = useState<WheelGroupItem[]>(DEMO_WHEEL_GROUPS);
  const [selectedGroupId, setSelectedGroupId] = useState(DEMO_WHEEL_GROUPS[0].id);
  const [billMode, setBillMode] = useState<BillMode>('100');
  const [customPercent, setCustomPercent] = useState('30');
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [winner, setWinner] = useState<string | null>(null);
  const [winnerJoke, setWinnerJoke] = useState<WinnerJoke | null>(null);
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [liveSpinBanner, setLiveSpinBanner] = useState<string | null>(null);
  const [wheelViewers, setWheelViewers] = useState<WheelViewer[]>([]);
  const [soundEnabled, toggleSound] = useSoundEnabled();
  const lastJokeIdxRef = useRef(-1);
  const isRemoteSpinRef = useRef(false);
  const isSpinningRef = useRef(false);
  const isFocusedRef = useRef(false);
  const remoteWinnerRef = useRef<string | null>(null);
  const remoteModeRef = useRef<{ billMode: BillMode; customPercent: string } | null>(null);

  const loadWheelGroups = useCallback(() => {
    if (!token) return;
    api
      .listGroups(token)
      .then(async (list) => {
        if (list.length === 0) return;
        const hydrated = await Promise.all(
          list.map(async (g) => {
            try {
              const members = await api.listMembers(token, g.id);
              return {
                id: g.id,
                name: g.name,
                members: members.length > 0 ? members.map((m) => m.displayName) : ['Thành viên'],
                memberDtos: members,
              };
            } catch {
              return { id: g.id, name: g.name, members: ['An', 'Bình'] };
            }
          })
        );
        setWheelGroups(hydrated);
        setSelectedGroupId((prev) => {
          if (params.groupId && hydrated.some((h) => h.id === params.groupId)) {
            return params.groupId;
          }
          return hydrated.some((h) => h.id === prev) ? prev : hydrated[0].id;
        });
      })
      .catch(() => {});
  }, [token, params.groupId]);

  useEffect(() => {
    if (params.groupId && wheelGroups.some((g) => g.id === params.groupId)) {
      setSelectedGroupId(params.groupId);
    }
  }, [params.groupId, wheelGroups]);

  useEffect(() => {
    loadWheelGroups();
  }, [loadWheelGroups]);

  useFocusEffect(
    useCallback(() => {
      loadWheelGroups();
    }, [loadWheelGroups])
  );

  const rotation = useSharedValue(0);
  const pointerRot = useSharedValue(0);
  const isSpinningSV = useSharedValue(false);
  const pulse = useSharedValue(1);

  const playTick = () => {
    playSfx('wheelPeg');
  };

  const playWin = () => {
    playSfx('wheelWin');
  };

  useAnimatedReaction(
    () => Math.floor(rotation.value / 20),
    (curr, prev) => {
      if (prev !== null && curr !== prev && isSpinningSV.value) {
        pointerRot.value = withSequence(
          withTiming(-22, { duration: 40 }),
          withSpring(0, { damping: 10, stiffness: 300 })
        );
        runOnJS(playTick)();
      }
    }
  );

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.07, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [pulse]);

  const selectedGroup = wheelGroups.find((g) => g.id === selectedGroupId) || wheelGroups[0];

  const segments = useMemo(
    () => buildWheelSegments(selectedGroup.members, weights),
    [selectedGroup, weights]
  );

  const latestRef = useRef({
    billMode,
    customPercent,
    segments,
    selectedGroup,
  });
  latestRef.current = { billMode, customPercent, segments, selectedGroup };

  const wheelAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const pointerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${pointerRot.value}deg` }],
  }));

  const pulseAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: spinning ? 0.96 : pulse.value }],
  }));

  const handleSelectGroup = (groupId: string) => {
    if (spinning) return;
    playSfx('pop');
    setSelectedGroupId(groupId);
    setWinner(null);
  };

  const cycleMemberWeight = (name: string) => {
    if (spinning) return;
    playSfx('pop');
    Haptics.selectionAsync().catch(() => {});
    setWeights((prev) => {
      const cur = prev[name] || 1;
      const next = cur >= 3 ? 1 : cur + 1;
      return { ...prev, [name]: next };
    });
  };

  const stepCustomPct = (delta: number) => {
    const cur = parseInt(customPercent || '0', 10) || 0;
    const next = Math.max(0, Math.min(100, cur + delta));
    setCustomPercent(String(next));
  };

  const onSpinComplete = (finalDeg: number) => {
    isSpinningSV.value = false;
    isSpinningRef.current = false;
    setSpinning(false);

    const { billMode: curBillMode, customPercent: curCustomPct, segments: curSegments, selectedGroup: curGroup } =
      latestRef.current;
    const activeBillMode = remoteModeRef.current?.billMode ?? curBillMode;
    const activeCustomPct = remoteModeRef.current?.customPercent ?? curCustomPct;
    remoteModeRef.current = null;

    const normalized = (360 - (finalDeg % 360)) % 360;
    const angleHit = curSegments.find((s) => normalized >= s.start && normalized < s.end) || curSegments[0];
    const remoteWinner = remoteWinnerRef.current;
    remoteWinnerRef.current = null;
    const winnerLabel = remoteWinner && curGroup.members.includes(remoteWinner) ? remoteWinner : angleHit.name;
    setWinner(winnerLabel);

    const pctLabel = activeBillMode === 'CUSTOM' ? `${activeCustomPct || '0'}%` : `${activeBillMode}%`;
    const pickNonRepeating = <T,>(arr: T[]): T => {
      if (arr.length <= 1) return arr[0];
      let idx = Math.floor(Math.random() * arr.length);
      if (idx === lastJokeIdxRef.current) {
        idx = (idx + 1) % arr.length;
      }
      lastJokeIdxRef.current = idx;
      return arr[idx];
    };

    if (activeBillMode === '0') {
      const fn = pickNonRepeating(JOKES_FREE);
      setWinnerJoke(fn(winnerLabel));
    } else if (activeBillMode === '100') {
      const fn = pickNonRepeating(JOKES_FULL);
      setWinnerJoke(fn(winnerLabel));
    } else {
      const fn = pickNonRepeating(JOKES_PARTIAL);
      setWinnerJoke(fn(winnerLabel, pctLabel));
    }

    setShowWinnerModal(true);
    setLiveSpinBanner(null);
    playWin();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    // Persist spin result to backend (triggers WHEEL_SPIN_RESULT log/notification) if local user spun on a real group
    const remote = isRemoteSpinRef.current;
    isRemoteSpinRef.current = false;
    if (!remote && token && !curGroup.id.startsWith('demo-') && curGroup.memberDtos) {
      const winnerDto = curGroup.memberDtos.find((m) => m.displayName === winnerLabel);
      if (winnerDto) {
        const backendMode: 'FULL' | 'HALF' | 'FREE' =
          activeBillMode === '0' ? 'FREE' : activeBillMode === '50' ? 'HALF' : 'FULL';
        api
          .saveWheelSpin(token, curGroup.id, {
            winnerMemberId: winnerDto.id,
            mode: backendMode,
          })
          .catch(() => {});
      }
    }
  };

  const runWheelAnimation = (extraTurns: number, stopDeg: number, durationMs = 3800) => {
    playSfx('wheelStart');
    isSpinningSV.value = true;
    isSpinningRef.current = true;
    setSpinning(true);
    setWinner(null);
    setShowWinnerModal(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    const currentBase = Math.ceil(rotation.value / 360) * 360;
    const target = currentBase + 360 * extraTurns + stopDeg;
    rotation.value = withTiming(
      target,
      { duration: durationMs, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(onSpinComplete)(target);
        }
      }
    );
  };

  const applyRemoteSpin = (ev: {
    actorName?: string;
    billMode?: string;
    customPercent?: string;
    weights?: Record<string, number>;
    winnerName?: string;
    extraSpins?: number;
    stopAngleDeg?: number;
  }, durationMs = 3800) => {
    const incomingMode: BillMode =
      ev.billMode === '100' || ev.billMode === '50' || ev.billMode === '0' || ev.billMode === 'CUSTOM'
        ? ev.billMode
        : latestRef.current.billMode;
    const incomingPct = ev.customPercent || latestRef.current.customPercent;
    setBillMode(incomingMode);
    if (ev.customPercent) {
      setCustomPercent(ev.customPercent);
    }
    if (ev.weights && typeof ev.weights === 'object') {
      setWeights(ev.weights);
    }
    remoteModeRef.current = { billMode: incomingMode, customPercent: incomingPct };
    remoteWinnerRef.current = ev.winnerName || null;
    setLiveSpinBanner(`${ev.actorName || 'Thành viên'} đang quay vòng quay!`);
    isRemoteSpinRef.current = true;
    runWheelAnimation(ev.extraSpins || 6, ev.stopAngleDeg || 0, durationMs);
  };

  const { connected: wsConnected, sendWheelSpinStart } = useGroupRealtime(
    [selectedGroup.id],
    (ev) => {
      if (ev.groupId !== latestRef.current.selectedGroup.id) return;
      if (ev.type === 'MEMBER_ADDED' || ev.type === 'MEMBER_REMOVED' || ev.type === 'GROUP_UPDATED') {
        loadWheelGroups();
        if (ev.message) {
          setLiveSpinBanner(ev.message);
        }
        return;
      }
      if (ev.type === 'WHEEL_VIEWERS_UPDATED') {
        setWheelViewers(Array.isArray(ev.viewers) ? ev.viewers : []);
        return;
      }
      if (!isFocusedRef.current) {
        return;
      }
      if (ev.type === 'WHEEL_INVITE' && !isSpinningRef.current && ev.message) {
        setLiveSpinBanner(ev.message);
        return;
      }
      if (ev.type === 'WHEEL_SPIN_RESULT' && !isSpinningRef.current && ev.message) {
        setLiveSpinBanner(ev.message);
        return;
      }
      if (ev.type === 'WHEEL_SPIN_START' && !isSpinningRef.current) {
        realtimeManager.consumeRecentSpin(ev.groupId);
        applyRemoteSpin(ev, 3800);
      }
    }
  );

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      const gid = selectedGroup.id;
      if (user && gid) {
        realtimeManager.joinWheelRoom({
          groupId: gid,
          userId: user.id,
          userName: user.name,
          avatarUrl: user.avatarUrl,
        });
      }
      if (gid && !isSpinningRef.current) {
        const pending = realtimeManager.consumeRecentSpin(gid);
        if (pending) {
          const remaining = Math.max(900, 3800 - pending.elapsedMs);
          applyRemoteSpin(pending.event, remaining);
        }
      }
      return () => {
        isFocusedRef.current = false;
        if (gid) {
          realtimeManager.leaveWheelRoom(gid);
        }
        setWheelViewers([]);
      };
    }, [selectedGroup.id, user?.id, user?.name, user?.avatarUrl])
  );

  const handleBroadcastInvite = () => {
    playSfx('pop');
    realtimeManager.sendWheelInvite({
      groupId: selectedGroup.id,
      groupName: selectedGroup.name,
      hostName: user?.name || 'Thành viên',
      hostAvatarUrl: user?.avatarUrl,
    });
    setLiveSpinBanner(`Đã gửi thông báo mời cả nhóm ${selectedGroup.name} xem quay trực tiếp!`);
  };

  const handleSpin = () => {
    if (isSpinningRef.current) return;
    isRemoteSpinRef.current = false;
    remoteWinnerRef.current = null;
    remoteModeRef.current = null;
    setLiveSpinBanner(null);
    const extraTurns = 6;
    const stopAngleDeg = Math.floor(Math.random() * 360);
    const normalized = (360 - (stopAngleDeg % 360)) % 360;
    const activeSegments = buildWheelSegments(selectedGroup.members, weights);
    const hit = activeSegments.find((s) => normalized >= s.start && normalized < s.end) || activeSegments[0];
    sendWheelSpinStart({
      groupId: selectedGroup.id,
      groupName: selectedGroup.name,
      hostAvatarUrl: user?.avatarUrl,
      spinnerName: user?.name || 'Thành viên',
      billMode,
      customPercent,
      winnerName: hit.name,
      extraSpins: extraTurns,
      stopAngleDeg,
      weights,
    });
    runWheelAnimation(extraTurns, stopAngleDeg);
  };

  const activePercent =
    billMode === '100'
      ? '100%'
      : billMode === '50'
      ? '50%'
      : billMode === '0'
      ? 'Miễn phí 0%'
      : `${customPercent || '0'}%`;

  const pegDots = Array.from({ length: 18 }, (_, i) =>
    polarToCartesian(RADIUS, RADIUS, RADIUS - 8, i * (360 / 18))
  );

  return (
    <View style={styles.root}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Gen-Z Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleCol}>
            <View style={styles.kickerRow}>
              <View style={styles.kickerPill}>
                <Ionicons name="sparkles" size={12} color={Theme.champagne600} />
                <Text style={styles.kickerText}>VÒNG QUAY MAY MẮN</Text>
              </View>
              {wsConnected ? (
                <View style={styles.wsLivePill}>
                  <View style={styles.wsLiveDot} />
                  <Text style={styles.wsLiveText}>Live</Text>
                </View>
              ) : (
                <View style={styles.wsOfflinePill}>
                  <View style={styles.wsOfflineDot} />
                  <Text style={styles.wsOfflineText}>Offline</Text>
                </View>
              )}
            </View>
            <Text style={styles.title} numberOfLines={1}>
              Ai Bao Kèo Này?
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              sfx="none"
              style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
              onPress={toggleSound}
            >
              <Ionicons
                name={soundEnabled ? 'volume-high' : 'volume-mute'}
                size={16}
                color={soundEnabled ? Theme.primaryDark : Theme.textMuted}
              />
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
              onPress={() => !spinning && setWeights({})}
            >
              <Ionicons name="refresh" size={15} color={Theme.text} />
              <Text style={styles.resetText}>1x</Text>
            </Pressable>
          </View>
        </View>

        {/* Group Selector Strip */}
        <Animated.View entering={FadeInDown.duration(260).springify()} style={styles.groupStrip}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {wheelGroups.map((g) => {
              const active = g.id === selectedGroupId;
              return (
                <Pressable
                  key={g.id}
                  style={({ pressed }) => [
                    styles.groupChip,
                    active && styles.groupChipActive,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => handleSelectGroup(g.id)}
                >
                  <Text style={[styles.groupChipText, active && styles.groupChipTextActive]}>
                    {g.name} ({g.members.length})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>

        {liveSpinBanner ? (
          <View style={styles.liveSpinToast}>
            <Ionicons name="radio" size={15} color={Theme.cardDark} />
            <Text style={styles.liveSpinText} numberOfLines={2}>
              {liveSpinBanner}
            </Text>
          </View>
        ) : null}

        {/* Compact Live Lobby Strip */}
        <View style={styles.lobbyStrip}>
          <View style={styles.lobbyLeft}>
            <View style={[styles.lobbyDot, wheelViewers.length > 0 && styles.lobbyDotActive]} />
            <Text style={styles.lobbyText} numberOfLines={1}>
              {wheelViewers.length > 0
                ? `${wheelViewers.length}/${selectedGroup.members.length} đang xem trực tiếp`
                : `${selectedGroup.members.length} thành viên sẵn sàng`}
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.inviteBtn, pressed && styles.pressed]}
            onPress={handleBroadcastInvite}
          >
            <Ionicons name="notifications-outline" size={13} color="#FFFFFF" />
            <Text style={styles.inviteBtnText}>Mời cả nhóm</Text>
          </Pressable>
        </View>

        {/* Bill Stake Card */}
        <Animated.View entering={FadeInDown.delay(60).duration(280).springify()} style={[styles.card, cardShadow]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardLabel}>Mức chịu bill người trúng</Text>
            <View style={styles.stakeBadge}>
              <Text style={styles.stakeBadgeText}>{activePercent}</Text>
            </View>
          </View>

          <View style={styles.segmented}>
            {(
              [
                ['100', '100%'],
                ['50', '50%'],
                ['0', '0% Free'],
                ['CUSTOM', 'Tuỳ chỉnh'],
              ] as [BillMode, string][]
            ).map(([k, label]) => (
              <Pressable
                key={k}
                sfx="pop"
                style={[styles.segBtn, billMode === k && styles.segBtnActive]}
                onPress={() => setBillMode(k)}
              >
                <Text style={[styles.segText, billMode === k && styles.segTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {billMode === 'CUSTOM' ? (
            <View style={styles.stepperRow}>
              <Text style={styles.stepperLabel}>Nhập % bill:</Text>
              <View style={styles.stepperBox}>
                <Pressable style={styles.stepBtn} onPress={() => stepCustomPct(-5)}>
                  <Text style={styles.stepBtnText}>−</Text>
                </Pressable>
                <View style={styles.stepInputWrap}>
                  <TextInput
                    style={styles.stepInput}
                    keyboardType="numeric"
                    maxLength={3}
                    value={customPercent}
                    onChangeText={(t) => setCustomPercent(t.replace(/[^0-9]/g, ''))}
                  />
                  <Text style={styles.stepPct}>%</Text>
                </View>
                <Pressable style={styles.stepBtn} onPress={() => stepCustomPct(5)}>
                  <Text style={styles.stepBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </Animated.View>

        {/* Roulette Stage with Cute Orbiting Member Avatars */}
        <View style={[styles.wheelStage, { width: STAGE_W, height: STAGE_H }]}>
          {/* Orbiting Cute Member Avatars Around the Wheel */}
          {(selectedGroup.memberDtos && selectedGroup.memberDtos.length > 0
            ? selectedGroup.memberDtos
            : selectedGroup.members.map((mName, idx) => ({
                id: `demo-${idx}`,
                displayName: mName,
                role: (idx === 0 ? 'ADMIN' : 'MEMBER') as 'ADMIN' | 'MEMBER',
                user: undefined,
              }))
          )
            .slice(0, 8)
            .map((member, idx, arr) => {
              const memberName = member.displayName;
              const angle = getOrbitAngleDeg(idx, arr.length);
              const pos = polarToCartesian(STAGE_CX, STAGE_CY, ORBIT_R, angle);
              const isWatching = wheelViewers.some(
                (v) =>
                  (member.user?.id && v.userId === member.user.id) ||
                  v.name.trim().toLowerCase() === memberName.trim().toLowerCase()
              );
              const isMe = Boolean(
                (user?.id && member.user?.id === user.id) ||
                  (user?.name && memberName.trim().toLowerCase() === user.name.trim().toLowerCase())
              );
              const avatarUri = member.user?.avatarUrl || (isMe ? user?.avatarUrl : undefined);
              return (
                <OrbitMemberBubble
                  key={member.id}
                  name={memberName}
                  avatarUrl={avatarUri}
                  isAdmin={member.role === 'ADMIN'}
                  isWatching={isWatching}
                  isWinner={winner === memberName}
                  isMe={isMe}
                  weight={weights[memberName] || 1}
                  accentColor={LUXE_SLICE_COLORS[idx % LUXE_SLICE_COLORS.length]}
                  left={pos.x - 32}
                  top={pos.y - 26}
                  index={idx}
                  onPress={() => cycleMemberWeight(memberName)}
                />
              );
            })}

          <View style={[styles.wheelCorePos, { left: STAGE_CX - (RADIUS + 8), top: STAGE_CY - (RADIUS + 8) - 18 }]}>
            {/* Crisp 3D SVG Pointer with physical peg flick */}
            <Animated.View style={[styles.pointerWrap, pointerAnimStyle]}>
              <Svg width={38} height={38} viewBox="0 0 42 42">
                <Defs>
                  <LinearGradient id="ptrGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0%" stopColor="#FF7A7E" />
                    <Stop offset="100%" stopColor="#E11D48" />
                  </LinearGradient>
                </Defs>
                <Polygon
                  points="21,40 5,6 37,6"
                  fill="url(#ptrGrad)"
                  stroke="#FFFFFF"
                  strokeWidth={3.5}
                />
                <Circle cx={21} cy={13} r={4} fill="#FFFFFF" />
              </Svg>
            </Animated.View>

            <View style={[styles.bezelOuter, cardShadow]}>
            <Animated.View style={wheelAnimStyle}>
              <Svg width={SIZE} height={SIZE}>
                <Defs>
                  <RadialGradient id="bezelGrad" cx="50%" cy="45%" r="55%">
                    <Stop offset="78%" stopColor="#7C3AED" />
                    <Stop offset="100%" stopColor="#4C1D95" />
                  </RadialGradient>
                  {segments.map((seg, i) => (
                    <RadialGradient key={`g-${i}`} id={`sliceGrad-${i}`} cx="50%" cy="50%" r="55%">
                      <Stop offset="25%" stopColor={seg.color} stopOpacity="0.92" />
                      <Stop offset="100%" stopColor={seg.color} stopOpacity="1" />
                    </RadialGradient>
                  ))}
                  <RadialGradient id="innerDepth" cx="50%" cy="50%" r="50%">
                    <Stop offset="82%" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="100%" stopColor="#1E1B4B" stopOpacity="0.24" />
                  </RadialGradient>
                </Defs>

                {/* 3D Pop Violet Outer Ring */}
                <Circle cx={RADIUS} cy={RADIUS} r={RADIUS - 2} fill="url(#bezelGrad)" />
                {pegDots.map((dot, idx) => (
                  <G key={idx}>
                    <Circle
                      cx={dot.x}
                      cy={dot.y}
                      r={idx % 2 === 0 ? 4.2 : 3}
                      fill={idx % 2 === 0 ? '#FFB800' : '#FFFFFF'}
                    />
                    <Circle
                      cx={dot.x - 0.8}
                      cy={dot.y - 0.8}
                      r={idx % 2 === 0 ? 1.4 : 1}
                      fill="#FFFBEB"
                    />
                  </G>
                ))}

                {/* Glossy Pop Color Slices */}
                <G>
                  {segments.map((seg, i) => {
                    const labelPos = polarToCartesian(RADIUS, RADIUS, WHEEL_R * 0.68, seg.mid);
                    const textRot = seg.mid > 180 ? seg.mid + 90 : seg.mid - 90;
                    const sliceLabel = seg.name.length > 9 ? seg.name.trim().split(/\s+/).slice(-1)[0] : seg.name;
                    return (
                      <G key={seg.name}>
                        {segments.length === 1 ? (
                          <Circle
                            cx={RADIUS}
                            cy={RADIUS}
                            r={WHEEL_R}
                            fill={`url(#sliceGrad-${i})`}
                            stroke="#FFFFFF"
                            strokeWidth={3}
                          />
                        ) : (
                          <Path
                            d={slicePath(RADIUS, RADIUS, WHEEL_R, seg.start, seg.end)}
                            fill={`url(#sliceGrad-${i})`}
                            stroke="#FFFFFF"
                            strokeWidth={3}
                          />
                        )}
                        <SvgText
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#FFFFFF"
                          fontSize={segments.length > 5 ? 12 : 14}
                          fontWeight="900"
                          textAnchor="middle"
                          alignmentBaseline="middle"
                          transform={`rotate(${textRot}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {sliceLabel}
                        </SvgText>
                      </G>
                    );
                  })}
                </G>

                {/* Subtle 3D Inner Rim Depth */}
                <Circle cx={RADIUS} cy={RADIUS} r={WHEEL_R} fill="url(#innerDepth)" />
                <Circle cx={RADIUS} cy={RADIUS} r={WHEEL_R} fill="none" stroke="#FFFFFF" strokeWidth={2.5} />
              </Svg>
            </Animated.View>

            {/* Tactile 3D Center Spin Button */}
            <Animated.View style={[styles.medallionPos, pulseAnimStyle]}>
              <Pressable style={styles.medallionOuter} onPress={handleSpin} disabled={spinning}>
                <View style={styles.medallionInner}>
                  <Text style={styles.medallionText}>{spinning ? '...' : 'QUAY'}</Text>
                </View>
              </Pressable>
            </Animated.View>
          </View>
          </View>
        </View>

        {/* Probability Chips */}
        <Animated.View layout={LinearTransition.springify()} style={[styles.card, cardShadow]}>
          <Text style={styles.weightHint}>Chạm vào tên để tăng tỉ lệ trúng (1x → 3x):</Text>
          <View style={styles.weightWrap}>
            {segments.map((seg) => (
              <Pressable
                key={seg.name}
                style={({ pressed }) => [styles.weightPill, pressed && styles.pressed]}
                onPress={() => cycleMemberWeight(seg.name)}
              >
                <View style={[styles.dot, { backgroundColor: seg.color }]} />
                <Text style={styles.weightName}>{seg.name}</Text>
                <Text style={styles.weightPct}>{seg.percent}%</Text>
                {seg.weight > 1 ? (
                  <View style={styles.multBadge}>
                    <Text style={styles.multBadgeText}>{seg.weight}x</Text>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Winner Celebration Modal with Joke Icon & Roast */}
      <Modal visible={showWinnerModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Animated.View entering={ZoomIn.springify()} style={[styles.winnerCard, cardShadow]}>
            <View style={styles.trophyWrap}>
              <View style={[styles.stickerHalo, { borderColor: winnerJoke?.color || Theme.warning }]}>
                <Image
                  source={winnerJoke?.sticker || STICKERS.shibaCash}
                  style={styles.stickerImg}
                  resizeMode="contain"
                />
              </View>
              <View style={[styles.jokeMiniBadge, { backgroundColor: winnerJoke?.color || Theme.warning }]}>
                <MaterialCommunityIcons
                  name={winnerJoke?.badgeIcon || 'fire'}
                  size={15}
                  color="#FFFFFF"
                />
              </View>
            </View>
            <View style={styles.winnerBadge}>
              <Text style={styles.winnerBadgeText}>{winnerJoke?.tag || 'CHỐT ĐƠN THÀNH CÔNG!'}</Text>
            </View>
            <Text style={styles.winnerName}>{winner}</Text>
            <Text style={styles.winnerDesc}>
              {winnerJoke?.line || `Vũ trụ đã chọn ${winner} cho nhóm ${selectedGroup.name}!`}
            </Text>
            <View style={styles.stakePill}>
              <Text style={styles.stakePillText}>Mức áp dụng: {activePercent}</Text>
            </View>
            <View style={styles.modalActions}>
              <Pressable style={styles.modalBackBtn} onPress={() => setShowWinnerModal(false)}>
                <Text style={styles.modalBackText}>Quay lại</Text>
              </Pressable>
              <Pressable
                style={styles.modalApplyBtn}
                onPress={() => {
                  setShowWinnerModal(false);
                  router.push('/(tabs)/add');
                }}
              >
                <Text style={styles.modalApplyText}>Chia bill ngay</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.background },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 14, paddingBottom: 108 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  headerTitleCol: { flex: 1, minWidth: 0 },
  kickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: Theme.champagne100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wsLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  wsLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Theme.primaryDark },
  wsLiveText: { fontSize: 10, fontWeight: '900', color: Theme.primaryDark },
  wsOfflinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  wsOfflineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D97706' },
  wsOfflineText: { fontSize: 10, fontWeight: '900', color: '#B45309' },
  liveSpinToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.champagne100,
    borderWidth: 1.5,
    borderColor: '#C4B5FD',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  liveSpinText: { flex: 1, fontSize: 12.5, fontWeight: '800', color: Theme.cardDark },
  lobbyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Theme.card,
    borderWidth: 2,
    borderColor: Theme.border,
    borderRadius: 99,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
  },
  lobbyLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 },
  lobbyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#A78BFA' },
  lobbyDotActive: { backgroundColor: '#10B981' },
  lobbyText: { flex: 1, fontSize: 12, fontWeight: '800', color: Theme.text },
  inviteBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderBottomWidth: 2,
    borderBottomColor: '#5B21B6',
  },
  inviteBtnText: { fontSize: 11.5, fontWeight: '900', color: '#FFFFFF' },
  orbitItemPos: {
    position: 'absolute',
    width: 64,
    alignItems: 'center',
    zIndex: 25,
  },
  orbitPress: { alignItems: 'center', gap: 3 },
  orbitRing: {
    padding: 2.5,
    borderRadius: 24,
    borderWidth: 2.5,
    backgroundColor: '#FFFFFF',
    position: 'relative',
    ...cardShadow,
  },
  orbitRingLive: { borderColor: '#10B981' },
  orbitRingWinner: { borderColor: Theme.warning, borderWidth: 3 },
  adminCrownBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#F59E0B',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  watchingDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  orbitMultBadge: {
    position: 'absolute',
    bottom: -3,
    left: -5,
    backgroundColor: Theme.cardDark,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 99,
  },
  orbitMultText: { fontSize: 8.5, fontWeight: '900', color: '#FFFFFF' },
  orbitNamePill: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2,
    maxWidth: 66,
  },
  orbitNamePillLive: { borderColor: '#6EE7B7', backgroundColor: '#ECFDF5' },
  orbitNamePillWinner: { borderColor: Theme.warning, backgroundColor: '#FEF3C7' },
  orbitNameText: { fontSize: 10, fontWeight: '800', color: Theme.text, textAlign: 'center' },
  kickerText: { fontSize: 10, fontWeight: '900', color: Theme.champagne600, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '900', color: Theme.text, marginTop: 4 },
  headerActions: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.card,
    borderWidth: 2,
    borderColor: Theme.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
  },
  resetText: { fontSize: 12, fontWeight: '800', color: Theme.text },
  groupStrip: { marginHorizontal: -4 },
  chipScroll: { gap: 8, paddingHorizontal: 4 },
  groupChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: Theme.card,
    borderWidth: 2,
    borderColor: Theme.border,
  },
  groupChipActive: { backgroundColor: Theme.cardDark, borderColor: Theme.cardDark },
  groupChipText: { fontSize: 12, fontWeight: '800', color: Theme.textMuted },
  groupChipTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 14,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardLabel: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '800', color: Theme.text },
  stakeBadge: {
    flexShrink: 0,
    backgroundColor: Theme.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Theme.primaryBorder,
  },
  stakeBadgeText: { fontSize: 12, fontWeight: '900', color: Theme.primaryDark },
  segmented: {
    flexDirection: 'row',
    backgroundColor: Theme.background,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: Theme.cardDark },
  segText: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  segTextActive: { color: '#FFFFFF', fontWeight: '800' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { fontSize: 13, fontWeight: '700', color: Theme.text },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.background,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 4,
    gap: 4,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Theme.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.border,
  },
  stepBtnText: { fontSize: 16, fontWeight: '900', color: Theme.text },
  stepInputWrap: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  stepInput: {
    width: 36,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '900',
    color: Theme.cardDark,
    fontVariant: ['tabular-nums'],
  },
  stepPct: { fontSize: 13, fontWeight: '800', color: Theme.textMuted, marginLeft: 2 },
  wheelStage: {
    alignSelf: 'center',
    position: 'relative',
    marginVertical: 2,
  },
  wheelCorePos: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  pointerWrap: { zIndex: 20, marginBottom: -14 },
  bezelOuter: {
    borderRadius: 999,
    padding: 5,
    backgroundColor: Theme.cardDark,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionPos: { position: 'absolute', zIndex: 15 },
  medallionOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: Theme.warning,
    borderBottomWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionText: { fontSize: 13, fontWeight: '900', letterSpacing: 1, color: '#FFFFFF' },
  weightHint: { fontSize: 12, fontWeight: '700', color: Theme.textMuted, textAlign: 'center' },
  weightWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  weightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.background,
    borderWidth: 2,
    borderColor: Theme.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  weightName: { fontSize: 12, fontWeight: '800', color: Theme.text },
  weightPct: { fontSize: 12, fontWeight: '800', color: Theme.textMuted, fontVariant: ['tabular-nums'] },
  multBadge: { backgroundColor: Theme.champagne100, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 99 },
  multBadgeText: { fontSize: 10, fontWeight: '900', color: Theme.champagne600 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  winnerCard: {
    backgroundColor: Theme.card,
    borderRadius: 30,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    borderWidth: 3,
    borderColor: Theme.warning,
  },
  trophyWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerHalo: {
    width: 118,
    height: 118,
    borderRadius: 36,
    backgroundColor: Theme.background,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  stickerImg: {
    width: 102,
    height: 102,
  },
  jokeMiniBadge: {
    position: 'absolute',
    right: -6,
    bottom: -4,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  winnerBadge: {
    backgroundColor: Theme.champagne100,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 99,
  },
  winnerBadgeText: { fontSize: 11, fontWeight: '900', color: Theme.champagne600, letterSpacing: 1 },
  winnerName: { fontSize: 30, fontWeight: '900', color: Theme.text },
  winnerDesc: { fontSize: 14, fontWeight: '600', color: Theme.textMuted, textAlign: 'center', lineHeight: 20 },
  stakePill: {
    backgroundColor: Theme.background,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
  },
  stakePillText: { fontSize: 12, fontWeight: '800', color: Theme.text },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 6 },
  modalBackBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: Theme.background,
    borderWidth: 2,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  modalBackText: { fontSize: 13, fontWeight: '800', color: Theme.textMuted },
  modalApplyBtn: {
    flex: 1.5,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: Theme.primary,
    borderBottomWidth: 4,
    borderBottomColor: Theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalApplyText: { fontSize: 13, fontWeight: '900', color: '#FFFFFF' },
  pressed: { opacity: 0.85 },
});
