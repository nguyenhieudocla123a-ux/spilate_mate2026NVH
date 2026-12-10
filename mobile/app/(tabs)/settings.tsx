import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { UserAvatar } from '@/components/UserAvatar';
import { MascotMood } from '@/components/SplitMateMascot';
import { MascotModal } from '@/components/MascotModal';
import { playSfx, useSoundEnabled } from '@/services/sound';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { cardShadow, Theme } from '@/constants/Theme';

const BIO_PRESETS = [
  'Chủ tịch chốt đơn',
  'Pay trong 3s',
  'Thủ quỹ uy tín',
  'Hệ tâm linh',
];

export default function SettingsScreen() {
  const router = useRouter();
  const { token, user, setUser, signOut } = useAuth();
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
      Alert.alert(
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
      Alert.alert('Thiếu tên', 'Vui lòng nhập tên hiển thị của bạn.');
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
      if (token && token !== 'demo-token' && user) {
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
    Alert.alert('Đăng xuất', 'Bạn có chắc muốn thoát khỏi tài khoản này không?', [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ZONE 1: Personal Profile Hero Card */}
        <Animated.View entering={FadeInDown.duration(260).springify()} style={[styles.profileCard, cardShadow]}>
          <View style={styles.profileTop}>
            <Pressable sfx="pop" style={styles.avatarWrap} onPress={openEditProfile}>
              <UserAvatar
                name={user?.name || 'Nguyễn Văn An'}
                avatarUrl={user?.avatarUrl}
                size={68}
                radius={22}
                fontSize={26}
              />
              <View style={styles.avatarCameraBadge}>
                <Ionicons name="camera" size={13} color={Theme.text} />
              </View>
            </Pressable>

            <View style={styles.profileInfo}>
              <Text style={styles.userName} numberOfLines={1} ellipsizeMode="tail">
                {user?.name || 'Nguyễn Văn An'}
              </Text>
              <Text style={styles.userEmail} numberOfLines={1} ellipsizeMode="tail">
                {user?.email || 'an@splitmate.vn'}
              </Text>
              {user?.bio ? (
                <View style={styles.bioPill}>
                  <Text style={styles.bioText} numberOfLines={1}>
                    {user.bio}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Ionicons name="call-outline" size={14} color={Theme.primaryDark} />
              <Text style={styles.metaText} numberOfLines={1}>
                {user?.phoneNumber || 'Chưa thêm SĐT / Momo'}
              </Text>
            </View>
          </View>

          <Pressable
            sfx="pop"
            style={({ pressed }) => [styles.editMainBtn, pressed && styles.pressed]}
            onPress={openEditProfile}
          >
            <Ionicons name="create-outline" size={17} color="#FFFFFF" />
            <Text style={styles.editMainBtnText}>Chỉnh sửa thông tin & Ảnh đại diện</Text>
          </Pressable>
        </Animated.View>

        {/* ZONE 2: App Preferences & Quick Shortcuts */}
        <Animated.View entering={FadeInDown.delay(60).duration(280).springify()} style={[styles.sectionCard, cardShadow]}>
          <Text style={styles.sectionTitle}>Tuỳ chỉnh ứng dụng</Text>

          <View style={styles.settingRow}>
            <View style={[styles.settingIconBox, { backgroundColor: Theme.champagne100 }]}>
              <Ionicons
                name={soundEnabled ? 'volume-high' : 'volume-mute'}
                size={18}
                color={Theme.champagne600}
              />
            </View>
            <View style={styles.settingTextCol}>
              <Text style={styles.settingLabel}>Âm thanh hiệu ứng</Text>
              <Text style={styles.settingSub}>
                Tiếng bấm nút & vòng quay may mắn
              </Text>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={toggleSound}
              trackColor={{ false: Theme.border, true: Theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.divider} />

          <Pressable
            sfx="pop"
            style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
            onPress={() => router.push('/(tabs)/bank')}
          >
            <View style={[styles.settingIconBox, { backgroundColor: Theme.primaryLight }]}>
              <Ionicons name="qr-code-outline" size={18} color={Theme.primaryDark} />
            </View>
            <View style={styles.settingTextCol}>
              <Text style={styles.settingLabel}>Ngân hàng & VietQR</Text>
              <Text style={styles.settingSub} numberOfLines={1}>
                {user?.bankShortName && user?.bankAccountNo
                  ? `${user.bankShortName} • ${user.bankAccountNo}`
                  : 'Thiết lập tài khoản nhận tiền'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Theme.textLight} />
          </Pressable>
        </Animated.View>

        {/* ZONE 3: Account & Session */}
        <Animated.View entering={FadeInDown.delay(110).duration(280).springify()} style={[styles.sectionCard, cardShadow]}>
          <Text style={styles.sectionTitle}>Tài khoản</Text>

          <View style={styles.settingRow}>
            <View style={[styles.settingIconBox, { backgroundColor: '#E0F2FE' }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={Theme.trustBlue} />
            </View>
            <View style={styles.settingTextCol}>
              <Text style={styles.settingLabel}>Chế độ đăng nhập</Text>
              <Text style={styles.settingSub} numberOfLines={1}>
                {token === 'demo-token' ? 'Chế độ Demo (Offline + AI)' : 'Tài khoản đồng bộ Server'}
              </Text>
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.pressed]}
            onPress={handleConfirmSignOut}
          >
            <Ionicons name="log-out-outline" size={18} color={Theme.error} />
            <Text style={styles.logoutBtnText}>Đăng xuất tài khoản</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={showEditProfile} transparent animationType="fade">
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Animated.View entering={ZoomIn.springify()} style={[styles.editModalCard, cardShadow]}>
            <View style={styles.editModalHeader}>
              <Text style={styles.editModalTitle}>Chỉnh sửa hồ sơ</Text>
              <Pressable hitSlop={8} onPress={() => setShowEditProfile(false)} style={styles.modalCloseIconBtn}>
                <Ionicons name="close" size={18} color={Theme.textMuted} />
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
                    style={({ pressed }) => [styles.avatarActionBtn, pressed && styles.pressed]}
                    onPress={() => pickAvatar(true)}
                  >
                    <Ionicons name="camera-outline" size={15} color={Theme.primaryDark} />
                    <Text style={styles.avatarActionText}>Chụp ảnh</Text>
                  </Pressable>
                  <Pressable
                    sfx="pop"
                    style={({ pressed }) => [styles.avatarActionBtn, pressed && styles.pressed]}
                    onPress={() => pickAvatar(false)}
                  >
                    <Ionicons name="images-outline" size={15} color={Theme.champagne600} />
                    <Text style={[styles.avatarActionText, { color: Theme.champagne600 }]}>Thư viện</Text>
                  </Pressable>
                  {editAvatarUrl ? (
                    <Pressable
                      sfx="tap"
                      style={({ pressed }) => [styles.avatarRemoveBtn, pressed && styles.pressed]}
                      onPress={() => setEditAvatarUrl(undefined)}
                    >
                      <Ionicons name="trash-outline" size={15} color={Theme.error} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Tên hiển thị</Text>
                <TextInput
                  style={styles.input}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Nhập tên của bạn"
                  placeholderTextColor={Theme.textLight}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Số điện thoại / Momo</Text>
                <TextInput
                  style={[styles.input, styles.tabular]}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  keyboardType="phone-pad"
                  placeholder="VD: 0901 234 567"
                  placeholderTextColor={Theme.textLight}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Biệt danh / Bio vui</Text>
                <TextInput
                  style={styles.input}
                  value={editBio}
                  onChangeText={setEditBio}
                  maxLength={60}
                  placeholder="VD: Pay trong 3s, Chủ tịch kèo nhậu..."
                  placeholderTextColor={Theme.textLight}
                />
                <View style={styles.presetWrap}>
                  {BIO_PRESETS.map((preset) => (
                    <Pressable
                      key={preset}
                      sfx="pop"
                      style={[styles.presetChip, editBio === preset && styles.presetChipActive]}
                      onPress={() => setEditBio(preset)}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          editBio === preset && styles.presetChipTextActive,
                        ]}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.readonlyEmailBox}>
                <Ionicons name="mail-outline" size={15} color={Theme.textMuted} />
                <Text style={styles.readonlyEmailText} numberOfLines={1}>
                  {user?.email || 'an@splitmate.vn'}
                </Text>
                <View style={styles.verifiedTag}>
                  <Text style={styles.verifiedTagText}>Đã xác thực</Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.editModalActions}>
              <Pressable style={styles.cancelEditBtn} onPress={() => setShowEditProfile(false)}>
                <Text style={styles.cancelEditText}>Huỷ</Text>
              </Pressable>
              <Pressable
                sfx="none"
                style={({ pressed }) => [styles.confirmEditBtn, pressed && styles.pressed]}
                onPress={handleSaveProfile}
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={17} color="#FFFFFF" />
                    <Text style={styles.confirmEditText}>Lưu hồ sơ</Text>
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 14, paddingBottom: 108 },
  profileCard: {
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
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
    backgroundColor: Theme.champagne300,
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
  userName: { fontSize: 18, fontWeight: '900', color: Theme.text },
  userEmail: { fontSize: 12, fontWeight: '600', color: Theme.textMuted },
  bioPill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: Theme.champagne100,
  },
  bioText: { fontSize: 11, fontWeight: '800', color: Theme.champagne600 },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1.5,
    borderTopColor: Theme.border,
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
    fontWeight: '700',
    color: Theme.textMuted,
  },
  editMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Theme.champagne600,
    borderBottomWidth: 3,
    borderBottomColor: '#5B21B6',
    paddingVertical: 12,
    borderRadius: 16,
  },
  editMainBtnText: { fontSize: 13, fontWeight: '900', color: '#FFFFFF' },
  sectionCard: {
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: Theme.text },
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
  settingLabel: { fontSize: 14, fontWeight: '800', color: Theme.text },
  settingSub: { fontSize: 12, fontWeight: '600', color: Theme.textMuted },
  divider: {
    height: 1.5,
    backgroundColor: Theme.border,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FEE2E2',
    paddingVertical: 13,
    borderRadius: 16,
    marginTop: 2,
  },
  logoutBtnText: { fontSize: 14, fontWeight: '900', color: Theme.error },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  editModalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: Theme.card,
    borderRadius: 28,
    padding: 18,
    gap: 12,
  },
  editModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editModalTitle: { fontSize: 18, fontWeight: '900', color: Theme.text },
  modalCloseIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: Theme.background,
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
    borderWidth: 1.5,
    borderColor: Theme.border,
    backgroundColor: Theme.background,
  },
  avatarActionText: { fontSize: 12, fontWeight: '800', color: Theme.primaryDark },
  avatarRemoveBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputGroup: { gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  input: {
    borderWidth: 2,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
    color: Theme.text,
    backgroundColor: Theme.background,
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
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
  },
  presetChipActive: {
    backgroundColor: Theme.champagne100,
    borderColor: Theme.champagne600,
  },
  presetChipText: { fontSize: 11, fontWeight: '700', color: Theme.textMuted },
  presetChipTextActive: { color: Theme.champagne600 },
  readonlyEmailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
  },
  readonlyEmailText: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  verifiedTag: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: Theme.primaryLight,
  },
  verifiedTagText: { fontSize: 10, fontWeight: '800', color: Theme.primaryDark },
  editModalActions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  cancelEditBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: Theme.background,
    alignItems: 'center',
  },
  cancelEditText: { fontSize: 14, fontWeight: '800', color: Theme.textMuted },
  confirmEditBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmEditText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  pressed: { opacity: 0.85 },
});
