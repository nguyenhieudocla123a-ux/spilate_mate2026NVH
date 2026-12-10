import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import React, { useEffect } from 'react';
import { Image, ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardShadow, Theme } from '@/constants/Theme';
import { playSfx } from '@/services/sound';

const TAB_ICONS = {
  groups: require('@/assets/images/icon-groups.png'),
  add: require('@/assets/images/icon-scan.png'),
  wheel: require('@/assets/images/icon-wheel.png'),
  bank: require('@/assets/images/icon-vietqr.png'),
};

function AnimatedTabIcon({
  focused,
  source,
  ionicon,
}: {
  focused: boolean;
  source?: ImageSourcePropType;
  ionicon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const scale = useSharedValue(focused ? 1 : 0.9);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.14 : 0.9, {
      damping: 12,
      stiffness: 240,
    });
  }, [focused, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 42,
          height: 30,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: focused ? Theme.champagne100 : 'transparent',
          opacity: focused ? 1 : 0.62,
        },
        animStyle,
      ]}
    >
      {source ? (
        <Image source={source} style={{ width: 24, height: 24, borderRadius: 6 }} resizeMode="contain" />
      ) : (
        <Ionicons
          name={ionicon || 'settings'}
          size={21}
          color={focused ? Theme.champagne600 : Theme.textLight}
        />
      )}
    </Animated.View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(insets.bottom, 12);

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          playSfx('pop');
          Haptics.selectionAsync().catch(() => {});
        },
      }}
      screenOptions={{
        animation: 'shift',
        tabBarActiveTintColor: Theme.champagne600,
        tabBarInactiveTintColor: Theme.textLight,
        tabBarStyle: {
          position: 'absolute',
          left: 0,
          right: 0,
          marginHorizontal: 14,
          bottom: bottomOffset,
          height: 66,
          paddingBottom: 6,
          paddingTop: 6,
          borderRadius: 32,
          overflow: 'hidden',
          backgroundColor: Theme.card,
          borderTopWidth: 2,
          borderWidth: 2,
          borderColor: Theme.border,
          ...cardShadow,
        },
        tabBarLabelStyle: { fontSize: 9.5, fontWeight: '800', marginTop: 2 },
        headerStyle: { backgroundColor: Theme.background },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '900', color: Theme.text, fontSize: 20 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Nhóm',
          headerShown: false,
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused} source={TAB_ICONS.groups} />,
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Thêm Bill',
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused} source={TAB_ICONS.add} />,
        }}
      />
      <Tabs.Screen
        name="wheel"
        options={{
          title: 'Wheel',
          headerShown: false,
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused} source={TAB_ICONS.wheel} />,
        }}
      />
      <Tabs.Screen
        name="bank"
        options={{
          title: 'Ngân hàng',
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused} source={TAB_ICONS.bank} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Cài đặt',
          tabBarIcon: ({ focused }) => <AnimatedTabIcon focused={focused} ionicon="settings" />,
        }}
      />
    </Tabs>
  );
}
