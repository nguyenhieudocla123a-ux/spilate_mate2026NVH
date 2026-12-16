import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { useNotifications } from '@/context/NotificationContext';
import { useAppTheme } from '@/context/ThemeContext';

export function NotificationBellButton({ size = 38 }: { size?: number }) {
  const { unreadCount, openInbox } = useNotifications();
  const { colors, shadowStyle, isDark } = useAppTheme();
  const prevCountRef = useRef(unreadCount);
  const rotSV = useSharedValue(0);
  const badgeScaleSV = useSharedValue(1);

  useEffect(() => {
    if (unreadCount > prevCountRef.current) {
      rotSV.value = withSequence(
        withTiming(-22, { duration: 65 }),
        withTiming(22, { duration: 65 }),
        withTiming(-16, { duration: 65 }),
        withTiming(14, { duration: 65 }),
        withSpring(0, { damping: 10, stiffness: 260 })
      );
      badgeScaleSV.value = withSequence(
        withTiming(1.38, { duration: 110 }),
        withSpring(1, { damping: 10, stiffness: 260 })
      );
    }
    prevCountRef.current = unreadCount;
  }, [unreadCount, rotSV, badgeScaleSV]);

  const bellStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotSV.value}deg` }],
  }));

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScaleSV.value }],
  }));

  return (
    <Pressable
      hitSlop={8}
      style={({ pressed }) => [
        styles.bellBtn,
        shadowStyle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: unreadCount > 0 ? colors.champagne100 : colors.card,
          borderColor: unreadCount > 0 ? (isDark ? 'rgba(139,92,246,0.45)' : '#C4B5FD') : colors.border,
        },
        pressed && styles.pressed,
      ]}
      onPress={openInbox}
    >
      <Animated.View style={bellStyle}>
        <Ionicons
          name={unreadCount > 0 ? 'notifications' : 'notifications-outline'}
          size={Math.round(size * 0.48)}
          color={unreadCount > 0 ? colors.champagne600 : colors.text}
        />
      </Animated.View>
      {unreadCount > 0 ? (
        <Animated.View style={[styles.badge, badgeStyle]}>
          <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bellBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3.5,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.78 },
});
