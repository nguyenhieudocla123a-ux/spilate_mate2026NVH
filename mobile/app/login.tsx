import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { cardShadow, Theme } from '@/constants/Theme';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp, signInDemo } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim() || (isRegister && !name.trim())) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền đầy đủ thông tin');
      return;
    }
    try {
      setLoading(true);
      if (isRegister) {
        await signUp(name.trim(), email.trim(), password);
      } else {
        await signIn(email.trim(), password);
      }
      router.replace('/(tabs)');
    } catch (e: unknown) {
      Alert.alert(
        'Không thể đăng nhập',
        e instanceof Error ? e.message : 'Kiểm tra lại kết nối hoặc dùng chế độ Demo'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = () => {
    signInDemo();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Brand Header */}
        <View style={styles.brandWrap}>
          <View style={styles.logoBox}>
            <Ionicons name="wallet" size={34} color="#FFFFFF" />
          </View>
          <Text style={styles.brandTitle}>SplitMate</Text>
          <Text style={styles.brandSub}>Chia tiền nhóm siêu vui • Quét VietQR cái rụp</Text>
        </View>

        {/* Auth Card */}
        <View style={[styles.card, cardShadow]}>
          <View style={styles.modeSwitch}>
            <Pressable
              style={[styles.modeTab, !isRegister && styles.modeTabActive]}
              onPress={() => setIsRegister(false)}
            >
              <Text style={[styles.modeText, !isRegister && styles.modeTextActive]}>Đăng nhập</Text>
            </Pressable>
            <Pressable
              style={[styles.modeTab, isRegister && styles.modeTabActive]}
              onPress={() => setIsRegister(true)}
            >
              <Text style={[styles.modeText, isRegister && styles.modeTextActive]}>Đăng ký</Text>
            </Pressable>
          </View>

          {isRegister ? (
            <View style={styles.field}>
              <Text style={styles.label}>Họ và tên</Text>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={18} color={Theme.textMuted} />
                <TextInput
                  style={styles.input}
                  placeholder="Nguyễn Văn An"
                  placeholderTextColor={Theme.textMuted}
                  value={name}
                  onChangeText={setName}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={Theme.textMuted} />
              <TextInput
                style={styles.input}
                placeholder="an@splitmate.vn"
                placeholderTextColor={Theme.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Mật khẩu</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={Theme.textMuted} />
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={Theme.textMuted}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
            </View>
          </View>

          <Pressable
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}
              </Text>
            )}
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>hoặc</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
            onPress={handleDemo}
          >
            <Ionicons name="flash-outline" size={18} color={Theme.primary} />
            <Text style={styles.demoBtnText}>Trải nghiệm nhanh (Chế độ Demo)</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 24 },
  brandWrap: { alignItems: 'center', gap: 8 },
  logoBox: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: Theme.cardDark,
    borderBottomWidth: 5,
    borderBottomColor: '#5B21B6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 30, fontWeight: '900', color: Theme.text, letterSpacing: -0.5 },
  brandSub: { fontSize: 13, color: Theme.textMuted, fontWeight: '600' },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 20,
    gap: 14,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: Theme.background,
    borderRadius: 12,
    padding: 4,
  },
  modeTab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  modeTabActive: { backgroundColor: Theme.card },
  modeText: { fontSize: 13, fontWeight: '600', color: Theme.textMuted },
  modeTextActive: { color: Theme.text, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Theme.textMuted },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: Theme.background,
    height: 46,
  },
  input: { flex: 1, fontSize: 14, color: Theme.text },
  primaryBtn: {
    backgroundColor: Theme.primary,
    borderBottomWidth: 4,
    borderBottomColor: Theme.primaryDark,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: Theme.border },
  dividerText: { fontSize: 12, color: Theme.textMuted },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Theme.primary,
    backgroundColor: Theme.primaryLight,
  },
  demoBtnText: { color: Theme.primaryDark, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});
