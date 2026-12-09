import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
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
import { cardShadow, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

const GROUPS = [
  { id: 'demo-dalat', name: 'Đà Lạt 2026', members: ['An', 'Bình', 'Cường', 'Dũng'] },
  { id: 'demo-nhau', name: 'Team Nhậu T6', members: ['An', 'Bình', 'Cường', 'Dũng', 'Hùng', 'Lan'] },
  { id: 'demo-tro', name: 'Phòng trọ Q7', members: ['An', 'Minh', 'Tuấn'] },
  { id: 'demo-cafe', name: 'Cà phê Sáng', members: ['An', 'Bình', 'Lan', 'Minh', 'Trang'] },
];

const SIZE = 304;
const RADIUS = SIZE / 2;
const WHEEL_R = RADIUS - 16;

type BillMode = '100' | '50' | '0' | 'CUSTOM';
type MciName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

interface WinnerJoke {
  icon: MciName;
  color: string;
  tag: string;
  line: string;
}

const JOKES_FULL: ((name: string) => WinnerJoke)[] = [
  (name) => ({
    icon: 'crown',
    color: '#FFB800',
    tag: 'CHỦ TỊCH LỘ DIỆN',
    line: `${name} ơi, ví dày thế này không bao cả bàn hơi phí!`,
  }),
  (name) => ({
    icon: 'cash-multiple',
    color: '#00C896',
    tag: 'ĐẠI GIA BAO SÂN',
    line: `Hôm nay ${name} tài trợ toàn bộ chương trình này!`,
  }),
  (name) => ({
    icon: 'emoticon-cool-outline',
    color: '#7C3AED',
    tag: 'GÁNH TEAM CỰC MẠNH',
    line: `Cảm ơn ${name} vì bữa ăn ấm no, lần sau nhớ đi tiếp nhé!`,
  }),
];

const JOKES_PARTIAL: ((name: string, pct: string) => WinnerJoke)[] = [
  (name, pct) => ({
    icon: 'scale-balance',
    color: '#00B4D8',
    tag: 'CHIA SẺ GÁNH NẶNG',
    line: `${name} đỡ hộ anh em ${pct} thôi, nhẹ nhàng tình cảm!`,
  }),
  (name, pct) => ({
    icon: 'hand-heart',
    color: '#FF6B9D',
    tag: 'NGƯỜI HÙNG THẦM LẶNG',
    line: `Chốt kèo ${name} gánh ${pct}, phần còn lại cả nhóm cưa đều!`,
  }),
];

const JOKES_FREE: ((name: string) => WinnerJoke)[] = [
  (name) => ({
    icon: 'party-popper',
    color: '#00C896',
    tag: 'NHÂN PHẨM VÔ CỰC',
    line: `${name} hôm nay ăn free 100%, anh em nhìn mà học hỏi!`,
  }),
  (name) => ({
    icon: 'clover',
    color: '#FFB800',
    tag: 'CON CƯNG VŨ TRỤ',
    line: `Vũ trụ bảo ${name} cất ví đi, hôm nay không tốn một xu!`,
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

export default function WheelScreen() {
  const router = useRouter();
  const [selectedGroupId, setSelectedGroupId] = useState(GROUPS[0].id);
  const [billMode, setBillMode] = useState<BillMode>('100');
  const [customPercent, setCustomPercent] = useState('30');
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [winner, setWinner] = useState<string | null>(null);
  const [winnerJoke, setWinnerJoke] = useState<WinnerJoke | null>(null);
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const rotation = useSharedValue(0);
  const pointerRot = useSharedValue(0);
  const isSpinningSV = useSharedValue(false);
  const pulse = useSharedValue(1);

  const tickPlayer = useAudioPlayer(require('@/assets/sounds/tick.wav'));
  const winPlayer = useAudioPlayer(require('@/assets/sounds/win.wav'));

  const playTick = () => {
    if (!soundEnabled) return;
    try {
      tickPlayer.seekTo(0);
      tickPlayer.play();
    } catch {
      // Ignore audio errors
    }
  };

  const playWin = () => {
    if (!soundEnabled) return;
    try {
      winPlayer.seekTo(0);
      winPlayer.play();
    } catch {
      // Ignore audio errors
    }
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

  const selectedGroup = GROUPS.find((g) => g.id === selectedGroupId) || GROUPS[0];

  const segments = useMemo(() => {
    const members = selectedGroup.members;
    const totalWeight = members.reduce((sum, m) => sum + (weights[m] || 1), 0);
    let cursor = 0;
    return members.map((name, i) => {
      const w = weights[name] || 1;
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
  }, [selectedGroup, weights]);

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
    setSelectedGroupId(groupId);
    setWinner(null);
  };

  const cycleMemberWeight = (name: string) => {
    if (spinning) return;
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
    setSpinning(false);
    const normalized = (360 - (finalDeg % 360)) % 360;
    const hit = segments.find((s) => normalized >= s.start && normalized < s.end) || segments[0];
    setWinner(hit.name);

    const pctLabel = billMode === 'CUSTOM' ? `${customPercent || '0'}%` : `${billMode}%`;
    if (billMode === '0') {
      const fn = JOKES_FREE[Math.floor(Math.random() * JOKES_FREE.length)];
      setWinnerJoke(fn(hit.name));
    } else if (billMode === '100') {
      const fn = JOKES_FULL[Math.floor(Math.random() * JOKES_FULL.length)];
      setWinnerJoke(fn(hit.name));
    } else {
      const fn = JOKES_PARTIAL[Math.floor(Math.random() * JOKES_PARTIAL.length)];
      setWinnerJoke(fn(hit.name, pctLabel));
    }

    setShowWinnerModal(true);
    playWin();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const handleSpin = () => {
    if (spinning) return;
    isSpinningSV.value = true;
    setSpinning(true);
    setWinner(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    const extra = 360 * 6 + Math.floor(Math.random() * 360);
    const target = rotation.value + extra;
    rotation.value = withTiming(
      target,
      { duration: 3800, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(onSpinComplete)(target);
        }
      }
    );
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
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Gen-Z Header */}
        <View style={styles.header}>
          <View>
            <View style={styles.kickerPill}>
              <Ionicons name="sparkles" size={12} color={Theme.champagne600} />
              <Text style={styles.kickerText}>VÒNG QUAY MAY MẮN</Text>
            </View>
            <Text style={styles.title}>Ai Bao Kèo Này?</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
              onPress={() => setSoundEnabled((s) => !s)}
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
            {GROUPS.map((g) => {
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

        {/* Roulette Stage */}
        <View style={styles.wheelStage}>
          {/* Crisp 3D SVG Pointer with physical peg flick */}
          <Animated.View style={[styles.pointerWrap, pointerAnimStyle]}>
            <Svg width={42} height={42} viewBox="0 0 42 42">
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
                    const labelPos = polarToCartesian(RADIUS, RADIUS, WHEEL_R * 0.62, seg.mid);
                    const textRot = seg.mid - 90;
                    return (
                      <G key={seg.name}>
                        <Path
                          d={slicePath(RADIUS, RADIUS, WHEEL_R, seg.start, seg.end)}
                          fill={`url(#sliceGrad-${i})`}
                          stroke="#FFFFFF"
                          strokeWidth={3}
                        />
                        <SvgText
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#FFFFFF"
                          fontSize={segments.length > 5 ? 13 : 15}
                          fontWeight="900"
                          textAnchor="middle"
                          alignmentBaseline="middle"
                          transform={`rotate(${textRot}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {seg.name}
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
            <View style={[styles.trophyCircle, { backgroundColor: winnerJoke?.color || Theme.warning }]}>
              <MaterialCommunityIcons
                name={winnerJoke?.icon || 'trophy'}
                size={40}
                color="#FFFFFF"
              />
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 14, paddingBottom: 108 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
  kickerText: { fontSize: 10, fontWeight: '900', color: Theme.champagne600, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '900', color: Theme.text, marginTop: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontSize: 13, fontWeight: '800', color: Theme.text },
  stakeBadge: {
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
  wheelStage: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  pointerWrap: { zIndex: 20, marginBottom: -16 },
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
  trophyCircle: {
    width: 78,
    height: 78,
    borderRadius: 26,
    backgroundColor: Theme.warning,
    borderBottomWidth: 4,
    borderBottomColor: '#D97706',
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
