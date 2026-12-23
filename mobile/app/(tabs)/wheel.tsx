import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  ImageSourcePropType,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { LucianButton, LucianFloatingBuddy, LucianSegmentedControl, LucianToggle } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { NotificationBellButton } from '@/components/NotificationBellButton';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { UserAvatar } from '@/components/UserAvatar';
import { playSfx, useSoundEnabled } from '@/services/sound';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api, GroupMemberDto } from '@/services/api';
import {
  getGroupLockReason,
  markGroupEventCompleted,
  subscribeWheelLock,
  unlockGroupEvent,
} from '@/services/wheelLock';
import { realtimeManager, useGroupRealtime, WheelViewer } from '@/services/realtime';
import { DEMO_GROUP_EVENTS } from '@/constants/DemoEvents';
import { Theme } from '@/constants/Theme';

const TWILIGHT_WHEEL_GLOW = require('@/assets/images/twilight-wheel-halo-v5.png');
const LUCKY_CHARM_PROP = require('@/assets/images/prop-charm-kawaii.png');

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
const SIZE = Math.min(284, Math.max(248, SCREEN_W - 72));
const RADIUS = SIZE / 2;
const WHEEL_R = RADIUS - 2;

type BillMode = '100' | '50' | '0' | 'CUSTOM';
type WheelPurpose = 'fun' | 'bill';
type SpeedOption = 1 | 1.5 | 2;
type MciName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface FloatingEmojiParticle {
  id: string;
  emoji: string;
  offsetX: number;
  driftX: number;
  riseHeight: number;
}

interface BurstConfettiPiece {
  id: string;
  angleDeg: number;
  distance: number;
  size: number;
  color: string;
  spinDeg: number;
}

const QUICK_EMOTES = ['🔥', '👍', '😂', '😮', '❤️'] as const;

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
    color: '#F59E0B',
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
    color: '#6366F1',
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
    color: '#F59E0B',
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

function buildWheelSegments(members: string[], weightsMap: Record<string, number>, palette: string[]) {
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
      color: palette[i % palette.length],
    };
    cursor += sweep;
    return seg;
  });
}

function FloatingReactionParticle({
  particle,
  onDone,
}: {
  particle: FloatingEmojiParticle;
  onDone: (id: string) => void;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(
      1,
      { duration: 1650, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never },
      (finished) => {
        if (finished) {
          runOnJS(onDone)(particle.id);
        }
      }
    );
  }, [onDone, particle.id, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const opacity = p < 0.16 ? p / 0.16 : p > 0.68 ? Math.max(0, (1 - p) / 0.32) : 1;
    const scale = p < 0.22 ? 0.65 + (p / 0.22) * 0.5 : 1.15 - p * 0.18;
    const translateY = -p * particle.riseHeight;
    const translateX = Math.sin(p * Math.PI * 2) * particle.driftX;
    return {
      opacity,
      transform: [{ translateY }, { translateX }, { scale }],
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.floatingParticleWrap, { right: particle.offsetX }, style]}>
      <Text style={styles.floatingParticleEmoji}>{particle.emoji}</Text>
    </Animated.View>
  );
}

function ShimmerSweep({ width = 140, delayMs = 2000 }: { width?: number; delayMs?: number }) {
  const sweep = useSharedValue(0);

  useEffect(() => {
    sweep.value = withRepeat(
      withSequence(
        withDelay(delayMs, withTiming(1, { duration: 720, easing: Easing.inOut(Easing.ease) })),
        withTiming(0, { duration: 0 })
      ),
      -1,
      false
    );
  }, [delayMs, sweep]);

  const sweepStyle = useAnimatedStyle(() => ({
    opacity: sweep.value > 0.02 && sweep.value < 0.98 ? 0.42 : 0,
    transform: [
      { translateX: -36 + sweep.value * (width + 72) },
      { rotate: '22deg' },
    ],
  }));

  return <Animated.View pointerEvents="none" style={[styles.shimmerStreak, sweepStyle]} />;
}

function ConfettiBurstPieceView({
  piece,
  onDone,
}: {
  piece: BurstConfettiPiece;
  onDone: (id: string) => void;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(
      1,
      { duration: 1150, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never },
      (finished) => {
        if (finished) {
          runOnJS(onDone)(piece.id);
        }
      }
    );
  }, [onDone, piece.id, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const rad = (piece.angleDeg * Math.PI) / 180;
    const tx = Math.cos(rad) * piece.distance * p;
    const ty = Math.sin(rad) * piece.distance * p + p * p * 36;
    const opacity = p < 0.14 ? p / 0.14 : p > 0.65 ? Math.max(0, (1 - p) / 0.35) : 1;
    const scale = 0.7 + Math.sin(p * Math.PI) * 0.45;
    return {
      opacity,
      transform: [
        { translateX: tx },
        { translateY: ty },
        { rotate: `${piece.spinDeg * p}deg` },
        { scale },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.confettiBurstDot,
        { width: piece.size, height: piece.size * 0.68, backgroundColor: piece.color },
        style,
      ]}
    />
  );
}

