import React, { useEffect, useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '@/context/ThemeContext';

const SPLASH_MEDALLION = require('@/assets/images/splash-icon.png');
const TWILIGHT_HALO = require('@/assets/images/twilight-wheel-halo-v5.png');
const SILK_LIGHT_BG = require('@/assets/images/silk-light-c.png');
const WALLET_PAL_CHEER = require('@/assets/images/wallet-pal-success.png');
const LUCKY_CHARM_PAL = require('@/assets/images/prop-charm-kawaii.png');

const DISPLAY_DURATION_MS = 1950;

export function AnimatedSplashOverlay({
  visible,
  onDone,
}: {
  visible: boolean;
  onDone: () => void;
}) {
  const { isDark, colors } = useAppTheme();
  const closingRef = useRef(false);

  const rootOpacity = useSharedValue(1);
  const rootScale = useSharedValue(1);

  const haloScale = useSharedValue(0.86);
  const outerRingRot = useSharedValue(0);
  const innerRingRot = useSharedValue(360);

  const medallionScale = useSharedValue(0.62);
  const medallionY = useSharedValue(18);

  const buddyLeftScale = useSharedValue(0);
  const buddyRightScale = useSharedValue(0);
  const buddyFloat = useSharedValue(0);

  const titleOpacity = useSharedValue(0);
  const titleY = useSharedValue(16);

  const pillOpacity = useSharedValue(0);
  const shimmerX = useSharedValue(-160);

  const progressPct = useSharedValue(0);
  const sparklePulse = useSharedValue(0.45);

  const triggerDismiss = React.useCallback(
    (fast = false) => {
      if (closingRef.current) return;
      closingRef.current = true;
      const exitMs = fast ? 200 : 380;
      rootScale.value = withTiming(1.045, {
        duration: exitMs,
        easing: Easing.out(Easing.cubic),
      });
      rootOpacity.value = withTiming(
        0,
        { duration: exitMs, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) {
            runOnJS(onDone)();
          }
        }
      );
    },
    [onDone, rootOpacity, rootScale]
  );

  useEffect(() => {
    if (!visible) return;
    closingRef.current = false;

    rootOpacity.value = 1;
    rootScale.value = 1;
    haloScale.value = 0.86;
    outerRingRot.value = 0;
    innerRingRot.value = 360;
    medallionScale.value = 0.62;
    medallionY.value = 18;
    buddyLeftScale.value = 0;
    buddyRightScale.value = 0;
    buddyFloat.value = 0;
    titleOpacity.value = 0;
    titleY.value = 16;
    pillOpacity.value = 0;
    shimmerX.value = -160;
    progressPct.value = 0;
    sparklePulse.value = 0.45;

    // 1. Halo breath & counter-rotating Lucian orbital glass rings
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.92, { duration: 1500, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    outerRingRot.value = withRepeat(
      withTiming(360, { duration: 14000, easing: Easing.linear }),
      -1,
      false
    );
    innerRingRot.value = withRepeat(
      withTiming(0, { duration: 10000, easing: Easing.linear }),
      -1,
      false
    );

    // 2. Hero Medallion spring entrance
    medallionScale.value = withSpring(1, { damping: 12, stiffness: 200, mass: 0.85 });
    medallionY.value = withSpring(0, { damping: 14, stiffness: 200 });

    // 3. Flanking Kawaii buddies staggered pop + float
    buddyLeftScale.value = withDelay(180, withSpring(1, { damping: 11, stiffness: 240 }));
    buddyRightScale.value = withDelay(280, withSpring(1, { damping: 11, stiffness: 240 }));
    buddyFloat.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    sparklePulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 680, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.4, { duration: 680, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    // 4. Typography & shimmer pill entrance
    titleOpacity.value = withDelay(140, withTiming(1, { duration: 420 }));
    titleY.value = withDelay(140, withSpring(0, { damping: 15, stiffness: 220 }));
    pillOpacity.value = withDelay(260, withTiming(1, { duration: 420 }));
    shimmerX.value = withDelay(420, withTiming(320, { duration: 850, easing: Easing.inOut(Easing.ease) }));

    // 5. Liquid progress bar
    progressPct.value = withTiming(100, {
      duration: DISPLAY_DURATION_MS - 180,
      easing: Easing.bezier(0.22, 0.85, 0.36, 1),
    });

    const timer = setTimeout(() => {
      triggerDismiss(false);
    }, DISPLAY_DURATION_MS);

    return () => clearTimeout(timer);
  }, [
    visible,
    buddyFloat,
    buddyLeftScale,
    buddyRightScale,
    haloScale,
    innerRingRot,
    medallionScale,
    medallionY,
    outerRingRot,
    pillOpacity,
    progressPct,
    rootOpacity,
    rootScale,
    shimmerX,
    sparklePulse,
    titleOpacity,
    titleY,
    triggerDismiss,
  ]);

  const rootStyle = useAnimatedStyle(() => ({
    opacity: rootOpacity.value,
    transform: [{ scale: rootScale.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
  }));

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${outerRingRot.value}deg` }],
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${innerRingRot.value}deg` }],
  }));

  const medallionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: medallionY.value + buddyFloat.value * 0.45 },
      { scale: medallionScale.value },
    ],
  }));

  const buddyLeftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: buddyFloat.value },
      { rotate: '-8deg' },
      { scale: buddyLeftScale.value },
    ],
  }));

  const buddyRightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -buddyFloat.value * 0.9 },
      { rotate: '9deg' },
      { scale: buddyRightScale.value },
    ],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleY.value }],
  }));

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerX.value }, { rotate: '22deg' }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressPct.value}%`,
  }));

  const sparkleStyle = useAnimatedStyle(() => ({
    opacity: sparklePulse.value,
    transform: [{ scale: 0.8 + sparklePulse.value * 0.3 }],
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, { backgroundColor: colors.background }, rootStyle]}>
      <Pressable style={styles.pressWrap} onPress={() => triggerDismiss(true)}>
        {/* Option C / Option A Theme Backdrop */}
        {isDark ? (
          <Animated.View pointerEvents="none" style={[styles.haloBgWrap, haloStyle]}>
            <Image source={TWILIGHT_HALO} style={styles.haloImg} resizeMode="contain" />
          </Animated.View>
        ) : (
          <Image
            source={SILK_LIGHT_BG}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        )}

        {/* Centerpiece Stage */}
        <View style={styles.centerStage}>
          <View style={styles.orbitalStage}>
            {/* Outer Dashed Violet Ring */}
            <Animated.View pointerEvents="none" style={[styles.ringLayer, outerRingStyle]}>
              <Svg width={270} height={270} viewBox="0 0 270 270">
                <Circle
                  cx={135}
                  cy={135}
                  r={128}
                  stroke={isDark ? 'rgba(139, 92, 246, 0.36)' : 'rgba(124, 58, 237, 0.22)'}
                  strokeWidth={1.6}
                  strokeDasharray="10 10"
                  fill="none"
                />
              </Svg>
            </Animated.View>

            {/* Inner Dashed Mint Ring */}
            <Animated.View pointerEvents="none" style={[styles.ringLayer, innerRingStyle]}>
              <Svg width={226} height={226} viewBox="0 0 226 226">
                <Circle
                  cx={113}
                  cy={113}
                  r={107}
                  stroke={isDark ? 'rgba(45, 212, 191, 0.48)' : 'rgba(0, 200, 150, 0.34)'}
                  strokeWidth={2}
                  strokeDasharray="24 14 6 14"
                  strokeLinecap="round"
                  fill="none"
                />
              </Svg>
            </Animated.View>

            {/* Twinkling 4-point Sparkles */}
            <Animated.View pointerEvents="none" style={[styles.sparkleTopLeft, sparkleStyle]}>
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#FBBF24"
                />
              </Svg>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.sparkleBottomRight, sparkleStyle]}>
              <Svg width={16} height={16} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#2DD4BF"
                />
              </Svg>
            </Animated.View>

            {/* Flanking Kawaii Companions */}
            <Animated.View pointerEvents="none" style={[styles.buddyBottomLeft, buddyLeftStyle]}>
              <Image source={WALLET_PAL_CHEER} style={styles.buddySmallImg} resizeMode="contain" />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.buddyTopRight, buddyRightStyle]}>
              <Image source={LUCKY_CHARM_PAL} style={styles.buddySmallImg} resizeMode="contain" />
            </Animated.View>

            {/* Hero 3D Matey + Split Coin Medallion */}
            <Animated.View
              style={[
                styles.medallionFrame,
                {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(124, 58, 237, 0.16)',
                  backgroundColor: isDark ? 'rgba(28, 27, 48, 0.72)' : 'rgba(255, 255, 255, 0.85)',
                },
                medallionStyle,
              ]}
            >
              <Image source={SPLASH_MEDALLION} style={styles.medallionImg} resizeMode="contain" />
            </Animated.View>
          </View>

          {/* Wordmark */}
          <Animated.View style={[styles.wordmarkWrap, titleStyle]}>
            <Text style={styles.wordmarkText}>
              <Text style={{ color: isDark ? '#2DD4BF' : '#00A87E' }}>Split</Text>
              <Text style={{ color: isDark ? '#FFFFFF' : '#191F28' }}>Mate</Text>
            </Text>
          </Animated.View>

          {/* Shimmer Tagline Pill */}
          <Animated.View
            style={[
              styles.taglinePill,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.84)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(124, 58, 237, 0.14)',
              },
              pillStyle,
            ]}
          >
            <Animated.View pointerEvents="none" style={[styles.pillShimmer, shimmerStyle]} />
            <Text style={[styles.taglineText, { color: isDark ? '#E2E8F0' : '#334155' }]}>
              Chia bill nhóm  •  Quay chốt kèo  •  VietQR
            </Text>
          </Animated.View>
        </View>

        {/* Bottom Liquid Progress Bar */}
        <View style={styles.footerWrap}>
          <View
            style={[
              styles.progressTrack,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.09)',
              },
            ]}
          >
            <Animated.View
              style={[
                styles.progressFill,
                { backgroundColor: isDark ? '#2DD4BF' : '#00C896' },
                progressStyle,
              ]}
            />
          </View>
          <Text style={[styles.versionCaption, { color: colors.textLight }]}>
            Chạm để vào ngay
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 99,
  },
  pressWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 80,
    paddingBottom: 54,
    paddingHorizontal: 24,
  },
  haloBgWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloImg: {
    width: 440,
    height: 440,
    opacity: 0.92,
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  orbitalStage: {
    width: 274,
    height: 274,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionFrame: {
    width: 174,
    height: 174,
    borderRadius: 87,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  medallionImg: {
    width: 212,
    height: 212,
  },
  buddyBottomLeft: {
    position: 'absolute',
    left: 4,
    bottom: 24,
    zIndex: 12,
  },
  buddyTopRight: {
    position: 'absolute',
    right: 8,
    top: 22,
    zIndex: 12,
  },
  buddySmallImg: {
    width: 54,
    height: 54,
  },
  sparkleTopLeft: {
    position: 'absolute',
    left: 34,
    top: 38,
  },
  sparkleBottomRight: {
    position: 'absolute',
    right: 28,
    bottom: 44,
  },
  wordmarkWrap: {
    marginTop: 4,
  },
  wordmarkText: {
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  taglinePill: {
    borderRadius: 99,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  pillShimmer: {
    position: 'absolute',
    top: -16,
    bottom: -16,
    left: 0,
    width: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  taglineText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  footerWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    width: 164,
    height: 4.5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  versionCaption: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
