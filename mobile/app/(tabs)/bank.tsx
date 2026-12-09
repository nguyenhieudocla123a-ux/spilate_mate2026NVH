import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { cardShadow, Theme, VIETNAM_BANKS } from '@/constants/Theme';

export default function BankSetupScreen() {
  const { token, user, setUser, signOut } = useAuth();
  const [selectedBin, setSelectedBin] = useState(user?.bankBin || '970436');
  const [accountNo, setAccountNo] = useState(user?.bankAccountNo || '1012345678');
  const [accountName, setAccountName] = useState(user?.bankAccountName || 'NGUYEN VAN AN');

  const selectedBank = VIETNAM_BANKS.find((b) => b.bin === selectedBin) || VIETNAM_BANKS[0];

  const handleSave = async () => {
    if (!accountNo.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập số tài khoản');
      return;
    }

    if (token && token !== 'demo-token' && user) {
      try {
        const updated = await api.updateBank(token, user.id, {
          bankBin: selectedBank.bin,
          bankShortName: selectedBank.shortName,
          bankAccountNo: accountNo.trim(),
          bankAccountName: accountName.trim().toUpperCase(),
        });
        setUser(updated);
      } catch (e: unknown) {
        Alert.alert('Lỗi lưu', e instanceof Error ? e.message : 'Không thể kết nối server');
        return;
      }
    } else if (user) {
      setUser({
        ...user,
        bankBin: selectedBank.bin,
        bankShortName: selectedBank.shortName,
        bankAccountNo: accountNo.trim(),
        bankAccountName: accountName.trim().toUpperCase(),
      });
    }

    Alert.alert('Thành công', `Đã lưu tài khoản ${selectedBank.shortName} - ${accountNo} để sinh VietQR!`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Header */}
      <Animated.View entering={FadeInDown.duration(280).springify()} style={[styles.profileCard, cardShadow]}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user?.name || 'A')[0]}</Text>
        </View>
        <View style={styles.flex1}>
          <Text style={styles.userName}>{user?.name || 'Người dùng'}</Text>
          <Text style={styles.userEmail}>{user?.email || 'user@splitmate.vn'}</Text>
        </View>
      </Animated.View>

      {/* Bank Form */}
      <Animated.View entering={FadeInDown.delay(70).duration(300).springify()} style={[styles.card, cardShadow]}>
        <View style={styles.cardHeader}>
          <Ionicons name="card-outline" size={18} color={Theme.primary} />
          <Text style={styles.sectionTitle}>Tài khoản nhận tiền (VietQR)</Text>
        </View>
        <Text style={styles.helper}>
          Khi bạn bè trả nợ cho bạn, SplitMate dùng thông tin này để tạo mã VietQR động miễn phí.
        </Text>

        <Text style={styles.label}>Chọn ngân hàng</Text>
        <View style={styles.bankGrid}>
          {VIETNAM_BANKS.map((bank) => {
            const active = bank.bin === selectedBin;
            return (
              <Pressable
                key={bank.bin}
                style={({ pressed }) => [
                  styles.bankChip,
                  active && styles.bankChipActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setSelectedBin(bank.bin)}
              >
                <Text style={[styles.bankChipText, active && styles.bankChipTextActive]}>
                  {bank.shortName}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Số tài khoản ({selectedBank.name})</Text>
        <TextInput
          style={styles.input}
          value={accountNo}
          onChangeText={setAccountNo}
          placeholder="Nhập số tài khoản"
          placeholderTextColor={Theme.textMuted}
        />

        <Text style={styles.label}>Tên chủ tài khoản</Text>
        <TextInput
          style={styles.input}
          value={accountName}
          onChangeText={setAccountName}
          autoCapitalize="characters"
          placeholder="VD: NGUYEN VAN AN"
          placeholderTextColor={Theme.textMuted}
        />

        <Pressable
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
          onPress={handleSave}
        >
          <Text style={styles.saveBtnText}>Lưu thông tin VietQR</Text>
        </Pressable>
      </Animated.View>

      {/* Sign out */}
      <Pressable
        style={({ pressed }) => [styles.logoutBtn, pressed && styles.pressed]}
        onPress={signOut}
      >
        <Ionicons name="log-out-outline" size={18} color={Theme.error} />
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </Pressable>
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 14, paddingBottom: 108 },
  flex1: { flex: 1 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Theme.card,
    padding: 16,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Theme.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Theme.cardDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: Theme.champagne300, fontSize: 18, fontWeight: '800' },
  userName: { fontSize: 16, fontWeight: '700', color: Theme.text },
  userEmail: { fontSize: 13, color: Theme.textMuted },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 16,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Theme.text },
  helper: { fontSize: 12, color: Theme.textMuted, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600', color: Theme.textMuted, marginTop: 4 },
  bankGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bankChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    backgroundColor: Theme.background,
  },
  bankChipActive: { backgroundColor: Theme.cardDark, borderColor: Theme.cardDark },
  bankChipText: { fontSize: 13, fontWeight: '700', color: Theme.ink700 },
  bankChipTextActive: { color: Theme.champagne300 },
  input: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Theme.text,
    backgroundColor: Theme.background,
  },
  saveBtn: {
    backgroundColor: Theme.primary,
    borderBottomWidth: 4,
    borderBottomColor: Theme.primaryDark,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Theme.card,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 13,
    borderRadius: 12,
  },
  logoutText: { color: Theme.error, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});
