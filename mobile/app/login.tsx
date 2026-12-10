import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { api } from '@/services/api';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { GoogleLogo } from '@/components/GoogleLogo';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { MascotMood, SplitMateMascot } from '@/components/SplitMateMascot';
import { playSfx } from '@/services/sound';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { cardShadow, Theme } from '@/constants/Theme';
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

const HERO_CAT_SIZE = 144;
const HERO_CAT_FULL = require('@/assets/images/cat-hero-full.png');
const HERO_CAT_EYES_CLOSED = require('@/assets/images/cat-hero-eyes-closed.png');
const SPLITMATE_WORDMARK = require('@/assets/images/splitmate-wordmark.png');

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
const ORBIT_RY = 84;

const ORBIT_ITEMS: Array<{
  key: string;
  source: keyof typeof ORBIT_ICONS;
  angleDeg: number;
  size: number;
  rotate: string;
}> = [
    { key: 'coffee', source: 'coffee', angleDeg: -130, size: 40, rotate: '-10deg' },
    { key: 'qr-top', source: 'qr', angleDeg: -72, size: 32, rotate: '12deg' },
    { key: 'pizza', source: 'pizza', angleDeg: -34, size: 42, rotate: '14deg' },
    { key: 'ticket', source: 'ticket', angleDeg: 4, size: 42, rotate: '10deg' },
    { key: 'bag', source: 'bag', angleDeg: 40, size: 42, rotate: '8deg' },
    { key: 'qr-bot', source: 'qr', angleDeg: 142, size: 34, rotate: '-12deg' },
    { key: 'coin', source: 'coin', angleDeg: 180, size: 38, rotate: '-12deg' },
  ];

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

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signUp, signInGoogle } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    if (newPassword.length < 6) {
      setForgotMood('error');
      setForgotMsg('Mật khẩu mới cần tối thiểu 6 ký tự.');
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

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim() || (isRegister && !name.trim())) {
      setAuthMood('error');
      setAuthMsg('Vui lòng điền đầy đủ họ tên, email và mật khẩu.');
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
      setAuthMsg(e instanceof Error ? e.message : 'Kiểm tra lại kết nối tới máy chủ');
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
      setAuthMsg(e instanceof Error ? e.message : 'Không đăng nhập được bằng Google');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <MintVioletBackdrop />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.safeArea}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {/* Hero Logo Zone with Glowing Ring & Kawaii Orbit Stickers */}
            <View style={styles.brandWrap}>
              <View style={styles.orbitStage}>
                {/* Soft luminous aura radiating outward from the cat, ending cleanly above SplitMate */}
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
                      <SvgRadialGradient id="catBubbleFill" cx="50%" cy="46%" r="50%">
                        <SvgStop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
                        <SvgStop offset="42%" stopColor="#FFFFFF" stopOpacity="0.62" />
                        <SvgStop offset="72%" stopColor="#D1FAE5" stopOpacity="0.34" />
                        <SvgStop offset="92%" stopColor="#FFFFFF" stopOpacity="0.16" />
                        <SvgStop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </SvgRadialGradient>
                      <SvgLinearGradient id="catBubbleRim" x1="0.5" y1="0" x2="0.5" y2="1">
                        <SvgStop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                        <SvgStop offset="55%" stopColor="#FFFFFF" stopOpacity="0.35" />
                        <SvgStop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </SvgLinearGradient>
                    </Defs>
                    <SvgCircle cx="100" cy="100" r="97" fill="url(#catBubbleFill)" />
                    <SvgCircle
                      cx="100"
                      cy="100"
                      r="90"
                      fill="none"
                      stroke="url(#catBubbleRim)"
                      strokeWidth="2.5"
                    />
                  </Svg>
                </Animated.View>

                {/* Twinkling Golden Yellow 4-Point Stars */}
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 26,
                      left: 22,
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
                  <GoldSparkle size={20} />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 86,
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
                  <GoldSparkle size={14} />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.orbitSticker,
                    {
                      top: 32,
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
                      bottom: 66,
                      right: 14,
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
                  <GoldSparkle size={18} />
                </Animated.View>

                {/* Illustrated kawaii stickers floating around Mascot on a shared polar ring */}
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

                <View style={styles.logoWrap}>
                  <Reanimated.View style={[styles.catHeroStage, catBreatheStyle]}>
                    <Image
                      source={HERO_CAT_FULL}
                      style={styles.catHeroImg}
                      resizeMode="contain"
                    />
                    <Reanimated.Image
                      source={HERO_CAT_EYES_CLOSED}
                      style={[styles.catHeroImg, styles.catEyesOverlay, catBlinkStyle]}
                      resizeMode="contain"
                    />
                  </Reanimated.View>
                  <Image
                    source={SPLITMATE_WORDMARK}
                    style={styles.wordmarkImg}
                    resizeMode="contain"
                  />
                </View>
              </View>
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
                {!isRegister ? (
                  <View style={styles.forgotLinkRow}>
                    <Pressable
                      hitSlop={12}
                      style={({ pressed }) => [styles.forgotLinkBtn, pressed && styles.pressed]}
                      onPress={openForgotModal}
                    >
                      <Text style={styles.forgotLinkText}>Quên mật khẩu?</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {authMsg ? (
                <View
                  style={[
                    styles.authFeedbackBox,
                    authMood === 'error' && styles.authFeedbackErr,
                    authMood === 'success' && styles.authFeedbackOk,
                  ]}
                >
                  <View style={styles.authFeedbackRow}>
                    <SplitMateMascot mood={authMood} size={38} />
                    <Text
                      style={[
                        styles.authFeedbackText,
                        authMood === 'error' && { color: Theme.error },
                        authMood === 'success' && { color: Theme.primaryDark },
                      ]}
                    >
                      {authMsg}
                    </Text>
                  </View>
                </View>
              ) : null}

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
                style={({ pressed }) => [styles.googleBtn, pressed && styles.pressed]}
                onPress={handleGoogle}
                disabled={loading}
              >
                <GoogleLogo size={20} />
                <Text style={styles.googleBtnText}>
                  {isRegister ? 'Đăng ký với Google' : 'Đăng nhập với Google'}
                </Text>
              </Pressable>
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
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.modalCard, cardShadow]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <SplitMateMascot mood={forgotMood} size={46} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Quên mật khẩu</Text>
                  <Text style={styles.modalSub}>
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
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={Theme.textMuted} />
              </Pressable>
            </View>

            {forgotMsg ? (
              <View
                style={[
                  styles.authFeedbackBox,
                  forgotMood === 'error' && styles.authFeedbackErr,
                  forgotMood === 'success' && styles.authFeedbackOk,
                ]}
              >
                <Text
                  style={[
                    styles.modalFeedbackText,
                    forgotMood === 'error' && { color: Theme.error },
                    forgotMood === 'success' && { color: Theme.primaryDark },
                  ]}
                >
                  {forgotMsg}
                </Text>
              </View>
            ) : null}

                {forgotStep === 'email' ? (
                  <>
                    <View style={styles.field}>
                      <Text style={styles.label}>Email đã đăng ký</Text>
                      <View style={styles.inputRow}>
                        <Ionicons name="mail-outline" size={18} color={Theme.textMuted} />
                        <TextInput
                          style={styles.input}
                          placeholder="an@splitmate.vn"
                          placeholderTextColor={Theme.textMuted}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          value={forgotEmail}
                          onChangeText={setForgotEmail}
                        />
                      </View>
                    </View>
                    <Pressable
                      style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                      onPress={handleSendOtp}
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Gửi mã OTP</Text>
                      )}
                    </Pressable>
                  </>
                ) : null}

                {forgotStep === 'otp' ? (
                  <>
                    {devOtpHint ? (
                      <Pressable
                        onPress={() => setOtpCode(devOtpHint)}
                        style={styles.devOtpChip}
                      >
                        <Ionicons name="key-outline" size={14} color={Theme.primaryDark} />
                        <Text style={styles.devOtpText}>
                          Dev OTP: <Text style={{ fontWeight: '900' }}>{devOtpHint}</Text> (Chạm để điền nhanh)
                        </Text>
                      </Pressable>
                    ) : null}

                    <View style={styles.field}>
                      <View style={styles.otpLabelRow}>
                        <Text style={styles.label}>Mã OTP 6 số</Text>
                        <Pressable
                          disabled={resendCooldown > 0 || forgotLoading}
                          onPress={handleSendOtp}
                        >
                          <Text
                            style={[
                              styles.resendText,
                              (resendCooldown > 0 || forgotLoading) && styles.resendDisabled,
                            ]}
                          >
                            {resendCooldown > 0 ? `Gửi lại (${resendCooldown}s)` : 'Gửi lại mã'}
                          </Text>
                        </Pressable>
                      </View>
                      <TextInput
                        style={styles.otpInput}
                        placeholder="000000"
                        placeholderTextColor={Theme.textLight}
                        keyboardType="number-pad"
                        maxLength={6}
                        value={otpCode}
                        onChangeText={(val) => setOtpCode(val.replace(/\D/g, '').slice(0, 6))}
                      />
                    </View>

                    <Pressable
                      style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                      onPress={handleVerifyOtp}
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Xác nhận OTP</Text>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setForgotStep('email');
                        setForgotMood('idle');
                        setForgotMsg('Nhập email muốn nhận mã OTP.');
                      }}
                      style={styles.backLinkBtn}
                    >
                      <Text style={styles.backLinkText}>Đổi email khác</Text>
                    </Pressable>
                  </>
                ) : null}

                {forgotStep === 'newpass' ? (
                  <>
                    <View style={styles.field}>
                      <Text style={styles.label}>Mật khẩu mới (tối thiểu 6 ký tự)</Text>
                      <View style={styles.inputRow}>
                        <Ionicons name="lock-closed-outline" size={18} color={Theme.textMuted} />
                        <TextInput
                          style={styles.input}
                          placeholder="••••••"
                          placeholderTextColor={Theme.textMuted}
                          secureTextEntry
                          value={newPassword}
                          onChangeText={setNewPassword}
                        />
                      </View>
                    </View>

                    <View style={styles.field}>
                      <Text style={styles.label}>Xác nhận mật khẩu mới</Text>
                      <View style={styles.inputRow}>
                        <Ionicons name="shield-checkmark-outline" size={18} color={Theme.textMuted} />
                        <TextInput
                          style={styles.input}
                          placeholder="••••••"
                          placeholderTextColor={Theme.textMuted}
                          secureTextEntry
                          value={confirmPassword}
                          onChangeText={setConfirmPassword}
                        />
                      </View>
                    </View>

                    <Pressable
                      style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                      onPress={handleResetPassword}
                      disabled={forgotLoading}
                    >
                      {forgotLoading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Đặt lại mật khẩu</Text>
                      )}
                    </Pressable>
                  </>
                ) : null}
              </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View >
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.background },
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 },
  brandWrap: { alignItems: 'center', gap: 2 },
  orbitStage: {
    width: 310,
    height: 204,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orbitHalo: {
    position: 'absolute',
    left: 59,
    top: -11,
    width: 192,
    height: 192,
  },
  orbitSticker: {
    position: 'absolute',
    zIndex: 2,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  catHeroStage: {
    width: HERO_CAT_SIZE,
    height: HERO_CAT_SIZE,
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
  wordmarkImg: {
    width: 156,
    height: 36,
    marginTop: -2,
  },
  brandSub: { fontSize: 13, color: Theme.ink900, fontWeight: '700', textAlign: 'center' },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 28,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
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
  authFeedbackBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: Theme.champagne100,
  },
  authFeedbackErr: {
    backgroundColor: '#FEE2E2',
  },
  authFeedbackOk: {
    backgroundColor: Theme.primaryLight,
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
    color: Theme.champagne600,
  },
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
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Theme.border,
    backgroundColor: Theme.card,
  },
  googleBtnText: { color: Theme.text, fontSize: 14, fontWeight: '700' },
  forgotLinkRow: {
    alignItems: 'flex-end',
    marginTop: 2,
  },
  forgotLinkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  forgotLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.primaryDark,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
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
    color: Theme.text,
  },
  modalSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
    marginTop: 1,
  },
  modalFeedbackText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
    color: Theme.champagne600,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.background,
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
    backgroundColor: Theme.primaryLight,
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  devOtpText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Theme.primaryDark,
  },
  otpLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resendText: {
    fontSize: 12,
    fontWeight: '800',
    color: Theme.primaryDark,
  },
  resendDisabled: {
    color: Theme.textMuted,
  },
  otpInput: {
    borderWidth: 2,
    borderColor: Theme.primary,
    borderRadius: 16,
    backgroundColor: '#F4FBF8',
    height: 54,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 10,
    color: Theme.text,
  },
  backLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  backLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Theme.textMuted,
  },
  pressed: { opacity: 0.85 },
});
