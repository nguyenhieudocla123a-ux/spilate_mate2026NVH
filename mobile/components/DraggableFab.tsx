import React, { useRef, useState } from 'react';
import { Dimensions, PanResponder, StyleSheet, Text, View } from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { SplitMateMascot } from '@/components/SplitMateMascot';
import { cardShadow, Theme } from '@/constants/Theme';

interface FabAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
}

export function DraggableFab({ actions }: { actions: FabAction[] }) {
  const { width, height } = Dimensions.get('window');
  const FAB_SIZE = 64;
  const MARGIN = 18;
  const initialX = width - FAB_SIZE - MARGIN;
  const initialY = height - 210;

  const [open, setOpen] = useState(false);
  const [onRightSide, setOnRightSide] = useState(true);

  const posX = useSharedValue(initialX);
  const posY = useSharedValue(initialY);
  const fabScale = useSharedValue(1);
  const rotDeg = useSharedValue(0);
  const startRef = useRef({ x: initialX, y: initialY, moved: false });

  const toggleMenu = (nextOpen?: boolean) => {
    setOpen((prev) => {
      const target = nextOpen !== undefined ? nextOpen : !prev;
      rotDeg.value = withSpring(target ? 45 : 0, { damping: 12, stiffness: 240 });
      fabScale.value = withSpring(target ? 1.08 : 1, { damping: 12, stiffness: 260 });
      return target;
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        startRef.current = { x: posX.value, y: posY.value, moved: false };
        fabScale.value = withSpring(0.92, { damping: 14, stiffness: 300 });
      },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5) {
          startRef.current.moved = true;
          if (open) toggleMenu(false);
        }
        const nextX = Math.max(MARGIN, Math.min(width - FAB_SIZE - MARGIN, startRef.current.x + g.dx));
        const nextY = Math.max(80, Math.min(height - 150, startRef.current.y + g.dy));
        posX.value = nextX;
        posY.value = nextY;
      },
      onPanResponderRelease: () => {
        if (!startRef.current.moved) {
          playSfx('pop');
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          toggleMenu();
          return;
        }
        fabScale.value = withSpring(1, { damping: 14, stiffness: 220 });
        const snapRight = posX.value + FAB_SIZE / 2 > width / 2;
        setOnRightSide(snapRight);
        posX.value = withSpring(snapRight ? width - FAB_SIZE - MARGIN : MARGIN, {
          damping: 15,
          stiffness: 180,
        });
      },
    })
  ).current;

  const containerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: posX.value }, { translateY: posY.value }],
  }));

  const fabAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.value }],
  }));

  const iconRotStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotDeg.value}deg` }],
  }));

  return (
    <>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(140)}
          style={styles.backdrop}
        >
          <Pressable sfx="none" style={StyleSheet.absoluteFill} onPress={() => toggleMenu(false)} />
        </Animated.View>
      ) : null}

      <Animated.View style={[styles.anchor, containerAnimStyle]}>
        {open ? (
          <View
            style={[
              styles.menuWrap,
              onRightSide ? { right: 0, alignItems: 'flex-end' } : { left: 0, alignItems: 'flex-start' },
            ]}
          >
            {actions.map((act, idx) => (
              <Animated.View
                key={act.label}
                entering={FadeInDown.delay(idx * 45).duration(220).springify()}
                exiting={FadeOutDown.duration(120)}
              >
                <Pressable
                  style={({ pressed }) => [styles.actionRow, cardShadow, pressed && styles.pressed]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    toggleMenu(false);
                    act.onPress();
                  }}
                >
                  <View style={[styles.actionDot, { backgroundColor: act.color }]}>
                    <Ionicons name={act.icon} size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.actionLabel}>{act.label}</Text>
                </Pressable>
              </Animated.View>
            ))}
          </View>
        ) : null}

        <Animated.View style={[styles.fab, cardShadow, fabAnimStyle]} {...panResponder.panHandlers}>
          <SplitMateMascot mood={open ? 'success' : 'idle'} size={52} />
          <Animated.View style={[styles.cornerBadge, open && styles.cornerBadgeOpen, iconRotStyle]}>
            <Ionicons name="add" size={14} color="#FFFFFF" />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(30, 27, 75, 0.25)',
    zIndex: 45,
  },
  anchor: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 64,
    height: 64,
    zIndex: 50,
  },
  fab: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Theme.card,
    borderWidth: 2.5,
    borderColor: Theme.primary,
    borderBottomWidth: 4,
    borderBottomColor: Theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Theme.primary,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBadgeOpen: {
    backgroundColor: Theme.champagne600,
  },
  menuWrap: {
    position: 'absolute',
    bottom: 74,
    gap: 10,
    minWidth: 170,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Theme.card,
    borderWidth: 2,
    borderColor: Theme.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 99,
  },
  actionDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: Theme.text,
  },
  pressed: { opacity: 0.85 },
});
