import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { MascotMood } from '@/components/SplitMateMascot';
import { MascotModal } from '@/components/MascotModal';
import { playSfx } from '@/services/sound';
import Animated, { FadeInDown, FadeOutUp, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/api';
import { cardShadow, formatVnd, LUXE_SLICE_COLORS, Theme } from '@/constants/Theme';

type SplitMode = 'EQUAL' | 'PERCENT' | 'SHARE' | 'ITEMIZED';

interface BillItem {
  id: string;
  name: string;
  price: number;
  members: string[];
}

interface GroupOption {
  id: string;
  name: string;
  members: string[];
}

const GROUPS: GroupOption[] = [
  { id: 'demo-dalat', name: 'Đà Lạt 2026', members: ['An', 'Bình', 'Cường', 'Dũng'] },
  {
    id: 'demo-nhau',
    name: 'Team Nhậu T6',
    members: ['An', 'Bình', 'Cường', 'Dũng', 'Hùng', 'Lan', 'Minh', 'Trang'],
  },
  { id: 'demo-tro', name: 'Phòng trọ Q7', members: ['An', 'Minh', 'Tuấn'] },
  {
    id: 'demo-company',
    name: 'Team Công ty',
    members: ['An', 'Bình', 'Cường', 'Dũng', 'Hùng', 'Lan', 'Minh', 'Trang', 'Khánh', 'Vy'],
  },
];

function memberColor(name: string, allMembers: string[]): string {
  const idx = Math.max(0, allMembers.indexOf(name));
  return LUXE_SLICE_COLORS[idx % LUXE_SLICE_COLORS.length];
}

function summarizeMembers(selected: string[], allMembers: string[]): string {
  if (selected.length === 0) return 'Chưa chọn ai';
  if (selected.length === allMembers.length) return `Cả nhóm (${allMembers.length} người)`;
  if (selected.length <= 2) return selected.join(', ');
  return `${selected[0]}, ${selected[1]} +${selected.length - 2} người`;
}

export default function AddExpenseScreen() {
  const { token } = useAuth();
  const [selectedGroupId, setSelectedGroupId] = useState(GROUPS[0].id);
  const selectedGroup = GROUPS.find((g) => g.id === selectedGroupId) || GROUPS[0];
  const groupMembers = selectedGroup.members;

  const [paidBy, setPaidBy] = useState('An');
  const [title, setTitle] = useState('Lẩu gà lá é');
  const [totalInput, setTotalInput] = useState('550000');
  const [extraNetInput, setExtraNetInput] = useState('50000');
  const [mode, setMode] = useState<SplitMode>('ITEMIZED');

  const [equalMembers, setEqualMembers] = useState<string[]>(GROUPS[0].members);
  const [percents, setPercents] = useState<Record<string, string>>({
    An: '25',
    Bình: '25',
    Cường: '25',
    Dũng: '25',
  });
  const [shares, setShares] = useState<Record<string, number>>({
    An: 2,
    Bình: 1,
    Cường: 1,
    Dũng: 1,
  });

  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [scanningAi, setScanningAi] = useState(false);
  const [showReceiptPicker, setShowReceiptPicker] = useState(false);
  const [statusModal, setStatusModal] = useState<{
    visible: boolean;
    mood: MascotMood;
    title: string;
    subtitle: string;
  }>({ visible: false, mood: 'loading', title: '', subtitle: '' });

  // Modals for scalable multi-member selection
  const [showPayerModal, setShowPayerModal] = useState(false);
  const [payerSearch, setPayerSearch] = useState('');

  // activePickerTarget: 'EQUAL' for equal-split participants, or item.id for a specific dish
  const [activePickerTarget, setActivePickerTarget] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');

  const [showAllBreakdown, setShowAllBreakdown] = useState(false);

  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');

  const [items, setItems] = useState<BillItem[]>([
    { id: '1', name: 'Nồi lẩu Thái', price: 300000, members: ['An', 'Bình', 'Cường', 'Dũng'] },
    { id: '2', name: 'Đĩa hải sản', price: 150000, members: ['An', 'Bình'] },
    { id: '3', name: 'Đĩa rau + nước', price: 50000, members: ['Cường', 'Dũng'] },
  ]);

  const handleSelectGroup = (group: GroupOption) => {
    setSelectedGroupId(group.id);
    const mList = group.members;
    if (!mList.includes(paidBy)) {
      setPaidBy(mList[0]);
    }
    setEqualMembers([...mList]);

    // Distribute default percents & shares cleanly for new group
    const basePct = Math.floor(100 / mList.length);
    const nextPcts: Record<string, string> = {};
    const nextShares: Record<string, number> = {};
    mList.forEach((m, idx) => {
      nextPcts[m] = String(idx === 0 ? 100 - basePct * (mList.length - 1) : basePct);
      nextShares[m] = 1;
    });
    setPercents(nextPcts);
    setShares(nextShares);

    // Reset item participants to valid members of the selected group
    setItems((prev) =>
      prev.map((it) => {
        const valid = it.members.filter((m) => mList.includes(m));
        return { ...it, members: valid.length > 0 ? valid : [...mList] };
      })
    );
  };

  const itemsSubtotal = useMemo(() => items.reduce((s, it) => s + it.price, 0), [items]);
  const computedItemizedGrandTotal = itemsSubtotal + (Number(extraNetInput) || 0);
  const displayTotal = mode === 'ITEMIZED' ? computedItemizedGrandTotal : Number(totalInput) || 0;

  const activeEditingItem = useMemo(
    () => (activePickerTarget && activePickerTarget !== 'EQUAL' ? items.find((i) => i.id === activePickerTarget) || null : null),
    [activePickerTarget, items]
  );

  const pickerSelectedMembers =
    activePickerTarget === 'EQUAL'
      ? equalMembers
      : activeEditingItem
      ? activeEditingItem.members
      : [];

  const togglePickerMember = (member: string) => {
    if (activePickerTarget === 'EQUAL') {
      setEqualMembers((prev) =>
        prev.includes(member) ? prev.filter((m) => m !== member) : [...prev, member]
      );
      return;
    }
    if (!activePickerTarget) return;
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== activePickerTarget) return item;
        const exists = item.members.includes(member);
        return {
          ...item,
          members: exists ? item.members.filter((m) => m !== member) : [...item.members, member],
        };
      })
    );
  };

  const setAllPickerMembers = (selectAll: boolean) => {
    const next = selectAll ? [...groupMembers] : [];
    if (activePickerTarget === 'EQUAL') {
      setEqualMembers(next);
      return;
    }
    if (!activePickerTarget) return;
    setItems((prev) =>
      prev.map((item) => (item.id === activePickerTarget ? { ...item, members: next } : item))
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
      members: [...groupMembers],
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

  const distributeEqualPercents = () => {
    const base = Math.floor(100 / groupMembers.length);
    const next: Record<string, string> = {};
    groupMembers.forEach((m, idx) => {
      next[m] = String(idx === 0 ? 100 - base * (groupMembers.length - 1) : base);
    });
    setPercents(next);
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
      setStatusModal({
        visible: true,
        mood: 'error',
        title: 'Chưa có ảnh bill',
        subtitle: 'Vui lòng chụp hoặc chọn lại ảnh hóa đơn nhé!',
      });
      return;
    }
    setScanningAi(true);
    setStatusModal({
      visible: true,
      mood: 'loading',
      title: 'Matey đang đọc hóa đơn...',
      subtitle: 'Đang dùng Gemini AI tách từng món, VAT và tổng tiền cho bạn.',
    });
    try {
      const scanned = await api.scanReceipt(
        token || '',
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
          members: [...groupMembers],
        }))
      );
      playSfx('success');
      setStatusModal({
        visible: true,
        mood: scanned.demoMode ? 'idle' : 'success',
        title: scanned.demoMode ? 'Backend chưa có Gemini Key' : `Đã tách ${scanned.items.length} món!`,
        subtitle: scanned.demoMode
          ? 'Backend đang trả dữ liệu mẫu vì chưa nhận được Gemini API Key hợp lệ.'
          : `Đã tự động điền vào bill cho nhóm ${selectedGroup.name} (${formatVnd(scanned.totalAmount)}).`,
      });
    } catch (e: unknown) {
      let msg = e instanceof Error ? e.message : 'Lỗi mạng';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.message) msg = parsed.message;
      } catch {
        // Keep raw message
      }
      setStatusModal({
        visible: true,
        mood: 'error',
        title: 'Matey đọc bill chưa trôi!',
        subtitle: msg,
      });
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
      const active = equalMembers.filter((m) => groupMembers.includes(m));
      if (active.length === 0) return groupMembers.map((m) => ({ name: m, amount: 0 }));
      const per = Math.floor(total / active.length);
      return groupMembers.map((m) => {
        const idx = active.indexOf(m);
        if (idx === -1) return { name: m, amount: 0 };
        return {
          name: m,
          amount: idx === 0 ? total - per * (active.length - 1) : per,
        };
      });
    }

    if (mode === 'PERCENT') {
      return groupMembers.map((m) => {
        const pct = Number(percents[m] || 0);
        return { name: m, amount: Math.round((total * pct) / 100) };
      });
    }

    if (mode === 'SHARE') {
      const totalShares = groupMembers.reduce((sum, m) => sum + (shares[m] || 0), 0);
      return groupMembers.map((m) => {
        const w = shares[m] || 0;
        return { name: m, amount: totalShares > 0 ? Math.round((total * w) / totalShares) : 0 };
      });
    }

    const subtotals: Record<string, number> = {};
    groupMembers.forEach((m) => {
      subtotals[m] = 0;
    });
    let itemsSub = 0;
    for (const item of items) {
      const validMembers = item.members.filter((m) => groupMembers.includes(m));
      if (validMembers.length === 0) continue;
      itemsSub += item.price;
      const share = item.price / validMembers.length;
      for (const m of validMembers) {
        subtotals[m] = (subtotals[m] || 0) + share;
      }
    }
    const extra = Number(extraNetInput) || 0;
    return groupMembers.map((m) => {
      const base = subtotals[m] || 0;
      const finalAmt = itemsSub > 0 ? Math.round(base + extra * (base / itemsSub)) : 0;
      return { name: m, amount: finalAmt };
    });
  }, [items, mode, displayTotal, extraNetInput, percents, shares, groupMembers, equalMembers]);

  const handleSave = () => {
    if (!title.trim()) {
      setStatusModal({
        visible: true,
        mood: 'error',
        title: 'Thiếu tên khoản chi',
        subtitle: 'Hãy đặt tên cho hóa đơn này (VD: Lẩu gà lá é) rồi lưu nhé!',
      });
      return;
    }
    playSfx('success');
    setStatusModal({
      visible: true,
      mood: 'success',
      title: 'Đã lưu hóa đơn!',
      subtitle: `"${title}" (${formatVnd(displayTotal)}) do ${paidBy} ứng trước đã lưu vào ${selectedGroup.name}.`,
    });
  };

  const filteredPayerList = useMemo(() => {
    const q = payerSearch.trim().toLowerCase();
    return q ? groupMembers.filter((m) => m.toLowerCase().includes(q)) : groupMembers;
  }, [groupMembers, payerSearch]);

  const filteredPickerMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return q ? groupMembers.filter((m) => m.toLowerCase().includes(q)) : groupMembers;
  }, [groupMembers, memberSearch]);

  const renderAvatarSummaryBar = (selected: string[], onOpen: () => void) => {
    const valid = selected.filter((m) => groupMembers.includes(m));
    const shownAvatars = valid.slice(0, 4);
    const extraCount = Math.max(0, valid.length - 4);

    return (
      <Pressable
        style={({ pressed }) => [
          styles.memberSelectorBar,
          valid.length === 0 && styles.memberSelectorBarEmpty,
          pressed && styles.pressed,
        ]}
        onPress={onOpen}
      >
        <View style={styles.selectorLeft}>
          {shownAvatars.length > 0 ? (
            <View style={styles.avatarStack}>
              {shownAvatars.map((m, idx) => (
                <View
                  key={m}
                  style={[
                    styles.tinyAvatar,
                    {
                      backgroundColor: memberColor(m, groupMembers),
                      marginLeft: idx === 0 ? 0 : -7,
                    },
                  ]}
                >
                  <Text style={styles.tinyAvatarText}>{m[0]}</Text>
                </View>
              ))}
              {extraCount > 0 ? (
                <View style={[styles.tinyAvatar, styles.extraAvatar]}>
                  <Text style={styles.extraAvatarText}>+{extraCount}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <Ionicons name="alert-circle-outline" size={18} color={Theme.error} />
          )}
          <Text
            style={[
              styles.selectorSummaryText,
              valid.length === 0 && { color: Theme.error },
            ]}
            numberOfLines={1}
          >
            {summarizeMembers(valid, groupMembers)}
          </Text>
        </View>

        <View style={styles.editMembersPill}>
          <Text style={styles.editMembersText}>Chọn</Text>
          <Ionicons name="chevron-down" size={12} color={Theme.champagne600} />
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
            <Text style={[styles.heroAmount, styles.tabular]} numberOfLines={1} adjustsFontSizeToFit>
              {formatVnd(displayTotal)}
            </Text>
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
                  onPress={() => handleSelectGroup(g)}
                >
                  <Text style={[styles.heroGroupText, active && styles.heroGroupTextActive]}>
                    {g.name} ({g.members.length})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Compact Receipt Preview Strip */}
        {receiptUri ? (
          <Animated.View entering={FadeInDown.springify()} style={styles.receiptStrip}>
            <Image source={{ uri: receiptUri }} style={styles.receiptThumb} />
            <View style={styles.flex1}>
              <Text style={styles.receiptTitle} numberOfLines={1}>
                Ảnh hóa đơn sẵn sàng
              </Text>
              <Text style={styles.receiptSub} numberOfLines={1}>
                Bấm AI Tách Món để điền
              </Text>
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
              hitSlop={8}
              onPress={() => {
                setReceiptUri(null);
                setReceiptBase64(null);
              }}
            >
              <Ionicons name="close-circle" size={20} color={Theme.textLight} />
            </Pressable>
          </Animated.View>
        ) : null}

        {/* ZONE 2: Title + Scalable Payer Picker + Split Mode */}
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

          {/* Scalable Payer Picker Button (Works for 3 to 50+ members) */}
          <View style={styles.inlineRow}>
            <Text style={styles.inlineLabel}>Người trả trước</Text>
            <Pressable
              style={({ pressed }) => [styles.payerSelectorBtn, pressed && styles.pressed]}
              onPress={() => {
                setPayerSearch('');
                setShowPayerModal(true);
              }}
            >
              <View
                style={[
                  styles.payerAvatar,
                  { backgroundColor: memberColor(paidBy, groupMembers) },
                ]}
              >
                <Text style={styles.payerAvatarText}>{paidBy[0]}</Text>
              </View>
              <Text style={styles.payerSelectedName} numberOfLines={1}>
                {paidBy}
              </Text>
              <Ionicons name="chevron-down" size={14} color={Theme.textMuted} />
            </Pressable>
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

          {/* EQUAL Mode: Scalable Participant Selector */}
          {mode === 'EQUAL' ? (
            <View style={styles.itemsSection}>
              <Text style={styles.inlineLabel}>Những người tham gia chia đều:</Text>
              {renderAvatarSummaryBar(equalMembers, () => {
                setMemberSearch('');
                setActivePickerTarget('EQUAL');
              })}
            </View>
          ) : null}

          {/* PERCENT Mode */}
          {mode === 'PERCENT' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={styles.itemsTitle}>
                  Tổng: {groupMembers.reduce((s, m) => s + (Number(percents[m]) || 0), 0)}% / 100%
                </Text>
                <Pressable style={styles.quickActionLink} onPress={distributeEqualPercents}>
                  <Text style={styles.quickActionLinkText}>Chia đều %</Text>
                </Pressable>
              </View>
              {groupMembers.map((m) => (
                <View key={m} style={styles.splitInputRow}>
                  <View style={styles.memberRowLeft}>
                    <View style={[styles.smallDot, { backgroundColor: memberColor(m, groupMembers) }]} />
                    <Text style={styles.itemName} numberOfLines={1}>
                      {m}
                    </Text>
                  </View>
                  <View style={styles.pctInputBox}>
                    <TextInput
                      style={[styles.pctInput, styles.tabular]}
                      keyboardType="numeric"
                      maxLength={3}
                      value={percents[m] ?? '0'}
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

          {/* SHARE Mode */}
          {mode === 'SHARE' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={styles.itemsTitle}>
                  Tổng: {groupMembers.reduce((s, m) => s + (shares[m] || 0), 0)} phần
                </Text>
                <Pressable
                  style={styles.quickActionLink}
                  onPress={() => {
                    const reset: Record<string, number> = {};
                    groupMembers.forEach((m) => {
                      reset[m] = 1;
                    });
                    setShares(reset);
                  }}
                >
                  <Text style={styles.quickActionLinkText}>Đặt về 1 phần</Text>
                </Pressable>
              </View>
              {groupMembers.map((m) => (
                <View key={m} style={styles.splitInputRow}>
                  <View style={styles.memberRowLeft}>
                    <View style={[styles.smallDot, { backgroundColor: memberColor(m, groupMembers) }]} />
                    <Text style={styles.itemName} numberOfLines={1}>
                      {m}
                    </Text>
                  </View>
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

          {/* ITEMIZED Mode: Clean Compact Avatar Summary per Dish */}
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
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.itemPriceGroup}>
                      <Text style={[styles.itemPrice, styles.tabular]}>{formatVnd(item.price)}</Text>
                      <Pressable hitSlop={8} onPress={() => handleDeleteItem(item.id)}>
                        <Ionicons name="trash-outline" size={15} color={Theme.textLight} />
                      </Pressable>
                    </View>
                  </View>

                  {/* Compact Avatar Stack Summary Bar instead of 10 overflowing chips */}
                  {renderAvatarSummaryBar(item.members, () => {
                    setMemberSearch('');
                    setActivePickerTarget(item.id);
                  })}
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

        {/* ZONE 3: Scalable Breakdown Summary Card + Save CTA */}
        <View style={[styles.breakdownCard, cardShadow]}>
          <View style={styles.itemsHeader}>
            <Text style={styles.itemsTitle}>Phân bổ ({groupMembers.length} thành viên)</Text>
            <Pressable
              hitSlop={8}
              onPress={() => setShowAllBreakdown((v) => !v)}
              style={styles.quickActionLink}
            >
              <Text style={styles.quickActionLinkText}>
                {showAllBreakdown ? 'Thu gọn' : 'Xem dạng bảng'}
              </Text>
            </Pressable>
          </View>

          {showAllBreakdown ? (
            <View style={styles.breakdownTable}>
              {breakdown.map((b) => (
                <View key={b.name} style={styles.breakdownTableRow}>
                  <View style={styles.memberRowLeft}>
                    <View
                      style={[
                        styles.payerAvatar,
                        { backgroundColor: memberColor(b.name, groupMembers) },
                      ]}
                    >
                      <Text style={styles.payerAvatarText}>{b.name[0]}</Text>
                    </View>
                    <Text style={styles.breakdownTableName} numberOfLines={1}>
                      {b.name}
                    </Text>
                  </View>
                  <Text style={[styles.breakdownTableAmt, styles.tabular]}>
                    {formatVnd(b.amount)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.breakdownScroll}
            >
              {breakdown.map((b) => (
                <View key={b.name} style={styles.breakdownSlidePill}>
                  <View
                    style={[
                      styles.payerAvatar,
                      { backgroundColor: memberColor(b.name, groupMembers) },
                    ]}
                  >
                    <Text style={styles.payerAvatarText}>{b.name[0]}</Text>
                  </View>
                  <Text style={styles.breakdownName} numberOfLines={1}>
                    {b.name}
                  </Text>
                  <Text style={[styles.breakdownAmt, styles.tabular]} numberOfLines={1}>
                    {formatVnd(b.amount)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        <Pressable
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
          onPress={handleSave}
        >
          <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
          <Text style={styles.saveBtnText}>Lưu bill</Text>
        </Pressable>
      </ScrollView>

      {/* MODAL 1: Scalable Payer Picker */}
      <Modal visible={showPayerModal} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setShowPayerModal(false)}>
          <Pressable style={[styles.sheetCard, cardShadow]} onPress={() => {}}>
            <View style={styles.itemsHeader}>
              <Text style={styles.sheetTitle}>Ai là người trả tiền trước?</Text>
              <Pressable hitSlop={8} onPress={() => setShowPayerModal(false)}>
                <Ionicons name="close-circle" size={24} color={Theme.textLight} />
              </Pressable>
            </View>

            {groupMembers.length > 5 ? (
              <View style={styles.modalSearchBox}>
                <Ionicons name="search-outline" size={16} color={Theme.textLight} />
                <TextInput
                  style={styles.modalSearchInput}
                  placeholder="Tìm tên thành viên..."
                  placeholderTextColor={Theme.textLight}
                  value={payerSearch}
                  onChangeText={setPayerSearch}
                />
              </View>
            ) : null}

            <ScrollView style={styles.modalMemberScroll} contentContainerStyle={styles.modalMemberGrid}>
              {filteredPayerList.map((m) => {
                const active = paidBy === m;
                return (
                  <View key={m} style={styles.modalGridCol}>
                    <Pressable
                      style={[styles.modalMemberTile, active && styles.modalMemberTileActive]}
                      onPress={() => {
                        setPaidBy(m);
                        setShowPayerModal(false);
                      }}
                    >
                      <View
                        style={[
                          styles.payerAvatar,
                          { backgroundColor: memberColor(m, groupMembers) },
                        ]}
                      >
                        <Text style={styles.payerAvatarText}>{m[0]}</Text>
                      </View>
                      <Text
                        style={[styles.modalMemberName, active && styles.modalMemberNameActive]}
                        numberOfLines={1}
                      >
                        {m}
                      </Text>
                      <Ionicons
                        name={active ? 'radio-button-on' : 'radio-button-off'}
                        size={18}
                        color={active ? Theme.primaryDark : Theme.textLight}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL 2: Multi-Member Picker for Dish / Equal Split */}
      <Modal visible={!!activePickerTarget} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setActivePickerTarget(null)}>
          <Animated.View entering={ZoomIn.duration(180)} style={[styles.sheetCard, cardShadow]}>
            <Pressable style={styles.pickerInner} onPress={() => {}}>
              <View style={styles.itemsHeader}>
                <View style={styles.flex1}>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {activePickerTarget === 'EQUAL'
                      ? 'Người tham gia chia đều'
                      : `Ai ăn: ${activeEditingItem?.name || ''}`}
                  </Text>
                  <Text style={styles.pickerLiveSub}>
                    Đã chọn {pickerSelectedMembers.length}/{groupMembers.length} người
                    {activeEditingItem && pickerSelectedMembers.length > 0
                      ? ` • ${formatVnd(activeEditingItem.price / pickerSelectedMembers.length)}/người`
                      : ''}
                  </Text>
                </View>
                <Pressable hitSlop={8} onPress={() => setActivePickerTarget(null)}>
                  <Ionicons name="close-circle" size={24} color={Theme.textLight} />
                </Pressable>
              </View>

              {/* Quick Select All / Clear All */}
              <View style={styles.bulkActionRow}>
                <Pressable
                  style={styles.bulkBtn}
                  onPress={() => setAllPickerMembers(true)}
                >
                  <Ionicons name="checkmark-done" size={15} color={Theme.primaryDark} />
                  <Text style={styles.bulkBtnText}>Chọn cả nhóm ({groupMembers.length})</Text>
                </Pressable>
                <Pressable
                  style={styles.bulkBtnMuted}
                  onPress={() => setAllPickerMembers(false)}
                >
                  <Text style={styles.bulkBtnMutedText}>Bỏ chọn hết</Text>
                </Pressable>
              </View>

              {groupMembers.length > 5 ? (
                <View style={styles.modalSearchBox}>
                  <Ionicons name="search-outline" size={16} color={Theme.textLight} />
                  <TextInput
                    style={styles.modalSearchInput}
                    placeholder="Tìm nhanh thành viên..."
                    placeholderTextColor={Theme.textLight}
                    value={memberSearch}
                    onChangeText={setMemberSearch}
                  />
                </View>
              ) : null}

              <ScrollView style={styles.modalMemberScroll} contentContainerStyle={styles.modalMemberGrid}>
                {filteredPickerMembers.map((m) => {
                  const checked = pickerSelectedMembers.includes(m);
                  return (
                    <View key={m} style={styles.modalGridCol}>
                      <Pressable
                        style={[styles.modalMemberTile, checked && styles.modalMemberTileActive]}
                        onPress={() => togglePickerMember(m)}
                      >
                        <View
                          style={[
                            styles.payerAvatar,
                            { backgroundColor: memberColor(m, groupMembers) },
                          ]}
                        >
                          <Text style={styles.payerAvatarText}>{m[0]}</Text>
                        </View>
                        <Text
                          style={[styles.modalMemberName, checked && styles.modalMemberNameActive]}
                          numberOfLines={1}
                        >
                          {m}
                        </Text>
                        <Ionicons
                          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                          size={19}
                          color={checked ? Theme.primaryDark : Theme.textLight}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>

              <Pressable
                style={styles.sheetConfirmFullBtn}
                onPress={() => setActivePickerTarget(null)}
              >
                <Text style={styles.sheetConfirmText}>
                  Xong ({pickerSelectedMembers.length} người)
                </Text>
              </Pressable>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

      {/* MODAL 3: Add New Dish */}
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

      {/* MODAL 4: Camera / Photo Library */}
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

      <MascotModal
        visible={statusModal.visible}
        mood={statusModal.mood}
        title={statusModal.title}
        subtitle={statusModal.subtitle}
        onClose={() => setStatusModal((prev) => ({ ...prev, visible: false }))}
      />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Theme.background },
  container: { flex: 1, backgroundColor: 'transparent' },
  content: { padding: 16, gap: 12, paddingBottom: 108 },
  heroCard: {
    backgroundColor: Theme.cardDark,
    borderRadius: 24,
    borderBottomWidth: 5,
    borderBottomColor: '#5B21B6',
    padding: 16,
    gap: 10,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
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
    gap: 8,
    backgroundColor: Theme.card,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: Theme.primaryBorder,
    padding: 10,
    overflow: 'hidden',
  },
  receiptThumb: { width: 40, height: 40, flexShrink: 0, borderRadius: 10 },
  flex1: { flex: 1, minWidth: 0 },
  receiptTitle: { fontSize: 12, fontWeight: '800', color: Theme.text },
  receiptSub: { fontSize: 11, color: Theme.textMuted },
  aiBtn: {
    flexShrink: 0,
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
    width: '100%',
    backgroundColor: Theme.card,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleInput: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '800', color: Theme.text },
  divider: { height: 1, backgroundColor: Theme.border },
  inlineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  inlineLabel: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  payerSelectorBtn: {
    maxWidth: '65%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    paddingLeft: 6,
    paddingRight: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  payerAvatar: {
    width: 24,
    height: 24,
    flexShrink: 0,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payerAvatarText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  payerSelectedName: { flexShrink: 1, fontSize: 13, fontWeight: '800', color: Theme.text },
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
  itemsSection: { gap: 8, marginTop: 2 },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemsTitle: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '800', color: Theme.text },
  quickActionLink: {
    flexShrink: 0,
    backgroundColor: Theme.champagne100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  quickActionLinkText: { fontSize: 11, fontWeight: '800', color: Theme.champagne600 },
  addItemPill: {
    flexShrink: 0,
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
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: Theme.text },
  itemPriceGroup: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemPrice: { fontSize: 13, fontWeight: '800', color: Theme.primaryDark },
  memberSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  memberSelectorBarEmpty: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  selectorLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarStack: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  tinyAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tinyAvatarText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  extraAvatar: { backgroundColor: '#1E1B4B', marginLeft: -7 },
  extraAvatarText: { color: '#FDE047', fontSize: 9, fontWeight: '900' },
  selectorSummaryText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '700',
    color: Theme.text,
  },
  editMembersPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Theme.champagne100,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  editMembersText: { fontSize: 11, fontWeight: '800', color: Theme.champagne600 },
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
  memberRowLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallDot: { width: 9, height: 9, borderRadius: 5, flexShrink: 0 },
  splitInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  pctInputBox: {
    flexShrink: 0,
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
    flexShrink: 0,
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
  breakdownCard: {
    width: '100%',
    backgroundColor: Theme.card,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Theme.border,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
  },
  breakdownScroll: { gap: 8 },
  breakdownSlidePill: {
    width: 104,
    backgroundColor: Theme.background,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Theme.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  breakdownName: { fontSize: 12, fontWeight: '800', color: Theme.text },
  breakdownAmt: { fontSize: 12, fontWeight: '900', color: Theme.primaryDark },
  breakdownTable: { gap: 6 },
  breakdownTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.background,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  breakdownTableName: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '800', color: Theme.text },
  breakdownTableAmt: { flexShrink: 0, fontSize: 13, fontWeight: '900', color: Theme.primaryDark },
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
    backgroundColor: 'rgba(30, 27, 75, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: Theme.card,
    borderRadius: 24,
    padding: 18,
    gap: 12,
    overflow: 'hidden',
  },
  pickerInner: { gap: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: Theme.text },
  pickerLiveSub: { fontSize: 12, fontWeight: '700', color: Theme.primaryDark, marginTop: 2 },
  bulkActionRow: { flexDirection: 'row', gap: 8 },
  bulkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Theme.primaryLight,
    borderWidth: 1.5,
    borderColor: Theme.primaryBorder,
    paddingVertical: 8,
    borderRadius: 12,
  },
  bulkBtnText: { fontSize: 12, fontWeight: '800', color: Theme.primaryDark },
  bulkBtnMuted: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Theme.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkBtnMutedText: { fontSize: 12, fontWeight: '700', color: Theme.textMuted },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  modalSearchInput: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600', color: Theme.text },
  modalMemberScroll: { maxHeight: 290 },
  modalMemberGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  modalGridCol: {
    width: '50%',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  modalMemberTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.background,
    borderWidth: 1.5,
    borderColor: Theme.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  modalMemberTileActive: {
    backgroundColor: Theme.primaryLight,
    borderColor: Theme.primary,
  },
  modalMemberName: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700', color: Theme.text },
  modalMemberNameActive: { color: Theme.primaryDark, fontWeight: '800' },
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
  sheetConfirmFullBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: Theme.primary,
    borderBottomWidth: 3,
    borderBottomColor: Theme.primaryDark,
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
  sheetOptionText: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700', color: Theme.text },
  sheetCancel: { alignItems: 'center', paddingVertical: 10 },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: Theme.textMuted },
  pressed: { opacity: 0.85 },
});
