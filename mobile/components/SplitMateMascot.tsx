import React, { useEffect } from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

export type MascotMood = 'idle' | 'loading' | 'success' | 'error';

const SPRITE_SHEETS: Record<MascotMood, ImageSourcePropType> = {
  idle: require('@/assets/images/mascot-sprite-idle.png'),
  loading: require('@/assets/images/mascot-sprite-loading.png'),
  success: require('@/assets/images/mascot-sprite-success.png'),
  error: require('@/assets/images/mascot-sprite-error.png'),
};

const MOOD_CYCLE_MS: Record<MascotMood, number> = {
  idle: 1530,     // 9 frames @ ~170ms/frame: cute blink, wink & wave
  loading: 1440,  // 9 frames @ ~160ms/frame: detective squinting & scanning bill
  success: 1170,  // 9 frames @ ~130ms/frame: joyful jumping & cheering
  error: 1350,    // 9 frames @ ~150ms/frame: dramatic crying & shaking
};

interface SplitMateMascotProps {
  mood?: MascotMood;
  size?: number;
}

/**
 * SplitMate's 3D Animated Signature Mascot ("Bé Thám Tử Matey" - Concept 2):
 * Plays 9-frame seamless AI-generated 3D animation sprite sheets directly from
 * the Concept 2 character on the Reanimated UI thread (zero frame flicker, zero white box).
 */
export function SplitMateMascot({ mood = 'idle', size = 64 }: SplitMateMascotProps) {
  const frameProgress = useSharedValue(0);
  const haloRotate = useSharedValue(0);

  useEffect(() => {
    frameProgress.value = 0;
    frameProgress.value = withRepeat(
      withTiming(9, { duration: MOOD_CYCLE_MS[mood], easing: Easing.linear }),
      -1,
      false
    );

    if (mood === 'loading') {
      haloRotate.value = 0;
      haloRotate.value = withRepeat(
        withTiming(360, { duration: 1500, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      haloRotate.value = 0;
    }
  }, [mood, frameProgress, haloRotate]);

  const spriteSize = mood === 'loading' ? Math.round(size * 0.88) : size;
  const spriteSizeSv = useSharedValue(spriteSize);

  useEffect(() => {
    spriteSizeSv.value = spriteSize;
  }, [spriteSize, spriteSizeSv]);

  const sheetAnimStyle = useAnimatedStyle(() => {
    const idx = Math.min(8, Math.max(0, Math.floor(frameProgress.value)));
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const s = spriteSizeSv.value;
    return {
      transform: [
        { translateX: -col * s },
        { translateY: -row * s },
      ],
    };
  });

  const haloAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${haloRotate.value}deg` }],
  }));

  return (
    <View pointerEvents="none" style={[styles.wrap, { width: size, height: size }]}>
      {mood === 'loading' ? (
        <Animated.View style={[StyleSheet.absoluteFill, haloAnimStyle]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Circle
              cx={50}
              cy={50}
              r={47}
              stroke="#A78BFA"
              strokeWidth={3.5}
              strokeDasharray="22 16"
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>
      ) : null}

      <View
        style={{
          width: spriteSize,
          height: spriteSize,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <Animated.Image
          source={SPRITE_SHEETS[mood]}
          style={[
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: spriteSize * 3,
              height: spriteSize * 3,
            },
            sheetAnimStyle,
          ]}
          resizeMode="stretch"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
