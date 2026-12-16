import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/context/ThemeContext';
import { playSfx } from '@/services/sound';

const TAB_ICONS: Record<string, ImageSourcePropType | undefined> = {
  index: require('@/assets/images/icon-groups.png'),
  add: require('@/assets/images/icon-scan.png'),
  wheel: require('@/assets/images/icon-wheel.png'),
  bank: require('@/assets/images/icon-vietqr.png'),
};

const TAB_LABELS: Record<string, string> = {
  index: 'Nhóm',
  add: 'Thêm Bill',
  wheel: 'Wheel',
  bank: 'Ngân hàng',
  settings: 'Cài đặt',
};

function LucianTabItem({
  routeName,
  label,
  focused,
  onPress,
}: {
  routeName: string;
  label: string;
  focused: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const scale = useSharedValue(focused ? 1.08 : 0.94);
  const liftY = useSharedValue(focused ? -1.5 : 0);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.1 : 0.94, { damping: 14, stiffness: 250 });
    liftY.value = withSpring(focused ? -1.5 : 0, { damping: 14, stiffness: 250 });
  }, [focused, liftY, scale]);

  const iconAnim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: liftY.value }],
  }));

  const imgSource = TAB_ICONS[routeName];

  return (
    <Pressable style={styles.tabBtn} onPress={onPress}>
      <Animated.View style={[styles.iconBox, { opacity: focused ? 1 : 0.62 }, iconAnim]}>
        {imgSource ? (
          <Image source={imgSource} style={styles.tabImage} resizeMode="contain" />
        ) : (
          <Ionicons
            name={focused ? 'settings' : 'settings-outline'}
            size={21}
            color={focused ? colors.primaryDark : colors.textLight}
          />
        )}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          {
            color: focused ? colors.primaryDark : colors.textLight,
            fontWeight: focused ? '800' : '600',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

interface LucianTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string; params?: object }[];
  };
  descriptors: Record<string, { options?: { title?: string }; navigation?: LucianTabBarProps['navigation'] }>;
  navigation?: {
    emit?: (ev: { type: 'tabPress'; target: string; canPreventDefault: boolean }) => { defaultPrevented: boolean };
    navigate?: (name: string, params?: object) => void;
  };
}

/**
 * Lucian UX/UI Prompt — Floating Liquid Glass Dock Navbar (#218)
 * Features a sliding glowing capsule indicator + top luminous rim accent that glides across tabs.
 */
function LucianFloatingTabBar({ state, descriptors, navigation }: LucianTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, shadowStyle } = useAppTheme();
  const [barWidth, setBarWidth] = useState(0);
  const bottomOffset = Math.max(insets.bottom, 12);
  const padX = 6;
  const count = Math.max(1, state.routes.length);
  const slotWidth = barWidth > 0 ? (barWidth - padX * 2) / count : 0;

  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth > 0) {
      indicatorX.value = withSpring(state.index * slotWidth, {
        damping: 17,
        stiffness: 240,
        mass: 0.75,
      });
    }
  }, [indicatorX, slotWidth, state.index]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  const onBarLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - barWidth) > 0.5) {
      setBarWidth(w);
      indicatorX.value = state.index * ((w - padX * 2) / count);
    }
  };

  return (
    <View
      onLayout={onBarLayout}
      style={[
        styles.floatingDock,
        shadowStyle,
        {
          bottom: bottomOffset,
          backgroundColor: colors.tabBarBg,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(124, 58, 237, 0.12)',
        },
      ]}
    >
      {/* Top specular glass rim line */}
      <View
        pointerEvents="none"
        style={[
          styles.dockTopHighlight,
          { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.9)' },
        ]}
      />

      {/* Sliding Liquid Capsule + Glowing Top Bar */}
      {slotWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingSlot,
            {
              left: padX,
              width: slotWidth,
            },
            indicatorStyle,
          ]}
        >
          <View
            style={[
              styles.topLaserBar,
              { backgroundColor: colors.primary },
            ]}
          />
          <View
            style={[
              styles.activeCapsule,
              {
                backgroundColor: isDark
                  ? 'rgba(45, 212, 191, 0.14)'
                  : 'rgba(0, 200, 150, 0.13)',
                borderColor: isDark
                  ? 'rgba(45, 212, 191, 0.28)'
                  : 'rgba(0, 168, 126, 0.22)',
              },
            ]}
          />
        </Animated.View>
      ) : null}

      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const descriptor = descriptors?.[route.key];
        const label =
          typeof descriptor?.options?.title === 'string'
            ? descriptor.options.title
            : TAB_LABELS[route.name] || route.name;

        const onPress = () => {
          playSfx('pop');
          Haptics.selectionAsync().catch(() => {});
          const nav = navigation || descriptor?.navigation;
          const event = nav?.emit?.({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event?.defaultPrevented) {
            if (nav?.navigate) {
              nav.navigate(route.name, route.params);
            } else {
              const targetPath = route.name === 'index' ? '/(tabs)' : `/(tabs)/${route.name}`;
              router.navigate(targetPath as never);
            }
          }
        };

        return (
          <LucianTabItem
            key={route.key}
            routeName={route.name}
            label={label}
            focused={focused}
            onPress={onPress}
          />
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <LucianFloatingTabBar {...(props as unknown as LucianTabBarProps)} />}
      screenOptions={{
        animation: 'shift',
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Nhóm' }} />
      <Tabs.Screen name="add" options={{ title: 'Thêm Bill' }} />
      <Tabs.Screen name="wheel" options={{ title: 'Wheel' }} />
      <Tabs.Screen name="bank" options={{ title: 'Ngân hàng' }} />
      <Tabs.Screen name="settings" options={{ title: 'Cài đặt' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  floatingDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 66,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  dockTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 1,
  },
  slidingSlot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLaserBar: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 2.5,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  activeCapsule: {
    width: '88%',
    height: 52,
    borderRadius: 19,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 2,
  },
  iconBox: {
    width: 38,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabImage: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
});
