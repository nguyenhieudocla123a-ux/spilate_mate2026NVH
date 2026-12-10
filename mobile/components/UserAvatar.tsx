import React from 'react';
import { Image, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Theme } from '@/constants/Theme';

interface UserAvatarProps {
  name?: string;
  avatarUrl?: string;
  size?: number;
  radius?: number;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}

export function UserAvatar({
  name = 'A',
  avatarUrl,
  size = 44,
  radius = 15,
  fontSize = 18,
  style,
}: UserAvatarProps) {
  const initial = (name.trim()[0] || 'A').toUpperCase();

  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
        style,
      ]}
    >
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
        />
      ) : (
        <Text style={[styles.letter, { fontSize }]}>{initial}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexShrink: 0,
    backgroundColor: Theme.cardDark,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  letter: {
    color: Theme.champagne300,
    fontWeight: '900',
  },
});
