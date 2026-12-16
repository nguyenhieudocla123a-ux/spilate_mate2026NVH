import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { MascotMood, SplitMateMascot } from '@/components/SplitMateMascot';
import { useAppTheme } from '@/context/ThemeContext';

interface MascotModalProps {
  visible: boolean;
  mood: MascotMood;
  title: string;
  subtitle?: string;
  closeLabel?: string;
  onClose?: () => void;
}

export function MascotModal({
  visible,
  mood,
  title,
  subtitle,
  closeLabel = 'Đã hiểu',
  onClose,
}: MascotModalProps) {
  const { colors, shadowStyle, isDark } = useAppTheme();

  const badgeBg =
    mood === 'error'
      ? isDark
        ? 'rgba(244, 63, 94, 0.2)'
        : '#FEE2E2'
      : mood === 'loading'
      ? colors.champagne100
      : colors.primaryLight;
  const badgeTextColor =
    mood === 'error'
      ? colors.error
      : mood === 'loading'
      ? colors.champagne600
      : colors.primaryDark;
  const badgeLabel =
    mood === 'loading'
      ? 'ĐANG KIỂM TRA...'
      : mood === 'error'
      ? 'ÚI, CÓ TRỤC TRẶC!'
      : 'HOÀN TẤT RỒI!';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={[styles.backdrop, { backgroundColor: colors.backdropScrim }]}>
        <Animated.View
          entering={ZoomIn.springify()}
          style={[
            styles.card,
            shadowStyle,
            { backgroundColor: colors.modalBg, borderColor: colors.border },
          ]}
        >
          <SplitMateMascot mood={mood} size={96} />

          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, { color: badgeTextColor }]}>{badgeLabel}</Text>
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text> : null}

          {mood !== 'loading' && onClose ? (
            <Pressable
              sfx="pop"
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: mood === 'error' ? colors.error : colors.primary },
                pressed && styles.pressed,
              ]}
              onPress={onClose}
            >
              <Text style={styles.closeBtnText}>{closeLabel}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 26,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 99,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
  closeBtn: {
    width: '100%',
    marginTop: 6,
    paddingVertical: 13,
    borderRadius: 15,
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.84 },
});
