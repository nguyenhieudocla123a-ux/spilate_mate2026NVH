import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeOutUp, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { cardShadow, formatVnd, Theme } from '@/constants/Theme';

type SplitMode = 'EQUAL' | 'PERCENT' | 'SHARE' | 'ITEMIZED';

interface BillItem {
  id: string;
  name: string;
  price: number;
  members: string[];
}

const GROUPS = [
  { id: 'demo-dalat', name: 'Đà Lạt 2026' },
  { id: 'demo-nhau', name: 'Team Nhậu T6' },
  { id: 'demo-tro', name: 'Phòng trọ Q7' },
];

const MEMBERS = ['An', 'Bình', 'Cường'];

export default function AddExpenseScreen() {
  const { token } = useAuth();
  const [selectedGroupId, setSelectedGroupId] = useState(GROUPS[0].id);
  const [paidBy, setPaidBy] = useState('An');
  const [title, setTitle] = useState('Lẩu gà lá é');
  const [totalInput, setTotalInput] = useState('550000');
  const [extraNetInput, setExtraNetInput] = useState('50000');
  const [mode, setMode] = useState<SplitMode>('ITEMIZED');
  const [percents, setPercents] = useState<Record<string, string>>({ An: '50', Bình: '30', Cường: '20' });
  const [shares, setShares] = useState<Record<string, number>>({ An: 2, Bình: 1, Cường: 1 });
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [scanningAi, setScanningAi] = useState(false);
  const [showReceiptPicker, setShowReceiptPicker] = useState(false);

  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');

  const [items, setItems] = useState<BillItem[]>([
    { id: '1', name: 'Nồi lẩu Thái', price: 300000, members: ['An', 'Bình', 'Cường'] },
    { id: '2', name: 'Đĩa hải sản', price: 150000, members: ['An'] },
    { id: '3', name: 'Đĩa rau + nước', price: 50000, members: ['Bình'] },
  ]);

  const selectedGroup = GROUPS.find((g) => g.id === selectedGroupId) || GROUPS[0];
  const itemsSubtotal = useMemo(() => items.reduce((s, it) => s + it.price, 0), [items]);
  const computedItemizedGrandTotal = itemsSubtotal + (Number(extraNetInput) || 0);
  const displayTotal = mode === 'ITEMIZED' ? computedItemizedGrandTotal : Number(totalInput) || 0;

  const toggleItemMember = (itemId: string, member: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.members.includes(member);
        return {
          ...item,
          members: exists ? item.members.filter((m) => m !== member) : [...item.members, member],
        };
      })
    );
  };

  const handleAddItem = () => {
    const price = Number(newItemPrice.replace(/[^0-9]/g, ''));
    if (!newItemName.trim() || !price || price <= 0) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên món và giá tiền hợp lệ');
      return;
    }
    const created: BillItem = {
      id: `item-${Date.now()}`,
      name: newItemName.trim(),
      price,
      members: [...MEMBERS],
    };
    const nextItems = [...items, created];
    setItems(nextItems);
    setTotalInput(String(nextItems.reduce((s, it) => s + it.price, 0) + (Number(extraNetInput) || 0)));
    setNewItemName('');
    setNewItemPrice('');
    setShowAddItem(false);
  };

  const handleDeleteItem = (itemId: string) => {
    const nextItems = items.filter((it) => it.id !== itemId);
    setItems(nextItems);
    setTotalInput(String(nextItems.reduce((s, it) => s + it.price, 0) + (Number(extraNetInput) || 0)));
  };

  const compressAndSetReceipt = async (uri: string) => {
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 1080 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      setReceiptUri(manipulated.uri);
      setReceiptBase64(manipulated.base64 || null);
    } catch {
      setReceiptUri(uri);
      setReceiptBase64(null);
    }
  };

  const handleAiScanReceipt = async () => {
    if (!receiptBase64) {
      Alert.alert('Chưa có dữ liệu ảnh', 'Vui lòng chụp hoặc chọn lại ảnh hóa đơn.');
      return;
    }
    setScanningAi(true);
    try {
      const scanned = await api.scanReceipt(
        token && token !== 'demo-token' ? token : '',
        receiptBase64,
        'image/jpeg'
      );
      setTitle(scanned.title);
      setTotalInput(String(scanned.totalAmount));
      setExtraNetInput(String(scanned.extraAmount));
      setMode('ITEMIZED');
      setItems(
        scanned.items.map((it, idx) => ({
          id: `ai-${Date.now()}-${idx}`,
          name: it.name,
          price: it.price,
          members: [...MEMBERS],
        }))
      );
      Alert.alert(
        scanned.demoMode ? 'Backend chưa có Gemini Key' : 'Gemini AI đã đọc xong bill',
        scanned.demoMode
          ? 'Backend đang trả dữ liệu mẫu vì chưa nhận được Gemini API Key hợp lệ.'
          : `Đã tách ${scanned.items.length} món từ ảnh hóa đơn!`
      );
    } catch (e: unknown) {
      let msg = e instanceof Error ? e.message : 'Lỗi mạng';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // Keep raw message if not JSON
      }
      Alert.alert('Lỗi AI Scan Bill', msg);
    } finally {
      setScanningAi(false);
    }
  };

  const handleCaptureCamera = async () => {
    setShowReceiptPicker(false);
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Chưa cấp quyền Camera', 'Vui lòng cấp quyền Camera trong Cài đặt để chụp ảnh hóa đơn.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!result.canceled && result.assets[0]) {
      await compressAndSetReceipt(result.assets[0].uri);
    }
  };

  const handlePickLibrary = async () => {
    setShowReceiptPicker(false);
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Chưa cấp quyền Ảnh', 'Vui lòng cấp quyền Thư viện ảnh để chọn hóa đơn.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!result.canceled && result.assets[0]) {
      await compressAndSetReceipt(result.assets[0].uri);
    }
  };

  const breakdown = useMemo(() => {
    const total = displayTotal;
    if (mode === 'EQUAL') {
      const per = Math.floor(total / MEMBERS.length);
      return MEMBERS.map((m, idx) => ({
        name: m,
        amount: idx === 0 ? total - per * (MEMBERS.length - 1) : per,
      }));
    }

    if (mode === 'PERCENT') {
      return MEMBERS.map((m) => {
        const pct = Number(percents[m] || 0);
        return { name: m, amount: Math.round((total * pct) / 100) };
      });
    }

    if (mode === 'SHARE') {
      const totalShares = MEMBERS.reduce((sum, m) => sum + (shares[m] || 0), 0);
      return MEMBERS.map((m) => {
        const w = shares[m] || 0;
        return { name: m, amount: totalShares > 0 ? Math.round((total * w) / totalShares) : 0 };
      });
    }

    if (mode === 'ITEMIZED') {
      const subtotals: Record<string, number> = { An: 0, Bình: 0, Cường: 0 };
      let itemsSub = 0;
      for (const item of items) {
        if (item.members.length === 0) continue;
        itemsSub += item.price;
        const share = item.price / item.members.length;
        for (const m of item.members) {
          subtotals[m] = (subtotals[m] || 0) + share;
        }
      }
      const extra = Number(extraNetInput) || 0;
      return MEMBERS.map((m) => {
        const base = subtotals[m] || 0;
        const finalAmt = itemsSub > 0 ? Math.round(base + extra * (base / itemsSub)) : 0;
        return { name: m, amount: finalAmt };
      });
    }

    return MEMBERS.map((m) => ({ name: m, amount: Math.round(total / MEMBERS.length) }));
  }, [items, mode, displayTotal, extraNetInput, percents, shares]);

  const handleSave = () => {
    if (!title.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên khoản chi');
      return;
    }
    Alert.alert('Đã lưu hóa đơn', `"${title}" (${formatVnd(displayTotal)}) đã được thêm vào ${selectedGroup.name}.`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* ZONE 1: Hero Total & Quick Group/Camera Bar */}
        <Animated.View entering={FadeInDown.duration(260).springify()} style={[styles.heroCard, cardShadow]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroKicker}>TỔNG HÓA ĐƠN</Text>
            <Pressable
              style={({ pressed }) => [styles.scanPill, pressed && styles.pressed]}
              onPress={() => setShowReceiptPicker(true)}
            >
              <Ionicons name="camera" size={14} color={Theme.cardDark} />
              <Text style={styles.scanPillText}>{receiptUri ? 'Đổi ảnh bill' : 'Chụp / Quét Bill'}</Text>
            </Pressable>
          </View>

          {mode === 'ITEMIZED' ? (
            <Text style={[styles.heroAmount, styles.tabular]}>{formatVnd(displayTotal)}</Text>
          ) : (
            <View style={styles.heroInputRow}>
              <TextInput
                style={[styles.heroAmountInput, styles.tabular]}
                keyboardType="numeric"
                value={totalInput}
                onChangeText={setTotalInput}
              />
              <Text style={styles.heroCurrency}>đ</Text>
            </View>
          )}

          {/* Compact Group Selector inside Hero */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.heroGroupScroll}>
            {GROUPS.map((g) => {
              const active = g.id === selectedGroupId;
              return (
                <Pressable
                  key={g.id}
                  style={[styles.heroGroupChip, active && styles.heroGroupChipActive]}
                  onPress={() => setSelectedGroupId(g.id)}
                >
                  <Text style={[styles.heroGroupText, active && styles.heroGroupTextActive]}>
                    {g.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Compact Receipt Preview Strip (only shown when photo attached) */}
        {receiptUri ? (
          <Animated.View entering={FadeInDown.springify()} style={styles.receiptStrip}>
            <Image source={{ uri: receiptUri }} style={styles.receiptThumb} />
            <View style={styles.flex1}>
              <Text style={styles.receiptTitle}>Ảnh hóa đơn đã sẵn sàng</Text>
              <Text style={styles.receiptSub}>Bấm AI Tách Món để tự điền</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.aiBtn, pressed && styles.pressed]}
              onPress={handleAiScanReceipt}
              disabled={scanningAi}
            >
              {scanningAi ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                  <Text style={styles.aiBtnText}>AI Tách Món</Text>
                </>
              )}
            </Pressable>
            <Pressable
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => {
                setReceiptUri(null);
                setReceiptBase64(null);
              }}
            >
              <Ionicons name="close-circle" size={20} color={Theme.textLight} />
            </Pressable>
          </Animated.View>
        ) : null}

        {/* ZONE 2: Title + Payer + Split Mode + Items (Single Clean Card) */}
        <Animated.View
          entering={FadeInDown.delay(50).duration(280).springify()}
          layout={LinearTransition.springify()}
          style={[styles.mainCard, cardShadow]}
        >
          <View style={styles.titleRow}>
            <Ionicons name="receipt-outline" size={18} color={Theme.textMuted} />
            <TextInput
              style={styles.titleInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Tên khoản chi (VD: Lẩu gà lá é)"
              placeholderTextColor={Theme.textLight}
            />
          </View>

          <View style={styles.divider} />

          {/* Payer inline row */}
          <View style={styles.inlineRow}>
            <Text style={styles.inlineLabel}>Người trả</Text>
            <View style={styles.payerChips}>
              {MEMBERS.map((m) => (
                <Pressable
                  key={m}
                  style={[styles.payerChip, paidBy === m && styles.payerChipActive]}
                  onPress={() => setPaidBy(m)}
                >
                  <Text style={[styles.payerText, paidBy === m && styles.payerTextActive]}>{m}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Segmented Split Mode */}
          <View style={styles.segmented}>
            {(
              [
                ['EQUAL', 'Đều'],
                ['PERCENT', '%'],
                ['SHARE', 'Phần'],
                ['ITEMIZED', 'Theo món'],
              ] as [SplitMode, string][]
            ).map(([key, label]) => (
              <Pressable
                key={key}
                style={[styles.segBtn, mode === key && styles.segBtnActive]}
                onPress={() => setMode(key)}
              >
                <Text style={[styles.segText, mode === key && styles.segTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Percent Mode Inputs */}
          {mode === 'PERCENT' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={styles.itemsTitle}>Tỉ lệ % từng người</Text>
                <Text style={styles.inlineLabel}>
                  Tổng: {MEMBERS.reduce((s, m) => s + (Number(percents[m]) || 0), 0)}% / 100%
                </Text>
              </View>
              {MEMBERS.map((m) => (
                <View key={m} style={styles.splitInputRow}>
                  <Text style={styles.itemName}>{m}</Text>
                  <View style={styles.pctInputBox}>
                    <TextInput
                      style={[styles.pctInput, styles.tabular]}
                      keyboardType="numeric"
                      maxLength={3}
                      value={percents[m]}
                      onChangeText={(val) =>
                        setPercents((prev) => ({ ...prev, [m]: val.replace(/[^0-9]/g, '') }))
                      }
                    />
                    <Text style={styles.inlineLabel}>%</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {/* Share Mode Inputs */}
          {mode === 'SHARE' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={styles.itemsTitle}>Số phần (suất) từng người</Text>
                <Text style={styles.inlineLabel}>
                  Tổng: {MEMBERS.reduce((s, m) => s + (shares[m] || 0), 0)} phần
                </Text>
              </View>
              {MEMBERS.map((m) => (
                <View key={m} style={styles.splitInputRow}>
                  <Text style={styles.itemName}>{m}</Text>
                  <View style={styles.shareStepper}>
                    <Pressable
                      style={styles.shareBtn}
                      onPress={() =>
                        setShares((prev) => ({ ...prev, [m]: Math.max(0, (prev[m] || 0) - 1) }))
                      }
                    >
                      <Text style={styles.shareBtnText}>−</Text>
                    </Pressable>
                    <Text style={[styles.shareVal, styles.tabular]}>{shares[m] || 0} phần</Text>
                    <Pressable
                      style={styles.shareBtn}
                      onPress={() => setShares((prev) => ({ ...prev, [m]: (prev[m] || 0) + 1 }))}
                    >
                      <Text style={styles.shareBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {/* Clean Borderless-style Itemized List */}
          {mode === 'ITEMIZED' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={styles.itemsTitle}>Các món ({items.length})</Text>
                <Pressable style={styles.addItemPill} onPress={() => setShowAddItem(true)}>
                  <Ionicons name="add" size={15} color="#FFFFFF" />
                  <Text style={styles.addItemText}>Thêm món</Text>
                </Pressable>
              </View>

              {items.map((item, idx) => (
                <Animated.View
                  key={item.id}
                  entering={FadeInDown.springify()}
                  exiting={FadeOutUp.duration(160)}
                  layout={LinearTransition.springify()}
                  style={[styles.itemRow, idx > 0 && styles.itemBorderTop]}
                >
                  <View style={styles.itemTop}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <View style={styles.itemPriceGroup}>
                      <Text style={[styles.itemPrice, styles.tabular]}>{formatVnd(item.price)}</Text>
                      <Pressable
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        onPress={() => handleDeleteItem(item.id)}
                      >
                        <Ionicons name="trash-outline" size={15} color={Theme.textLight} />
                      </Pressable>
                    </View>
                  </View>
                  <View style={styles.memberRow}>
                    {MEMBERS.map((m) => {
                      const active = item.members.includes(m);
                      return (
                        <Pressable
                          key={m}
                          style={[styles.memberPill, active && styles.memberPillActive]}
                          onPress={() => toggleItemMember(item.id, m)}
                        >
                          <Text style={[styles.memberPillText, active && styles.memberPillTextActive]}>
                            {active ? `✓ ${m}` : m}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>
              ))}

              {/* VAT / Fee inline */}
              <View style={styles.vatRow}>
                <Text style={styles.inlineLabel}>VAT + Phí − Giảm giá</Text>
                <TextInput
                  style={[styles.vatInput, styles.tabular]}
                  keyboardType="numeric"
                  value={extraNetInput}
                  onChangeText={setExtraNetInput}
                />
              </View>
            </View>
          ) : null}
        </Animated.View>

        {/* ZONE 3: Clean Breakdown Strip + Save CTA */}
        <View style={styles.breakdownRow}>
          {breakdown.map((b) => (
            <View key={b.name} style={styles.breakdownPill}>
              <Text style={styles.breakdownName}>{b.name}</Text>
              <Text style={[styles.breakdownAmt, styles.tabular]}>{formatVnd(b.amount)}</Text>
            </View>
          ))}
        </View>

        <Pressable
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
          onPress={handleSave}
        >
          <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
          <Text style={styles.saveBtnText}>Lưu vào {selectedGroup.name}</Text>
        </Pressable>
      </ScrollView>

      {/* Add Item Modal */}
      <Modal visible={showAddItem} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowAddItem(false)}>
          <Pressable style={[styles.sheetCard, cardShadow]} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Thêm món mới</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Tên món (VD: Bò nhúng giấm)"
              placeholderTextColor={Theme.textMuted}
              value={newItemName}
              onChangeText={setNewItemName}
            />
            <TextInput
              style={[styles.modalInput, styles.tabular]}
              placeholder="Giá tiền VND (VD: 180000)"
              placeholderTextColor={Theme.textMuted}
              keyboardType="numeric"
              value={newItemPrice}
              onChangeText={setNewItemPrice}
            />
            <View style={styles.modalBtnRow}>
              <Pressable style={styles.sheetCancelBtn} onPress={() => setShowAddItem(false)}>
                <Text style={styles.sheetCancelText}>Huỷ</Text>
              </Pressable>
              <Pressable style={styles.sheetConfirmBtn} onPress={handleAddItem}>
                <Text style={styles.sheetConfirmText}>Thêm món</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Camera / Photo Library Modal */}
      <Modal visible={showReceiptPicker} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowReceiptPicker(false)}>
          <View style={[styles.sheetCard, cardShadow]}>
            <Text style={styles.sheetTitle}>Chụp hoặc chọn hóa đơn</Text>
            <Pressable
              style={({ pressed }) => [styles.sheetOption, pressed && styles.pressed]}
              onPress={handleCaptureCamera}
            >
              <Ionicons name="camera" size={20} color={Theme.primaryDark} />
              <Text style={styles.sheetOptionText}>Chụp ảnh bill bằng Camera</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetOption, pressed && styles.pressed]}
              onPress={handlePickLibrary}
            >
              <Ionicons name="images" size={20} color={Theme.cardDark} />
              <Text style={styles.sheetOptionText}>Chọn ảnh từ Thư viện</Text>
            </Pressable>
            <Pressable style={styles.sheetCancel} onPress={() => setShowReceiptPicker(false)}>
              <Text style={styles.sheetCancelText}>Huỷ</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  content: { padding: 16, gap: 12, paddingBottom: 108 },
  heroCard: {
    backgroundColor: Theme.cardDark,
    borderRadius: 24,
    borderBottomWidth: 5,
    borderBottomColor: '#5B21B6',
    padding: 16,
    gap: 10,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { fontSize: 11, fontWeight: '800', color: '#DDD6FE', letterSpacing: 1 },
  scanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.champagne300,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  scanPillText: { fontSize: 11, fontWeight: '800', color: Theme.text },
  heroAmount: { fontSize: 32, fontWeight: '900', color: '#FFFFFF' },
  heroInputRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  heroAmountInput: { fontSize: 32, fontWeight: '900', color: '#FFFFFF', minWidth: 120 },
  heroCurrency: { fontSize: 20, fontWeight: '800', color: '#DDD6FE' },
  heroGroupScroll: { gap: 8 },
  heroGroupChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  heroGroupChipActive: { backgroundColor: '#FFFFFF' },
  heroGroupText: { fontSize: 12, fontWeight: '700', color: '#EDE9FE' },
  heroGroupTextActive: { color: Theme.cardDark, fontWeight: '800' },
  receiptStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Theme.card,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Theme.primaryBorder,
    padding: 10,
  },
  receiptThumb: { width: 42, height: 42, borderRadius: 10 },
  flex1: { flex: 1 },
  receiptTitle: { fontSize: 12, fontWeight: '800', color: Theme.text },
  receiptSub: { fontSize: 11, color: Theme.textMuted },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.cardDark,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  aiBtnText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  mainCard: {
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 16,
    gap: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleInput: { flex: 1, fontSize: 16, fontWeight: '800', color: Theme.text },
  divider: { height: 1, backgroundColor: Theme.border },
  inlineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inlineLabel: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  payerChips: { flexDirection: 'row', gap: 6 },
  payerChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: Theme.background,
  },
  payerChipActive: { backgroundColor: Theme.cardDark },
  payerText: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  payerTextActive: { color: '#FFFFFF' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: Theme.background,
    borderRadius: 14,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: Theme.cardDark },
  segText: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  segTextActive: { color: '#FFFFFF', fontWeight: '800' },
  itemsSection: { gap: 4, marginTop: 2 },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  itemsTitle: { fontSize: 13, fontWeight: '800', color: Theme.text },
  addItemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  addItemText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  itemRow: { paddingVertical: 10, gap: 8 },
  itemBorderTop: { borderTopWidth: 1, borderTopColor: Theme.border },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { fontSize: 14, fontWeight: '700', color: Theme.text },
  itemPriceGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemPrice: { fontSize: 13, fontWeight: '800', color: Theme.primaryDark },
  memberRow: { flexDirection: 'row', gap: 8 },
  memberPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: Theme.background,
  },
  memberPillActive: { backgroundColor: Theme.primaryLight },
  memberPillText: { fontSize: 12, fontWeight: '600', color: Theme.textMuted },
  memberPillTextActive: { color: Theme.primaryDark, fontWeight: '800' },
  vatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  vatInput: {
    backgroundColor: Theme.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '800',
    color: Theme.text,
    minWidth: 90,
    textAlign: 'right',
  },
  splitInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  pctInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pctInput: {
    fontSize: 14,
    fontWeight: '800',
    color: Theme.text,
    minWidth: 34,
    textAlign: 'right',
  },
  shareStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shareBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Theme.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: { fontSize: 16, fontWeight: '900', color: Theme.text },
  shareVal: { fontSize: 13, fontWeight: '800', color: Theme.text, minWidth: 50, textAlign: 'center' },
  breakdownRow: { flexDirection: 'row', gap: 8 },
  breakdownPill: {
    flex: 1,
    backgroundColor: Theme.card,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Theme.border,
    paddingVertical: 10,
    alignItems: 'center',
  },
  breakdownName: { fontSize: 11, fontWeight: '700', color: Theme.textMuted },
  breakdownAmt: { fontSize: 13, fontWeight: '900', color: Theme.text, marginTop: 2 },
  saveBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Theme.primary,
    borderBottomWidth: 4,
    borderBottomColor: Theme.primaryDark,
    paddingVertical: 15,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 75, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: { backgroundColor: Theme.card, borderRadius: 24, padding: 18, gap: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Theme.text },
  modalInput: {
    borderWidth: 2,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Theme.text,
    backgroundColor: Theme.background,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  sheetCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Theme.background,
    alignItems: 'center',
  },
  sheetConfirmBtn: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Theme.primary,
    alignItems: 'center',
  },
  sheetConfirmText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: Theme.background,
  },
  sheetOptionText: { fontSize: 14, fontWeight: '700', color: Theme.text },
  sheetCancel: { alignItems: 'center', paddingVertical: 10 },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: Theme.textMuted },
  pressed: { opacity: 0.85 },
});