function SpringEmoteButton({ emoji, onPress }: { emoji: string; onPress: () => void }) {
  const scaleSV = useSharedValue(1);

  const btnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scaleSV.value }],
  }));

  const handleTap = () => {
    scaleSV.value = withSequence(
      withTiming(0.8, { duration: 60 }),
      withSpring(1.22, { damping: 9, stiffness: 320 }),
      withSpring(1, { damping: 12, stiffness: 260 })
    );
    onPress();
  };

  return (
    <Animated.View style={btnStyle}>
      <Pressable
        hitSlop={6}
        style={({ pressed }) => [
          styles.emoteBtn,
          pressed && { backgroundColor: 'rgba(139, 92, 246, 0.22)' },
        ]}
        onPress={handleTap}
      >
        <Text style={styles.emoteEmoji}>{emoji}</Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Smooth animated progress bar + 1x/2x/3x selector card for member odds
 */
function SmoothMemberOddsRow({
  name,
  color,
  percent,
  weight,
  isWatching,
  isExcluded,
  canToggleExclude,
  onSelectWeight,
  onToggleExclude,
}: {
  name: string;
  color: string;
  percent: number;
  weight: number;
  isWatching: boolean;
  isExcluded: boolean;
  canToggleExclude: boolean;
  onSelectWeight: (w: number) => void;
  onToggleExclude: () => void;
}) {
  const { colors, isDark } = useAppTheme();
  const barPct = useSharedValue(isExcluded ? 0 : percent);

  useEffect(() => {
    barPct.value = withSpring(isExcluded ? 0 : percent, {
      damping: 18,
      stiffness: 200,
    });
  }, [barPct, isExcluded, percent]);

  const barFillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, barPct.value))}%`,
  }));

  return (
    <Animated.View
      layout={LinearTransition.springify()}
      style={[
        styles.smoothOddsCard,
        {
          backgroundColor: isExcluded
            ? isDark
              ? 'rgba(255, 255, 255, 0.03)'
              : 'rgba(15, 23, 42, 0.03)'
            : colors.surfaceSubtle,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : colors.border,
          opacity: isExcluded ? 0.65 : 1,
        },
      ]}
    >
      <View style={styles.smoothOddsTopRow}>
        <Pressable
          sfx="pop"
          disabled={!canToggleExclude && !isExcluded}
          style={styles.smoothOddsIdentity}
          onPress={onToggleExclude}
        >
          <View
            style={[
              styles.smoothColorAvatar,
              { backgroundColor: isExcluded ? colors.textLight : color },
            ]}
          >
            <Text style={styles.smoothColorInitial}>
              {(name.trim()[0] || '?').toUpperCase()}
            </Text>
            {isWatching ? <View style={styles.watchingPip} /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={[
                styles.smoothMemberName,
                { color: colors.text },
                isExcluded && { textDecorationLine: 'line-through', color: colors.textMuted },
              ]}
            >
              {name}
            </Text>
            <Text style={[styles.smoothPctMeta, { color: isExcluded ? colors.error : colors.textMuted }]}>
              {isExcluded ? 'Đã tạm loại • Chạm để thêm lại' : `Xác suất trúng: ${percent}%`}
            </Text>
          </View>
        </Pressable>

        {isExcluded ? (
          <Pressable
            sfx="pop"
            style={[
              styles.restoreMiniBtn,
              { backgroundColor: colors.primaryLight, borderColor: colors.primaryBorder },
            ]}
            onPress={onToggleExclude}
          >
            <Ionicons name="refresh" size={13} color={colors.primaryDark} />
            <Text style={[styles.restoreMiniText, { color: colors.primaryDark }]}>Vào lại</Text>
          </Pressable>
        ) : (
          <View
            style={[
              styles.weightPillGroup,
              { backgroundColor: isDark ? 'rgba(10, 9, 22, 0.55)' : 'rgba(124, 58, 237, 0.07)' },
            ]}
          >
            {[1, 2, 3].map((w) => {
              const active = weight === w;
              return (
                <Pressable
                  key={w}
                  sfx="pop"
                  style={[
                    styles.weightStepPill,
                    active && {
                      backgroundColor: color,
                    },
                  ]}
                  onPress={() => onSelectWeight(w)}
                >
                  <Text
                    style={[
                      styles.weightStepText,
                      { color: active ? '#FFFFFF' : colors.textMuted },
                      active && { fontWeight: '800' },
                    ]}
                  >
                    {w}x
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {/* Smooth Liquid Probability Bar */}
      <View
        style={[
          styles.probTrack,
          { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.07)' },
        ]}
      >
        <Animated.View
          style={[
            styles.probFill,
            { backgroundColor: isExcluded ? 'transparent' : color },
            barFillStyle,
          ]}
        />
      </View>
    </Animated.View>
  );
}

export default function WheelScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    groupId?: string;
    eventId?: string;
    eventTitle?: string;
    live?: string;
    liveTs?: string;
  }>();
  const { token, user } = useAuth();
  const { colors, sliceColors, shadowStyle, isDark, mode, setMode } = useAppTheme();

  const [wheelGroups, setWheelGroups] = useState<WheelGroupItem[]>(DEMO_WHEEL_GROUPS);
  const [selectedGroupId, setSelectedGroupId] = useState(DEMO_WHEEL_GROUPS[0].id);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedEventTitle, setSelectedEventTitle] = useState('Kèo mới');
  const [groupEvents, setGroupEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [newEventInput, setNewEventInput] = useState('');
  const [wheelPurpose, setWheelPurpose] = useState<WheelPurpose>('fun');
  const [isLiveSession, setIsLiveSession] = useState(false);
  const [billMode, setBillMode] = useState<BillMode>('100');
  const [customPercent, setCustomPercent] = useState('30');
  const [speedMultiplier, setSpeedMultiplier] = useState<SpeedOption>(1);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [excludedMembers, setExcludedMembers] = useState<string[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [winnerJoke, setWinnerJoke] = useState<WinnerJoke | null>(null);
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [showGroupSheet, setShowGroupSheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [wheelViewers, setWheelViewers] = useState<WheelViewer[]>([]);
  const [particles, setParticles] = useState<FloatingEmojiParticle[]>([]);
  const [confettiBurst, setConfettiBurst] = useState<BurstConfettiPiece[]>([]);
  const [soundEnabled, toggleSound] = useSoundEnabled();
  const [lockVersion, setLockVersion] = useState(0);

  useEffect(() => {
    return subscribeWheelLock(() => setLockVersion((v) => v + 1));
  }, []);

  const lastJokeIdxRef = useRef(-1);
  const isRemoteSpinRef = useRef(false);
  const isSpinningRef = useRef(false);
  const isFocusedRef = useRef(false);
  const remoteWinnerRef = useRef<string | null>(null);
  const remoteModeRef = useRef<{ billMode: BillMode; customPercent: string } | null>(null);
  const pendingRemoteResultRef = useRef(false);
  const waitingForHostResultRef = useRef(false);
  const remoteResultFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const particleSeqRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showQuickToast = useCallback((msg: string) => {
    setLiveToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setLiveToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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
      .catch(() => { });
  }, [token, params.groupId]);

  useEffect(() => {
    if (params.groupId && wheelGroups.some((g) => g.id === params.groupId)) {
      setSelectedGroupId(params.groupId);
    }
  }, [params.groupId, wheelGroups]);

  useEffect(() => {
    if (params.eventTitle || params.eventId) {
      setSelectedEventId(params.eventId || '');
      setSelectedEventTitle(params.eventTitle || 'Kèo mới');
      setWheelPurpose('bill');
    }
  }, [params.eventId, params.eventTitle]);

  useEffect(() => {
    if (params.live === '1') {
      setWheelPurpose('bill');
      setIsLiveSession(true);
    }
  }, [params.live, params.liveTs]);

  useEffect(() => {
    if (!selectedGroupId) return;
    if (selectedGroupId.startsWith('demo-')) {
      setGroupEvents(
        DEMO_GROUP_EVENTS.filter((e) => e.groupId === selectedGroupId).map((e) => ({
          id: e.id,
          title: e.title,
        }))
      );
      return;
    }
    if (!token) {
      setGroupEvents([]);
      return;
    }
    api
      .listExpenses(token, selectedGroupId)
      .then((expenses) => {
        setGroupEvents(expenses.map((e) => ({ id: e.id, title: e.title })));
      })
      .catch(() => {
        setGroupEvents([]);
      });
  }, [selectedGroupId, token]);

  useEffect(() => {
    loadWheelGroups();
  }, [loadWheelGroups]);

  useFocusEffect(
    useCallback(() => {
      loadWheelGroups();
    }, [loadWheelGroups])
  );

  const selectedGroup = wheelGroups.find((g) => g.id === selectedGroupId) || wheelGroups[0];

  const myShortName = useMemo(() => {
    const raw = user?.name?.trim() || selectedGroup.members[0] || 'Bạn';
    return raw.split(/\s+/).slice(-1)[0] || raw;
  }, [user?.name, selectedGroup.members]);

  const spawnReactionParticles = useCallback((emoji: string, burstCount = 2) => {
    setParticles((prev) => {
      const next = [...prev];
      for (let i = 0; i < burstCount; i++) {
        particleSeqRef.current += 1;
        next.push({
          id: `pt-${Date.now()}-${particleSeqRef.current}`,
          emoji,
          offsetX: 10 + (particleSeqRef.current % 4) * 14,
          driftX: (particleSeqRef.current % 2 === 0 ? 1 : -1) * (10 + (particleSeqRef.current % 3) * 6),
          riseHeight: 160 + (particleSeqRef.current % 4) * 26,
        });
      }
      return next.slice(-18);
    });
  }, []);

  const removeParticle = useCallback((id: string) => {
    setParticles((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const fireWinnerConfetti = useCallback(() => {
    const palette = [colors.primary, colors.cardDark, '#F59E0B', '#F43F5E', '#0EA5E9'];
    const pieces: BurstConfettiPiece[] = Array.from({ length: 14 }, (_, i) => ({
      id: `cb-${Date.now()}-${i}`,
      angleDeg: i * (360 / 14) + ((i % 2) * 10 - 5),
      distance: 105 + (i % 3) * 32,
      size: 8 + (i % 3) * 2.5,
      color: palette[i % palette.length],
      spinDeg: (i % 2 === 0 ? 1 : -1) * (240 + (i % 3) * 90),
    }));
    setConfettiBurst(pieces);
  }, [colors.cardDark, colors.primary]);

  const removeConfettiPiece = useCallback((id: string) => {
    setConfettiBurst((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const rotation = useSharedValue(0);
  const pointerRot = useSharedValue(0);
  const isSpinningSV = useSharedValue(false);
  const pulse = useSharedValue(1);
  const liveDotPulse = useSharedValue(1);

  const playTick = () => {
    playSfx('wheelPeg');
  };

  const playWin = () => {
    playSfx('wheelWin');
  };

  useAnimatedReaction(
    () => Math.floor(rotation.value / 18),
    (curr, prev) => {
      if (prev !== null && curr !== prev && isSpinningSV.value) {
        pointerRot.value = withSequence(
          withTiming(-22, { duration: 38 }),
          withSpring(0, { damping: 10, stiffness: 320 })
        );
        runOnJS(playTick)();
      }
    }
  );

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.045, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    liveDotPulse.value = withRepeat(
      withSequence(
        withTiming(1.3, { duration: 850, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.85, { duration: 850, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [liveDotPulse, pulse]);

  const activeMembers = useMemo(() => {
    const filtered = selectedGroup.members.filter((m) => !excludedMembers.includes(m));
    return filtered.length > 0 ? filtered : selectedGroup.members;
  }, [selectedGroup.members, excludedMembers]);

  const segments = useMemo(
    () => buildWheelSegments(activeMembers, weights, sliceColors),
    [activeMembers, weights, sliceColors]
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

  const liveDotAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: liveDotPulse.value }],
  }));

  const spinDurationMs = useMemo(() => {
    if (speedMultiplier === 2) return 1900;
    if (speedMultiplier === 1.5) return 2750;
    return 3800;
  }, [speedMultiplier]);

  const handleSelectGroup = (groupId: string) => {
    if (spinning) return;
    playSfx('pop');
    if (groupId !== selectedGroupId) {
      setSelectedEventId('');
      setSelectedEventTitle('Kèo mới');
    }
    setSelectedGroupId(groupId);
    setExcludedMembers([]);
    setWinner(null);
    setLiveToast(null);
  };

  const handleSelectEvent = (eventId: string, eventTitle: string) => {
    if (spinning) return;
    playSfx('pop');
    setSelectedEventId(eventId);
    setSelectedEventTitle(eventTitle.trim() || 'Kèo mới');
    setExcludedMembers([]);
    setWinner(null);
    setShowGroupSheet(false);
  };

  const setMemberWeight = (name: string, nextWeight: number) => {
    if (spinning) return;
    Haptics.selectionAsync().catch(() => { });
    setWeights((prev) => ({ ...prev, [name]: nextWeight }));
  };

  const toggleExcludeMember = (name: string) => {
    if (spinning) return;
    Haptics.selectionAsync().catch(() => { });
    setExcludedMembers((prev) => {
      if (prev.includes(name)) {
        return prev.filter((m) => m !== name);
      }
      const remainingCount = selectedGroup.members.filter((m) => !prev.includes(m) && m !== name).length;
      if (remainingCount < 1) return prev;
      return [...prev, name];
    });
  };

  const handleEliminateAndSpinNext = () => {
    if (!winner || isSpinningRef.current) return;
    const nextExcluded = excludedMembers.includes(winner)
      ? excludedMembers
      : [...excludedMembers, winner];
    const remaining = selectedGroup.members.filter((m) => !nextExcluded.includes(m));

    if (remaining.length === 0) {
      setExcludedMembers([]);
      setShowWinnerModal(false);
      showQuickToast('Đã quay hết các thành viên — khôi phục đủ cả nhóm!');
      return;
    }

    setExcludedMembers(nextExcluded);
    setShowWinnerModal(false);

    // If >= 2 members remain, spin immediately for the remaining members!
    if (remaining.length >= 2) {
      setTimeout(() => {
        if (isSpinningRef.current) return;
        isRemoteSpinRef.current = false;
        remoteWinnerRef.current = null;
        remoteModeRef.current = null;
        const extraTurns = speedMultiplier === 2 ? 7 : 6;
        const stopAngleDeg = Math.floor(Math.random() * 360);
        const normalized = (360 - (stopAngleDeg % 360)) % 360;
        const nextSegs = buildWheelSegments(remaining, weights, sliceColors);
        const hit = nextSegs.find((s) => normalized >= s.start && normalized < s.end) || nextSegs[0];
        showQuickToast(`Đã loại ${winner} • Quay tiếp ${remaining.length} người còn lại!`);
        if (!isFunMode && isLiveSession) {
          sendWheelSpinStart({
            groupId: selectedGroup.id,
            groupName: selectedGroup.name,
            eventId: selectedEventId || undefined,
            eventTitle: selectedEventTitle || 'Kèo mới',
            hostAvatarUrl: user?.avatarUrl,
            spinnerName: user?.name || 'Thành viên',
            billMode,
            customPercent,
            winnerName: hit.name,
            extraSpins: extraTurns,
            stopAngleDeg,
            durationMs: spinDurationMs,
            weights,
            excludedMembers: nextExcluded,
          });
        }
        runWheelAnimation(extraTurns, stopAngleDeg, spinDurationMs);
      }, 220);
    } else {
      showQuickToast(`Đã loại ${winner} • Còn lại duy nhất ${remaining[0]}!`);
    }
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
      if (isLiveSession) {
        const seed = Math.round(normalized) + winnerLabel.length;
        return arr[seed % arr.length];
      }
      let idx = Math.floor(Math.random() * arr.length);
      if (idx === lastJokeIdxRef.current) {
        idx = (idx + 1) % arr.length;
      }
      lastJokeIdxRef.current = idx;
      return arr[idx];
    };

    if (activeBillMode === '0') {
      setWinnerJoke(pickNonRepeating(JOKES_FREE)(winnerLabel));
    } else if (activeBillMode === '100') {
      setWinnerJoke(pickNonRepeating(JOKES_FULL)(winnerLabel));
    } else {
      setWinnerJoke(pickNonRepeating(JOKES_PARTIAL)(winnerLabel, pctLabel));
    }

    const revealWinnerCelebration = () => {
      spawnReactionParticles('🎉', 3);
      spawnReactionParticles('🔥', 2);
      fireWinnerConfetti();
      setShowWinnerModal(true);
      setLiveToast(null);
      playWin();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
    };

    const remote = isRemoteSpinRef.current;
    isRemoteSpinRef.current = false;

    if (remote && pendingRemoteResultRef.current) {
      // Wait for host's WHEEL_SPIN_RESULT broadcast (with 1400ms fallback) so viewer never sees result before host finishes spinning
      waitingForHostResultRef.current = true;
      setLiveToast('Đang chờ kết quả từ chủ phòng...');
      if (remoteResultFallbackRef.current) clearTimeout(remoteResultFallbackRef.current);
      remoteResultFallbackRef.current = setTimeout(() => {
        if (!waitingForHostResultRef.current) return;
        waitingForHostResultRef.current = false;
        pendingRemoteResultRef.current = false;
        revealWinnerCelebration();
      }, 1400);
      return;
    }

    waitingForHostResultRef.current = false;
    pendingRemoteResultRef.current = false;
    revealWinnerCelebration();

    if (wheelPurpose === 'bill' && isLiveSession && !remote && token && !curGroup.id.startsWith('demo-') && curGroup.memberDtos) {
      const winnerDto = curGroup.memberDtos.find((m) => m.displayName === winnerLabel);
      if (winnerDto) {
        const backendMode: 'FULL' | 'HALF' | 'FREE' =
          activeBillMode === '0' ? 'FREE' : activeBillMode === '50' ? 'HALF' : 'FULL';
        api
          .saveWheelSpin(token, curGroup.id, {
            winnerMemberId: winnerDto.id,
            mode: backendMode,
          })
          .catch(() => { });
      }
    }
  };

  const runWheelAnimation = (extraTurns: number, stopDeg: number, durationMs = spinDurationMs) => {
    playSfx('wheelStart');
    isSpinningSV.value = true;
    isSpinningRef.current = true;
    setSpinning(true);
    setWinner(null);
    setShowWinnerModal(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => { });
    const currentBase = Math.ceil(rotation.value / 360) * 360;
    const target = currentBase + 360 * extraTurns + stopDeg;
    rotation.value = withTiming(
      target,
      { duration: durationMs, easing: Easing.bezier(0.15, 0.85, 0.18, 1), reduceMotion: ReduceMotion.Never },
      (finished) => {
        if (finished) {
          runOnJS(onSpinComplete)(target);
        }
      }
    );
  };

  const applyRemoteSpin = (ev: {
    actorName?: string;
    eventId?: string;
    eventTitle?: string;
    billMode?: string;
    customPercent?: string;
    weights?: Record<string, number>;
    excludedMembers?: string[];
    winnerName?: string;
    extraSpins?: number;
    stopAngleDeg?: number;
    durationMs?: number;
    elapsedMs?: number;
  }) => {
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
    if (Array.isArray(ev.excludedMembers)) {
      setExcludedMembers(ev.excludedMembers);
    }
    if (ev.eventTitle || ev.eventId) {
      setSelectedEventId(ev.eventId || '');
      setSelectedEventTitle(ev.eventTitle || 'Kèo mới');
    }
    remoteModeRef.current = { billMode: incomingMode, customPercent: incomingPct };
    remoteWinnerRef.current = ev.winnerName || null;
    showQuickToast(`${ev.actorName || 'Thành viên'} đang quay trực tiếp!`);
    spawnReactionParticles('👀', 2);
    isRemoteSpinRef.current = true;
    if (remoteResultFallbackRef.current) {
      clearTimeout(remoteResultFallbackRef.current);
      remoteResultFallbackRef.current = null;
    }
    waitingForHostResultRef.current = false;
    pendingRemoteResultRef.current = !latestRef.current.selectedGroup.id.startsWith('demo-');
    const totalMs = ev.durationMs || 3800;
    const elapsed = typeof ev.elapsedMs === 'number' && ev.elapsedMs > 180 ? ev.elapsedMs : 0;
    const remainingMs = Math.max(1200, totalMs - elapsed + 420);
    runWheelAnimation(ev.extraSpins || 6, ev.stopAngleDeg || 0, remainingMs);
  };

  const { connected: wsConnected, sendWheelSpinStart } = useGroupRealtime(
    [selectedGroup.id],
    (ev) => {
      if (ev.groupId !== latestRef.current.selectedGroup.id) return;
      if (ev.type === 'MEMBER_ADDED' || ev.type === 'MEMBER_REMOVED' || ev.type === 'GROUP_UPDATED') {
        loadWheelGroups();
        if (ev.message) showQuickToast(ev.message);
        return;
      }
      if (ev.type === 'WHEEL_VIEWERS_UPDATED') {
        setWheelViewers(Array.isArray(ev.viewers) ? ev.viewers : []);
        return;
      }
      if (ev.type === 'WHEEL_STATE_SYNC') {
        const incomingMode: BillMode =
          ev.billMode === '100' || ev.billMode === '50' || ev.billMode === '0' || ev.billMode === 'CUSTOM'
            ? ev.billMode
            : latestRef.current.billMode;
        setBillMode(incomingMode);
        if (ev.customPercent) setCustomPercent(ev.customPercent);
        if (ev.weights && typeof ev.weights === 'object') setWeights(ev.weights);
        if (Array.isArray(ev.excludedMembers)) setExcludedMembers(ev.excludedMembers);
        if (ev.eventTitle || ev.eventId) {
          setSelectedEventId(ev.eventId || '');
          setSelectedEventTitle(ev.eventTitle || 'Kèo mới');
        }
        if (ev.closeWinnerModal) {
          setShowWinnerModal(false);
        }
        if (ev.lockReason) {
          markGroupEventCompleted(
            ev.groupId || selectedGroup.id,
            null,
            ev.lockReason,
            ev.eventId || ev.eventTitle || selectedEventId || selectedEventTitle
          );
          showQuickToast(ev.lockReason);
        }
        return;
      }
      if (!isFocusedRef.current) {
        return;
      }
      if (ev.type === 'WHEEL_REACTION' && ev.emoji) {
        spawnReactionParticles(ev.emoji, 2);
        showQuickToast(`${ev.actorName || 'Thành viên'} vừa thả ${ev.emoji}`);
        return;
      }
      if (ev.type === 'WHEEL_END') {
        pendingRemoteResultRef.current = false;
        waitingForHostResultRef.current = false;
        if (remoteResultFallbackRef.current) {
          clearTimeout(remoteResultFallbackRef.current);
          remoteResultFallbackRef.current = null;
        }
        setShowWinnerModal(false);
        setSpinning(false);
        isSpinningRef.current = false;
        isSpinningSV.value = false;
        realtimeManager.leaveWheelRoom(ev.groupId || selectedGroup.id);
        setWheelViewers([]);
        setIsLiveSession(false);
        router.setParams({ live: undefined, liveTs: undefined });
        showQuickToast(ev.message || 'Trưởng nhóm đã kết thúc phiên Live.');
        return;
      }
      if (ev.type === 'WHEEL_INVITE' && !isSpinningRef.current && ev.message) {
        showQuickToast(ev.message);
        return;
      }
      if (ev.type === 'WHEEL_SPIN_RESULT') {
        pendingRemoteResultRef.current = false;
        if (remoteResultFallbackRef.current) {
          clearTimeout(remoteResultFallbackRef.current);
          remoteResultFallbackRef.current = null;
        }
        if (waitingForHostResultRef.current) {
          waitingForHostResultRef.current = false;
          spawnReactionParticles('🎉', 3);
          spawnReactionParticles('🔥', 2);
          fireWinnerConfetti();
          setShowWinnerModal(true);
          setLiveToast(null);
          playWin();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
          return;
        }
        if (!isSpinningRef.current && ev.message) {
          showQuickToast(ev.message);
        }
        return;
      }
      if (ev.type === 'WHEEL_SPIN_START' && !isSpinningRef.current) {
        realtimeManager.consumeRecentSpin(ev.groupId);
        applyRemoteSpin(ev);
      }
    }
  );

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      const gid = selectedGroup.id;
      if (isLiveSession && user && gid) {
        realtimeManager.joinWheelRoom({
          groupId: gid,
          userId: user.id,
          userName: user.name,
          avatarUrl: user.avatarUrl,
        });
        if (!isSpinningRef.current) {
          const pending = realtimeManager.consumeRecentSpin(gid);
          if (pending) {
            applyRemoteSpin({ ...pending.event, elapsedMs: pending.elapsedMs });
          }
        }
      } else if (gid) {
        realtimeManager.leaveWheelRoom(gid);
        setWheelViewers([]);
      }
      return () => {
        isFocusedRef.current = false;
        if (gid) {
          realtimeManager.leaveWheelRoom(gid);
        }
        setWheelViewers([]);
      };
    }, [isLiveSession, selectedGroup.id, user?.id, user?.name, user?.avatarUrl])
  );

  const isGroupAdmin = useMemo(() => {
    if (selectedGroup.id.startsWith('demo-')) return true;
    if (!selectedGroup.memberDtos || selectedGroup.memberDtos.length === 0) return true;
    const me = selectedGroup.memberDtos.find(
      (m) =>
        (user?.id && m.user?.id === user.id) ||
        (user?.email && m.user?.email?.toLowerCase() === user.email.toLowerCase())
    );
    return me ? me.role === 'ADMIN' : false;
  }, [selectedGroup, user?.id, user?.email]);

  const isFunMode = wheelPurpose === 'fun';
  const canControlWheel = isFunMode || (!isLiveSession && isGroupAdmin) || (isLiveSession && isGroupAdmin);

  useEffect(() => {
    if (isFunMode || !isLiveSession || !isGroupAdmin || selectedGroup.id.startsWith('demo-') || !isFocusedRef.current) return;
    realtimeManager.sendWheelStateSync({
      groupId: selectedGroup.id,
      eventId: selectedEventId || undefined,
      eventTitle: selectedEventTitle || 'Kèo mới',
      excludedMembers,
      weights,
      billMode,
      customPercent,
    });
  }, [isFunMode, isLiveSession, isGroupAdmin, selectedGroup.id, selectedEventId, selectedEventTitle, excludedMembers, weights, billMode, customPercent, wheelViewers.length]);

  const handleBroadcastInvite = () => {
    if (!isGroupAdmin) {
      showQuickToast('Chỉ trưởng nhóm mới có quyền mời live!');
      return;
    }
    setWheelPurpose('bill');
    setIsLiveSession(true);
    playSfx('pop');
    Haptics.selectionAsync().catch(() => { });
    realtimeManager.sendWheelInvite({
      groupId: selectedGroup.id,
      groupName: selectedGroup.name,
      eventId: selectedEventId || undefined,
      eventTitle: selectedEventTitle || 'Kèo mới',
      hostName: user?.name || 'Thành viên',
      hostAvatarUrl: user?.avatarUrl,
    });
    Haptics.selectionAsync().catch(() => { });
    const hostName = user?.name || 'Thành viên';
    if (token && !selectedGroup.id.startsWith('demo-')) {
      api
        .sendWheelInvite(token, selectedGroup.id, {
          hostName,
          hostAvatarUrl: user?.avatarUrl,
        })
        .catch(() => {
          realtimeManager.sendWheelInvite({
            groupId: selectedGroup.id,
            groupName: selectedGroup.name,
            eventId: selectedEventId || undefined,
            eventTitle: selectedEventTitle || 'Kèo mới',
            hostName,
            hostAvatarUrl: user?.avatarUrl,
          });
        });
    } else {
      realtimeManager.sendWheelInvite({
        groupId: selectedGroup.id,
        groupName: selectedGroup.name,
        eventId: selectedEventId || undefined,
        eventTitle: selectedEventTitle || 'Kèo mới',
        hostName,
        hostAvatarUrl: user?.avatarUrl,
      });
    }
    showQuickToast(`Đã gửi lời mời "${selectedEventTitle}" đến nhóm ${selectedGroup.name}`);
    spawnReactionParticles('🔔', 1);
  };

  const handleMemberExitRoom = () => {
    playSfx('pop');
    Haptics.selectionAsync().catch(() => { });
    realtimeManager.leaveWheelRoom(selectedGroup.id);
    setWheelViewers([]);
    setIsLiveSession(false);
    router.setParams({ live: undefined, liveTs: undefined });
    showQuickToast('Đã rời phòng Live • Bạn có thể quay tự do');
  };

  const handleAdminEndSession = () => {
    if (!isGroupAdmin) return;
    playSfx('pop');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
    setShowWinnerModal(false);
    setSpinning(false);
    isSpinningRef.current = false;
    isSpinningSV.value = false;
    realtimeManager.sendWheelEnd(selectedGroup.id, user?.name || 'Trưởng nhóm');
    setWheelViewers([]);
    setIsLiveSession(false);
    router.setParams({ live: undefined, liveTs: undefined });
    showQuickToast('Đã kết thúc phiên Live • Quay về chế độ tự do');
  };

  const handleQuickEmote = (emoji: string) => {
    playSfx('pop');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
    spawnReactionParticles(emoji, 2);
    realtimeManager.sendWheelReaction({
      groupId: selectedGroup.id,
      actorName: user?.name || myShortName,
      hostAvatarUrl: user?.avatarUrl,
      emoji,
    });
  };

  const eventLockReason = useMemo(
    () => (isFunMode ? null : getGroupLockReason(selectedGroup.id, selectedEventId || selectedEventTitle)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isFunMode, selectedGroup.id, selectedEventId, selectedEventTitle, lockVersion]
  );

  const handleSpin = () => {
    if (!canControlWheel) {
      playSfx('pop');
      showQuickToast(
        isLiveSession
          ? 'Đang xem Live • Chỉ trưởng nhóm mới có quyền quay!'
          : 'Bạn là thành viên ở nhóm này • Chuyển sang "Quay vui" để quay tự do!'
      );
      return;
    }
    if (eventLockReason) {
      playSfx('pop');
      showQuickToast(`${eventLockReason} • Bấm "Mở kèo mới" để quay lượt khác!`);
      return;
    }
    if (!hasEnoughViewers) {
      playSfx('pop');
      showQuickToast(
        !isLiveSession
          ? 'Hãy bấm "Mời live" và chờ ít nhất 1 thành viên vào xem mới được quay chia bill!'
          : 'Cần ít nhất 1 thành viên vào xem mới có thể quay chia bill!'
      );
      return;
    }
    if (isSpinningRef.current) return;
    isRemoteSpinRef.current = false;
    remoteWinnerRef.current = null;
    remoteModeRef.current = null;
    setLiveToast(null);
    const extraTurns = speedMultiplier === 2 ? 7 : 6;
    const stopAngleDeg = Math.floor(Math.random() * 360);
    const normalized = (360 - (stopAngleDeg % 360)) % 360;
    const activeSegments = buildWheelSegments(activeMembers, weights, sliceColors);
    const hit = activeSegments.find((s) => normalized >= s.start && normalized < s.end) || activeSegments[0];
    if (!isFunMode && isLiveSession) {
      sendWheelSpinStart({
        groupId: selectedGroup.id,
        groupName: selectedGroup.name,
        eventId: selectedEventId || undefined,
        eventTitle: selectedEventTitle || 'Kèo mới',
        hostAvatarUrl: user?.avatarUrl,
        spinnerName: user?.name || 'Thành viên',
        billMode,
        customPercent,
        winnerName: hit.name,
        extraSpins: extraTurns,
        stopAngleDeg,
        durationMs: spinDurationMs,
        weights,
        excludedMembers,
      });
    }
    runWheelAnimation(extraTurns, stopAngleDeg, spinDurationMs);
  };

  const activePercentShort =
    billMode === '100'
      ? '100%'
      : billMode === '50'
        ? '50%'
        : billMode === '0'
          ? '0%'
          : `${customPercent || '0'}%`;

  const memberDisplayList = useMemo(() => {
    return selectedGroup.memberDtos && selectedGroup.memberDtos.length > 0
      ? selectedGroup.memberDtos
      : selectedGroup.members.map((mName, idx) => ({
        id: `demo-${idx}`,
        displayName: mName,
        role: (idx === 0 ? 'ADMIN' : 'MEMBER') as 'ADMIN' | 'MEMBER',
        user: undefined,
      }));
  }, [selectedGroup]);

  const uniqueViewers = useMemo(() => {
    const map = new Map<string, WheelViewer>();
    for (const v of wheelViewers) {
      const key = v.userId || v.name.trim().toLowerCase();
      if (!map.has(key)) map.set(key, v);
    }
    return Array.from(map.values());
  }, [wheelViewers]);

  const otherViewers = useMemo(() => {
    return uniqueViewers.filter((v) => {
      if (user?.id && v.userId === user.id) return false;
      if (user?.name && v.name.trim().toLowerCase() === user.name.trim().toLowerCase()) return false;
      return true;
    });
  }, [uniqueViewers, user?.id, user?.name]);

  const hasEnoughViewers =
    isFunMode ||
    selectedGroup.id.startsWith('demo-') ||
    (isLiveSession && otherViewers.length >= 1);

  const liveViewerCount = useMemo(() => {
    return Math.max(uniqueViewers.length, wsConnected ? 1 : 0);
  }, [uniqueViewers, wsConnected]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Option C Top Bar: [ ● Est (2) ▾ ] + Waist-Up Matey on Left | Theme, Bell, Gear on Right */}
          <View style={styles.topBar}>
            <View style={styles.topLeftCluster}>
              <Pressable
                hitSlop={6}
                style={({ pressed }) => [
                  styles.groupPill,
                  shadowStyle,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
                onPress={() => {
                  playSfx('pop');
                  setShowGroupSheet(true);
                }}
              >
                <Animated.View
                  style={[
                    styles.onlineDot,
                    { backgroundColor: isLiveSession ? (wsConnected ? '#2DD4BF' : '#F59E0B') : '#94A3B8' },
                    liveDotAnimStyle,
                  ]}
                />
                <Text style={[styles.groupPillText, { color: colors.text }]} numberOfLines={1}>
                  {selectedGroup.name} • {selectedEventTitle}
                </Text>
                <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
              </Pressable>

              <Pressable
                hitSlop={4}
                style={styles.topCharmBtn}
                onPress={() => {
                  playSfx('pop');
                  spawnReactionParticles('🍀', 2);
                  spawnReactionParticles('🎉', 1);
                }}
              >
                <LucianFloatingBuddy
                  source={LUCKY_CHARM_PROP}
                  size={40}
                  active={spinning || Boolean(winner)}
                  tiltDeg={5}
                />
              </Pressable>
            </View>

            <View style={styles.topRightActions}>
              <ThemeToggleButton size={36} />
              <NotificationBellButton size={36} />
              <Pressable
                hitSlop={8}
                style={({ pressed }) => [
                  styles.iconCircleBtn,
                  shadowStyle,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
                onPress={() => {
                  playSfx('pop');
                  setShowSettingsSheet(true);
                }}
              >
                <Ionicons name="settings-outline" size={17} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Option C Centered Title + Mode Switch + Excluded Members Quick Restore Pill */}
          <View style={styles.centerTitleBlock}>
            <Text style={[styles.pageTitle, { color: colors.text, textAlign: 'center' }]}>
              Vòng quay may mắn
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, textAlign: 'center', marginBottom: 4 }}>
              Ai sẽ là người chốt đơn? 🎯
            </Text>

            <View style={{ width: '100%', maxWidth: 270, alignSelf: 'center', marginTop: 4 }}>
              <LucianSegmentedControl<WheelPurpose>
                compact
                accent="violet"
                style={{ backgroundColor: colors.card, borderColor: colors.border }}
                value={wheelPurpose}
                onChange={(next) => {
                  setWheelPurpose(next);
                  if (next === 'fun') {
                    setIsLiveSession(false);
                  }
                }}
                options={[
                  { value: 'fun', label: 'Quay vui', icon: 'game-controller-outline' },
                  { value: 'bill', label: 'Chia bill / Live', icon: 'receipt-outline' },
                ]}
              />
            </View>
            {excludedMembers.length > 0 ? (
              <Pressable
                sfx="pop"
                style={[
                  styles.excludedBannerPill,
                  {
                    backgroundColor: isDark ? 'rgba(139, 92, 246, 0.16)' : colors.champagne100,
                    borderColor: isDark ? 'rgba(196, 181, 253, 0.28)' : 'rgba(124, 58, 237, 0.22)',
                  },
                ]}
                onPress={() => {
                  setExcludedMembers([]);
                  showQuickToast('Đã đưa toàn bộ thành viên trở lại vòng quay!');
                }}
              >
                <Ionicons name="people-outline" size={13} color={colors.champagne600} />
                <Text style={[styles.excludedBannerText, { color: colors.champagne600 }]} numberOfLines={1}>
                  Đã loại {excludedMembers.join(', ')} • Khôi phục đủ nhóm
                </Text>
                <Ionicons name="refresh" size={12.5} color={colors.champagne600} />
              </Pressable>
            ) : null}
            {liveToast || spinning ? (
              <Text style={[styles.pageSub, { color: colors.champagne600, textAlign: 'center' }]} numberOfLines={1}>
                {liveToast || 'Đang quay trực tiếp...'}
              </Text>
            ) : null}

            {/* Live Room Viewer Avatars Strip (ONLY shown when Live session is active) */}
            {isLiveSession ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                alignSelf: 'center',
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 99,
                borderWidth: 1,
                borderColor: hasEnoughViewers
                  ? isDark
                    ? 'rgba(45, 212, 191, 0.28)'
                    : 'rgba(0, 168, 126, 0.25)'
                  : colors.border,
                backgroundColor: colors.card,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {(uniqueViewers.length > 0
                  ? uniqueViewers.slice(0, 5)
                  : user
                    ? [{ sessionId: 'me', userId: user.id, name: user.name, avatarUrl: user.avatarUrl }]
                    : []
                ).map((viewer) => {
                  const shortName = viewer.name.trim().split(/\s+/).slice(-1)[0];
                  return (
                    <View
                      key={viewer.userId || viewer.sessionId}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <View style={{ position: 'relative' }}>
                        <UserAvatar
                          name={viewer.name}
                          avatarUrl={viewer.avatarUrl}
                          size={22}
                          radius={11}
                          fontSize={10}
                        />
                        <View
                          style={{
                            position: 'absolute',
                            right: -1,
                            bottom: -1,
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: '#2DD4BF',
                            borderWidth: 1,
                            borderColor: colors.card,
                          }}
                        />
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }}>
                        {shortName}
                      </Text>
                    </View>
                  );
                })}
                {uniqueViewers.length > 5 ? (
                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.champagne600 }}>
                    +{uniqueViewers.length - 5}
                  </Text>
                ) : null}
              </View>

              <View
                style={{
                  width: 1,
                  height: 12,
                  backgroundColor: colors.border,
                }}
              />

              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: hasEnoughViewers ? colors.primary : colors.warning,
                }}
              >
                {hasEnoughViewers
                  ? `${liveViewerCount} đang xem`
                  : 'Chờ thành viên vào'}
              </Text>
            </View>
            ) : null}
          </View>

          {/* Option C Frosted Spin Wheel */}
          <View style={styles.wheelStage}>
            {isDark ? (
              <Image
                source={TWILIGHT_WHEEL_GLOW}
                pointerEvents="none"
                style={{ position: 'absolute', width: SIZE + 104, height: SIZE + 104 }}
                resizeMode="contain"
              />
            ) : null}

            <View pointerEvents="none" style={styles.confettiBurstCenter}>
              {confettiBurst.map((piece) => (
                <ConfettiBurstPieceView key={piece.id} piece={piece} onDone={removeConfettiPiece} />
              ))}
            </View>

            <View pointerEvents="none" style={styles.particleLayer}>
              {particles.map((pt) => (
                <FloatingReactionParticle key={pt.id} particle={pt} onDone={removeParticle} />
              ))}
            </View>

            <View style={styles.wheelCorePos}>
              <Animated.View style={[styles.pointerWrap, pointerAnimStyle]}>
                <Svg width={36} height={36} viewBox="0 0 36 36">
                  <Defs>
                    <LinearGradient id="cleanPtrGrad" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0%" stopColor="#2DD4BF" />
                      <Stop offset="100%" stopColor="#8B5CF6" />
                    </LinearGradient>
                  </Defs>
                  <Path
                    d="M5 5 L18 31 L31 5 L18 12 Z"
                    fill="url(#cleanPtrGrad)"
                    stroke={isDark ? 'rgba(255, 255, 255, 0.82)' : '#FFFFFF'}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                </Svg>
              </Animated.View>

              <View
                style={[
                  styles.bezelOuter,
                  !isDark && shadowStyle,
                  {
                    width: SIZE + 16,
                    height: SIZE + 16,
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.11)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(124, 58, 237, 0.08)',
                  },
                ]}
              >
                <Animated.View style={wheelAnimStyle}>
                  <Svg width={SIZE} height={SIZE}>
                    <Defs>
                      <LinearGradient id="wheelSheen" x1="0" y1="0" x2="0.4" y2="1">
                        <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
                        <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.02" />
                        <Stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
                      </LinearGradient>
                    </Defs>

                    <G>
                      {segments.map((seg) => {
                        const labelPos = polarToCartesian(RADIUS, RADIUS, WHEEL_R * 0.64, seg.mid);
                        const textRot = seg.mid > 180 ? seg.mid + 90 : seg.mid - 90;
                        const sliceLabel =
                          seg.name.length > 9 ? seg.name.trim().split(/\s+/).slice(-1)[0] : seg.name;
                        return (
                          <G key={seg.name}>
                            {segments.length === 1 ? (
                              <Circle
                                cx={RADIUS}
                                cy={RADIUS}
                                r={WHEEL_R}
                                fill={seg.color}
                                stroke={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.88)'}
                                strokeWidth={2}
                              />
                            ) : (
                              <Path
                                d={slicePath(RADIUS, RADIUS, WHEEL_R, seg.start, seg.end)}
                                fill={seg.color}
                                stroke={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.88)'}
                                strokeWidth={2}
                              />
                            )}
                            <SvgText
                              x={labelPos.x}
                              y={labelPos.y}
                              fill="#FFFFFF"
                              fontSize={segments.length > 6 ? 13 : segments.length > 4 ? 15 : 16.5}
                              fontWeight="800"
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

                    <Circle cx={RADIUS} cy={RADIUS} r={WHEEL_R} fill="url(#wheelSheen)" />
                    <Circle
                      cx={RADIUS}
                      cy={RADIUS}
                      r={WHEEL_R}
                      fill="none"
                      stroke={isDark ? 'rgba(255,255,255,0.34)' : '#FFFFFF'}
                      strokeWidth={2}
                    />
                  </Svg>
                </Animated.View>

                <Animated.View style={[styles.medallionPos, pulseAnimStyle]}>
                  <Pressable
                    style={[
                      styles.medallionOuter,
                      !isDark && shadowStyle,
                      {
                        backgroundColor: isDark ? 'rgba(255, 255, 255, 0.16)' : '#FFFFFF',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.74)' : 'rgba(124, 58, 237, 0.18)',
                      },
                    ]}
                    onPress={handleSpin}
                    disabled={spinning}
                  >
                    <View
                      style={[
                        styles.medallionInner,
                        {
                          backgroundColor: isDark ? 'rgba(64, 62, 108, 0.88)' : '#7C3AED',
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(255, 255, 255, 0.48)' : 'rgba(255, 255, 255, 0.38)',
                          opacity: canControlWheel && (!hasEnoughViewers || !!eventLockReason) && !spinning ? 0.65 : 1,
                        },
                      ]}
                    >
                      <ShimmerSweep width={68} delayMs={1800} />
                      <Text style={styles.medallionText}>
                        {spinning
                          ? '...'
                          : !canControlWheel
                            ? 'LIVE'
                            : eventLockReason
                              ? 'XONG'
                              : !hasEnoughViewers
                                ? 'CHỜ'
                                : 'QUAY!'}
                      </Text>
                    </View>
                  </Pressable>
                </Animated.View>
              </View>
            </View>
          </View>

          {/* Option C Single-Row Bottom Control Bar: Admin Controls OR Viewer Read-only Pill */}
          <Animated.View
            entering={FadeInDown.duration(220).springify()}
            layout={LinearTransition.springify()}
            style={styles.bottomControlsWrap}
          >
            {isFunMode ? (
              <View style={{ alignItems: 'center', paddingVertical: 2 }}>
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                    borderRadius: 99,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.03)',
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.textMuted }}>
                    {Object.values(weights).some((w) => w > 1)
                      ? 'Quay ngẫu nhiên • Đã tuỳ chỉnh tỉ lệ'
                      : 'Quay ngẫu nhiên • Tỉ lệ bằng nhau'}
                  </Text>
                </View>
              </View>
            ) : canControlWheel && eventLockReason ? (
              <View
                style={[
                  styles.singleBarRow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.primaryBorder,
                    borderWidth: 1,
                    borderRadius: 15,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.primary }}>
                    {eventLockReason}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                    Không thể quay hoặc chia lại sự kiện đã chốt
                  </Text>
                </View>
                <LucianButton
                  compact
                  variant="violet"
                  icon="refresh"
                  label="Mở kèo mới"
                  onPress={() => {
                    unlockGroupEvent(selectedGroup.id, selectedEventId || selectedEventTitle);
                    setSelectedEventId('');
                    setSelectedEventTitle('Kèo mới');
                    setExcludedMembers([]);
                    setWinner(null);
                    showQuickToast('Đã mở kèo mới cho nhóm!');
                  }}
                />
              </View>
            ) : canControlWheel ? (
              <>
                {!isLiveSession ? (
                  <View style={{ alignItems: 'center', gap: 8, paddingBottom: 4 }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text }}>
                      {activeMembers.length} thành viên chia bill
                    </Text>

                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {activeMembers.slice(0, 6).map((mName, idx) => {
                          const dto = memberDisplayList.find((m) => m.displayName === mName);
                          return (
                            <View
                              key={mName}
                              style={{
                                marginLeft: idx === 0 ? 0 : -8,
                                borderRadius: 18,
                                borderWidth: 2,
                                borderColor: isDark ? '#18182E' : '#FFFFFF',
                              }}
                            >
                              <UserAvatar
                                name={mName}
                                avatarUrl={dto?.user?.avatarUrl}
                                size={32}
                                radius={16}
                                fontSize={12}
                              />
                            </View>
                          );
                        })}
                        {activeMembers.length > 6 ? (
                          <View
                            style={{
                              marginLeft: -8,
                              width: 34,
                              height: 34,
                              borderRadius: 17,
                              backgroundColor: colors.card,
                              borderWidth: 2,
                              borderColor: isDark ? '#18182E' : '#FFFFFF',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.text }}>
                              +{activeMembers.length - 6}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Pressable
                        sfx="pop"
                        style={({ pressed }) => [
                          {
                            height: 32,
                            paddingHorizontal: 12,
                            borderRadius: 16,
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.card,
                            alignItems: 'center',
                            justifyContent: 'center',
                          },
                          pressed && styles.pressed,
                        ]}
                        onPress={() => setShowSettingsSheet(true)}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>+ Thêm</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                <LucianSegmentedControl<BillMode>
                  compact
                  accent="glass"
                  style={{ width: '100%', backgroundColor: colors.card, borderColor: colors.border }}
                  value={billMode}
                  onChange={setBillMode}
                  options={[
                    { value: '100', label: '100%' },
                    { value: '50', label: '50%' },
                    { value: '0', label: '0%' },
                    { value: 'CUSTOM', label: 'Tuỳ chỉnh' },
                  ]}
                />

                {isGroupAdmin ? (
                  <View style={styles.singleBarRow}>
                    <LucianButton
                      compact
                      variant="violet"
                      icon="radio-outline"
                      label={isLiveSession ? 'Mời thêm' : 'Mời live'}
                      style={{ flex: 1 }}
                      onPress={handleBroadcastInvite}
                    />

                    {isLiveSession ? (
                      <LucianButton
                        compact
                        variant="danger"
                        icon="stop-circle-outline"
                        label="Kết thúc"
                        style={{ flex: 1 }}
                        onPress={handleAdminEndSession}
                      />
                    ) : null}
                  </View>
                ) : null}

                {billMode === 'CUSTOM' ? (
                  <View style={[styles.stepperRow, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 }]}>
                    <Text style={[styles.stepperLabel, { color: colors.textMuted }]}>Mức chịu bill:</Text>
                    <View style={[styles.stepperBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                      <Pressable
                        style={[styles.stepBtn, { backgroundColor: colors.cardSolid }]}
                        onPress={() => stepCustomPct(-5)}
                      >
                        <Text style={[styles.stepBtnText, { color: colors.text }]}>−</Text>
                      </Pressable>
                      <View style={styles.stepInputWrap}>
                        <TextInput
                          style={[styles.stepInput, { color: colors.champagne600 }]}
                          keyboardType="numeric"
                          maxLength={3}
                          value={customPercent}
                          onChangeText={(t) => setCustomPercent(t.replace(/[^0-9]/g, ''))}
                        />
                        <Text style={[styles.stepPct, { color: colors.textMuted }]}>%</Text>
                      </View>
                      <Pressable
                        style={[styles.stepBtn, { backgroundColor: colors.cardSolid }]}
                        onPress={() => stepCustomPct(5)}
                      >
                        <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </>
            ) : (
              <View
                style={[
                  styles.singleBarRow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 15,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted }}>
                    {isLiveSession ? (
                      <>
                        Mức chịu bill:{' '}
                        <Text style={{ color: colors.primary, fontWeight: '800' }}>{activePercentShort}</Text>
                      </>
                    ) : (
                      'Bạn là thành viên ở nhóm này'
                    )}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: colors.champagne600 }}>
                    {isLiveSession
                      ? 'Chế độ xem • Thả cảm xúc bên dưới 👇'
                      : 'Chỉ Trưởng nhóm mới Chia bill / Mở Live ở nhóm này'}
                  </Text>
                </View>
                {isLiveSession ? (
                  <LucianButton
                    compact
                    variant="danger"
                    icon="exit-outline"
                    label="Rời phòng"
                    onPress={handleMemberExitRoom}
                  />
                ) : (
                  <LucianButton
                    compact
                    variant="violet"
                    icon="game-controller-outline"
                    label="Sang Quay vui"
                    onPress={() => setWheelPurpose('fun')}
                  />
                )}
              </View>
            )}
          </Animated.View>

        </ScrollView>

        {/* Fixed Floating Glass Reaction Dock (only shown while Live session is active) */}
        {!isFunMode && isLiveSession ? (
          <View
            pointerEvents="box-none"
            style={styles.floatingEmoteDockWrap}
          >
            <View
              style={[
                styles.floatingEmoteDock,
                shadowStyle,
                {
                  backgroundColor: isDark ? 'rgba(22, 22, 42, 0.90)' : 'rgba(255, 255, 255, 0.94)',
                  borderColor: colors.border,
                },
              ]}
            >
              {QUICK_EMOTES.map((emoji) => (
                <SpringEmoteButton key={emoji} emoji={emoji} onPress={() => handleQuickEmote(emoji)} />
              ))}
            </View>
          </View>
        ) : null}

        {/* Group Picker Modal Sheet */}
        <Modal visible={showGroupSheet} transparent animationType="fade" onRequestClose={() => setShowGroupSheet(false)}>
          <Pressable
            style={[styles.sheetBackdrop, { backgroundColor: colors.backdropScrim }]}
            onPress={() => setShowGroupSheet(false)}
          >
            <Pressable
              style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
              onPress={() => { }}
            >
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>Chọn nhóm & Sự kiện</Text>
                <Pressable hitSlop={8} onPress={() => setShowGroupSheet(false)}>
                  <Ionicons name="close-circle" size={24} color={colors.textLight} />
                </Pressable>
              </View>

              <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetList}>
                {wheelGroups.map((g) => {
                  const active = g.id === selectedGroupId;
                  const meInGroup = g.memberDtos?.find(
                    (m) =>
                      (user?.id && m.user?.id === user.id) ||
                      (user?.email && m.user?.email?.toLowerCase() === user.email.toLowerCase())
                  );
                  const roleLabel = g.id.startsWith('demo-')
                    ? 'Demo'
                    : meInGroup?.role === 'ADMIN'
                      ? 'Trưởng nhóm'
                      : meInGroup
                        ? 'Thành viên'
                        : null;
                  return (
                    <Pressable
                      key={g.id}
                      style={[
                        styles.groupOptionRow,
                        {
                          backgroundColor: active ? colors.champagne100 : colors.surfaceSubtle,
                          borderColor: active ? colors.cardDark : colors.border,
                        },
                      ]}
                      onPress={() => handleSelectGroup(g.id)}
                    >
                      <View style={styles.groupOptionLeft}>
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={active ? colors.cardDark : colors.textLight}
                        />
                        <Text
                          style={[
                            styles.groupOptionName,
                            { color: active ? colors.champagne600 : colors.text },
                          ]}
                        >
                          {g.name}
                        </Text>
                        {roleLabel ? (
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: '700',
                              color: meInGroup?.role === 'ADMIN' ? colors.primary : colors.textMuted,
                            }}
                          >
                            • {roleLabel}
                          </Text>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.groupMemberCountBadge,
                          { backgroundColor: colors.cardSolid, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.groupMemberCountText, { color: colors.textMuted }]}>
                          {g.members.length} người
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}

                <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text style={[styles.sheetSubLabel, { color: colors.text, marginBottom: 8 }]}>
                    Sự kiện / Cuộc vui của {selectedGroup.name}
                  </Text>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                    <TextInput
                      style={{
                        flex: 1,
                        height: 40,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                        paddingHorizontal: 12,
                        fontSize: 13,
                        fontWeight: '600',
                        color: colors.text,
                      }}
                      placeholder="Tên kèo mới (vd: Trà sữa chiều)..."
                      placeholderTextColor={colors.textMuted}
                      value={newEventInput}
                      onChangeText={setNewEventInput}
                    />
                    <LucianButton
                      compact
                      variant="primary"
                      label="Chọn"
                      onPress={() => {
                        const title = newEventInput.trim() || 'Kèo mới';
                        setNewEventInput('');
                        handleSelectEvent('', title);
                      }}
                    />
                  </View>

                  <Pressable
                    style={[
                      styles.groupOptionRow,
                      {
                        backgroundColor: !selectedEventId && selectedEventTitle === 'Kèo mới' ? colors.champagne100 : colors.surfaceSubtle,
                        borderColor: !selectedEventId && selectedEventTitle === 'Kèo mới' ? colors.cardDark : colors.border,
                        marginBottom: 6,
                      },
                    ]}
                    onPress={() => handleSelectEvent('', 'Kèo mới')}
                  >
                    <View style={styles.groupOptionLeft}>
                      <Ionicons
                        name={!selectedEventId && selectedEventTitle === 'Kèo mới' ? 'flash-outline' : 'add-circle-outline'}
                        size={17}
                        color={!selectedEventId && selectedEventTitle === 'Kèo mới' ? colors.champagne600 : colors.textMuted}
                      />
                      <Text style={[styles.groupOptionName, { color: colors.text }]}>
                        Kèo mới (Chưa tạo bill)
                      </Text>
                    </View>
                  </Pressable>

                  {groupEvents.map((ev) => {
                    const isEvActive = (selectedEventId && selectedEventId === ev.id) || (!selectedEventId && selectedEventTitle === ev.title);
                    const evLocked = Boolean(getGroupLockReason(selectedGroup.id, ev.id || ev.title));
                    return (
                      <Pressable
                        key={ev.id}
                        style={[
                          styles.groupOptionRow,
                          {
                            backgroundColor: isEvActive ? colors.champagne100 : colors.surfaceSubtle,
                            borderColor: isEvActive ? colors.cardDark : colors.border,
                            marginBottom: 6,
                            opacity: evLocked ? 0.65 : 1,
                          },
                        ]}
                        onPress={() => handleSelectEvent(ev.id, ev.title)}
                      >
                        <View style={styles.groupOptionLeft}>
                          <Ionicons
                            name={evLocked ? 'lock-closed' : isEvActive ? 'radio-button-on' : 'calendar-outline'}
                            size={16}
                            color={evLocked ? colors.textMuted : isEvActive ? colors.champagne600 : colors.textLight}
                          />
                          <Text
                            style={[
                              styles.groupOptionName,
                              { color: isEvActive ? colors.champagne600 : colors.text },
                            ]}
                            numberOfLines={1}
                          >
                            {ev.title}
                          </Text>
                        </View>
                        {evLocked ? (
                          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>Đã chốt</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Settings & Smooth Odds Modal Sheet (Gear ⚙️) */}
        <Modal
          visible={showSettingsSheet}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSettingsSheet(false)}
        >
          <Pressable
            noScale
            sfx="none"
            style={[styles.sheetBackdrop, { backgroundColor: colors.backdropScrim }]}
            onPress={() => setShowSettingsSheet(false)}
          >
            <Pressable
              noScale
              sfx="none"
              style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
              onPress={() => { }}
            >
              <View style={styles.sheetDragHandleWrap}>
                <View
                  style={[
                    styles.sheetDragHandle,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)' },
                  ]}
                />
              </View>

              <View style={styles.sheetHeader}>
                <View>
                  <Text style={[styles.sheetTitle, { color: colors.text }]}>Tuỳ chỉnh vòng quay</Text>
                  <Text style={[styles.sheetSubtitle, { color: colors.textMuted }]}>
                    Giao diện, tốc độ & tỉ lệ trúng từng thành viên
                  </Text>
                </View>
                <Pressable
                  sfx="pop"
                  hitSlop={8}
                  style={[
                    styles.closeCircleBtn,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                  onPress={() => setShowSettingsSheet(false)}
                >
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.settingsBodyScroll}
                contentContainerStyle={styles.settingsBodyContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Theme Mode Sliding Pill */}
                <View style={[styles.settingBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <Text style={[styles.sheetSubLabel, { color: colors.textMuted }]}>Giao diện hiển thị</Text>
                  <LucianSegmentedControl
                    accent="violet"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: 'light', label: 'Sáng (Mint–Tím)', icon: 'sunny' },
                      { value: 'dark', label: 'Tối (Twilight)', icon: 'moon' },
                    ]}
                  />
                </View>

                {/* Live Session Toggle */}
                <View style={[styles.settingRowInline, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <View
                      style={[
                        styles.soundIconBadge,
                        { backgroundColor: isLiveSession ? colors.primaryLight : 'rgba(148,163,184,0.12)' },
                      ]}
                    >
                      <Ionicons
                        name={isLiveSession ? 'radio' : 'radio-outline'}
                        size={18}
                        color={isLiveSession ? colors.primary : colors.textMuted}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.text }}>
                        Phiên quay Live (Đồng bộ nhiều máy)
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                        Tắt để ai cũng quay tự do 1 máy; bật khi xem trực tiếp cùng nhóm
                      </Text>
                    </View>
                  </View>
                  <LucianToggle
                    value={isLiveSession}
                    onValueChange={(val) => {
                      setIsLiveSession(val);
                      showQuickToast(
                        val
                          ? 'Đã bật phiên Live • Sẵn sàng đồng bộ nhóm!'
                          : 'Đã tắt Live • Quay tự do trên 1 máy!'
                      );
                    }}
                  />
                </View>

                {/* Sound + Spin Speed */}
                <View style={[styles.settingRowInline, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View
                      style={[
                        styles.soundIconBadge,
                        { backgroundColor: soundEnabled ? colors.primaryLight : 'rgba(148,163,184,0.12)' },
                      ]}
                    >
                      <Ionicons
                        name={soundEnabled ? 'volume-high' : 'volume-mute'}
                        size={17}
                        color={soundEnabled ? colors.primaryDark : colors.textMuted}
                      />
                    </View>
                    <View>
                      <Text style={[styles.settingRowTitle, { color: colors.text }]}>Âm thanh vòng quay</Text>
                      <Text style={[styles.settingRowSub, { color: colors.textMuted }]}>
                        Hiệu ứng cạch kim & pháo hoa
                      </Text>
                    </View>
                  </View>
                  <LucianToggle value={soundEnabled} onValueChange={toggleSound} />
                </View>

                <View style={[styles.settingBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <Text style={[styles.sheetSubLabel, { color: colors.textMuted }]}>Tốc độ quay</Text>
                  <LucianSegmentedControl<SpeedOption>
                    accent="violet"
                    value={speedMultiplier}
                    onChange={setSpeedMultiplier}
                    options={[
                      { value: 1, label: '1x Chuẩn' },
                      { value: 1.5, label: '1.5x Nhanh' },
                      { value: 2, label: '2x Siêu tốc' },
                    ]}
                  />
                </View>

                {/* Smooth Liquid Member Odds Section */}
                <View style={styles.oddsHeaderRow}>
                  <View>
                    <Text style={[styles.sheetSubLabel, { color: colors.text }]}>
                      Tỉ lệ trúng & Thành viên ({activeMembers.length}/{selectedGroup.members.length})
                    </Text>
                    <Text style={[styles.oddsHelperSub, { color: colors.textMuted }]}>
                      Chọn hệ số 1x–3x hoặc chạm vào tên để tạm ẩn khỏi vòng quay
                    </Text>
                  </View>
                  {Object.values(weights).some((w) => w > 1) || excludedMembers.length > 0 ? (
                    <Pressable
                      sfx="pop"
                      style={[styles.resetPillBtn, { backgroundColor: colors.champagne100 }]}
                      onPress={() => {
                        setWeights({});
                        setExcludedMembers([]);
                      }}
                    >
                      <Ionicons name="refresh" size={12} color={colors.champagne600} />
                      <Text style={[styles.resetOddsLink, { color: colors.champagne600 }]}>Đặt lại</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.smoothOddsList}>
                  {selectedGroup.members.map((memberName, idx) => {
                    const seg = segments.find((s) => s.name === memberName);
                    const isExcluded = excludedMembers.includes(memberName);
                    const memberColor = seg?.color || sliceColors[idx % sliceColors.length];
                    const memberWeight = weights[memberName] || 1;
                    const memberPercent = isExcluded ? 0 : seg?.percent || 0;
                    const memberDto = memberDisplayList.find((m) => m.displayName === memberName);
                    const isWatching = wheelViewers.some(
                      (v) =>
                        (memberDto?.user?.id && v.userId === memberDto.user.id) ||
                        v.name.trim().toLowerCase() === memberName.trim().toLowerCase()
                    );
                    return (
                      <SmoothMemberOddsRow
                        key={memberName}
                        name={memberName}
                        color={memberColor}
                        percent={memberPercent}
                        weight={memberWeight}
                        isWatching={isWatching}
                        isExcluded={isExcluded}
                        canToggleExclude={activeMembers.length > 1}
                        onSelectWeight={(w) => setMemberWeight(memberName, w)}
                        onToggleExclude={() => toggleExcludeMember(memberName)}
                      />
                    );
                  })}
                </View>
              </ScrollView>

              <LucianButton
                variant="primary"
                label="Hoàn tất tuỳ chỉnh"
                icon="checkmark-circle-outline"
                onPress={() => setShowSettingsSheet(false)}
              />
            </Pressable>
          </Pressable>
        </Modal>

        {/* Winner Celebration & Post-Spin Decision Modal */}
        <Modal visible={showWinnerModal} transparent animationType="fade">
          <View style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}>
            <Animated.View
              entering={ZoomIn.springify()}
              style={[
                styles.winnerCard,
                shadowStyle,
                { backgroundColor: colors.modalBg, borderColor: colors.border },
              ]}
            >
              <Pressable
                sfx="pop"
                hitSlop={8}
                style={[
                  styles.winnerCloseTopBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
                onPress={() => {
                  setShowWinnerModal(false);
                  if (isLiveSession && isGroupAdmin && !selectedGroup.id.startsWith('demo-')) {
                    realtimeManager.sendWheelStateSync({
                      groupId: selectedGroup.id,
                      eventId: selectedEventId || undefined,
                      eventTitle: selectedEventTitle || 'Kèo mới',
                      excludedMembers,
                      weights,
                      billMode,
                      customPercent,
                      closeWinnerModal: true,
                    });
                  }
                }}
              >
                <Ionicons name="close" size={17} color={colors.textMuted} />
              </Pressable>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  justifyContent: 'center',
                  marginBottom: 10,
                  paddingHorizontal: 28,
                }}
              >
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    letterSpacing: 1,
                    color: colors.primary,
                  }}
                >
                  VÒNG QUAY MAY MẮN
                </Text>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              </View>

              <View style={styles.trophyWrap}>
                <View
                  style={[
                    styles.stickerHalo,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: winnerJoke?.color || colors.cardDark,
                    },
                  ]}
                >
                  <Image
                    source={winnerJoke?.sticker || STICKERS.shibaCash}
                    style={styles.stickerImg}
                    resizeMode="contain"
                  />
                </View>
                <View style={[styles.jokeMiniBadge, { backgroundColor: winnerJoke?.color || colors.cardDark }]}>
                  <MaterialCommunityIcons
                    name={winnerJoke?.badgeIcon || 'fire'}
                    size={15}
                    color="#FFFFFF"
                  />
                </View>
              </View>
              <View
                style={[
                  styles.winnerBadge,
                  {
                    backgroundColor: winnerJoke?.color
                      ? `${winnerJoke.color}22`
                      : colors.champagne100,
                    borderWidth: 1,
                    borderColor: winnerJoke?.color
                      ? `${winnerJoke.color}55`
                      : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.winnerBadgeText,
                    { color: winnerJoke?.color || colors.champagne600 },
                  ]}
                >
                  {winnerJoke?.tag || 'CHỐT ĐƠN THÀNH CÔNG'}
                </Text>
              </View>
              <Text style={[styles.winnerName, { color: colors.text }]}>{winner}</Text>
              <Text style={[styles.winnerDesc, { color: colors.textMuted }]}>
                {winnerJoke?.line || `Vũ trụ đã chọn ${winner} cho nhóm ${selectedGroup.name}!`}
              </Text>
              <View
                style={[
                  styles.stakePill,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.stakePillText, { color: colors.text }]}>
                  {isFunMode
                    ? `Chế độ Quay vui • Còn ${activeMembers.length} người trên vòng`
                    : `Mức chịu bill: ${activePercentShort} • Còn ${activeMembers.length} người trên vòng`}
                </Text>
              </View>

              {/* Post-Spin Decision Stack: Fun Mode vs Bill/Live Host vs Viewer */}
              {!isFunMode && canControlWheel && eventLockReason ? (
              <View
                style={[
                  styles.singleBarRow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.primaryBorder,
                    borderWidth: 1,
                    borderRadius: 15,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    justifyContent: 'space-between',
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: colors.primary }}>
                    {eventLockReason}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                    Không thể quay hoặc chia lại sự kiện đã chốt
                  </Text>
                </View>
                <LucianButton
                  compact
                  variant="violet"
                  icon="refresh"
                  label="Mở kèo mới"
                  onPress={() => {
                    unlockGroupEvent(selectedGroup.id, selectedEventId || selectedEventTitle);
                    setSelectedEventId('');
                    setSelectedEventTitle('Kèo mới');
                    setExcludedMembers([]);
                    setWinner(null);
                    showQuickToast('Đã mở kèo mới cho nhóm!');
                  }}
                />
              </View>
            ) : canControlWheel ? (
                <View style={styles.winnerDecisionStack}>
                  {!isFunMode ? (
                    <LucianButton
                      variant="primary"
                      icon="receipt-outline"
                      iconRight="arrow-forward"
                      label="Chia bill ngay"
                      onPress={() => {
                        const winnerPctNum =
                          billMode === '100'
                            ? 100
                            : billMode === '50'
                              ? 50
                              : billMode === '0'
                                ? 0
                                : Math.max(0, Math.min(100, parseFloat(customPercent || '0') || 0));
                        setShowWinnerModal(false);
                        router.push({
                          pathname: '/(tabs)/add',
                          params: {
                            wheelGroupId: selectedGroup.id,
                            wheelGroupName: selectedGroup.name,
                            wheelEventId: selectedEventId,
                            wheelEventTitle: selectedEventTitle,
                            wheelMembersJson: JSON.stringify(selectedGroup.members),
                            wheelActiveMembersJson: JSON.stringify(activeMembers),
                            wheelWinner: winner || '',
                            wheelWinnerPercent: String(winnerPctNum),
                            wheelTs: String(Date.now()),
                          },
                        });
                      }}
                    />
                  ) : null}

                  {/* Two-column compact action cards: Chốt kèo (left) + Loại & Quay tiếp (right) */}
                  {((!isFunMode && billMode === '100' && winner) ||
                    (activeMembers.length > 1 && winner) ||
                    excludedMembers.length > 0) ? (
                    <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                      {!isFunMode && billMode === '100' && winner ? (
                        <Pressable
                          sfx="pop"
                          style={({ pressed }) => [
                            {
                              flex: 1,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderColor: colors.border,
                              backgroundColor: colors.surfaceSubtle,
                              paddingVertical: 11,
                              paddingHorizontal: 10,
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 2,
                            },
                            pressed && styles.pressed,
                          ]}
                          onPress={() => {
                            playSfx('success');
                            const reasonText = `${winner} tự trả 100% (Không ghi nợ)`;
                            markGroupEventCompleted(
                              selectedGroup.id,
                              null,
                              reasonText,
                              selectedEventId || selectedEventTitle
                            );
                            setShowWinnerModal(false);
                            if (isLiveSession && isGroupAdmin && !selectedGroup.id.startsWith('demo-')) {
                              realtimeManager.sendWheelStateSync({
                                groupId: selectedGroup.id,
                                eventId: selectedEventId || undefined,
                                eventTitle: selectedEventTitle || 'Kèo mới',
                                excludedMembers,
                                weights,
                                billMode,
                                customPercent,
                                closeWinnerModal: true,
                                lockReason: reasonText,
                              });
                            }
                            showQuickToast(`Đã chốt "${selectedEventTitle}" • ${winner} tự trả hết!`);
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Ionicons name="checkmark-circle-outline" size={16} color={colors.text} />
                            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                              Chốt kèo
                            </Text>
                          </View>
                          <Text
                            style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted, textAlign: 'center' }}
                            numberOfLines={1}
                          >
                            Tự trả hết, không ghi nợ
                          </Text>
                        </Pressable>
                      ) : null}

                      {activeMembers.length > 1 && winner ? (
                        <Pressable
                          sfx="pop"
                          style={({ pressed }) => [
                            {
                              flex: 1,
                              borderRadius: 14,
                              backgroundColor: '#7C3AED',
                              borderWidth: 1,
                              borderColor: 'rgba(255, 255, 255, 0.18)',
                              paddingVertical: 11,
                              paddingHorizontal: 10,
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 2,
                            },
                            pressed && styles.pressed,
                          ]}
                          onPress={handleEliminateAndSpinNext}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Ionicons name="person-remove-outline" size={15} color="#FFFFFF" />
                            <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={1}>
                              Loại {winner.trim().split(/\s+/).slice(-1)[0]}
                            </Text>
                          </View>
                          <Text
                            style={{ fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.85)', textAlign: 'center' }}
                            numberOfLines={1}
                          >
                            Quay tiếp ({activeMembers.length - 1} người)
                          </Text>
                        </Pressable>
                      ) : excludedMembers.length > 0 ? (
                        <Pressable
                          sfx="pop"
                          style={({ pressed }) => [
                            {
                              flex: 1,
                              borderRadius: 14,
                              backgroundColor: '#7C3AED',
                              borderWidth: 1,
                              borderColor: 'rgba(255, 255, 255, 0.18)',
                              paddingVertical: 11,
                              paddingHorizontal: 10,
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 2,
                            },
                            pressed && styles.pressed,
                          ]}
                          onPress={() => {
                            setExcludedMembers([]);
                            setShowWinnerModal(false);
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <Ionicons name="refresh" size={15} color="#FFFFFF" />
                            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' }}>
                              Khôi phục đủ nhóm
                            </Text>
                          </View>
                          <Text style={{ fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.82)' }}>
                            ({selectedGroup.members.length} người)
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <Pressable
                    sfx="pop"
                    hitSlop={8}
                    style={({ pressed }) => [
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingVertical: 8,
                        alignSelf: 'center',
                      },
                      pressed && styles.pressed,
                    ]}
                    onPress={() => {
                      setShowWinnerModal(false);
                      setTimeout(() => handleSpin(), 180);
                    }}
                  >
                    <Ionicons name="sync-outline" size={16} color={colors.textMuted} />
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>
                      Giữ nguyên &amp; Quay lại
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.winnerDecisionStack}>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.textMuted, textAlign: 'center' }}>
                    Trưởng nhóm sẽ quyết định chia bill hoặc quay tiếp
                  </Text>
                  <LucianButton
                    variant="glass"
                    label="Đóng"
                    onPress={() => {
                  setShowWinnerModal(false);
                  if (isLiveSession && isGroupAdmin && !selectedGroup.id.startsWith('demo-')) {
                    realtimeManager.sendWheelStateSync({
                      groupId: selectedGroup.id,
                      eventId: selectedEventId || undefined,
                      eventTitle: selectedEventTitle || 'Kèo mới',
                      excludedMembers,
                      weights,
                      billMode,
                      customPercent,
                      closeWinnerModal: true,
                    });
                  }
                }}
                  />
                </View>
              )}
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
  content: { padding: 16, paddingTop: 10, gap: 12, paddingBottom: 110 },

  /* Clean 1-Row Top Bar */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  groupPill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
  },
  topLeftCluster: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topCharmBtn: {
    width: 44,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCharmImg: {
    width: 40,
    height: 40,
  },
  centerTitleBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 2,
  },
  excludedBannerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    maxWidth: '92%',
  },
  excludedBannerText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  bottomControlsWrap: {
    gap: 8,
    marginTop: 2,
  },
  singleBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmentedPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 3.5,
  },
  onlineDot: { width: 7, height: 7, borderRadius: 3.5 },
  groupPillText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  topRightActions: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 0 },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Matey Title Header */
  mateyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 2,
  },
  mateyHeaderText: { flex: 1, minWidth: 0, gap: 2 },
  pageTitle: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  pageSub: { fontSize: 12, fontWeight: '600' },

  /* Modern Sleek Wheel Stage */
  wheelStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingVertical: 4,
  },
  confettiBurstCenter: {
    position: 'absolute',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 45,
  },
  confettiBurstDot: { position: 'absolute', borderRadius: 2 },
  particleLayer: { position: 'absolute', right: 0, bottom: 8, width: 96, height: 220, zIndex: 40 },
  floatingParticleWrap: { position: 'absolute', bottom: 0 },
  floatingParticleEmoji: { fontSize: 22 },
  wheelCorePos: { alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  pointerWrap: { zIndex: 25, marginBottom: -14 },
  bezelOuter: {
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  medallionPos: { position: 'absolute', zIndex: 20 },
  medallionOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionInner: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  medallionText: { fontSize: 13.5, fontWeight: '800', letterSpacing: 1, color: '#FFFFFF' },
  shimmerStreak: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    left: 0,
    width: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.30)',
  },

  /* Compact Control Card */
  controlCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: 13,
    padding: 3,
  },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 10, alignItems: 'center' },
  segBtnActive: {},
  segText: { fontSize: 12, fontWeight: '600' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  stepperLabel: { fontSize: 12.5, fontWeight: '600' },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 15, fontWeight: '800' },
  stepInputWrap: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  stepInput: {
    width: 34,
    textAlign: 'right',
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  stepPct: { fontSize: 12.5, fontWeight: '700', marginLeft: 2 },
  controlFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 2,
  },
  viewerStackBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
  avatarStackRow: { flexDirection: 'row', alignItems: 'center' },
  stackedAvatarWrap: {
    borderRadius: 14,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
  },
  stackedMoreCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stackedMoreText: { fontSize: 9.5, fontWeight: '800' },
  viewerHintText: { fontSize: 12, fontWeight: '600' },
  inviteBtn: {
    flexShrink: 0,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  inviteBtnText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },

  /* Floating Glass Emote Dock */
  floatingEmoteDockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 92,
    alignItems: 'center',
    zIndex: 20,
  },
  floatingEmoteDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  emoteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoteEmoji: { fontSize: 23 },

  /* Sheets */
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  sheetCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    maxHeight: '82%',
  },
  sheetDragHandleWrap: {
    alignItems: 'center',
    marginTop: -6,
    marginBottom: 2,
  },
  sheetDragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { fontSize: 17, fontWeight: '800' },
  sheetSubtitle: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  closeCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsBodyScroll: { maxHeight: 430 },
  settingsBodyContent: { gap: 10, paddingBottom: 4 },
  sheetSubLabel: { fontSize: 12, fontWeight: '700' },
  sheetScroll: { maxHeight: 240 },
  sheetList: { gap: 8 },
  groupOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  groupOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  groupOptionName: { fontSize: 14, fontWeight: '700' },
  groupMemberCountBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  groupMemberCountText: { fontSize: 11, fontWeight: '700' },
  sheetPrimaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 15,
  },
  sheetPrimaryCtaText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  settingBox: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  settingRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  soundIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRowTitle: { fontSize: 13.5, fontWeight: '700' },
  settingRowSub: { fontSize: 11, fontWeight: '500', marginTop: 1 },
  oddsHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  oddsHelperSub: { fontSize: 11, fontWeight: '500', marginTop: 1 },
  resetPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  resetOddsLink: { fontSize: 11.5, fontWeight: '700' },
  smoothOddsList: { gap: 8 },
  smoothOddsCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  smoothOddsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  smoothOddsIdentity: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  smoothColorAvatar: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  smoothColorInitial: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  watchingPip: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  smoothMemberName: { fontSize: 13.5, fontWeight: '700' },
  smoothPctMeta: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  restoreMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  restoreMiniText: { fontSize: 11.5, fontWeight: '700' },
  weightPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    padding: 3,
    gap: 2,
  },
  weightStepPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    minWidth: 32,
    alignItems: 'center',
  },
  weightStepText: { fontSize: 11.5, fontWeight: '700' },
  probTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  probFill: {
    height: '100%',
    borderRadius: 3,
  },
  oddsChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  oddsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  oddsName: { fontSize: 12, fontWeight: '700' },
  oddsPct: { fontSize: 11.5, fontWeight: '600' },
  multBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 99 },
  multBadgeText: { fontSize: 10, fontWeight: '800' },
  miniGreenDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#10B981' },

  /* Winner Modal */
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  winnerCard: {
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    alignItems: 'center',
    gap: 8,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
    position: 'relative',
  },
  winnerCloseTopBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  winnerDecisionStack: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  winnerSecondaryRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  trophyWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  stickerHalo: {
    width: 94,
    height: 94,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
  },
  stickerImg: { width: 80, height: 80 },
  jokeMiniBadge: {
    position: 'absolute',
    right: -6,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  winnerBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 99,
  },
  winnerBadgeText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  winnerName: { fontSize: 28, fontWeight: '800' },
  winnerDesc: { fontSize: 13.5, fontWeight: '500', textAlign: 'center', lineHeight: 20 },
  stakePill: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
  },
  stakePillText: { fontSize: 12, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 6 },
  modalBackBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  modalBackText: { fontSize: 13, fontWeight: '700' },
  modalApplyBtn: {
    flex: 1.5,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalApplyText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  pressed: { opacity: 0.82 },
});
