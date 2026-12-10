import React from 'react';
import { GestureResponderEvent, Pressable, PressableProps } from 'react-native';
import { playSfx, SfxName, wasSpecificSfxJustPlayed } from '@/services/sound';

export interface SoundPressableProps extends PressableProps {
  /**
   * Sound effect played when pressed.
   * Defaults to 'tap'. Pass 'pop' for chips/switches, 'success' for primary actions, or 'none' for silent backdrops.
   */
  sfx?: SfxName | 'none';
}

export function SoundPressable({ sfx = 'tap', onPress, disabled, ...rest }: SoundPressableProps) {
  const handlePress = (e: GestureResponderEvent) => {
    onPress?.(e);
    if (!disabled && sfx !== 'none') {
      if (sfx === 'tap' && wasSpecificSfxJustPlayed()) {
        return;
      }
      playSfx(sfx);
    }
  };

  return <Pressable disabled={disabled} onPress={handlePress} {...rest} />;
}
