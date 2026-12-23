import React, { useEffect, useRef, useState } from 'react';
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
import Svg, { Path } from 'react-native-svg';
import { LucianButton } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';

const MATEY_PEEK_3D = require('@/assets/images/matey-peek-3d.png');

const MIN_DISPLAY_DURATION_MS = 2200;

export function AnimatedSplashOverlay({
  visible,
  onDone,
}: {
  visible: boolean;
  onDone: () => void;
}) {
  const { isDark, colors } = useAppTheme();
  const { bootStatus, bootMessage, retryBootstrap, skipBootstrapToLogin } = useAuth();
  const closingRef = useRef(false);
  const [minTimeDone, setMinTimeDone] = useState(false);

  const rootOpacity = useSharedValue(1);
  const rootScale = useSharedValue(1);

  // Matey organic squash/stretch + head tilt + breathing
  const catScaleX = useSharedValue(0.76);
  const catScaleY = useSharedValue(0.54);
  const catY = useSharedValue(28);
  const catTilt = useSharedValue(0);
  const catBreath = useSharedValue(0);

  const titleOpacity = useSharedValue(0);
  const titleY = useSharedValue(18);

  const pillOpacity = useSharedValue(0);
  const shimmerX = useSharedValue(-160);

  const progressPct = useSharedValue(0);
  const sparkleA = useSharedValue(0.35);
  const sparkleB = useSharedValue(0.85);

  const triggerDismiss = React.useCallback(
    (fast = false) => {
      if (closingRef.current) return;
      closingRef.current = true;
      const exitMs = fast ? 200 : 380;
      rootScale.value = withTiming(1.04, {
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
    setMinTimeDone(false);

    rootOpacity.value = 1;
    rootScale.value = 1;

    catScaleX.value = 0.76;
    catScaleY.value = 0.54;
    catY.value = 28;
    catTilt.value = 0;
    catBreath.value = 0;

    titleOpacity.value = 0;
    titleY.value = 18;
    pillOpacity.value = 0;
    shimmerX.value = -160;
    progressPct.value = 0;

    // 1. Matey Pixar-style squash & stretch pop-in + playful head-tilt loop
    catY.value = withDelay(
      120,
      withSpring(0, { damping: 11, stiffness: 210, mass: 0.85 })
    );
    catScaleX.value = withDelay(
      120,
      withSequence(
        withTiming(1.1, { duration: 150, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 9, stiffness: 220 })
      )
    );
    catScaleY.value = withDelay(
      120,
      withSequence(
        withTiming(0.88, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(1.08, { duration: 150, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 9, stiffness: 220 })
      )
    );

    catTilt.value = withDelay(
      420,
      withRepeat(
        withSequence(
          withTiming(-3.6, { duration: 920, easing: Easing.inOut(Easing.ease) }),
          withTiming(3.6, { duration: 920, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );
    catBreath.value = withDelay(
      400,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1050, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1050, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );

    // 2. Out-of-phase twinkling sparkles
    sparkleA.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 640, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.32, { duration: 640, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    sparkleB.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: 760, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 760, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );

    // 3. Typography & shimmer pill entrance
    titleOpacity.value = withDelay(100, withTiming(1, { duration: 420 }));
    titleY.value = withDelay(100, withSpring(0, { damping: 14, stiffness: 220 }));
    pillOpacity.value = withDelay(260, withTiming(1, { duration: 420 }));
    shimmerX.value = withDelay(
      480,
      withRepeat(
        withSequence(
          withTiming(320, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withDelay(1100, withTiming(-160, { duration: 0 }))
        ),
        -1,
        false
      )
    );

    // 4. Progress bar to 82% while checking, finishes to 100% when ready
    progressPct.value = withTiming(86, {
      duration: MIN_DISPLAY_DURATION_MS - 250,
      easing: Easing.bezier(0.22, 0.85, 0.36, 1),
    });

    const timer = setTimeout(() => {
      setMinTimeDone(true);
    }, MIN_DISPLAY_DURATION_MS);

    return () => clearTimeout(timer);
  }, [
    visible,
    catBreath,
    catScaleX,
    catScaleY,
    catTilt,
    catY,
    pillOpacity,
    progressPct,
    rootOpacity,
    rootScale,
    shimmerX,
    sparkleA,
    sparkleB,
    titleOpacity,
    titleY,
  ]);

  useEffect(() => {
    if (!visible) return;
    if (minTimeDone && bootStatus === 'ready') {
      progressPct.value = withTiming(100, { duration: 220 });
      const t = setTimeout(() => triggerDismiss(false), 180);
      return () => clearTimeout(t);
    }
  }, [visible, minTimeDone, bootStatus, progressPct, triggerDismiss]);

  const rootStyle = useAnimatedStyle(() => ({
    opacity: rootOpacity.value,
    transform: [{ scale: rootScale.value }],
  }));

  const catStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: catY.value - catBreath.value * 4 },
      { rotate: `${catTilt.value}deg` },
      { scaleX: catScaleX.value * (1 - catBreath.value * 0.02) },
      { scaleY: catScaleY.value * (1 + catBreath.value * 0.035) },
    ],
  }));

  const pawShadowStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + catBreath.value * 0.14,
    transform: [{ scaleX: 0.94 + catBreath.value * 0.08 }],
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

  const sparkleAStyle = useAnimatedStyle(() => ({
    opacity: sparkleA.value,
    transform: [{ scale: 0.78 + sparkleA.value * 0.32 }],
  }));

  const sparkleBStyle = useAnimatedStyle(() => ({
    opacity: sparkleB.value,
    transform: [{ scale: 0.78 + sparkleB.value * 0.32 }],
  }));

  if (!visible) return null;

  const isError = bootStatus === 'error';

  return (
    <Animated.View style={[styles.overlay, { backgroundColor: colors.background }, rootStyle]}>
      <MintVioletBackdrop subtle />
      <Pressable
        style={styles.pressWrap}
        onPress={() => {
          if (bootStatus === 'ready') triggerDismiss(true);
        }}
      >
        <View style={styles.centerStage}>
          <View style={styles.brandHeroBox}>
            {/* Out-of-phase twinkling stars */}
            <Animated.View pointerEvents="none" style={[styles.sparkleMintTopLeft, sparkleAStyle]}>
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#2DD4BF"
                />
              </Svg>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.sparkleVioletTopRight, sparkleBStyle]}>
              <Svg width={17} height={17} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#8B5CF6"
                />
              </Svg>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.sparkleVioletBottomLeft, sparkleBStyle]}>
              <Svg width={14} height={14} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#A78BFA"
                />
              </Svg>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.sparkleMintBottomRight, sparkleAStyle]}>
              <Svg width={15} height={15} viewBox="0 0 24 24">
                <Path
                  d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                  fill="#2DD4BF"
                />
              </Svg>
            </Animated.View>

            {/* Alive 3D Peeking Matey (squash/stretch + tilt + breath) */}
            <Animated.View style={[styles.peekWrap, catStyle]}>
              <Image
                source={MATEY_PEEK_3D}
                style={styles.peekCatImg}
                resizeMode="contain"
              />
            </Animated.View>

            {/* Soft grounding shadow under paws */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pawShadow,
                { backgroundColor: isDark ? '#000000' : '#4C1D95' },
                pawShadowStyle,
              ]}
            />

            {/* Bold 3D-feel SplitMate Wordmark */}
            <Animated.View style={[styles.wordmarkWrap, titleStyle]}>
              <Text
                style={[
                  styles.wordmarkText,
                  {
                    fontSize: 48,
                    fontWeight: '900',
                    letterSpacing: -1.5,
                    textShadowColor: isDark ? 'rgba(45, 212, 191, 0.25)' : 'rgba(15, 23, 42, 0.12)',
                    textShadowOffset: { width: 0, height: 4 },
                    textShadowRadius: 12,
                  },
                ]}
              >
                <Text style={{ color: isDark ? '#2DD4BF' : '#00A87E' }}>Split</Text>
                <Text style={{ color: isDark ? '#FFFFFF' : '#191F28' }}>Mate</Text>
              </Text>
            </Animated.View>
          </View>
        </View>

        {/* Bottom Bootstrap Status / Error Actions */}
        <View style={styles.footerWrap}>
          {isError ? (
            <View style={styles.errorBox}>
              <Text style={[styles.errorText, { color: colors.error }]}>
                {bootMessage || 'Không kết nối được máy chủ.'}
              </Text>
              <View style={styles.errorBtnRow}>
                <LucianButton
                  compact
                  shimmer={false}
                  variant="glass"
                  label="Đăng nhập lại"
                  style={styles.flexBtn}
                  onPress={skipBootstrapToLogin}
                />
                <LucianButton
                  compact
                  shimmer={false}
                  variant="primary"
                  icon="refresh"
                  label="Thử lại"
                  style={styles.flexBtn}
                  onPress={retryBootstrap}
                />
              </View>
            </View>
          ) : (
            <>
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
                {bootStatus === 'checking'
                  ? bootMessage || 'Đang kiểm tra kết nối...'
                  : 'Chạm để vào ngay'}
              </Text>
            </>
          )}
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
  centerStage: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  brandHeroBox: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 28,
    paddingTop: 12,
    paddingBottom: 14,
  },
  peekWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -26,
    zIndex: 5,
  },
  peekCatImg: {
    width: 148,
    height: 142,
  },
  pawShadow: {
    width: 96,
    height: 8,
    borderRadius: 99,
    marginBottom: -6,
    zIndex: 4,
  },
  sparkleMintTopLeft: {
    position: 'absolute',
    top: 26,
    left: 16,
  },
  sparkleVioletTopRight: {
    position: 'absolute',
    top: 18,
    right: 22,
  },
  sparkleVioletBottomLeft: {
    position: 'absolute',
    bottom: 2,
    left: 34,
  },
  sparkleMintBottomRight: {
    position: 'absolute',
    bottom: 4,
    right: 28,
  },
  wordmarkWrap: {
    marginTop: 6,
  },
  wordmarkText: {
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -1,
  },
  taglinePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  pillShimmer: {
    position: 'absolute',
    top: -14,
    bottom: -14,
    width: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  taglineText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  footerWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    width: 180,
    height: 4,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  versionCaption: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  errorBox: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorBtnRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  flexBtn: {
    flex: 1,
  },
});
