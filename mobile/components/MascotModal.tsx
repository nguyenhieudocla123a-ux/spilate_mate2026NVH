import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { MascotMood, SplitMateMascot } from '@/components/SplitMateMascot';
import { cardShadow, Theme } from '@/constants/Theme';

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
  const badgeBg =
    mood === 'error'
      ? '#FEE2E2'
      : mood === 'loading'
      ? Theme.champagne100
      : Theme.primaryLight;
  const badgeTextColor =
    mood === 'error'
      ? Theme.error
      : mood === 'loading'
      ? Theme.champagne600
      : Theme.primaryDark;
  const badgeLabel =
    mood === 'loading'
      ? 'ĐANG KIỂM TRA...'
      : mood === 'error'
      ? 'ÚI, CÓ TRỤC TRẶC!'
      : 'HOÀN TẤT RỒI!';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <Animated.View entering={ZoomIn.springify()} style={[styles.card, cardShadow]}>
          <SplitMateMascot mood={mood} size={96} />

          <View style={[styles.badge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, { color: badgeTextColor }]}>{badgeLabel}</Text>
          </View>

          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

          {mood !== 'loading' && onClose ? (
            <Pressable
              sfx="pop"
              style={({ pressed }) => [
                styles.closeBtn,
                mood === 'error' && styles.closeBtnError,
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
    backgroundColor: 'rgba(30, 27, 75, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: Theme.card,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: Theme.border,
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
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: Theme.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  closeBtn: {
    width: '100%',
    marginTop: 6,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
    alignItems: 'center',
  },
  closeBtnError: {
    backgroundColor: Theme.error,
    borderBottomColor: '#B91C1C',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.86 },
});
