import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { DEMO_GROUP_EVENTS, GroupEventItem, SPLIT_TYPE_LABELS } from '@/constants/DemoEvents';
import { cardShadow, formatVnd, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

interface LightboxPhoto {
  uri: string;
  label: string;
}

export default function EventDetailScreen() {
  const { eventId, groupId } = useLocalSearchParams<{ eventId: string; groupId?: string }>();
  const { token } = useAuth();

  const initialEvent =
    DEMO_GROUP_EVENTS.find((e) => e.id === eventId) || DEMO_GROUP_EVENTS[0];

  const [event, setEvent] = useState<GroupEventItem>(initialEvent);
  const [viewerPhoto, setViewerPhoto] = useState<LightboxPhoto | null>(null);
  const [showAddPhotoSheet, setShowAddPhotoSheet] = useState(false);

  useEffect(() => {
    const found = DEMO_GROUP_EVENTS.find((e) => e.id === eventId);
    if (found) setEvent(found);

    if (!token || token === 'demo-token' || !groupId || !eventId) return;
    api
      .getExpenseDetail(token, groupId, eventId)
      .then((res) => {
        setEvent({
          id: res.id,
          groupId,
          title: res.title,
          totalAmount: res.totalAmount,
          splitType: res.splitType,
          paidByName: res.paidByName,
          dateLabel: new Date(res.createdAt).toLocaleString('vi-VN'),
          location: res.location || 'Chưa gắn địa điểm',
          note: res.note || '',
          receiptUrl: res.receiptUrl,
          photoUrls: res.photoUrls || [],
          splits: res.splits.map((s) => ({
            memberName: s.memberName,
            amount: s.amount,
            isPayer: s.memberId === res.paidByMemberId,
          })),
        });
      })
      .catch(() => {});
  }, [eventId, groupId, token]);

  const pickPhoto = async (useCamera: boolean, asReceipt: boolean) => {
    setShowAddPhotoSheet(false);
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== 'granted') {
      Alert.alert('Chưa cấp quyền', 'Vui lòng cấp quyền Camera / Thư viện ảnh để thêm ảnh cho cuộc vui.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

    if (result.canceled || !result.assets?.[0]?.uri) return;
    playSfx('success');
    const newUri = result.assets[0].uri;

    setEvent((prev) => {
      const nextReceipt = asReceipt ? newUri : prev.receiptUrl;
      const nextPhotos = asReceipt ? prev.photoUrls : [newUri, ...prev.photoUrls];

      if (token && token !== 'demo-token' && groupId && eventId) {
        api
          .updateExpensePhotos(token, groupId, eventId, {
            receiptUrl: nextReceipt,
            photoUrls: nextPhotos,
          })
          .catch(() => {});
      }

      return {
        ...prev,
        receiptUrl: nextReceipt,
        photoUrls: nextPhotos,
      };
    });
  };

  const galleryItems: LightboxPhoto[] = [
    ...(event.receiptUrl ? [{ uri: event.receiptUrl, label: 'Hóa đơn gốc' }] : []),
    ...event.photoUrls.map((u, idx) => ({ uri: u, label: `Kỷ niệm #${idx + 1}` })),
  ];

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <Stack.Screen
        options={{
          title: 'Chi tiết cuộc vui',
          headerStyle: { backgroundColor: Theme.background },
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '900', color: Theme.text },
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* ZONE 1: Event Hero Card */}
        <Animated.View entering={FadeInDown.duration(280).springify()} style={[styles.heroCard, cardShadow]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="evGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#7C3AED" />
                <Stop offset="60%" stopColor="#5B21B6" />
                <Stop offset="100%" stopColor="#00A87E" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" rx={26} fill="url(#evGrad)" />
            <Circle cx="88%" cy="18%" r="55" fill="#FFFFFF" fillOpacity="0.1" />
          </Svg>

          <View style={styles.heroInner}>
            <View style={styles.heroTopRow}>
              <View style={styles.typePill}>
                <Ionicons
                  name={event.splitType === 'WHEEL' ? 'aperture' : 'sparkles'}
                  size={13}
                  color={Theme.text}
                />
                <Text style={styles.typePillText}>{SPLIT_TYPE_LABELS[event.splitType]}</Text>
              </View>
              <Text style={styles.dateText}>{event.dateLabel}</Text>
            </View>

            <Text style={styles.eventTitle}>{event.title}</Text>
            <Text style={[styles.eventAmount, styles.tabular]}>{formatVnd(event.totalAmount)}</Text>

            <View style={styles.metaBox}>
              <View style={styles.metaRow}>
                <Ionicons name="person-circle-outline" size={16} color="#FDE047" />
                <Text style={styles.metaText}>
                  Người ứng tiền trước: <Text style={styles.metaBold}>{event.paidByName}</Text>
                </Text>
              </View>
              {event.location ? (
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={16} color="#6EE7B7" />
                  <Text style={styles.metaText}>{event.location}</Text>
                </View>
              ) : null}
            </View>

            {event.note ? (
              <View style={styles.noteBubble}>
                <Text style={styles.noteText}>“{event.note}”</Text>
              </View>
            ) : null}
          </View>
        </Animated.View>

        {/* ZONE 2: Photos & Receipt Bento Grid (Zero Horizontal Overflow) */}
        <Animated.View entering={FadeInDown.delay(70).duration(280).springify()} style={[styles.sectionCard, cardShadow]}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="images" size={18} color={Theme.champagne600} />
              <Text style={styles.sectionTitle} numberOfLines={1}>
                Ảnh & Hóa đơn ({galleryItems.length})
              </Text>
            </View>
            <Pressable
              hitSlop={8}
              style={({ pressed }) => [styles.addPhotoPill, pressed && styles.pressed]}
              onPress={() => setShowAddPhotoSheet(true)}
            >
              <Ionicons name="camera" size={14} color="#FFFFFF" />
              <Text style={styles.addPhotoText}>Thêm</Text>
            </Pressable>
          </View>

          <View style={styles.photoGrid}>
            {galleryItems.map((ph, idx) => {
              const isReceipt = ph.label === 'Hóa đơn gốc';
              return (
                <View key={`${ph.uri}-${idx}`} style={styles.photoGridCol}>
                  <Pressable
                    style={({ pressed }) => [styles.photoCard, pressed && styles.pressed]}
                    onPress={() => setViewerPhoto(ph)}
                  >
                    <Image source={{ uri: ph.uri }} style={styles.photoImg} />
                    <View
                      style={[
                        styles.photoBadge,
                        { backgroundColor: isReceipt ? 'rgba(30,27,75,0.88)' : 'rgba(0,168,126,0.9)' },
                      ]}
                    >
                      <Ionicons
                        name={isReceipt ? 'receipt-outline' : 'happy-outline'}
                        size={11}
                        color={isReceipt ? '#FDE047' : '#FFFFFF'}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.photoBadgeText,
                          { color: isReceipt ? '#FDE047' : '#FFFFFF' },
                        ]}
                      >
                        {ph.label}
                      </Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}

            {/* Inline Quick Add Tile in Grid */}
            <View style={styles.photoGridCol}>
              <Pressable
                style={({ pressed }) => [styles.addTile, pressed && styles.pressed]}
                onPress={() => setShowAddPhotoSheet(true)}
              >
                <Ionicons name="add-circle" size={30} color={Theme.champagne600} />
                <Text style={styles.addTileText} numberOfLines={1}>
                  Thêm ảnh
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* ZONE 3: Itemized Menu Breakdown (if available) */}
        {event.items && event.items.length > 0 ? (
          <Animated.View entering={FadeInDown.delay(120).duration(280).springify()} style={[styles.sectionCard, cardShadow]}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="fast-food" size={18} color={Theme.champagne500} />
              <Text style={styles.sectionTitle}>Thực đơn đã gọi ({event.items.length} món)</Text>
            </View>

            <View style={styles.dishList}>
              {event.items.map((dish, idx) => (
                <View key={idx} style={[styles.dishRow, idx > 0 && styles.dishBorder]}>
                  <View style={styles.dishTop}>
                    <Text style={styles.dishName}>
                      {dish.qty}× {dish.name}
                    </Text>
                    <Text style={[styles.dishPrice, styles.tabular]}>{formatVnd(dish.price)}</Text>
                  </View>
                  <View style={styles.eatenChips}>
                    {dish.eatenBy.map((person) => (
                      <View key={person} style={styles.eatenPill}>
                        <Text style={styles.eatenPillText}>{person}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
              {event.extraAmount ? (
                <View style={[styles.dishRow, styles.dishBorder, styles.rowBetween]}>
                  <Text style={styles.extraLabel}>VAT + Phí phục vụ (chia theo tỷ lệ)</Text>
                  <Text style={[styles.extraValue, styles.tabular]}>
                    +{formatVnd(event.extraAmount)}
                  </Text>
                </View>
              ) : null}
            </View>
          </Animated.View>
        ) : null}

        {/* ZONE 4: Member Split Breakdown */}
        <Animated.View entering={FadeInDown.delay(160).duration(280).springify()} style={[styles.sectionCard, cardShadow]}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="pie-chart" size={18} color={Theme.primaryDark} />
            <Text style={styles.sectionTitle}>Chi tiết chia tiền từng người</Text>
          </View>

          <View style={styles.splitList}>
            {event.splits.map((sp, idx) => {
              const avatarColor = LUXE_SLICE_COLORS[idx % LUXE_SLICE_COLORS.length];
              return (
                <View key={sp.memberName} style={styles.splitRow}>
                  <View style={styles.splitLeft}>
                    <View style={[styles.memberAvatar, { backgroundColor: avatarColor }]}>
                      <Text style={styles.memberAvatarText}>{sp.memberName[0]}</Text>
                    </View>
                    <View style={styles.memberInfoWrap}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {sp.memberName}
                      </Text>
                      {sp.isPayer ? (
                        <Text style={styles.payerTag} numberOfLines={1}>
                          Đã ứng {formatVnd(event.totalAmount)}
                        </Text>
                      ) : (
                        <Text style={styles.participantTag} numberOfLines={1}>
                          Thành viên tham gia
                        </Text>
                      )}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.splitAmt,
                      styles.tabular,
                      sp.amount === 0 && { color: Theme.textLight },
                    ]}
                  >
                    {sp.amount === 0 ? 'Miễn phí 0 đ' : formatVnd(sp.amount)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Full-Screen Photo Lightbox Modal */}
      <Modal visible={!!viewerPhoto} transparent animationType="fade">
        <View style={styles.lightboxBackdrop}>
          <SafeAreaView style={styles.lightboxSafe}>
            <View style={styles.lightboxHeader}>
              <View style={styles.lightboxTag}>
                <Text style={styles.lightboxTagText}>{viewerPhoto?.label}</Text>
              </View>
              <Pressable
                hitSlop={10}
                style={styles.lightboxClose}
                onPress={() => setViewerPhoto(null)}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </Pressable>
            </View>
            {viewerPhoto ? (
              <Image
                source={{ uri: viewerPhoto.uri }}
                style={styles.lightboxImage}
                resizeMode="contain"
              />
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>

      {/* Add Photo Action Sheet Modal */}
      <Modal visible={showAddPhotoSheet} transparent animationType="fade">
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowAddPhotoSheet(false)}>
          <Animated.View entering={ZoomIn.springify()} style={[styles.sheetCard, cardShadow]}>
            <Text style={styles.sheetTitle}>Thêm ảnh vào cuộc vui</Text>
            <Pressable style={styles.sheetBtn} onPress={() => pickPhoto(true, false)}>
              <Ionicons name="camera" size={20} color={Theme.champagne600} />
              <Text style={styles.sheetBtnText}>Chụp ảnh kỷ niệm nhóm</Text>
            </Pressable>
            <Pressable style={styles.sheetBtn} onPress={() => pickPhoto(false, false)}>
              <Ionicons name="images" size={20} color={Theme.primaryDark} />
              <Text style={styles.sheetBtnText}>Chọn ảnh kỷ niệm từ Thư viện</Text>
            </Pressable>
            <Pressable style={styles.sheetBtn} onPress={() => pickPhoto(true, true)}>
              <Ionicons name="receipt" size={20} color={Theme.champagne500} />
              <Text style={styles.sheetBtnText}>Chụp / Cập nhật ảnh Hóa đơn gốc</Text>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  heroCard: { borderRadius: 26, overflow: 'hidden' },
  heroInner: { padding: 18, gap: 10 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  typePill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.champagne300,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  typePillText: { fontSize: 11, fontWeight: '800', color: Theme.text },
  dateText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  eventTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  eventAmount: { fontSize: 30, fontWeight: '900', color: '#FFFFFF' },
  metaBox: { gap: 5, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 13, color: 'rgba(255,255,255,0.92)', fontWeight: '500', flex: 1 },
  metaBold: { fontWeight: '800', color: '#FFFFFF' },
  noteBubble: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    padding: 10,
    marginTop: 4,
  },
  noteText: { fontSize: 12, fontStyle: 'italic', color: '#FFFFFF', lineHeight: 18 },
  sectionCard: {
    width: '100%',
    maxWidth: '100%',
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitleRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '800', color: Theme.text },
  addPhotoPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.champagne600,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  addPhotoText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -5,
  },
  photoGridCol: {
    width: '50%',
    paddingHorizontal: 5,
    marginBottom: 10,
  },
  photoCard: {
    width: '100%',
    height: 136,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
  },
  photoImg: { width: '100%', height: '100%' },
  photoBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 99,
  },
  photoBadgeText: { flexShrink: 1, fontSize: 10, fontWeight: '800' },
  addTile: {
    width: '100%',
    height: 136,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Theme.border,
    backgroundColor: Theme.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  addTileText: { fontSize: 12, fontWeight: '800', color: Theme.champagne600, textAlign: 'center' },
  dishList: { gap: 4 },
  dishRow: { paddingVertical: 10, gap: 6 },
  dishBorder: { borderTopWidth: 1, borderTopColor: Theme.border },
  dishTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  dishName: { fontSize: 14, fontWeight: '700', color: Theme.text, flex: 1, minWidth: 0 },
  dishPrice: { flexShrink: 0, fontSize: 14, fontWeight: '800', color: Theme.primaryDark },
  eatenChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  eatenPill: {
    backgroundColor: Theme.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  eatenPillText: { fontSize: 11, fontWeight: '800', color: Theme.primaryDark },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  extraLabel: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700', color: Theme.textMuted },
  extraValue: { flexShrink: 0, fontSize: 13, fontWeight: '800', color: Theme.champagne500 },
  splitList: { gap: 10 },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Theme.background,
    padding: 12,
    borderRadius: 16,
  },
  splitLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberAvatar: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  memberInfoWrap: { flex: 1, minWidth: 0 },
  memberName: { fontSize: 14, fontWeight: '800', color: Theme.text },
  payerTag: { fontSize: 11, fontWeight: '700', color: Theme.primaryDark, marginTop: 1 },
  participantTag: { fontSize: 11, fontWeight: '600', color: Theme.textMuted, marginTop: 1 },
  splitAmt: { flexShrink: 0, fontSize: 15, fontWeight: '900', color: Theme.text },
  tabular: { fontVariant: ['tabular-nums'] },
  lightboxBackdrop: { flex: 1, backgroundColor: 'rgba(10, 10, 18, 0.94)' },
  lightboxSafe: { flex: 1 },
  lightboxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  lightboxTag: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  lightboxTagText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  lightboxClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: { flex: 1, width: '100%' },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: Theme.card,
    borderRadius: 24,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Theme.text, marginBottom: 4 },
  sheetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Theme.background,
    padding: 14,
    borderRadius: 14,
  },
  sheetBtnText: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: Theme.text },
  pressed: { opacity: 0.85 },
});
