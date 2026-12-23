import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Reanimated, {
  Easing as ReanimatedEasing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path as SvgPath,
  RadialGradient as SvgRadialGradient,
  Stop as SvgStop,
} from 'react-native-svg';

import { GoogleLogo } from '@/components/GoogleLogo';
import { LucianButton, LucianSegmentedControl } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { MascotMood, SplitMateMascot } from '@/components/SplitMateMascot';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api } from '@/services/api';
import { playSfx } from '@/services/sound';

const HERO_CAT_SIZE = 136;
const HERO_CAT_FULL = require('@/assets/images/cat-hero-full.png');
const HERO_CAT_EYES_CLOSED = require('@/assets/images/cat-hero-eyes-closed.png');

const ORBIT_ICONS = {
  coffee: require('@/assets/images/orbit-coffee.png'),
  coin: require('@/assets/images/orbit-coin.png'),
  qr: require('@/assets/images/orbit-qr.png'),
  pizza: require('@/assets/images/orbit-pizza.png'),
  ticket: require('@/assets/images/orbit-ticket.png'),
  bag: require('@/assets/images/orbit-bag.png'),
};

const ORBIT_CX = 155;
const ORBIT_CY = 82;
const ORBIT_RX = 114;
const ORBIT_RY = 80;

const ORBIT_ITEMS: Array<{
  key: string;
  source: keyof typeof ORBIT_ICONS;
  angleDeg: number;
  size: number;
  rotate: string;
}> = [
  { key: 'coffee', source: 'coffee', angleDeg: -130, size: 38, rotate: '-10deg' },
  { key: 'qr-top', source: 'qr', angleDeg: -72, size: 30, rotate: '12deg' },
  { key: 'pizza', source: 'pizza', angleDeg: -34, size: 40, rotate: '14deg' },
  { key: 'ticket', source: 'ticket', angleDeg: 4, size: 40, rotate: '10deg' },
  { key: 'bag', source: 'bag', angleDeg: 40, size: 40, rotate: '8deg' },
  { key: 'qr-bot', source: 'qr', angleDeg: 142, size: 32, rotate: '-12deg' },
  { key: 'coin', source: 'coin', angleDeg: 180, size: 36, rotate: '-12deg' },
];

function GoldSparkle({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <SvgRadialGradient id="goldStarGlow" cx="50%" cy="50%" r="50%">
          <SvgStop offset="0%" stopColor="#FEF08A" stopOpacity="0.9" />
          <SvgStop offset="55%" stopColor="#FACC15" stopOpacity="0.35" />
          <SvgStop offset="100%" stopColor="#FACC15" stopOpacity="0" />
        </SvgRadialGradient>
      </Defs>
      <SvgCircle cx="12" cy="12" r="11" fill="url(#goldStarGlow)" />
      <SvgPath
        d="M12 2.5 L14.1 9.9 L21.5 12 L14.1 14.1 L12 21.5 L9.9 14.1 L2.5 12 L9.9 9.9 Z"
        fill="#FDE047"
        stroke="#F59E0B"
        strokeWidth="0.6"
      />
    </Svg>
  );
}

function extractFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message);
    if (parsed?.message) return String(parsed.message);
  } catch {
    // Plain error string
  }
  return err.message || fallback;
}

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'abc12345',
  'iloveyou1',
  'admin123',
  'splitmate123',
]);

