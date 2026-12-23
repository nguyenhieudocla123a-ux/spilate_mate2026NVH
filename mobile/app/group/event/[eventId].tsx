import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { playSfx } from '@/services/sound';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { appAlert } from '@/components/AppDialog';
import { LucianButton } from '@/components/LucianComponents';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api } from '@/services/api';
import { getGroupLockReason, subscribeWheelLock } from '@/services/wheelLock';
import { DEMO_GROUP_EVENTS, GroupEventItem, SPLIT_TYPE_LABELS } from '@/constants/DemoEvents';
import { formatVnd, Theme } from '@/constants/Theme';

interface LightboxPhoto {
  uri: string;
  label: string;
}

export default function EventDetailScreen() {
  const router = useRouter();
  const { eventId, groupId } = useLocalSearchParams<{ eventId: string; groupId?: string }>();
  const { token } = useAuth();
  const { colors, sliceColors, shadowStyle, isDark } = useAppTheme();

  const initialEvent =
    DEMO_GROUP_EVENTS.find((e) => e.id === eventId) || DEMO_GROUP_EVENTS[0];

  const [event, setEvent] = useState<GroupEventItem>(initialEvent);
  const [lockVersion, setLockVersion] = useState(0);

  useEffect(() => {
    return subscribeWheelLock(() => setLockVersion((v) => v + 1));
  }, []);

  const targetGroupId = groupId || event.groupId;
  const eventLockReason = React.useMemo(
    () => getGroupLockReason(targetGroupId, event.id || event.title),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targetGroupId, event.id, event.title, lockVersion]
  );
  const [viewerPhoto, setViewerPhoto] = useState<LightboxPhoto | null>(null);
  const [showAddPhotoSheet, setShowAddPhotoSheet] = useState(false);
  const [showEditInfo, setShowEditInfo] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  const openEditInfoModal = () => {
    playSfx('pop');
    setEditTitle(event.title);
    setEditLocation(event.location === 'Chưa gắn địa điểm' ? '' : event.location || '');
    setEditNote(event.note || '');
    setShowEditInfo(true);
  };

  const handleSaveInfo = async () => {
    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      appAlert('Thiếu thông tin', 'Vui lòng nhập tên sự kiện.');
      return;
    }
    const cleanLoc = editLocation.trim();
    const cleanNote = editNote.trim();
    setSavingInfo(true);
    try {
      if (token && token !== 'demo-token' && groupId && eventId && !eventId.startsWith('demo-')) {
        await api.updateExpenseInfo(token, groupId, eventId, {
          title: cleanTitle,
          location: cleanLoc,
          note: cleanNote,
        });
      }
      setEvent((prev) => ({
        ...prev,
        title: cleanTitle,
        location: cleanLoc || 'Chưa gắn địa điểm',
        note: cleanNote,
      }));
      playSfx('success');
      setShowEditInfo(false);
    } catch (e: unknown) {
      appAlert('Không thể cập nhật', e instanceof Error ? e.message : 'Vui lòng thử lại sau.');
    } finally {
      setSavingInfo(false);
    }
  };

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
      appAlert('Chưa cấp quyền', 'Vui lòng cấp quyền Camera / Thư viện ảnh để thêm ảnh cho cuộc vui.');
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
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <Stack.Screen options={{ headerShown: false }} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <Pressable
              onPress={() => router.back()}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text, flex: 1 }} numberOfLines={1}>
              Chi tiết cuộc vui
            </Text>
          </View>
          <ThemeToggleButton size={36} />
        </View>

        {/* ZONE 1: Event Hero Card */}
        <Animated.View
          entering={FadeInDown.duration(280).springify()}
          style={[
            styles.heroCard,
            shadowStyle,
            isDark && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
          ]}
        >
          {isDark ? (
            <Image
              source={require('@/assets/images/twilight-hero-v5.png')}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
              resizeMode="cover"
            />
          ) : (
            <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
              <Defs>
                <LinearGradient id="evGrad" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0%" stopColor="#7C3AED" />
                  <Stop offset="60%" stopColor="#5B21B6" />
                  <Stop offset="100%" stopColor="#00A87E" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" rx={24} fill="url(#evGrad)" />
              <Circle cx="88%" cy="18%" r="55" fill="#FFFFFF" fillOpacity="0.1" />
            </Svg>
          )}

          <View style={styles.heroInner}>
            <View style={styles.heroTopRow}>
              <View style={styles.typePill}>
                <Ionicons
                  name={event.splitType === 'WHEEL' ? 'aperture' : 'receipt-outline'}
                  size={13}
                  color={Theme.text}
                />
                <Text style={styles.typePillText}>{SPLIT_TYPE_LABELS[event.splitType]}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.dateText}>{event.dateLabel}</Text>
                <Pressable
                  hitSlop={8}
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: 'rgba(255,255,255,0.16)',
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 99,
                    },
                    pressed && styles.pressed,
                  ]}
                  onPress={openEditInfoModal}
                >
                  <Ionicons name="create-outline" size={13} color="#FFFFFF" />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>Sửa</Text>
                </Pressable>
              </View>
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
              <Pressable
                hitSlop={6}
                style={({ pressed }) => [styles.metaRow, pressed && styles.pressed]}
                onPress={openEditInfoModal}
              >
                <Ionicons name="location-outline" size={16} color="#6EE7B7" />
                <Text style={styles.metaText}>{event.location || 'Chưa gắn địa điểm'}</Text>
                <Ionicons name="pencil" size={12} color="rgba(255,255,255,0.65)" />
              </Pressable>
            </View>

            {event.note ? (
              <View style={styles.noteBubble}>
                <Text style={styles.noteText}>“{event.note}”</Text>
              </View>
            ) : null}
          </View>
        </Animated.View>

        {/* Wheel Action for This Specific Event */}
        <Animated.View entering={FadeInDown.delay(45).duration(250).springify()}>
          {eventLockReason ? (
            <View
              style={[
                styles.sectionCard,
                shadowStyle,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.primaryBorder,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 12,
                },
              ]}
            >
              <Ionicons name="lock-closed" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.primary }}>
                  Đã chốt & chia bill xong
                </Text>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.textMuted }}>
                  {eventLockReason} • Không thể quay lại sự kiện này
                </Text>
              </View>
            </View>
          ) : (
            <LucianButton
              variant="violet"
              icon="pie-chart-outline"
              iconRight="arrow-forward"
              label="Quay Wheel cho sự kiện này"
              onPress={() => {
                playSfx('pop');
                router.push({
                  pathname: '/(tabs)/wheel',
                  params: {
                    groupId: targetGroupId,
                    eventId: event.id,
                    eventTitle: event.title,
                  },
                });
              }}
            />
          )}
        </Animated.View>

        {/* ZONE 2: Photos & Receipt Bento Grid */}
        <Animated.View
          entering={FadeInDown.delay(70).duration(280).springify()}
          style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="images" size={18} color={colors.champagne600} />
              <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={1}>
                Ảnh & Hóa đơn ({galleryItems.length})
              </Text>
            </View>
            <Pressable
              hitSlop={8}
              style={({ pressed }) => [styles.addPhotoPill, { backgroundColor: colors.cardDark }, pressed && styles.pressed]}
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
                    style={({ pressed }) => [
                      styles.photoCard,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                      pressed && styles.pressed,
                    ]}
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
                style={({ pressed }) => [
                  styles.addTile,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
                onPress={() => setShowAddPhotoSheet(true)}
              >
                <Ionicons name="add-circle" size={30} color={colors.champagne600} />
                <Text style={[styles.addTileText, { color: colors.champagne600 }]} numberOfLines={1}>
                  Thêm ảnh
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>

        {/* ZONE 3: Itemized Menu Breakdown */}
        {event.items && event.items.length > 0 ? (
          <Animated.View
            entering={FadeInDown.delay(120).duration(280).springify()}
            style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.sectionTitleRow}>
              <Ionicons name="fast-food" size={18} color={colors.champagne500} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Thực đơn đã gọi ({event.items.length} món)
              </Text>
            </View>

            <View style={styles.dishList}>
              {event.items.map((dish, idx) => (
                <View key={idx} style={[styles.dishRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <View style={styles.dishTop}>
                    <Text style={[styles.dishName, { color: colors.text }]}>
                      {dish.qty}× {dish.name}
                    </Text>
                    <Text style={[styles.dishPrice, styles.tabular, { color: colors.primaryDark }]}>
                      {formatVnd(dish.price)}
                    </Text>
                  </View>
                  <View style={styles.eatenChips}>
                    {dish.eatenBy.map((person) => (
                      <View key={person} style={[styles.eatenPill, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[styles.eatenPillText, { color: colors.primaryDark }]}>{person}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
              {event.extraAmount ? (
                <View style={[styles.dishRow, { borderTopWidth: 1, borderTopColor: colors.border }, styles.rowBetween]}>
                  <Text style={[styles.extraLabel, { color: colors.textMuted }]}>VAT + Phí phục vụ (chia theo tỷ lệ)</Text>
                  <Text style={[styles.extraValue, styles.tabular, { color: colors.champagne500 }]}>
                    +{formatVnd(event.extraAmount)}
                  </Text>
                </View>
              ) : null}
            </View>
          </Animated.View>
        ) : null}

        {/* ZONE 4: Member Split Breakdown */}
        <Animated.View
          entering={FadeInDown.delay(160).duration(280).springify()}
          style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.sectionTitleRow}>
            <Ionicons name="pie-chart" size={18} color={colors.primaryDark} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Chi tiết chia tiền từng người</Text>
          </View>

          <View style={styles.splitList}>
            {event.splits.map((sp, idx) => {
              const avatarColor = sliceColors[idx % sliceColors.length];
              return (
                <View key={sp.memberName} style={[styles.splitRow, { backgroundColor: colors.surfaceSubtle }]}>
                  <View style={styles.splitLeft}>
                    <View style={[styles.memberAvatar, { backgroundColor: avatarColor }]}>
                      <Text style={styles.memberAvatarText}>{sp.memberName[0]}</Text>
                    </View>
                    <View style={styles.memberInfoWrap}>
                      <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>
                        {sp.memberName}
                      </Text>
                      {sp.isPayer ? (
                        <Text style={[styles.payerTag, { color: colors.primaryDark }]} numberOfLines={1}>
                          Đã ứng {formatVnd(event.totalAmount)}
                        </Text>
                      ) : (
                        <Text style={[styles.participantTag, { color: colors.textMuted }]} numberOfLines={1}>
                          Thành viên tham gia
                        </Text>
                      )}
                      {(() => {
                        const pct =
                          event.totalAmount > 0
                            ? Math.min(100, Math.max(0, Math.round((sp.amount / event.totalAmount) * 100)))
                            : 0;
                        return (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                            <View
                              style={{
                                flex: 1,
                                height: 4,
                                borderRadius: 99,
                                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
                                overflow: 'hidden',
                              }}
                            >
                              <View
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  borderRadius: 99,
                                  backgroundColor: sp.amount === 0 ? 'transparent' : avatarColor,
                                }}
                              />
                            </View>
                            <Text style={{ fontSize: 10.5, fontWeight: '700', color: colors.textMuted, minWidth: 28 }}>
                              {pct}%
                            </Text>
                          </View>
                        );
                      })()}
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.splitAmt,
                      styles.tabular,
                      {
                        color:
                          sp.isPayer && sp.amount === 0
                            ? colors.primaryDark
                            : sp.amount === 0
                              ? colors.textLight
                              : colors.text,
                      },
                    ]}
                  >
                    {sp.isPayer
                      ? sp.amount === 0
                        ? `Nhận lại ${formatVnd(event.totalAmount)}`
                        : `Chịu ${formatVnd(sp.amount)}`
                      : sp.amount === 0
                        ? 'Miễn phí 0 đ'
                        : formatVnd(sp.amount)}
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
        <Pressable
          style={[styles.sheetBackdrop, { backgroundColor: colors.backdropScrim }]}
          onPress={() => setShowAddPhotoSheet(false)}
        >
          <Animated.View
            entering={ZoomIn.springify()}
            style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Thêm ảnh vào cuộc vui</Text>
            <Pressable
              style={[styles.sheetBtn, { backgroundColor: colors.surfaceSubtle }]}
              onPress={() => pickPhoto(true, false)}
            >
              <Ionicons name="camera" size={20} color={colors.champagne600} />
              <Text style={[styles.sheetBtnText, { color: colors.text }]}>Chụp ảnh kỷ niệm nhóm</Text>
            </Pressable>
            <Pressable
              style={[styles.sheetBtn, { backgroundColor: colors.surfaceSubtle }]}
              onPress={() => pickPhoto(false, false)}
            >
              <Ionicons name="images" size={20} color={colors.primaryDark} />
              <Text style={[styles.sheetBtnText, { color: colors.text }]}>Chọn ảnh kỷ niệm từ Thư viện</Text>
            </Pressable>
            <Pressable
              style={[styles.sheetBtn, { backgroundColor: colors.surfaceSubtle }]}
              onPress={() => pickPhoto(true, true)}
            >
              <Ionicons name="receipt" size={20} color={colors.champagne500} />
              <Text style={[styles.sheetBtnText, { color: colors.text }]}>Chụp / Cập nhật ảnh Hóa đơn gốc</Text>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

      {/* Edit Event Info Modal (Title, Location, Note) */}
      <Modal
        visible={showEditInfo}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!savingInfo) setShowEditInfo(false);
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={[styles.sheetBackdrop, { backgroundColor: colors.backdropScrim }]}
            onPress={() => {
              if (!savingInfo) setShowEditInfo(false);
            }}
          >
            <Animated.View
              entering={ZoomIn.springify()}
              style={[
                styles.sheetCard,
                shadowStyle,
                { backgroundColor: colors.modalBg, borderColor: colors.border, gap: 12 },
              ]}
            >
              <Pressable style={{ gap: 12 }} onPress={() => {}}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  Cập nhật thông tin sự kiện
                </Text>

                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted }}>
                    Tên sự kiện / cuộc vui
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.text,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      fontWeight: '600',
                    }}
                    placeholder="Ví dụ: Lẩu gà lá é cuối tuần"
                    placeholderTextColor={colors.textLight}
                    value={editTitle}
                    onChangeText={setEditTitle}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted }}>
                    Địa điểm
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.text,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      fontWeight: '600',
                    }}
                    placeholder="Ví dụ: Quán Tao Ngộ, Quận 3..."
                    placeholderTextColor={colors.textLight}
                    value={editLocation}
                    onChangeText={setEditLocation}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textMuted }}>
                    Ghi chú
                  </Text>
                  <TextInput
                    style={{
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.text,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      minHeight: 72,
                      textAlignVertical: 'top',
                    }}
                    placeholder="Thêm ghi chú cho cả nhóm..."
                    placeholderTextColor={colors.textLight}
                    multiline
                    value={editNote}
                    onChangeText={setEditNote}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  <LucianButton
                    compact
                    shimmer={false}
                    variant="glass"
                    label="Huỷ"
                    style={{ flex: 1 }}
                    disabled={savingInfo}
                    onPress={() => setShowEditInfo(false)}
                  />
                  <LucianButton
                    compact
                    shimmer={false}
                    variant="primary"
                    icon="checkmark-outline"
                    label={savingInfo ? 'Đang lưu...' : 'Lưu thay đổi'}
                    style={{ flex: 1 }}
                    disabled={savingInfo}
                    onPress={handleSaveInfo}
                  />
                </View>
              </Pressable>
            </Animated.View>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: 'transparent' },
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
    borderRadius: 22,
    borderWidth: 1,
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
    borderWidth: 1,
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
    borderWidth: 1.5,
    borderStyle: 'dashed',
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
    borderRadius: 24,
    borderWidth: 1,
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
