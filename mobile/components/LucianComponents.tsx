import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, LayoutChangeEvent, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

const WALLET_PAL_IMAGES: Record<'idle' | 'loading' | 'success' | 'error', ImageSourcePropType> = {
  idle: require('@/assets/images/wallet-pal-idle.png'),
  loading: require('@/assets/images/wallet-pal-loading.png'),
  success: require('@/assets/images/wallet-pal-success.png'),
  error: require('@/assets/images/wallet-pal-error.png'),
};

import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { useAppTheme } from '@/context/ThemeContext';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}

/**
 * Lucian UX/UI Prompt — Sliding Glass Pill Segmented Control (#014)
 * Renders an animated liquid indicator pill that glides smoothly between options
 * with specular top highlight and tactile haptics.
 */
export function LucianSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  accent = 'violet',
  compact = false,
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (val: T) => void;
  accent?: 'violet' | 'mint' | 'glass';
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark, shadowStyle } = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const pad = compact ? 3 : 4;
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));

  const itemWidth = trackWidth > 0 ? (trackWidth - pad * 2) / count : 0;
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (itemWidth > 0) {
      translateX.value = withSpring(activeIdx * itemWidth, {
        damping: 18,
        stiffness: 250,
        mass: 0.75,
      });
    }
  }, [activeIdx, itemWidth, translateX]);

  const indicatorAnim = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const onTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
      const nextItemW = (w - pad * 2) / count;
      translateX.value = activeIdx * nextItemW;
    }
  };

  const pillBg =
    accent === 'mint'
      ? colors.primary
      : accent === 'glass'
        ? isDark
          ? 'rgba(255, 255, 255, 0.16)'
          : '#FFFFFF'
        : isDark
          ? '#7C3AED'
          : '#7C3AED';

  const activeTextColor =
    accent === 'mint'
      ? isDark
        ? '#0B111E'
        : '#FFFFFF'
      : accent === 'glass'
        ? isDark
          ? '#FFFFFF'
          : colors.champagne600
        : '#FFFFFF';

  return (
    <View
      onLayout={onTrackLayout}
      style={[
        styles.track,
        {
          padding: pad,
          borderRadius: compact ? 13 : 15,
          backgroundColor: isDark ? 'rgba(10, 9, 22, 0.52)' : 'rgba(124, 58, 237, 0.06)',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(124, 58, 237, 0.10)',
        },
        style,
      ]}
    >
      {itemWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingPill,
            !isDark && accent === 'glass' && shadowStyle,
            {
              top: pad,
              bottom: pad,
              left: pad,
              width: itemWidth,
              borderRadius: compact ? 10 : 11.5,
              backgroundColor: pillBg,
              borderColor:
                accent === 'glass'
                  ? isDark
                    ? 'rgba(255, 255, 255, 0.22)'
                    : 'rgba(124, 58, 237, 0.14)'
                  : 'rgba(255, 255, 255, 0.26)',
            },
            indicatorAnim,
          ]}
        >
          <View pointerEvents="none" style={styles.pillTopHighlight} />
        </Animated.View>
      ) : null}

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            sfx="pop"
            style={[styles.segItem, { paddingVertical: compact ? 7.5 : 9.5 }]}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(opt.value);
            }}
          >
            {opt.icon ? (
              <Ionicons
                name={opt.icon}
                size={13.5}
                color={active ? activeTextColor : colors.textMuted}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.segLabel,
                compact && { fontSize: 12 },
                {
                  color: active ? activeTextColor : colors.textMuted,
                  fontWeight: active ? '800' : '600',
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Lucian UX/UI Prompt — Liquid Shimmer Glass Button (#003)
 * Features specular top-rim highlight, diagonal shimmer sweep, and spring scale micro-interaction.
 */
export function LucianButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconRight,
  disabled = false,
  shimmer = true,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'violet' | 'glass' | 'danger';
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  iconRight?: React.ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  shimmer?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useAppTheme();
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (!shimmer || variant === 'glass') return;
    sweep.value = withRepeat(
      withSequence(
        withDelay(2400, withTiming(1, { duration: 780, easing: Easing.inOut(Easing.ease) })),
        withTiming(0, { duration: 0 })
      ),
      -1,
      false
    );
  }, [shimmer, sweep, variant]);

  const sweepStyle = useAnimatedStyle(() => ({
    opacity: sweep.value > 0.02 && sweep.value < 0.98 ? 0.32 : 0,
    transform: [{ translateX: -48 + sweep.value * 360 }, { rotate: '22deg' }],
  }));

  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'violet'
        ? '#7C3AED'
        : variant === 'danger'
          ? colors.error
          : isDark
            ? 'rgba(255, 255, 255, 0.07)'
            : colors.surfaceSubtle;

  const borderCol =
    variant === 'glass'
      ? isDark
        ? 'rgba(255, 255, 255, 0.14)'
        : 'rgba(124, 58, 237, 0.14)'
      : 'rgba(255, 255, 255, 0.26)';

  const textCol =
    variant === 'primary'
      ? isDark
        ? '#08121E'
        : '#FFFFFF'
      : variant === 'glass'
        ? colors.text
        : '#FFFFFF';

  return (
    <Pressable
      sfx={variant === 'glass' ? 'pop' : 'tap'}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={[
        styles.btnBase,
        {
          backgroundColor: bg,
          borderColor: borderCol,
          paddingVertical: compact ? 10.5 : 13.5,
          paddingHorizontal: compact ? 14 : 18,
          borderRadius: compact ? 13 : 16,
          opacity: disabled ? 0.52 : 1,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.btnSpecularTop} />
      {shimmer && variant !== 'glass' ? (
        <Animated.View pointerEvents="none" style={[styles.shimmerBar, sweepStyle]} />
      ) : null}
      {icon ? <Ionicons name={icon} size={compact ? 16 : 18} color={textCol} /> : null}
      <Text
        numberOfLines={1}
        style={[
          styles.btnText,
          compact && { fontSize: 13 },
          { color: textCol },
        ]}
      >
        {label}
      </Text>
      {iconRight ? <Ionicons name={iconRight} size={compact ? 15 : 17} color={textCol} /> : null}
    </Pressable>
  );
}

/**
 * Lucian UX/UI Prompt — Spring Animated Toggle Switch (#021)
 */
export function LucianToggle({
  value,
  onValueChange,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const { colors, isDark } = useAppTheme();
  const knobX = useSharedValue(value ? 20 : 0);

  useEffect(() => {
    knobX.value = withSpring(value ? 20 : 0, {
      damping: 16,
      stiffness: 260,
    });
  }, [knobX, value]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.value }],
  }));

  return (
    <Pressable
      sfx="pop"
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onValueChange(!value);
      }}
      style={[
        styles.toggleTrack,
        {
          backgroundColor: value
            ? colors.primary
            : isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(15, 23, 42, 0.14)',
          borderColor: value
            ? 'rgba(255, 255, 255, 0.28)'
            : isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      <Animated.View
        style={[
          styles.toggleKnob,
          {
            backgroundColor: value && isDark ? '#0B111E' : '#FFFFFF',
          },
          knobStyle,
        ]}
      />
    </Pressable>
  );
}

/**
 * Lucian UX/UI Prompt — Animated Living Buddy Wrapper
 * Adds gentle 60fps breathing bob + playful peek tilt so kawaii 3D buddies feel alive.
 */
export function LucianFloatingBuddy({
  source,
  size = 44,
  active = false,
  tiltDeg = 4,
}: {
  source: ImageSourcePropType;
  size?: number;
  active?: boolean;
  tiltDeg?: number;
}) {
  const floatY = useSharedValue(0);
  const tilt = useSharedValue(-tiltDeg);

  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: active ? 520 : 1250, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: active ? 520 : 1250, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    tilt.value = withRepeat(
      withSequence(
        withTiming(tiltDeg, { duration: active ? 460 : 1550, easing: Easing.inOut(Easing.ease) }),
        withTiming(-tiltDeg, { duration: active ? 460 : 1550, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [active, floatY, tilt, tiltDeg]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { rotate: `${tilt.value}deg` },
      { scale: active ? 1.08 : 1 },
    ],
  }));

  return (
    <Animated.View style={animStyle}>
      <Image source={source} style={{ width: size, height: size }} resizeMode="contain" />
    </Animated.View>
  );
}

/**
 * Lucian UX/UI Prompt — Animated "Soi Soi" Inspector Scanner + Kawaii Piggy Vault
 * Combines a peeking kawaii 3D buddy with a gliding Lucian magnifying glass,
 * sweeping laser scan beam, and radar halo pulse across idle/loading/success/error states.
 */
export function LucianInspectorBuddy({
  source,
  mood = 'idle',
  size = 56,
}: {
  source: ImageSourcePropType;
  mood?: 'idle' | 'loading' | 'success' | 'error';
  size?: number;
}) {
  const { colors } = useAppTheme();
  const scanPhase = useSharedValue(0);
  const ringSpin = useSharedValue(0);
  const sonarScale = useSharedValue(0.84);
  const sonarOpacity = useSharedValue(0.45);
  const buddyLean = useSharedValue(0);

  useEffect(() => {
    if (mood === 'idle' || mood === 'loading') {
      const dur = mood === 'loading' ? 920 : 1950;
      scanPhase.value = withRepeat(
        withSequence(
          withTiming(1, { duration: dur, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: dur, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
      buddyLean.value = withRepeat(
        withSequence(
          withTiming(1, { duration: dur * 1.1, easing: Easing.inOut(Easing.ease) }),
          withTiming(-1, { duration: dur * 1.1, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      sonarScale.value = 0.82;
      sonarOpacity.value = 0.42;
      sonarScale.value = withRepeat(
        withTiming(1.26, { duration: mood === 'loading' ? 950 : 2100, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
      sonarOpacity.value = withRepeat(
        withTiming(0, { duration: mood === 'loading' ? 950 : 2100, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
    } else if (mood === 'success') {
      scanPhase.value = withSpring(0.5);
      buddyLean.value = withSequence(
        withSpring(0.8, { damping: 9, stiffness: 280 }),
        withSpring(0, { damping: 12, stiffness: 240 })
      );
      sonarScale.value = withSequence(withTiming(1.3, { duration: 400 }), withTiming(1, { duration: 300 }));
      sonarOpacity.value = 0;
    } else {
      scanPhase.value = withTiming(0.5);
      buddyLean.value = withSequence(
        withTiming(-1.4, { duration: 75 }),
        withTiming(1.4, { duration: 75 }),
        withTiming(-1, { duration: 75 }),
        withTiming(0, { duration: 90 })
      );
      sonarOpacity.value = 0;
    }

    if (mood === 'loading') {
      ringSpin.value = 0;
      ringSpin.value = withRepeat(
        withTiming(360, { duration: 1350, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      ringSpin.value = 0;
    }
  }, [buddyLean, mood, ringSpin, scanPhase, sonarOpacity, sonarScale]);

  const buddyAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: buddyLean.value * 2.2 },
      { translateY: mood === 'loading' ? -Math.abs(buddyLean.value) * 2.4 : -Math.abs(buddyLean.value) * 1.3 },
      { rotate: `${buddyLean.value * 5.5}deg` },
    ],
  }));

  const lensAnimStyle = useAnimatedStyle(() => {
    const p = scanPhase.value;
    return {
      transform: [
        { translateX: -11 + p * 22 },
        { translateY: 2 - Math.sin(p * Math.PI) * 7 },
        { rotate: `${-16 + p * 28}deg` },
      ],
    };
  });

  const laserAnimStyle = useAnimatedStyle(() => ({
    opacity: mood === 'loading' ? 0.85 : mood === 'idle' ? 0.35 : 0,
    transform: [{ translateY: -size * 0.32 + scanPhase.value * size * 0.64 }],
  }));

  const sonarAnimStyle = useAnimatedStyle(() => ({
    opacity: sonarOpacity.value,
    transform: [{ scale: sonarScale.value }],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${ringSpin.value}deg` }],
  }));

  const accent =
    mood === 'error' ? colors.error : mood === 'success' ? colors.primary : colors.primaryDark;

  return (
    <View style={[styles.inspectorWrap, { width: size + 10, height: size + 8 }]}>
      {/* Lucian Radar Sonar Pulse */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.inspectorSonar,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: accent,
          },
          sonarAnimStyle,
        ]}
      />

      {/* Orbital Dashed Scanner Ring when Loading */}
      {mood === 'loading' ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centerAbs, ringAnimStyle]}>
          <Svg width={size + 6} height={size + 6} viewBox="0 0 100 100">
            <Circle
              cx={50}
              cy={50}
              r={46}
              stroke={colors.primary}
              strokeWidth={3.5}
              strokeDasharray="18 14"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      ) : null}

      {/* Peeking Kawaii 3D Buddy */}
      <Animated.View style={buddyAnimStyle}>
        <Image source={source} style={{ width: size, height: size }} resizeMode="contain" />
      </Animated.View>

      {/* Lucian Sweeping Scan Laser Beam */}
      {mood === 'idle' || mood === 'loading' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.scanLaserBeam,
            { backgroundColor: colors.primary, width: size * 0.78 },
            laserAnimStyle,
          ]}
        />
      ) : null}

      {/* Animated Gliding Lucian Magnifying Lens ("Soi Soi") */}
      {mood === 'idle' || mood === 'loading' ? (
        <Animated.View pointerEvents="none" style={[styles.lensOverlayPos, lensAnimStyle]}>
          <Svg width={28} height={28} viewBox="0 0 32 32">
            <Circle
              cx={13}
              cy={13}
              r={8.5}
              fill="rgba(45, 212, 191, 0.24)"
              stroke="#2DD4BF"
              strokeWidth={2.6}
            />
            <Path
              d="M9.5 10.2 C10.8 8.7 12.8 8.3 14.4 8.7"
              stroke="#FFFFFF"
              strokeWidth={1.8}
              strokeLinecap="round"
              fill="none"
            />
            <Line
              x1={19.4}
              y1={19.4}
              x2={26.5}
              y2={26.5}
              stroke="#7C3AED"
              strokeWidth={3.6}
              strokeLinecap="round"
            />
            <Rect x={24} y={24} width={2} height={2} rx={1} fill="#FFFFFF" opacity={0.45} />
          </Svg>
        </Animated.View>
      ) : null}

      {/* Status Check/Alert Badge for Success or Error */}
      {mood === 'success' || mood === 'error' ? (
        <View
          style={[
            styles.inspectorStatusPip,
            { backgroundColor: mood === 'success' ? colors.primary : colors.error },
          ]}
        >
          <Ionicons
            name={mood === 'success' ? 'checkmark' : 'alert'}
            size={11}
            color="#FFFFFF"
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Iconic Mint Coin-Purse Pal ("Bé Ví Đồng Xu") with 4 hand-crafted expressions
 * (idle waving, loading magnifying-glass "soi soi", success jumping, error crying)
 * paired with smooth 60fps Reanimated motion + Lucian orbital scanner ring.
 */
export function LucianWalletPal({
  mood = 'idle',
  size = 56,
}: {
  mood?: 'idle' | 'loading' | 'success' | 'error';
  size?: number;
}) {
  const { colors } = useAppTheme();
  const bob = useSharedValue(0);
  const tilt = useSharedValue(0);
  const scale = useSharedValue(1);
  const ringRot = useSharedValue(0);

  useEffect(() => {
    if (mood === 'loading') {
      bob.value = withRepeat(
        withSequence(
          withTiming(-3, { duration: 600, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 600, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      tilt.value = withRepeat(
        withSequence(
          withTiming(-6, { duration: 650, easing: Easing.inOut(Easing.ease) }),
          withTiming(6, { duration: 650, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      ringRot.value = 0;
      ringRot.value = withRepeat(
        withTiming(360, { duration: 1450, easing: Easing.linear }),
        -1,
        false
      );
      scale.value = withSpring(1.04);
    } else if (mood === 'success') {
      bob.value = withSequence(
        withSpring(-7, { damping: 8, stiffness: 260 }),
        withSpring(0, { damping: 12, stiffness: 220 })
      );
      tilt.value = withSequence(
        withTiming(-5, { duration: 120 }),
        withTiming(5, { duration: 120 }),
        withSpring(0)
      );
      scale.value = withSequence(withSpring(1.12), withSpring(1));
      ringRot.value = 0;
    } else if (mood === 'error') {
      bob.value = 0;
      tilt.value = withSequence(
        withTiming(-7, { duration: 70 }),
        withTiming(7, { duration: 70 }),
        withTiming(-5, { duration: 70 }),
        withTiming(0, { duration: 80 })
      );
      scale.value = 1;
      ringRot.value = 0;
    } else {
      bob.value = withRepeat(
        withSequence(
          withTiming(-2.5, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1300, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      tilt.value = withRepeat(
        withSequence(
          withTiming(-3.5, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
          withTiming(3.5, { duration: 1600, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
      scale.value = 1;
      ringRot.value = 0;
    }
  }, [bob, mood, ringRot, scale, tilt]);

  const palAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: bob.value },
      { rotate: `${tilt.value}deg` },
      { scale: scale.value },
    ],
  }));

  const ringAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${ringRot.value}deg` }],
  }));

  return (
    <View style={[styles.inspectorWrap, { width: size + 8, height: size + 6 }]}>
      {mood === 'loading' ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centerAbs, ringAnimStyle]}>
          <Svg width={size + 6} height={size + 6} viewBox="0 0 100 100">
            <Circle
              cx={50}
              cy={50}
              r={46}
              stroke={colors.primary}
              strokeWidth={3.5}
              strokeDasharray="18 14"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      ) : null}

      <Animated.View style={palAnimStyle}>
        <Image
          source={WALLET_PAL_IMAGES[mood]}
          style={{ width: size, height: size }}
          resizeMode="contain"
          fadeDuration={0}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  slidingPill: {
    position: 'absolute',
    borderWidth: 1,
    overflow: 'hidden',
  },
  pillTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 6,
    right: 6,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  segItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    zIndex: 2,
  },
  segLabel: {
    fontSize: 12.5,
  },
  btnBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  btnSpecularTop: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  shimmerBar: {
    position: 'absolute',
    top: -16,
    bottom: -16,
    left: 0,
    width: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    justifyContent: 'center',
  },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  inspectorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  inspectorSonar: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  centerAbs: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanLaserBeam: {
    position: 'absolute',
    height: 2,
    borderRadius: 2,
    shadowColor: '#2DD4BF',
    shadowOpacity: 0.9,
    shadowRadius: 6,
  },
  lensOverlayPos: {
    position: 'absolute',
    right: -2,
    bottom: 2,
    zIndex: 8,
  },
  inspectorStatusPip: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9,
  },
});
