import React from 'react';
import { GestureResponderEvent, Pressable, PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { playSfx, SfxName, wasSpecificSfxJustPlayed } from '@/services/sound';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface SoundPressableProps extends PressableProps {
  /**
   * Sound effect played when pressed.
   * Defaults to 'tap'. Pass 'pop' for chips/switches, 'success' for primary actions, or 'none' for silent backdrops.
   */
  sfx?: SfxName | 'none';
  /**
   * Disable spring scale micro-interaction (e.g., on full-screen modal backdrops).
   */
  noScale?: boolean;
}

export function SoundPressable({
  sfx = 'tap',
  noScale = false,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  style,
  ...rest
}: SoundPressableProps) {
  const scale = useSharedValue(1);

  const scaleAnim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled && !noScale && sfx !== 'none') {
      scale.value = withSpring(0.968, { damping: 16, stiffness: 360 });
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    if (!noScale) {
      scale.value = withSpring(1, { damping: 14, stiffness: 280 });
    }
    onPressOut?.(e);
  };

  const handlePress = (e: GestureResponderEvent) => {
    onPress?.(e);
    if (!disabled && sfx !== 'none') {
      if (sfx === 'tap' && wasSpecificSfxJustPlayed()) {
        return;
      }
      playSfx(sfx);
    }
  };

  if (typeof style === 'function') {
    return (
      <Pressable
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={style}
        {...rest}
      />
    );
  }

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[style, !noScale && sfx !== 'none' && scaleAnim]}
      {...rest}
    />
  );
}
