import React from 'react';
import { StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { useAppTheme } from '@/context/ThemeContext';

export function ThemeToggleButton({ size = 38 }: { size?: number }) {
  const { isDark, colors, shadowStyle, toggleMode } = useAppTheme();

  return (
    <Pressable
      hitSlop={8}
      accessibilityLabel={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
      style={({ pressed }) => [
        styles.btn,
        shadowStyle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        pressed && styles.pressed,
      ]}
      onPress={toggleMode}
    >
      <Ionicons
        name={isDark ? 'sunny' : 'moon'}
        size={Math.round(size * 0.46)}
        color={isDark ? '#FBBF24' : colors.champagne600}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.78 },
});
