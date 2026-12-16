import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { LucianButton } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { NotificationBellButton } from '@/components/NotificationBellButton';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { MascotMood, SplitMateMascot } from '@/components/SplitMateMascot';
import { MascotModal } from '@/components/MascotModal';
import { playSfx } from '@/services/sound';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api } from '@/services/api';
import { Theme, VIETNAM_BANKS } from '@/constants/Theme';
import { buildVietQrPayload } from '@/utils/vietqr';

export default function BankSetupScreen() {
  const { token, user, setUser } = useAuth();
  const { colors, shadowStyle, isDark } = useAppTheme();
  const [selectedBin, setSelectedBin] = useState(user?.bankBin || '970436');
  const [accountNo, setAccountNo] = useState(user?.bankAccountNo || '1012345678');
  const [accountName, setAccountName] = useState(user?.bankAccountName || 'NGUYEN VAN AN');
  const [bankQuery, setBankQuery] = useState('');
  const [showAllBanks, setShowAllBanks] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  const [lookupMood, setLookupMood] = useState<MascotMood>('idle');
  const [lookupMessage, setLookupMessage] = useState(
    'Nhập từ 6 số tài khoản, Matey sẽ tự động tra tên chủ thẻ giúp bạn.'
  );
  const [verifiedInfo, setVerifiedInfo] = useState<{
    bin: string;
    accountNo: string;
    accountName: string;
  } | null>(null);
  const [saveModal, setSaveModal] = useState<{
    visible: boolean;
    mood: MascotMood;
    title: string;
    subtitle: string;
  }>({ visible: false, mood: 'loading', title: '', subtitle: '' });

  const hasEditedRef = useRef(false);
  const lookupSeqRef = useRef(0);

  const selectedBank = VIETNAM_BANKS.find((b) => b.bin === selectedBin) || VIETNAM_BANKS[0];

  const isCurrentVerified =
    !!verifiedInfo &&
    verifiedInfo.bin === selectedBank.bin &&
    verifiedInfo.accountNo === accountNo.replace(/\s+/g, '');

  const runLookup = async (bin: string, bankShort: string, rawAcc: string) => {
    const cleanAcc = rawAcc.replace(/\s+/g, '');
    if (cleanAcc.length < 6) return;

    const seq = ++lookupSeqRef.current;
    setLookupMood('loading');
    setLookupMessage(`Matey đang hỏi ${bankShort} tên chủ tài khoản...`);

    try {
      const res = await api.lookupBankAccount(token, bin, cleanAcc);
      if (seq !== lookupSeqRef.current) return;

      if (res.valid && res.accountName) {
        const officialName = res.accountName.toUpperCase();
        setAccountName(officialName);
        setVerifiedInfo({ bin, accountNo: cleanAcc, accountName: officialName });
        setLookupMood('success');
        setLookupMessage(`Chuẩn bài! Đã khớp ${bankShort}: ${officialName}`);
        playSfx('success');
      } else {
        setVerifiedInfo(null);
        setLookupMood('error');
        setLookupMessage(res.message || `Không tìm thấy STK này tại ${bankShort}.`);
      }
    } catch (e: unknown) {
      if (seq !== lookupSeqRef.current) return;
      let msg = e instanceof Error ? e.message : 'Không kết nối được Backend Spring Boot';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // Keep raw error message
      }
      setVerifiedInfo(null);
      setLookupMood('error');
      setLookupMessage(msg);
    }
  };

  useEffect(() => {
    if (!hasEditedRef.current) return;

    const cleanAcc = accountNo.replace(/\s+/g, '');
    if (cleanAcc.length === 0) {
      lookupSeqRef.current += 1;
      setVerifiedInfo(null);
      setLookupMood('idle');
      setLookupMessage('Nhập số tài khoản để Matey tự tra tên chủ thẻ nhé.');
      return;
    }

    if (cleanAcc.length < 6) {
      lookupSeqRef.current += 1;
      setVerifiedInfo(null);
      setLookupMood('idle');
      setLookupMessage(`Đang nhập (${cleanAcc.length} số) — cần từ 6 số để tự động xác thực.`);
      return;
    }

    if (verifiedInfo && verifiedInfo.bin === selectedBank.bin && verifiedInfo.accountNo === cleanAcc) {
      return;
    }

    setLookupMood('loading');
    setLookupMessage(`Đang chuẩn bị kiểm tra tại ${selectedBank.shortName}...`);

    const timer = setTimeout(() => {
      runLookup(selectedBank.bin, selectedBank.shortName, cleanAcc);
    }, 950);

    return () => clearTimeout(timer);
  }, [accountNo, selectedBank.bin, selectedBank.shortName]);

  const handleSelectBank = (bin: string) => {
    hasEditedRef.current = true;
    setSelectedBin(bin);
    setVerifiedInfo(null);
  };

  const handleChangeAccountNo = (val: string) => {
    hasEditedRef.current = true;
    setAccountNo(val);
    setVerifiedInfo(null);
  };

  const visibleBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    if (q) {
      return VIETNAM_BANKS.filter(
        (b) =>
          b.shortName.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q) ||
          b.bin.includes(q)
      );
    }
    if (showAllBanks) {
      return VIETNAM_BANKS;
    }
    const top8 = VIETNAM_BANKS.slice(0, 8);
    if (!top8.some((b) => b.bin === selectedBin)) {
      return [selectedBank, ...top8.slice(0, 7)];
    }
    return top8;
  }, [bankQuery, showAllBanks, selectedBin, selectedBank]);

  const handleSave = async () => {
    if (!accountNo.trim()) {
      setSaveModal({
        visible: true,
        mood: 'error',
        title: 'Thiếu số tài khoản',
        subtitle: 'Bạn hãy nhập số tài khoản ngân hàng trước khi lưu nhé!',
      });
      return;
    }

    setSaveModal({
      visible: true,
      mood: 'loading',
      title: 'Đang lưu thông tin VietQR...',
      subtitle: `${selectedBank.shortName} • ${accountNo.trim()}`,
    });

    if (token && user) {
      try {
        const updated = await api.updateBank(token, user.id, {
          bankBin: selectedBank.bin,
          bankShortName: selectedBank.shortName,
          bankAccountNo: accountNo.trim(),
          bankAccountName: accountName.trim().toUpperCase(),
        });
        setUser(updated);
      } catch (e: unknown) {
        setSaveModal({
          visible: true,
          mood: 'error',
          title: 'Chưa lưu được thẻ',
          subtitle: e instanceof Error ? e.message : 'Không thể kết nối server',
        });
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

    playSfx('success');
    setSaveModal({
      visible: true,
      mood: 'success',
      title: 'Đã lưu tài khoản nhận tiền!',
      subtitle: `${selectedBank.shortName} (${accountNo.trim()}) đã sẵn sàng sinh mã VietQR cho cả nhóm.`,
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Seamless Inline Header synced with Screen Backdrop */}
          <View style={styles.inlineHeaderRow}>
            <Text style={[styles.inlineHeaderTitle, { color: colors.text }]}>Ngân hàng</Text>
            <View style={styles.inlineHeaderActions}>
              <ThemeToggleButton size={36} />
              <NotificationBellButton size={36} />
            </View>
          </View>

          {/* ZONE 1: Virtual Bank & VietQR Card */}
          <Animated.View
            entering={FadeInDown.duration(280).springify()}
            style={[
              styles.bankCardWrap,
              shadowStyle,
              isDark && { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.14)' },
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
                  <LinearGradient id="bankCardGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0%" stopColor={selectedBank.brandColor} />
                    <Stop offset="58%" stopColor={selectedBank.brandColor} stopOpacity="0.92" />
                    <Stop offset="100%" stopColor="#0F172A" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" rx={26} fill="url(#bankCardGrad)" />
                <Circle cx="82%" cy="22%" r="48" fill="#FFFFFF" fillOpacity="0.06" />
                <Circle cx="10%" cy="92%" r="54" fill="#FFFFFF" fillOpacity="0.06" />
              </Svg>
            )}

            <View style={styles.bankCardInner}>
              <View style={styles.bankCardTop}>
                <View style={styles.bankIdentityRow}>
                  <View style={styles.bankLogoBox}>
                    <Image source={{ uri: selectedBank.logoUrl }} style={styles.bankCardLogo} resizeMode="contain" />
                  </View>
                  <View style={styles.bankTitleCol}>
                    <Text style={styles.bankCardName} numberOfLines={1} ellipsizeMode="tail">
                      {selectedBank.name}
                    </Text>
                    <Text style={styles.bankCardSub} numberOfLines={1}>
                      {selectedBank.shortName} • BIN {selectedBank.bin}
                    </Text>
                  </View>
                </View>

                <View style={styles.chipRow}>
                  <Ionicons
                    name="wifi"
                    size={16}
                    color="rgba(255,255,255,0.65)"
                    style={styles.contactlessIcon}
                  />
                  <MaterialCommunityIcons name="integrated-circuit-chip" size={28} color="#FDE047" />
                </View>
              </View>

              <View style={styles.bankCardMid}>
                <Text style={styles.cardKicker}>SỐ TÀI KHOẢN NHẬN TIỀN</Text>
                <Text style={[styles.cardAccNo, styles.tabular]} numberOfLines={1}>
                  {accountNo || 'Chưa nhập STK'}
                </Text>
              </View>

              <View style={styles.bankCardBottom}>
                <View style={styles.cardOwnerWrap}>
                  <View style={styles.cardOwnerHeader}>
                    <Text style={styles.cardKicker}>CHỦ TÀI KHOẢN</Text>
                    {isCurrentVerified ? (
                      <View style={styles.cardVerifiedTag}>
                        <Ionicons name="checkmark-circle" size={11} color="#34D399" />
                        <Text style={styles.cardVerifiedText}>NAPAS</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.cardOwner} numberOfLines={1} ellipsizeMode="tail">
                    {(accountName || 'CHƯA CẬP NHẬT').toUpperCase()}
                  </Text>
                </View>
                <Pressable
                  sfx="pop"
                  style={({ pressed }) => [styles.qrOpenBtn, pressed && styles.pressed]}
                  onPress={() => setShowQrModal(true)}
                >
                  <Ionicons name="qr-code" size={15} color={Theme.text} />
                  <Text style={styles.qrOpenText}>Mã VietQR</Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>

          {/* ZONE 2: Auto Bank Account Lookup & Name Auto-fill */}
          <Animated.View
            entering={FadeInDown.delay(60).duration(280).springify()}
            style={[styles.formCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.inputGroup}>
              <View style={styles.accountLabelRow}>
                <View style={styles.accountTitleLeft}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>
                    Số tài khoản ({selectedBank.shortName})
                  </Text>
                  {lookupMood === 'loading' ? (
                    <View style={[styles.inlineChipLoading, { backgroundColor: colors.champagne100 }]}>
                      <ActivityIndicator size={11} color={colors.champagne600} />
                      <Text style={[styles.inlineChipLoadingText, { color: colors.champagne600 }]}>Đang tra...</Text>
                    </View>
                  ) : isCurrentVerified ? (
                    <View style={[styles.inlineChipOk, { backgroundColor: colors.primaryLight }]}>
                      <Ionicons name="checkmark-circle" size={12} color={colors.primaryDark} />
                      <Text style={[styles.inlineChipOkText, { color: colors.primaryDark }]}>NAPAS</Text>
                    </View>
                  ) : null}
                </View>

                <Pressable
                  sfx="tap"
                  disabled={lookupMood !== 'error'}
                  onPress={() => runLookup(selectedBank.bin, selectedBank.shortName, accountNo)}
                  style={({ pressed }) => [
                    styles.mateyHeaderWrap,
                    pressed && lookupMood === 'error' && styles.pressed,
                  ]}
                >
                  <SplitMateMascot mood={lookupMood} size={54} />
                </Pressable>
              </View>

              <TextInput
                style={[
                  styles.input,
                  styles.tabular,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
                  lookupMood === 'success' && {
                    borderColor: colors.primary,
                    backgroundColor: colors.primaryLight,
                  },
                  lookupMood === 'error' && { borderColor: colors.error },
                ]}
                value={accountNo}
                onChangeText={handleChangeAccountNo}
                keyboardType="number-pad"
                placeholder="Nhập số tài khoản..."
                placeholderTextColor={colors.textLight}
              />

              {lookupMood === 'error' && lookupMessage ? (
                <View style={styles.inlineErrorRow}>
                  <Ionicons name="alert-circle" size={14} color={colors.error} />
                  <Text style={[styles.inlineErrorText, { color: colors.error }]} numberOfLines={2}>
                    {lookupMessage}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: colors.textMuted }]}>Tên chủ tài khoản</Text>
                {isCurrentVerified ? (
                  <View style={styles.verifiedTagRow}>
                    <Ionicons name="checkmark" size={14} color={colors.primaryDark} />
                    <Text style={[styles.autoFillHint, { color: colors.primaryDark }]}>Matey đã xác thực</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.ownerInputWrap}>
                <TextInput
                  style={[
                    styles.input,
                    styles.ownerInputPad,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
                    isCurrentVerified && {
                      borderColor: colors.primaryBorder,
                      backgroundColor: colors.primaryLight,
                    },
                  ]}
                  value={accountName}
                  onChangeText={setAccountName}
                  autoCapitalize="characters"
                  placeholder="Tự động điền khi khớp STK"
                  placeholderTextColor={colors.textLight}
                />
                {isCurrentVerified ? (
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={colors.primaryDark}
                    style={styles.ownerCheckIcon}
                  />
                ) : null}
              </View>
            </View>

            <LucianButton
              variant="primary"
              icon="checkmark-circle"
              label="Lưu thông tin VietQR"
              onPress={handleSave}
            />
          </Animated.View>

          {/* ZONE 3: Logo Bank Picker (24 Banks + Search) */}
          <Animated.View
            entering={FadeInDown.delay(110).duration(300).springify()}
            style={[styles.formCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.bankHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Chọn ngân hàng ({VIETNAM_BANKS.length})
              </Text>
              {!bankQuery.trim() && (
                <Pressable
                  hitSlop={8}
                  sfx="pop"
                  onPress={() => setShowAllBanks((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.expandBtn,
                    { backgroundColor: colors.champagne100 },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.expandBtnText, { color: colors.champagne600 }]}>
                    {showAllBanks ? 'Thu gọn' : `Xem tất cả (${VIETNAM_BANKS.length})`}
                  </Text>
                  <Ionicons
                    name={showAllBanks ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={colors.champagne600}
                  />
                </Pressable>
              )}
            </View>

            <View style={[styles.searchBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={16} color={colors.textLight} />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                value={bankQuery}
                onChangeText={setBankQuery}
                placeholder="Tìm nhanh: VCB, Agribank, Sacombank, Timo..."
                placeholderTextColor={colors.textLight}
              />
              {bankQuery.length > 0 && (
                <Pressable hitSlop={8} onPress={() => setBankQuery('')}>
                  <Ionicons name="close-circle" size={17} color={colors.textLight} />
                </Pressable>
              )}
            </View>

            {visibleBanks.length === 0 ? (
              <Text style={[styles.emptyBankText, { color: colors.textMuted }]}>Không tìm thấy ngân hàng phù hợp</Text>
            ) : (
              <View style={styles.bankLogoGrid}>
                {visibleBanks.map((bank) => {
                  const active = bank.bin === selectedBin;
                  return (
                    <Pressable
                      key={bank.bin}
                      sfx="pop"
                      style={({ pressed }) => [styles.bankTile, pressed && styles.pressed]}
                      onPress={() => handleSelectBank(bank.bin)}
                    >
                      <View
                        style={[
                          styles.bankTileInner,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          active && {
                            borderColor: bank.brandColor,
                            backgroundColor: colors.primaryLight,
                          },
                        ]}
                      >
                        <View style={styles.bankTileLogoBox}>
                          <Image source={{ uri: bank.logoUrl }} style={styles.bankTileLogo} resizeMode="contain" />
                        </View>
                        <Text
                          style={[
                            styles.bankTileCode,
                            { color: colors.textMuted },
                            active && { color: isDark ? colors.primary : bank.brandColor },
                          ]}
                          numberOfLines={1}
                        >
                          {bank.shortName}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Animated.View>
        </ScrollView>

        {/* Personal VietQR Preview Modal */}
        <Modal visible={showQrModal} transparent animationType="fade">
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
            onPress={() => setShowQrModal(false)}
          >
            <Animated.View
              entering={ZoomIn.springify()}
              style={[styles.qrModalCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
            >
              <View style={styles.modalBankRow}>
                <Image source={{ uri: selectedBank.logoUrl }} style={styles.modalBankLogo} resizeMode="contain" />
                <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedBank.name}</Text>
              </View>
              <View style={[styles.qrFrame, { borderColor: colors.border }]}>
                {(() => {
                  const qrPayload = buildVietQrPayload({
                    bankBin: selectedBank.bin,
                    accountNo,
                    description: `SplitMate ${accountName || ''}`.trim(),
                  });
                  return qrPayload ? (
                    <QRCode
                      value={qrPayload}
                      size={196}
                      backgroundColor="#FFFFFF"
                      color="#111827"
                      quietZone={8}
                      ecl="M"
                    />
                  ) : (
                    <Text style={{ color: '#64748B', fontSize: 12, fontWeight: '600', padding: 16 }}>
                      Vui lòng nhập số tài khoản hợp lệ để tạo mã VietQR
                    </Text>
                  );
                })()}
              </View>
              <Text style={[styles.modalAcc, styles.tabular, { color: colors.text }]}>{accountNo}</Text>
              <Text style={[styles.modalOwner, { color: colors.textMuted }]}>{accountName.toUpperCase()}</Text>
              <Pressable
                style={[styles.closeModalBtn, { backgroundColor: colors.surfaceSubtle }]}
                onPress={() => setShowQrModal(false)}
              >
                <Text style={[styles.closeModalText, { color: colors.text }]}>Đóng</Text>
              </Pressable>
            </Animated.View>
          </Pressable>
        </Modal>

        <MascotModal
          visible={saveModal.visible}
          mood={saveModal.mood}
          title={saveModal.title}
          subtitle={saveModal.subtitle}
          onClose={() => setSaveModal((prev) => ({ ...prev, visible: false }))}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.background },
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
  bankCardWrap: { borderRadius: 26, overflow: 'hidden' },
  bankCardInner: { padding: 20, gap: 18 },
  bankCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  bankIdentityRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bankLogoBox: {
    width: 36,
    height: 36,
    flexShrink: 0,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  bankCardLogo: { width: 26, height: 26 },
  bankTitleCol: { flex: 1, minWidth: 0 },
  bankCardName: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bankCardSub: {
    fontSize: 10,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.74)',
    letterSpacing: 1,
    marginTop: 1,
  },
  chipRow: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactlessIcon: {
    transform: [{ rotate: '90deg' }],
  },
  bankCardMid: { gap: 3 },
  cardKicker: { fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.72)', letterSpacing: 1 },
  cardAccNo: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1.8,
    textShadowColor: 'rgba(0, 0, 0, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  bankCardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 },
  cardOwnerWrap: { flex: 1, minWidth: 0 },
  cardOwnerHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardVerifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(16, 185, 129, 0.24)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 99,
  },
  cardVerifiedText: { fontSize: 9, fontWeight: '900', color: '#A7F3D0', letterSpacing: 0.4 },
  cardOwner: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  qrOpenBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.champagne300,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  qrOpenText: { fontSize: 12, fontWeight: '800', color: Theme.text },
  formCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  bankHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 99,
  },
  expandBtnText: { fontSize: 11, fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 2,
  },
  emptyBankText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 8,
  },
  bankLogoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    marginHorizontal: -4,
  },
  bankTile: {
    width: '25%',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  bankTileInner: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  bankTileLogoBox: {
    width: 38,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  bankTileLogo: { width: 30, height: 26 },
  bankTileCode: { fontSize: 11, fontWeight: '700' },
  inputGroup: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: '700' },
  autoFillHint: { fontSize: 11, fontWeight: '700' },
  inlineChipLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  inlineChipLoadingText: { fontSize: 10, fontWeight: '700' },
  inlineChipOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  inlineChipOkText: { fontSize: 10, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '700',
  },
  inputSuccess: {
    borderColor: Theme.primary,
  },
  inputError: {
    borderColor: Theme.error,
  },
  accountLabelRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    position: 'relative',
    paddingRight: 62,
    minHeight: 34,
  },
  accountTitleLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 5,
  },
  mateyHeaderWrap: {
    position: 'absolute',
    right: 0,
    bottom: -4,
    zIndex: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputSuccessTint: {
    borderColor: Theme.primary,
    backgroundColor: '#ECFDF7',
  },
  inputVerifiedSoft: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF7',
  },
  verifiedTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ownerInputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  ownerInputPad: {
    paddingRight: 36,
  },
  ownerCheckIcon: {
    position: 'absolute',
    right: 12,
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: Theme.error,
  },
  saveBtn: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  qrModalCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  modalBankRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalBankLogo: { width: 28, height: 28 },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  qrFrame: {
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    marginVertical: 4,
  },
  modalAcc: { fontSize: 18, fontWeight: '800' },
  modalOwner: { fontSize: 12, fontWeight: '700' },
  closeModalBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  closeModalText: { fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.84 },
});
