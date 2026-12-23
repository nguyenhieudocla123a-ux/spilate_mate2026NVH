import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { appAlert } from '@/components/AppDialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { LucianButton, LucianToggle } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { NotificationBellButton } from '@/components/NotificationBellButton';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { UserAvatar } from '@/components/UserAvatar';
import { MascotMood } from '@/components/SplitMateMascot';
import { MascotModal } from '@/components/MascotModal';
import { playSfx, useSoundEnabled } from '@/services/sound';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api } from '@/services/api';
import { Theme } from '@/constants/Theme';

const BIO_PRESETS = [
  'Chủ tịch chốt đơn',
  'Pay trong 3s',
  'Thủ quỹ uy tín',
  'Hệ tâm linh',
];

export default function SettingsScreen() {
  const router = useRouter();
  const { token, user, setUser, signOut } = useAuth();
  const { colors, shadowStyle, mode, setMode, isDark, replaySplash } = useAppTheme();
  const [soundEnabled, toggleSound] = useSoundEnabled();

  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState(user?.name || 'Nguyễn Văn An');
  const [editPhone, setEditPhone] = useState(user?.phoneNumber || '');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | undefined>(user?.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatusModal, setProfileStatusModal] = useState<{
    visible: boolean;
    mood: MascotMood;
    title: string;
    subtitle: string;
  }>({ visible: false, mood: 'loading', title: '', subtitle: '' });

  const openEditProfile = () => {
    setEditName(user?.name || 'Nguyễn Văn An');
    setEditPhone(user?.phoneNumber || '');
    setEditBio(user?.bio || '');
    setEditAvatarUrl(user?.avatarUrl);
    setShowEditProfile(true);
  };

  const processAvatarUri = async (uri: string) => {
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 320 } }],
        { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manipulated.base64) {
        setEditAvatarUrl(`data:image/jpeg;base64,${manipulated.base64}`);
        playSfx('pop');
      } else {
        setEditAvatarUrl(manipulated.uri);
      }
    } catch {
      setEditAvatarUrl(uri);
    }
  };

  const pickAvatar = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== 'granted') {
      appAlert(
        'Chưa cấp quyền',
        'Vui lòng cấp quyền Camera hoặc Thư viện ảnh trong Cài đặt để đổi ảnh đại diện.'
      );
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      })
      : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

    if (!result.canceled && result.assets?.[0]?.uri) {
      await processAvatarUri(result.assets[0].uri);
    }
  };

  const handleSaveProfile = async () => {
    const trimmedName = editName.trim();
    if (!trimmedName) {
      appAlert('Thiếu tên', 'Vui lòng nhập tên hiển thị của bạn.');
      return;
    }

    const payload = {
      name: trimmedName,
      phoneNumber: editPhone.trim(),
      bio: editBio.trim(),
      avatarUrl: editAvatarUrl || '',
    };

    try {
      setSavingProfile(true);
      setProfileStatusModal({
        visible: true,
        mood: 'loading',
        title: 'Đang cập nhật hồ sơ...',
        subtitle: `Đang lưu thông tin mới cho ${trimmedName}`,
      });
      if (token && user) {
        const updated = await api.updateProfile(token, user.id, payload);
        setUser(updated);
      } else if (user) {
        setUser({
          ...user,
          name: payload.name,
          phoneNumber: payload.phoneNumber || undefined,
          bio: payload.bio || undefined,
          avatarUrl: editAvatarUrl,
        });
      }
      playSfx('success');
      setShowEditProfile(false);
      setProfileStatusModal({
        visible: true,
        mood: 'success',
        title: 'Đã cập nhật hồ sơ!',
        subtitle: `Xin chào ${trimmedName}! Thông tin và ảnh đại diện đã sẵn sàng.`,
      });
    } catch (e: unknown) {
      setProfileStatusModal({
        visible: true,
        mood: 'error',
        title: 'Chưa lưu được hồ sơ',
        subtitle: e instanceof Error ? e.message : 'Không thể lưu hồ sơ lên server',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmSignOut = () => {
    appAlert('Đăng xuất', 'Bạn có chắc muốn thoát khỏi tài khoản này không?', [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Seamless Inline Header synced with Screen Backdrop */}
          <View style={styles.inlineHeaderRow}>
            <Text style={[styles.inlineHeaderTitle, { color: colors.text }]}>Cài đặt</Text>
            <View style={styles.inlineHeaderActions}>
              <ThemeToggleButton size={36} />
              <NotificationBellButton size={36} />
            </View>
          </View>

          {/* ZONE 1: Personal Profile Hero Card */}
          <Animated.View
            entering={FadeInDown.duration(260).springify()}
            style={[styles.profileCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.profileTop}>
              <Pressable sfx="pop" style={styles.avatarWrap} onPress={openEditProfile}>
                <UserAvatar
                  name={user?.name || 'Nguyễn Văn An'}
                  avatarUrl={user?.avatarUrl}
                  size={68}
                  radius={22}
                  fontSize={26}
                />
                <View style={[styles.avatarCameraBadge, { backgroundColor: colors.champagne300 }]}>
                  <Ionicons name="camera" size={13} color="#191F28" />
                </View>
              </Pressable>

              <View style={styles.profileInfo}>
                <Text style={[styles.userName, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {user?.name || 'Nguyễn Văn An'}
                </Text>
                <Text style={[styles.userEmail, { color: colors.textMuted }]} numberOfLines={1} ellipsizeMode="tail">
                  {user?.email || 'an@splitmate.vn'}
                </Text>
                {user?.bio ? (
                  <View style={[styles.bioPill, { backgroundColor: colors.champagne100 }]}>
                    <Text style={[styles.bioText, { color: colors.champagne600 }]} numberOfLines={1}>
                      {user.bio}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={[styles.metaGrid, { borderTopColor: colors.border }]}>
              <View style={styles.metaItem}>
                <Ionicons name="call-outline" size={14} color={colors.primaryDark} />
                <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                  {user?.phoneNumber || 'Chưa thêm SĐT / Momo'}
                </Text>
              </View>
            </View>

            <LucianButton
              variant="violet"
              icon="create-outline"
              label="Chỉnh sửa thông tin"
              onPress={openEditProfile}
            />
          </Animated.View>

          {/* ZONE 2: Appearance Mode Picker (Sáng A vs Tối C) */}
          <Animated.View
            entering={FadeInDown.delay(45).duration(260).springify()}
            style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Chế độ giao diện</Text>
            <View style={styles.themeGrid}>
              <Pressable
                style={[
                  styles.themeOptionCard,
                  {
                    backgroundColor: mode === 'light' ? 'rgba(0, 200, 150, 0.14)' : colors.surfaceSubtle,
                    borderColor: mode === 'light' ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setMode('light')}
              >
                <View style={styles.themeSwatchLight}>
                  <View style={[styles.themeSwatchDot, { backgroundColor: '#7C3AED' }]} />
                  <View style={[styles.themeSwatchDot, { backgroundColor: '#00C896' }]} />
                </View>
                <Text style={[styles.themeOptionTitle, { color: colors.text }]}>☀️ Sáng (Mint–Tím)</Text>
                <Text style={[styles.themeOptionSub, { color: colors.textMuted }]}>Lụa pastel dịu mắt</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.themeOptionCard,
                  {
                    backgroundColor: mode === 'dark' ? 'rgba(139, 92, 246, 0.22)' : colors.surfaceSubtle,
                    borderColor: mode === 'dark' ? colors.cardDark : colors.border,
                  },
                ]}
                onPress={() => setMode('dark')}
              >
                <View style={styles.themeSwatchDark}>
                  <View style={[styles.themeSwatchDot, { backgroundColor: '#8B5CF6' }]} />
                  <View style={[styles.themeSwatchDot, { backgroundColor: '#2DD4BF' }]} />
                </View>
                <Text style={[styles.themeOptionTitle, { color: colors.text }]}>🌙 Tối (Twilight)</Text>
                <Text style={[styles.themeOptionSub, { color: colors.textMuted }]}>Kính tối nổi bật Matey</Text>
              </Pressable>
            </View>
          </Animated.View>

          {/* ZONE 3: App Preferences & Quick Shortcuts */}
          <Animated.View
            entering={FadeInDown.delay(75).duration(280).springify()}
            style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Tuỳ chỉnh ứng dụng</Text>

            <View style={styles.settingRow}>
              <View style={[styles.settingIconBox, { backgroundColor: colors.champagne100 }]}>
                <Ionicons
                  name={soundEnabled ? 'volume-high' : 'volume-mute'}
                  size={18}
                  color={colors.champagne600}
                />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Âm thanh hiệu ứng</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]}>
                  Tiếng bấm nút & vòng quay may mắn
                </Text>
              </View>
              <LucianToggle value={soundEnabled} onValueChange={toggleSound} />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Pressable
              sfx="pop"
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
              onPress={() => router.push('/(tabs)/bank')}
            >
              <View style={[styles.settingIconBox, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="qr-code-outline" size={18} color={colors.primaryDark} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Ngân hàng & VietQR</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  {user?.bankShortName && user?.bankAccountNo
                    ? `${user.bankShortName} • ${user.bankAccountNo}`
                    : 'Thiết lập tài khoản nhận tiền'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
            </Pressable>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Pressable
              sfx="pop"
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
              onPress={replaySplash}
            >
              <View style={[styles.settingIconBox, { backgroundColor: colors.champagne100 }]}>
                <Ionicons name="phone-portrait-outline" size={18} color={colors.champagne600} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Xem hiệu ứng Splash Screen</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  Chạy lại màn hình chào mừng 3D SplitMate
                </Text>
              </View>
              <Ionicons name="play-circle-outline" size={20} color={colors.champagne600} />
            </Pressable>
          </Animated.View>

          {/* Legal & Public Links */}
          <Animated.View
            entering={FadeInDown.delay(95).duration(280).springify()}
            style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Thông tin &amp; Pháp lý</Text>

            <Pressable
              sfx="pop"
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
              onPress={() => {
                Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/privacy.html').catch(() => {});
              }}
            >
              <View
                style={[
                  styles.settingIconBox,
                  { backgroundColor: isDark ? 'rgba(45, 212, 191, 0.14)' : colors.primaryLight },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={colors.primaryDark} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Chính sách bảo mật</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  Quyền riêng tư &amp; dữ liệu tài khoản Google
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.textLight} />
            </Pressable>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Pressable
              sfx="pop"
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
              onPress={() => {
                Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/terms.html').catch(() => {});
              }}
            >
              <View style={[styles.settingIconBox, { backgroundColor: colors.champagne100 }]}>
                <Ionicons name="document-text-outline" size={18} color={colors.champagne600} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Điều khoản sử dụng</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  Quy định khi sử dụng ứng dụng SplitMate
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.textLight} />
            </Pressable>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Pressable
              sfx="pop"
              style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
              onPress={() => {
                Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/').catch(() => {});
              }}
            >
              <View
                style={[
                  styles.settingIconBox,
                  { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.16)' : '#E0F2FE' },
                ]}
              >
                <Ionicons name="globe-outline" size={18} color={colors.trustBlue} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Trang chủ SplitMate</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  splitmate.nguyenvanhieu1.id.vn
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color={colors.textLight} />
            </Pressable>
          </Animated.View>

          {/* ZONE 4: Account & Session */}
          <Animated.View
            entering={FadeInDown.delay(110).duration(280).springify()}
            style={[styles.sectionCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Tài khoản</Text>

            <View style={styles.settingRow}>
              <View
                style={[
                  styles.settingIconBox,
                  { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.16)' : '#E0F2FE' },
                ]}
              >
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.trustBlue} />
              </View>
              <View style={styles.settingTextCol}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Chế độ đăng nhập</Text>
                <Text style={[styles.settingSub, { color: colors.textMuted }]} numberOfLines={1}>
                  Tài khoản đã xác thực & đồng bộ Server
                </Text>
              </View>
            </View>

            <LucianButton
              variant="danger"
              shimmer={false}
              icon="log-out-outline"
              label="Đăng xuất tài khoản"
              onPress={handleConfirmSignOut}
            />
          </Animated.View>
        </ScrollView>

        {/* Edit Profile Modal */}
        <Modal visible={showEditProfile} transparent animationType="fade">
          <KeyboardAvoidingView
            style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <Animated.View
              entering={ZoomIn.springify()}
              style={[styles.editModalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
            >
              <View style={styles.editModalHeader}>
                <Text style={[styles.editModalTitle, { color: colors.text }]}>Chỉnh sửa hồ sơ</Text>
                <Pressable
                  hitSlop={8}
                  onPress={() => setShowEditProfile(false)}
                  style={[styles.modalCloseIconBtn, { backgroundColor: colors.surfaceSubtle }]}
                >
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.editModalBody}
              >
                {/* Avatar Picker */}
                <View style={styles.avatarEditorSection}>
                  <UserAvatar
                    name={editName || 'A'}
                    avatarUrl={editAvatarUrl}
                    size={88}
                    radius={28}
                    fontSize={34}
                  />
                  <View style={styles.avatarActionsRow}>
                    <Pressable
                      sfx="pop"
                      style={({ pressed }) => [
                        styles.avatarActionBtn,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        pressed && styles.pressed,
                      ]}
                      onPress={() => pickAvatar(true)}
                    >
                      <Ionicons name="camera-outline" size={15} color={colors.primaryDark} />
                      <Text style={[styles.avatarActionText, { color: colors.primaryDark }]}>Chụp ảnh</Text>
                    </Pressable>
                    <Pressable
                      sfx="pop"
                      style={({ pressed }) => [
                        styles.avatarActionBtn,
                        { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        pressed && styles.pressed,
                      ]}
                      onPress={() => pickAvatar(false)}
                    >
                      <Ionicons name="images-outline" size={15} color={colors.champagne600} />
                      <Text style={[styles.avatarActionText, { color: colors.champagne600 }]}>Thư viện</Text>
                    </Pressable>
                    {editAvatarUrl ? (
                      <Pressable
                        sfx="tap"
                        style={({ pressed }) => [styles.avatarRemoveBtn, pressed && styles.pressed]}
                        onPress={() => setEditAvatarUrl(undefined)}
                      >
                        <Ionicons name="trash-outline" size={15} color={colors.error} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Tên hiển thị</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
                    ]}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Nhập tên của bạn"
                    placeholderTextColor={colors.textLight}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Số điện thoại / Momo</Text>
                  <TextInput
                    style={[
                      styles.input,
                      styles.tabular,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
                    ]}
                    value={editPhone}
                    onChangeText={setEditPhone}
                    keyboardType="phone-pad"
                    placeholder="VD: 0901 234 567"
                    placeholderTextColor={colors.textLight}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Biệt danh / Bio vui</Text>
                  <TextInput
                    style={[
                      styles.input,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
                    ]}
                    value={editBio}
                    onChangeText={setEditBio}
                    maxLength={60}
                    placeholder="VD: Pay trong 3s, Chủ tịch kèo nhậu..."
                    placeholderTextColor={colors.textLight}
                  />
                  <View style={styles.presetWrap}>
                    {BIO_PRESETS.map((preset) => (
                      <Pressable
                        key={preset}
                        sfx="pop"
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: editBio === preset ? colors.champagne100 : colors.surfaceSubtle,
                            borderColor: editBio === preset ? colors.champagne600 : colors.border,
                          },
                        ]}
                        onPress={() => setEditBio(preset)}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            { color: editBio === preset ? colors.champagne600 : colors.textMuted },
                          ]}
                        >
                          {preset}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View
                  style={[
                    styles.readonlyEmailBox,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="mail-outline" size={15} color={colors.textMuted} />
                  <Text style={[styles.readonlyEmailText, { color: colors.textMuted }]} numberOfLines={1}>
                    {user?.email || 'an@splitmate.vn'}
                  </Text>
                  <View style={[styles.verifiedTag, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[styles.verifiedTagText, { color: colors.primaryDark }]}>Đã xác thực</Text>
                  </View>
                </View>
              </ScrollView>

              <View style={styles.editModalActions}>
                <Pressable
                  style={[styles.cancelEditBtn, { backgroundColor: colors.surfaceSubtle }]}
                  onPress={() => setShowEditProfile(false)}
                >
                  <Text style={[styles.cancelEditText, { color: colors.textMuted }]}>Huỷ</Text>
                </Pressable>
                <Pressable
                  sfx="none"
                  style={({ pressed }) => [
                    styles.confirmEditBtn,
                    { backgroundColor: colors.primary },
                    pressed && styles.pressed,
                  ]}
                  onPress={handleSaveProfile}
                  disabled={savingProfile}
                >
                  {savingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={17} color={isDark ? '#0B111E' : '#FFFFFF'} />
                      <Text style={[styles.confirmEditText, isDark && { color: '#0B111E' }]}>
                        Lưu hồ sơ
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>

        <MascotModal
          visible={profileStatusModal.visible}
          mood={profileStatusModal.mood}
          title={profileStatusModal.title}
          subtitle={profileStatusModal.subtitle}
          onClose={() => setProfileStatusModal((prev) => ({ ...prev, visible: false }))}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: 16, paddingTop: 6, gap: 14, paddingBottom: 108 },
  inlineHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  inlineHeaderTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  inlineHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  userName: { fontSize: 18, fontWeight: '800' },
  userEmail: { fontSize: 12, fontWeight: '600' },
  bioPill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  bioText: { fontSize: 11, fontWeight: '700' },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  metaItem: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
  },
  editMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 14,
  },
  editMainBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  sectionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  themeGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  themeOptionCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 12,
    gap: 6,
  },
  themeSwatchLight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 48,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E3F8F0',
    paddingHorizontal: 8,
  },
  themeSwatchDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 48,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#141129',
    paddingHorizontal: 8,
  },
  themeSwatchDot: { width: 10, height: 10, borderRadius: 5 },
  themeOptionTitle: { fontSize: 13, fontWeight: '800' },
  themeOptionSub: { fontSize: 11, fontWeight: '600' },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingIconBox: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  settingLabel: { fontSize: 14, fontWeight: '700' },
  settingSub: { fontSize: 12, fontWeight: '500' },
  divider: {
    height: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 2,
  },
  logoutBtnText: { fontSize: 14, fontWeight: '800' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  editModalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  editModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editModalTitle: { fontSize: 18, fontWeight: '800' },
  modalCloseIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editModalBody: { gap: 12, paddingBottom: 4 },
  avatarEditorSection: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  avatarActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  avatarActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  avatarActionText: { fontSize: 12, fontWeight: '700' },
  avatarRemoveBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputGroup: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  presetChipText: { fontSize: 11, fontWeight: '700' },
  readonlyEmailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  readonlyEmailText: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600' },
  verifiedTag: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  verifiedTagText: { fontSize: 10, fontWeight: '800' },
  editModalActions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  cancelEditBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  cancelEditText: { fontSize: 14, fontWeight: '700' },
  confirmEditBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmEditText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  pressed: { opacity: 0.82 },
});