function evaluatePassword(pw: string) {
  const hasMinLen = pw.length >= 8 && pw.length <= 72;
  const hasLetterAndNumber = /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const hasBonus = /[A-Z]/.test(pw) && /[^A-Za-z0-9]/.test(pw);
  const isCommon = COMMON_WEAK_PASSWORDS.has(pw.trim().toLowerCase());
  const isValid = hasMinLen && hasLetterAndNumber && !isCommon;

  let score = 0;
  if (pw.length > 0) {
    if (hasMinLen) score += 1;
    if (hasLetterAndNumber) score += 1;
    if (hasBonus || /[A-Z]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
    if (isCommon) score = 1;
  }

  const label =
    pw.length === 0
      ? ''
      : isCommon
        ? 'Quá dễ đoán'
        : score >= 3 && hasMinLen && hasLetterAndNumber
          ? 'Mạnh'
          : score >= 2 && hasMinLen
            ? 'Trung bình'
            : 'Yếu';

  const color =
    score >= 3 && isValid
      ? '#10B981'
      : score >= 2 && !isCommon
        ? '#F59E0B'
        : '#EF4444';

  return { hasMinLen, hasLetterAndNumber, hasBonus, isCommon, isValid, score, label, color };
}

function PasswordStrengthMeter({
  password,
  textMuted,
  trackBg,
}: {
  password: string;
  textMuted: string;
  trackBg: string;
}) {
  if (!password) return null;
  const check = evaluatePassword(password);
  const activeBars = check.isCommon ? 1 : Math.max(1, check.score);

  const items = [
    { ok: check.hasMinLen, label: '8+ ký tự' },
    { ok: check.hasLetterAndNumber, label: 'Chữ & số' },
    { ok: check.hasBonus, label: 'Hoa & ký tự đặc biệt' },
  ];

  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {[1, 2, 3].map((step) => (
            <View
              key={step}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 99,
                backgroundColor: step <= activeBars ? check.color : trackBg,
              }}
            />
          ))}
        </View>
        <Text style={{ fontSize: 11, fontWeight: '700', color: check.color, minWidth: 68, textAlign: 'right' }}>
          {check.label}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map((it) => (
          <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: it.ok ? '#10B981' : trackBg,
              }}
            />
            <Text style={{ fontSize: 11, color: it.ok ? '#10B981' : textMuted, fontWeight: it.ok ? '600' : '400' }}>
              {it.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp, signInGoogle } = useAuth();
  const { colors, isDark, shadowStyle } = useAppTheme();

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authMood, setAuthMood] = useState<MascotMood>('idle');
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  // Forgot Password + OTP modal state
  const [forgotVisible, setForgotVisible] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'newpass'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMood, setForgotMood] = useState<MascotMood>('idle');
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Matey eye-blink, breathe & floating food/sticker animations
  const floatA = useRef(new Animated.Value(0)).current;
  const floatB = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const blinkOpacity = useSharedValue(0);
  const catBreathe = useSharedValue(0);

  useEffect(() => {
    blinkOpacity.value = 0;
    blinkOpacity.value = withRepeat(
      withSequence(
        withDelay(
          2200,
          withTiming(1, { duration: 75, easing: ReanimatedEasing.out(ReanimatedEasing.cubic) }),
        ),
        withDelay(
          85,
          withTiming(0, { duration: 95, easing: ReanimatedEasing.in(ReanimatedEasing.cubic) }),
        ),
        withDelay(
          1800,
          withTiming(1, { duration: 70, easing: ReanimatedEasing.out(ReanimatedEasing.cubic) }),
        ),
        withDelay(
          75,
          withTiming(0, { duration: 85, easing: ReanimatedEasing.in(ReanimatedEasing.cubic) }),
        ),
        withDelay(
          110,
          withTiming(1, { duration: 70, easing: ReanimatedEasing.out(ReanimatedEasing.cubic) }),
        ),
        withDelay(
          80,
          withTiming(0, { duration: 90, easing: ReanimatedEasing.in(ReanimatedEasing.cubic) }),
        ),
      ),
      -1,
      false,
    );

    catBreathe.value = 0;
    catBreathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1350, easing: ReanimatedEasing.inOut(ReanimatedEasing.sin) }),
        withTiming(0, { duration: 1350, easing: ReanimatedEasing.inOut(ReanimatedEasing.sin) }),
      ),
      -1,
      false,
    );
  }, [blinkOpacity, catBreathe]);

  const catBlinkStyle = useAnimatedStyle(() => ({
    opacity: blinkOpacity.value,
  }));

  const catBreatheStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (0.5 - catBreathe.value) * 3 },
      { rotate: `${(catBreathe.value - 0.5) * 2.6}deg` },
      { scaleY: 0.99 + catBreathe.value * 0.025 },
    ],
  }));

  useEffect(() => {
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(floatA, {
          toValue: 1,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatA, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(floatB, {
          toValue: 1,
          duration: 2500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatB, {
          toValue: 0,
          duration: 2500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const loopPulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loopA.start();
    loopB.start();
    loopPulse.start();
    return () => {
      loopA.stop();
      loopB.stop();
      loopPulse.stop();
    };
  }, [floatA, floatB, pulseAnim]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const openForgotModal = () => {
    Keyboard.dismiss();
    setForgotLoading(false);
    setForgotEmail(email.trim());
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setDevOtpHint(null);
    setForgotStep('email');
    setForgotMood('idle');
    setForgotMsg(null);
    setForgotVisible(true);
  };

  const handleSendOtp = async () => {
    const target = forgotEmail.trim().toLowerCase();
    if (!target || !target.includes('@')) {
      setForgotMood('error');
      setForgotMsg('Vui lòng nhập email hợp lệ.');
      return;
    }
    try {
      setForgotLoading(true);
      setForgotMood('loading');
      setForgotMsg('Matey đang gửi mã OTP tới email...');
      const res = await api.forgotPassword(target);
      setForgotMood('success');
      setForgotMsg(res.message);
      setDevOtpHint(res.devMode && res.devOtp ? res.devOtp : null);
      setResendCooldown(45);
      setForgotStep('otp');
      playSfx('pop');
    } catch (e: unknown) {
      setForgotMood('error');
      setForgotMsg(extractFriendlyError(e, 'Không gửi được mã OTP.'));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otpCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setForgotMood('error');
      setForgotMsg('Mã OTP phải gồm đúng 6 chữ số.');
      return;
    }
    try {
      setForgotLoading(true);
      setForgotMood('loading');
      setForgotMsg('Đang kiểm tra mã OTP...');
      const res = await api.verifyResetOtp(forgotEmail.trim().toLowerCase(), code);
      if (res.valid) {
        setForgotMood('success');
        setForgotMsg(res.message);
        setForgotStep('newpass');
        playSfx('success');
      }
    } catch (e: unknown) {
      setForgotMood('error');
      setForgotMsg(extractFriendlyError(e, 'Mã OTP không đúng hoặc đã hết hạn.'));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const pwCheck = evaluatePassword(newPassword);
    if (!pwCheck.isValid) {
      setForgotMood('error');
      setForgotMsg(
        pwCheck.isCommon
          ? 'Mật khẩu quá dễ đoán, vui lòng chọn mật khẩu khác.'
          : 'Mật khẩu mới cần 8–72 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotMood('error');
      setForgotMsg('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    try {
      setForgotLoading(true);
      setForgotMood('loading');
      setForgotMsg('Đang cập nhật mật khẩu mới...');
      await api.resetPassword(forgotEmail.trim().toLowerCase(), otpCode.trim(), newPassword);
      playSfx('success');
      setEmail(forgotEmail.trim().toLowerCase());
      setPassword('');
      setForgotVisible(false);
      setAuthMood('success');
      setAuthMsg('Đổi mật khẩu thành công! Bạn đăng nhập với mật khẩu mới nhé.');
    } catch (e: unknown) {
      setForgotMood('error');
      setForgotMsg(extractFriendlyError(e, 'Không đặt lại được mật khẩu.'));
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim() || (isRegister && !name.trim())) {
      setAuthMood('error');
      setAuthMsg('Vui lòng điền đầy đủ họ tên, email và mật khẩu.');
      return;
    }
    if (isRegister) {
      const pwCheck = evaluatePassword(password);
      if (!pwCheck.isValid) {
        setAuthMood('error');
        setAuthMsg(
          pwCheck.isCommon
            ? 'Mật khẩu quá dễ đoán, vui lòng chọn mật khẩu khác.'
            : 'Mật khẩu cần 8–72 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số.'
        );
        return;
      }
    }
    if (isRegister && !acceptedTerms) {
      setAuthMood('error');
      setAuthMsg('Vui lòng tích đồng ý với Điều khoản sử dụng & Chính sách bảo mật.');
      return;
    }
    try {
      setLoading(true);
      setAuthMood('loading');
      setAuthMsg(isRegister ? 'Matey đang tạo tài khoản mới...' : 'Matey đang xác thực đăng nhập...');
      if (isRegister) {
        await signUp(name.trim(), email.trim(), password);
      } else {
        await signIn(email.trim(), password);
      }
      setAuthMood('success');
      setAuthMsg('Đăng nhập thành công! Chờ chút nha...');
      playSfx('success');
      setTimeout(() => router.replace('/(tabs)'), 450);
    } catch (e: unknown) {
      setAuthMood('error');
      setAuthMsg(extractFriendlyError(e, 'Kiểm tra lại kết nối tới máy chủ'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      setLoading(true);
      setAuthMood('loading');
      setAuthMsg('Matey đang xác thực với Google...');
      await signInGoogle();
      setAuthMood('success');
      setAuthMsg('Đăng nhập Google thành công!');
      playSfx('success');
      setTimeout(() => router.replace('/(tabs)'), 450);
    } catch (e: unknown) {
      setAuthMood('error');
      setAuthMsg(extractFriendlyError(e, 'Không đăng nhập được bằng Google'));
    } finally {
      setLoading(false);
    }
  };

  const feedbackBoxBg = (mood: MascotMood) => {
    if (mood === 'error') {
      return isDark ? 'rgba(251, 113, 133, 0.14)' : '#FEE2E2';
    }
    if (mood === 'success') {
      return colors.primaryLight;
    }
    return colors.champagne100;
  };

  const feedbackTextColor = (mood: MascotMood) => {
    if (mood === 'error') return colors.error;
    if (mood === 'success') return colors.primaryDark;
    return colors.champagne600;
  };

  const cardSurfaceStyle = {
    backgroundColor: isDark ? colors.card : 'rgba(255, 255, 255, 0.94)',
    borderColor: isDark ? colors.border : 'rgba(124, 58, 237, 0.10)',
  };

  const inputRowThemeStyle = {
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.safeArea}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Top Utility Bar */}
            <View style={styles.topUtilityRow}>
              <ThemeToggleButton size={38} />
            </View>

            {/* Hero Zone: Blinking/Breathing Matey + Floating Food & Expense Stickers (Theme-Synced) */}
            <View style={styles.brandWrap}>
              <View style={styles.orbitStage}>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitHalo,
                    {
                      transform: [
                        {
                          scale: pulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.96, 1.04],
                          }),
                        },
                      ],
                      opacity: pulseAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.88, 1],
                      }),
                    },
                  ]}
                >
                  <Svg width="100%" height="100%" viewBox="0 0 200 200">
                    <Defs>
                      <SvgLinearGradient id="catBubbleLinear" x1="0.15" y1="0" x2="0.85" y2="1">
                        <SvgStop
                          offset="0%"
                          stopColor={isDark ? '#2DD4BF' : '#7C3AED'}
                          stopOpacity={isDark ? '0.09' : '0.18'}
                        />
                        <SvgStop
                          offset="100%"
                          stopColor={isDark ? '#8B5CF6' : '#0D9488'}
                          stopOpacity={isDark ? '0.12' : '0.16'}
                        />
                      </SvgLinearGradient>
                      <SvgLinearGradient id="catBubbleRim" x1="0.5" y1="0" x2="0.5" y2="1">
                        <SvgStop
                          offset="0%"
                          stopColor={isDark ? '#2DD4BF' : '#7C3AED'}
                          stopOpacity={isDark ? '0.45' : '0.42'}
                        />
                        <SvgStop
                          offset="65%"
                          stopColor={isDark ? '#A78BFA' : '#10B981'}
                          stopOpacity={isDark ? '0.24' : '0.26'}
                        />
                        <SvgStop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </SvgLinearGradient>
                    </Defs>
                    <SvgCircle cx="100" cy="100" r="86" fill="url(#catBubbleLinear)" />
                    <SvgCircle
                      cx="100"
                      cy="100"
                      r="86"
                      fill="none"
                      stroke="url(#catBubbleRim)"
                      strokeWidth="1.8"
                    />
                  </Svg>
                </Animated.View>

                {/* Twinkling Golden Yellow 4-Point Stars */}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 22,
                      left: 24,
                      transform: [
                        {
                          scale: pulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.85, 1.15],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <GoldSparkle size={18} />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 82,
                      left: 56,
                      transform: [
                        {
                          scale: floatA.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1.1, 0.8],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <GoldSparkle size={13} />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 28,
                      right: 26,
                      transform: [
                        {
                          scale: floatB.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.82, 1.14],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <GoldSparkle size={14} />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      bottom: 52,
                      right: 16,
                      transform: [
                        {
                          scale: pulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1.12, 0.84],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <GoldSparkle size={16} />
                </Animated.View>

                {/* Floating Food, Drink, Ticket, Shopping & QR Stickers around Matey */}
                {ORBIT_ITEMS.map((item, idx) => {
                  const rad = (item.angleDeg * Math.PI) / 180;
                  const left = ORBIT_CX + ORBIT_RX * Math.cos(rad) - item.size / 2;
                  const top = ORBIT_CY + ORBIT_RY * Math.sin(rad) - item.size / 2;
                  const driver = idx % 2 === 0 ? floatA : floatB;
                  const dir = idx % 3 === 0 ? 1 : -1;
                  const translateY = driver.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-5 * dir, 5 * dir],
                  });
                  const sway = driver.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['-4deg', '4deg'],
                  });
                  return (
                    <Animated.Image
                      key={item.key}
                      source={ORBIT_ICONS[item.source]}
                      style={[
                        styles.orbitSticker,
                        {
                          left,
                          top,
                          width: item.size,
                          height: item.size,
                          transform: [{ translateY }, { rotate: item.rotate }, { rotate: sway }],
                        },
                      ]}
                      resizeMode="contain"
                    />
                  );
                })}

                {/* Blinking & Breathing Matey */}
                <Reanimated.View style={[styles.catHeroStage, catBreatheStyle]}>
                  <Image source={HERO_CAT_FULL} style={styles.catHeroImg} resizeMode="contain" />
                  <Reanimated.Image
                    source={HERO_CAT_EYES_CLOSED}
                    style={[styles.catHeroImg, styles.catEyesOverlay, catBlinkStyle]}
                    resizeMode="contain"
                  />
                </Reanimated.View>
              </View>

              <Text style={styles.wordmarkText}>
                <Text style={{ color: isDark ? '#2DD4BF' : '#00A87E' }}>Split</Text>
                <Text style={{ color: isDark ? '#FFFFFF' : '#191F28' }}>Mate</Text>
              </Text>

              <View
                style={[
                  styles.taglinePill,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.82)',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(124, 58, 237, 0.14)',
                  },
                ]}
              >
                <Text style={[styles.taglineText, { color: isDark ? '#E2E8F0' : '#334155' }]}>
                  Chia bill nhóm • Quay chốt kèo • VietQR
                </Text>
              </View>
            </View>

            {/* Glassmorphism Auth Card */}
            <View style={[styles.card, cardSurfaceStyle, shadowStyle]}>
              <View
                pointerEvents="none"
                style={[
                  styles.cardTopHighlight,
                  {
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.16)'
                      : 'rgba(255, 255, 255, 0.90)',
                  },
                ]}
              />

              <LucianSegmentedControl
                options={[
                  { value: 'login', label: 'Đăng nhập', icon: 'log-in-outline' },
                  { value: 'register', label: 'Đăng ký', icon: 'person-add-outline' },
                ]}
                value={isRegister ? 'register' : 'login'}
                onChange={(val) => {
                  setIsRegister(val === 'register');
                  setAuthMsg(null);
                  setAuthMood('idle');
                }}
                accent="violet"
              />

              {isRegister ? (
                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Họ và tên</Text>
                  <View style={[styles.inputRow, inputRowThemeStyle]}>
                    <Ionicons name="person-outline" size={18} color={colors.textMuted} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Nguyễn Văn An"
                      placeholderTextColor={colors.textLight}
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Email</Text>
                <View style={[styles.inputRow, inputRowThemeStyle]}>
                  <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="an@splitmate.vn"
                    placeholderTextColor={colors.textLight}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Mật khẩu</Text>
                <View style={[styles.inputRow, inputRowThemeStyle]}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="••••••••"
                    placeholderTextColor={colors.textLight}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                  />
                  <Pressable hitSlop={8} onPress={() => setShowPassword((prev) => !prev)}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>
                </View>
                {isRegister ? (
                  <PasswordStrengthMeter
                    password={password}
                    textMuted={colors.textMuted}
                    trackBg={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)'}
                  />
                ) : (
                  <View style={styles.forgotLinkRow}>
                    <Pressable
                      hitSlop={12}
                      style={({ pressed }) => [styles.forgotLinkBtn, pressed && styles.pressed]}
                      onPress={openForgotModal}
                    >
                      <Text style={[styles.forgotLinkText, { color: colors.primary }]}>
                        Quên mật khẩu?
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {isRegister ? (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginVertical: 2 }}>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setAcceptedTerms((v) => !v);
                      if (authMood === 'error') {
                        setAuthMsg(null);
                        setAuthMood('idle');
                      }
                    }}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      marginTop: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderColor: acceptedTerms ? colors.primaryDark : colors.border,
                      backgroundColor: acceptedTerms ? colors.primaryDark : 'transparent',
                    }}
                  >
                    {acceptedTerms ? (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    ) : null}
                  </Pressable>
                  <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: colors.textMuted }}>
                    Tôi đồng ý với{' '}
                    <Text
                      style={{ color: colors.primaryDark, fontWeight: '700' }}
                      onPress={() => {
                        Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/terms.html').catch(() => {});
                      }}
                    >
                      Điều khoản sử dụng
                    </Text>
                    {' & '}
                    <Text
                      style={{ color: colors.primaryDark, fontWeight: '700' }}
                      onPress={() => {
                        Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/privacy.html').catch(() => {});
                      }}
                    >
                      Chính sách bảo mật
                    </Text>
                    .
                  </Text>
                </View>
              ) : null}

              {authMsg ? (
                <View style={[styles.authFeedbackBox, { backgroundColor: feedbackBoxBg(authMood) }]}>
                  <View style={styles.authFeedbackRow}>
                    <SplitMateMascot mood={authMood} size={38} />
                    <Text style={[styles.authFeedbackText, { color: feedbackTextColor(authMood) }]}>
                      {authMsg}
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={{ opacity: isRegister && !acceptedTerms && !loading ? 0.65 : 1 }}>
                <LucianButton
                  label={
                    loading
                      ? 'Đang xử lý...'
                      : isRegister
                        ? 'Tạo tài khoản'
                        : 'Đăng nhập'
                  }
                  variant="primary"
                  iconRight={loading ? undefined : 'arrow-forward'}
                  disabled={loading}
                  shimmer={false}
                  onPress={handleSubmit}
                />
              </View>

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                <Text style={[styles.dividerText, { color: colors.textMuted }]}>hoặc</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.googleBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(124, 58, 237, 0.14)',
                  },
                  pressed && styles.pressed,
                ]}
                onPress={handleGoogle}
                disabled={loading}
              >
                <GoogleLogo size={20} />
                <Text style={[styles.googleBtnText, { color: colors.text }]}>
                  {isRegister ? 'Đăng ký với Google' : 'Đăng nhập với Google'}
                </Text>
              </Pressable>

              {!isRegister ? (
                <Text
                  style={{
                    fontSize: 11.5,
                    lineHeight: 17,
                    textAlign: 'center',
                    color: colors.textMuted,
                    marginTop: 6,
                    paddingHorizontal: 8,
                  }}
                >
                  Bằng việc đăng nhập, bạn đồng ý với{' '}
                  <Text
                    style={{ color: colors.primaryDark, fontWeight: '700' }}
                    onPress={() => {
                      Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/terms.html').catch(() => {});
                    }}
                  >
                    Điều khoản sử dụng
                  </Text>
                  {' & '}
                  <Text
                    style={{ color: colors.primaryDark, fontWeight: '700' }}
                    onPress={() => {
                      Linking.openURL('https://splitmate.nguyenvanhieu1.id.vn/privacy.html').catch(() => {});
                    }}
                  >
                    Chính sách bảo mật
                  </Text>
                  .
                </Text>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Forgot Password OTP Modal */}
      <Modal
        visible={forgotVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!forgotLoading) setForgotVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: colors.backdropScrim }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: colors.modalBg,
                  borderColor: colors.border,
                },
                shadowStyle,
              ]}
            >
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleRow}>
                  <SplitMateMascot mood={forgotMood} size={46} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalTitle, { color: colors.text }]}>Quên mật khẩu</Text>
                    <Text style={[styles.modalSub, { color: colors.textMuted }]}>
                      {forgotStep === 'email'
                        ? 'Bước 1/3 • Nhập email tài khoản'
                        : forgotStep === 'otp'
                          ? 'Bước 2/3 • Nhập mã OTP 6 số'
                          : 'Bước 3/3 • Đặt mật khẩu mới'}
                    </Text>
                  </View>
                </View>
                <Pressable
                  hitSlop={10}
                  disabled={forgotLoading}
                  onPress={() => setForgotVisible(false)}
                  style={[styles.modalCloseBtn, { backgroundColor: colors.surfaceSubtle }]}
                >
                  <Ionicons name="close" size={20} color={colors.textMuted} />
                </Pressable>
              </View>

              {forgotMsg ? (
                <View style={[styles.authFeedbackBox, { backgroundColor: feedbackBoxBg(forgotMood) }]}>
                  <Text style={[styles.modalFeedbackText, { color: feedbackTextColor(forgotMood) }]}>
                    {forgotMsg}
                  </Text>
                </View>
              ) : null}

              {forgotStep === 'email' ? (
                <>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>Email đã đăng ký</Text>
                    <View style={[styles.inputRow, inputRowThemeStyle]}>
                      <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        placeholder="an@splitmate.vn"
                        placeholderTextColor={colors.textLight}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        value={forgotEmail}
                        onChangeText={setForgotEmail}
                      />
                    </View>
                  </View>
                  <LucianButton
                    label={forgotLoading ? 'Đang gửi OTP...' : 'Gửi mã OTP'}
                    variant="primary"
                    disabled={forgotLoading}
                    shimmer={false}
                    onPress={handleSendOtp}
                  />
                </>
              ) : null}

              {forgotStep === 'otp' ? (
                <>
                  {devOtpHint ? (
                    <Pressable
                      onPress={() => setOtpCode(devOtpHint)}
                      style={[
                        styles.devOtpChip,
                        {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.primaryBorder,
                        },
                      ]}
                    >
                      <Ionicons name="key-outline" size={14} color={colors.primaryDark} />
                      <Text style={[styles.devOtpText, { color: colors.primaryDark }]}>
                        Dev OTP: <Text style={{ fontWeight: '900' }}>{devOtpHint}</Text> (Chạm để điền nhanh)
                      </Text>
                    </Pressable>
                  ) : null}

                  <View style={styles.field}>
                    <View style={styles.otpLabelRow}>
                      <Text style={[styles.label, { color: colors.textMuted }]}>Mã OTP 6 số</Text>
                      <Pressable
                        disabled={resendCooldown > 0 || forgotLoading}
                        onPress={handleSendOtp}
                      >
                        <Text
                          style={[
                            styles.resendText,
                            {
                              color:
                                resendCooldown > 0 || forgotLoading
                                  ? colors.textLight
                                  : colors.primary,
                            },
                          ]}
                        >
                          {resendCooldown > 0 ? `Gửi lại (${resendCooldown}s)` : 'Gửi lại mã'}
                        </Text>
                      </Pressable>
                    </View>
                    <TextInput
                      style={[
                        styles.otpInput,
                        {
                          borderColor: colors.primary,
                          backgroundColor: colors.surfaceSubtle,
                          color: colors.text,
                        },
                      ]}
                      placeholder="000000"
                      placeholderTextColor={colors.textLight}
                      keyboardType="number-pad"
                      maxLength={6}
                      value={otpCode}
                      onChangeText={(val) => setOtpCode(val.replace(/\D/g, '').slice(0, 6))}
                    />
                  </View>

                  <LucianButton
                    label={forgotLoading ? 'Đang kiểm tra...' : 'Xác nhận OTP'}
                    variant="primary"
                    disabled={forgotLoading}
                    shimmer={false}
                    onPress={handleVerifyOtp}
                  />

                  <Pressable
                    onPress={() => {
                      setForgotStep('email');
                      setForgotMood('idle');
                      setForgotMsg('Nhập email muốn nhận mã OTP.');
                    }}
                    style={styles.backLinkBtn}
                  >
                    <Text style={[styles.backLinkText, { color: colors.textMuted }]}>
                      Đổi email khác
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {forgotStep === 'newpass' ? (
                <>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>
                      Mật khẩu mới (8+ ký tự, chữ &amp; số)
                    </Text>
                    <View style={[styles.inputRow, inputRowThemeStyle]}>
                      <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        placeholder="••••••••"
                        placeholderTextColor={colors.textLight}
                        secureTextEntry
                        value={newPassword}
                        onChangeText={setNewPassword}
                      />
                    </View>
                    <PasswordStrengthMeter
                      password={newPassword}
                      textMuted={colors.textMuted}
                      trackBg={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)'}
                    />
                  </View>

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>
                      Xác nhận mật khẩu mới
                    </Text>
                    <View style={[styles.inputRow, inputRowThemeStyle]}>
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={18}
                        color={colors.textMuted}
                      />
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        placeholder="••••••"
                        placeholderTextColor={colors.textLight}
                        secureTextEntry
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                      />
                    </View>
                  </View>

                  <LucianButton
                    label={forgotLoading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
                    variant="primary"
                    disabled={forgotLoading}
                    shimmer={false}
                    onPress={handleResetPassword}
                  />
                </>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 14,
  },
  topUtilityRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  brandWrap: {
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
  },
  orbitStage: {
    width: 310,
    height: 174,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orbitHalo: {
    position: 'absolute',
    left: 63,
    top: -9,
    width: 184,
    height: 184,
  },
  orbitSticker: {
    position: 'absolute',
    zIndex: 2,
  },
  catHeroStage: {
    width: HERO_CAT_SIZE,
    height: HERO_CAT_SIZE,
    marginTop: 4,
    position: 'relative',
  },
  catHeroImg: {
    width: HERO_CAT_SIZE,
    height: HERO_CAT_SIZE,
  },
  catEyesOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  wordmarkText: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.9,
    marginTop: -4,
  },
  taglinePill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  taglineText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  card: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  cardTopHighlight: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1,
  },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
  },
  input: { flex: 1, fontSize: 14, fontWeight: '600' },
  authFeedbackBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  authFeedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  authFeedbackText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '700',
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontWeight: '600' },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
  },
  googleBtnText: { fontSize: 14, fontWeight: '700' },
  forgotLinkRow: {
    alignItems: 'flex-end',
    marginTop: 2,
  },
  forgotLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  forgotLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  modalFeedbackText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devOtpChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  devOtpText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  otpLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resendText: {
    fontSize: 12,
    fontWeight: '800',
  },
  otpInput: {
    borderWidth: 2,
    borderRadius: 16,
    height: 54,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 10,
  },
  backLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  backLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  pressed: { opacity: 0.85 },
});
