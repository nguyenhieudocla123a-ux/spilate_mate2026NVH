import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LucianButton } from '@/components/LucianComponents';
import { useAppTheme } from '@/context/ThemeContext';
import { playSfx } from '@/services/sound';

export type AppDialogButton = {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type DialogPayload = {
  title: string;
  message?: string;
  buttons: AppDialogButton[];
};

type Listener = (payload: DialogPayload | null) => void;

const listeners = new Set<Listener>();

function emit(payload: DialogPayload | null) {
  listeners.forEach((fn) => fn(payload));
}

/**
 * Drop-in custom dialog replacement for React Native `Alert.alert(...)`.
 * Syncs with SplitMate Light / Twilight Dark theme on Android, iOS, and Web.
 */
export function appAlert(
  title: string,
  message?: string,
  buttons?: AppDialogButton[]
): void {
  const normalizedButtons: AppDialogButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: 'Đóng', style: 'default' }];
  playSfx('pop');
  emit({ title, message, buttons: normalizedButtons });
}

function resolveVisual(payload: DialogPayload) {
  const hasDestructive = payload.buttons.some((b) => b.style === 'destructive');
  const lowerTitle = payload.title.toLowerCase();

  if (lowerTitle.includes('đăng xuất')) {
    return {
      icon: 'log-out-outline' as const,
      color: '#F43F5E',
      bg: 'rgba(244, 63, 94, 0.16)',
    };
  }
  if (hasDestructive || lowerTitle.includes('xoá') || lowerTitle.includes('xóa')) {
    return {
      icon: 'trash-outline' as const,
      color: '#F43F5E',
      bg: 'rgba(244, 63, 94, 0.16)',
    };
  }
  if (lowerTitle.includes('chưa cấp quyền') || lowerTitle.includes('thiếu')) {
    return {
      icon: 'alert-circle-outline' as const,
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.16)',
    };
  }
  if (lowerTitle.includes('không thể') || lowerTitle.includes('lỗi')) {
    return {
      icon: 'warning-outline' as const,
      color: '#F43F5E',
      bg: 'rgba(244, 63, 94, 0.16)',
    };
  }
  return {
    icon: 'information-circle-outline' as const,
    color: '#2DD4BF',
    bg: 'rgba(45, 212, 191, 0.16)',
  };
}

export function AppDialogHost() {
  const { colors, shadowStyle } = useAppTheme();
  const [payload, setPayload] = useState<DialogPayload | null>(null);

  useEffect(() => {
    const handler: Listener = (next) => setPayload(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  if (!payload) return null;

  const visual = resolveVisual(payload);
  const cancelBtn = payload.buttons.find((b) => b.style === 'cancel');

  const closeAndRun = (btn?: AppDialogButton) => {
    setPayload(null);
    if (btn?.onPress) {
      btn.onPress();
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() => closeAndRun(cancelBtn)}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.backdropScrim }]}
        onPress={() => {
          if (cancelBtn || payload.buttons.length === 1) {
            closeAndRun(cancelBtn || payload.buttons[0]);
          }
        }}
      >
        <Animated.View
          entering={ZoomIn.duration(180).springify()}
          style={[
            styles.card,
            shadowStyle,
            { backgroundColor: colors.modalBg, borderColor: colors.border },
          ]}
        >
          <Pressable style={styles.inner} onPress={() => {}}>
            <View style={[styles.iconCircle, { backgroundColor: visual.bg }]}>
              <Ionicons name={visual.icon} size={26} color={visual.color} />
            </View>

            <Text style={[styles.title, { color: colors.text }]}>{payload.title}</Text>

            {payload.message ? (
              <Text style={[styles.message, { color: colors.textMuted }]}>
                {payload.message}
              </Text>
            ) : null}

            <View
              style={[
                styles.actions,
                payload.buttons.length === 2 ? styles.actionsRow : styles.actionsCol,
              ]}
            >
              {payload.buttons.map((btn, idx) => {
                const variant =
                  btn.style === 'destructive'
                    ? 'danger'
                    : btn.style === 'cancel'
                      ? 'glass'
                      : 'primary';
                return (
                  <LucianButton
                    key={`${btn.text || 'btn'}-${idx}`}
                    compact
                    shimmer={false}
                    variant={variant}
                    label={btn.text || 'Đóng'}
                    style={payload.buttons.length === 2 ? styles.flexBtn : undefined}
                    onPress={() => closeAndRun(btn)}
                  />
                );
              })}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  inner: {
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    fontSize: 13.5,
    fontWeight: '500',
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 4,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  actionsRow: {
    flexDirection: 'row',
  },
  actionsCol: {
    flexDirection: 'column',
  },
  flexBtn: {
    flex: 1,
  },
});
