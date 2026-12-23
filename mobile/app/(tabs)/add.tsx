import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SoundPressable as Pressable } from '@/components/SoundPressable';
import { appAlert } from '@/components/AppDialog';
import { LucianButton, LucianSegmentedControl } from '@/components/LucianComponents';
import { MintVioletBackdrop } from '@/components/MintVioletBackdrop';
import { NotificationBellButton } from '@/components/NotificationBellButton';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { MascotMood } from '@/components/SplitMateMascot';
import { MascotModal } from '@/components/MascotModal';
import { playSfx } from '@/services/sound';
import Animated, { FadeInDown, FadeOutUp, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/ThemeContext';
import { api, GroupMemberDto } from '@/services/api';
import { isWheelTsBilled, markGroupEventCompleted } from '@/services/wheelLock';
import { formatVnd, Theme } from '@/constants/Theme';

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
  memberDtos?: GroupMemberDto[];
}

const DEMO_GROUPS: GroupOption[] = [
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

function parsePct(raw?: string): number {
  const num = parseFloat((raw || '0').replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(100, Math.round(num * 100) / 100);
}

function formatPct(num: number): string {
  const rounded = Math.round(num * 100) / 100;
  return String(rounded);
}

function sanitizePercentInput(raw: string): string {
  const cleaned = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  let formatted = parts[0] || '';
  if (parts.length > 1) {
    formatted += '.' + parts.slice(1).join('').slice(0, 2);
  }
  const num = parseFloat(formatted);
  if (Number.isFinite(num) && num > 100) return '100';
  return formatted;
}

/**
 * Splits 100% cleanly so `winner` bears `winnerPct` and the remaining `(100 - winnerPct)%`
 * is divided evenly across active peers (or all non-winner members) summing to EXACTLY 100%.
 */
function buildWheelPercents(
  allMembers: string[],
  activeMembers: string[],
  winnerName: string,
  winnerPct: number
): Record<string, string> {
  const result: Record<string, string> = {};
  if (allMembers.length === 0) return result;

  if (allMembers.length === 1) {
    result[allMembers[0]] = '100';
    return result;
  }

  const clampedWinner = Math.max(0, Math.min(100, Math.round(winnerPct * 100) / 100));
  const winnerMatched =
    allMembers.find((m) => m.trim().toLowerCase() === winnerName.trim().toLowerCase()) ||
    allMembers[0];

  const activeOthers = activeMembers.filter((m) => allMembers.includes(m) && m !== winnerMatched);
  const peers = activeOthers.length > 0 ? activeOthers : allMembers.filter((m) => m !== winnerMatched);

  allMembers.forEach((m) => {
    result[m] = '0';
  });
  result[winnerMatched] = formatPct(clampedWinner);

  if (peers.length > 0) {
    const remCents = Math.max(0, 10000 - Math.round(clampedWinner * 100));
    const baseCents = Math.floor(remCents / peers.length);
    const leftover = remCents - baseCents * peers.length;
    peers.forEach((p, idx) => {
      const cents = baseCents + (idx < leftover ? 1 : 0);
      result[p] = formatPct(cents / 100);
    });
  }

  return result;
}

function buildEqualPercentsMap(members: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  if (members.length === 0) return result;
  const baseCents = Math.floor(10000 / members.length);
  const leftover = 10000 - baseCents * members.length;
  members.forEach((m, idx) => {
    const cents = baseCents + (idx < leftover ? 1 : 0);
    result[m] = formatPct(cents / 100);
  });
  return result;
}

function memberColor(name: string, allMembers: string[], palette: string[]): string {
  const idx = Math.max(0, allMembers.indexOf(name));
  return palette[idx % palette.length];
}

function summarizeMembers(selected: string[], allMembers: string[]): string {
  if (selected.length === 0) return 'Chưa chọn ai';
  if (selected.length === allMembers.length) return `Cả nhóm (${allMembers.length} người)`;
  if (selected.length <= 2) return selected.join(', ');
  return `${selected[0]}, ${selected[1]} +${selected.length - 2} người`;
}

export default function AddExpenseScreen() {
  const { token, user } = useAuth();
  const params = useLocalSearchParams<{
    wheelGroupId?: string;
    wheelGroupName?: string;
    wheelEventId?: string;
    wheelEventTitle?: string;
    wheelMembersJson?: string;
    wheelActiveMembersJson?: string;
    wheelWinner?: string;
    wheelWinnerPercent?: string;
    wheelTs?: string;
  }>();
  const { colors, sliceColors, shadowStyle, isDark } = useAppTheme();
  const [groupList, setGroupList] = useState<GroupOption[]>(DEMO_GROUPS);
  const [selectedGroupId, setSelectedGroupId] = useState(DEMO_GROUPS[0].id);
  const selectedGroup = groupList.find((g) => g.id === selectedGroupId) || groupList[0];
  const groupMembers = selectedGroup.members;

  const [paidBy, setPaidBy] = useState(DEMO_GROUPS[0].members[0]);
  const [title, setTitle] = useState('Lẩu gà lá é');
  const [totalInput, setTotalInput] = useState('550000');
  const [extraNetInput, setExtraNetInput] = useState('50000');
  const [mode, setMode] = useState<SplitMode>('ITEMIZED');

  const [equalMembers, setEqualMembers] = useState<string[]>(DEMO_GROUPS[0].members);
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
  const [wheelPreset, setWheelPreset] = useState<{
    wheelTs?: string;
    groupId: string;
    groupName: string;
    eventId?: string;
    eventTitle?: string;
    members: string[];
    activeMembers: string[];
    winner: string;
    winnerPct: number;
  } | null>(null);
  const lastWheelTsRef = useRef<string | undefined>(undefined);
  const [savingExpense, setSavingExpense] = useState(false);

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

  const loadGroups = useCallback(() => {
    if (!token) return;
    api
      .listGroups(token)
      .then(async (list) => {
        if (list.length === 0) return;
        const hydrated: GroupOption[] = await Promise.all(
          list.map(async (g) => {
            try {
              const members = await api.listMembers(token, g.id);
              return {
                id: g.id,
                name: g.name,
                members: members.length > 0 ? members.map((m) => m.displayName) : ['Thành viên'],
                memberDtos: members,
              };
            } catch {
              return { id: g.id, name: g.name, members: ['An', 'Bình'] };
            }
          })
        );
        setGroupList(hydrated);
        if (!params.wheelTs) {
          setSelectedGroupId((prev) =>
            hydrated.some((h) => h.id === prev) ? prev : hydrated[0].id
          );
        }
      })
      .catch(() => {});
  }, [token, params.wheelTs]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups])
  );

  // Ensure local equalMembers / percents / shares stay aligned if backend hydrates groupMembers
  useEffect(() => {
    if (groupMembers.length === 0) return;
    setPaidBy((prev) => (groupMembers.includes(prev) ? prev : groupMembers[0]));
    setEqualMembers((prev) => {
      const valid = prev.filter((m) => groupMembers.includes(m));
      return valid.length > 0 ? valid : [...groupMembers];
    });
    setShares((prev) => {
      const hasAny = groupMembers.some((m) => prev[m] !== undefined);
      if (hasAny) return prev;
      const next: Record<string, number> = {};
      groupMembers.forEach((m) => {
        next[m] = 1;
      });
      return next;
    });
    if (!wheelPreset || wheelPreset.groupId !== selectedGroup.id) {
      setPercents((prev) => {
        const allPresent = groupMembers.every((m) => prev[m] !== undefined);
        if (allPresent) return prev;
        return buildEqualPercentsMap(groupMembers);
      });
    }
  }, [groupMembers, selectedGroup.id, wheelPreset]);

  // Apply Wheel handoff when returning from "Chia bill ngay"
  useEffect(() => {
    if (!params.wheelTs || params.wheelTs === lastWheelTsRef.current) return;
    if (isWheelTsBilled(params.wheelTs)) return;
    lastWheelTsRef.current = params.wheelTs;

    let parsedMembers: string[] = [];
    let parsedActive: string[] = [];
    try {
      if (params.wheelMembersJson) parsedMembers = JSON.parse(params.wheelMembersJson);
    } catch {}
    try {
      if (params.wheelActiveMembersJson) parsedActive = JSON.parse(params.wheelActiveMembersJson);
    } catch {}

    const targetGroupId = params.wheelGroupId || groupList[0]?.id || DEMO_GROUPS[0].id;
    const existingGroup = groupList.find((g) => g.id === targetGroupId);
    const finalMembers =
      parsedMembers.length > 0
        ? parsedMembers
        : existingGroup?.members || ['An', 'Bình'];
    const finalGroupName = params.wheelGroupName || existingGroup?.name || 'Nhóm quay';
    const winnerName = (params.wheelWinner || finalMembers[0] || '').trim();
    const winnerPct = Math.max(0, Math.min(100, parseFloat(params.wheelWinnerPercent || '100') || 0));

    setGroupList((prev) => {
      const exists = prev.some((g) => g.id === targetGroupId);
      if (exists) {
        return prev.map((g) =>
          g.id === targetGroupId
            ? { ...g, name: finalGroupName, members: finalMembers }
            : g
        );
      }
      return [{ id: targetGroupId, name: finalGroupName, members: finalMembers }, ...prev];
    });

    setSelectedGroupId(targetGroupId);
    setMode('PERCENT');
    setEqualMembers([...finalMembers]);

    const wheelPctMap = buildWheelPercents(finalMembers, parsedActive, winnerName, winnerPct);
    setPercents(wheelPctMap);

    const nextShares: Record<string, number> = {};
    finalMembers.forEach((m) => {
      nextShares[m] = 1;
    });
    setShares(nextShares);

    // Choose payer: prefer logged-in user if in group, otherwise winner/first
    const myMatch = user?.name
      ? finalMembers.find((m) => m.trim().toLowerCase() === user.name.trim().toLowerCase())
      : undefined;
    setPaidBy(myMatch || winnerName || finalMembers[0]);

    const incomingEventTitle =
      params.wheelEventTitle && params.wheelEventTitle.trim() && params.wheelEventTitle !== 'Kèo mới'
        ? params.wheelEventTitle.trim()
        : '';

    setTitle((prev) =>
      incomingEventTitle
        ? incomingEventTitle
        : !prev.trim() || prev === 'Lẩu gà lá é' || prev.startsWith('Kèo Vòng Quay')
          ? `Kèo Vòng Quay • ${finalGroupName}`
          : prev
    );

    setWheelPreset({
      wheelTs: params.wheelTs,
      groupId: targetGroupId,
      groupName: finalGroupName,
      eventId: params.wheelEventId || undefined,
      eventTitle: incomingEventTitle || params.wheelEventTitle || undefined,
      members: finalMembers,
      activeMembers: parsedActive.length > 0 ? parsedActive : finalMembers,
      winner: winnerName,
      winnerPct,
    });
  }, [
    params.wheelTs,
    params.wheelGroupId,
    params.wheelGroupName,
    params.wheelMembersJson,
    params.wheelActiveMembersJson,
    params.wheelWinner,
    params.wheelWinnerPercent,
    user?.name,
  ]);

  const handleSelectGroup = (group: GroupOption) => {
    setSelectedGroupId(group.id);
    const mList = group.members;
    if (!mList.includes(paidBy)) {
      setPaidBy(mList[0]);
    }
    setEqualMembers([...mList]);
    setWheelPreset((prev) => (prev?.groupId === group.id ? prev : null));

    const nextPcts = buildEqualPercentsMap(mList);
    const nextShares: Record<string, number> = {};
    mList.forEach((m) => {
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
      appAlert('Thiếu thông tin', 'Vui lòng nhập tên món và giá tiền hợp lệ');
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
    setWheelPreset(null);
    setPercents(buildEqualPercentsMap(groupMembers));
  };

  const reapplyWheelPercents = () => {
    if (!wheelPreset) return;
    setPercents(
      buildWheelPercents(
        groupMembers,
        wheelPreset.activeMembers,
        wheelPreset.winner,
        wheelPreset.winnerPct
      )
    );
  };

  const totalPercentSum = useMemo(() => {
    const raw = groupMembers.reduce((sum, m) => sum + parsePct(percents[m]), 0);
    return Math.round(raw * 100) / 100;
  }, [groupMembers, percents]);

  const isPercentExact100 = Math.abs(totalPercentSum - 100) <= 0.05;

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
      appAlert('Chưa cấp quyền Camera', 'Vui lòng cấp quyền Camera trong Cài đặt để chụp ảnh hóa đơn.');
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
      appAlert('Chưa cấp quyền Ảnh', 'Vui lòng cấp quyền Thư viện ảnh để chọn hóa đơn.');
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
      const weightsCents = groupMembers.map((m) => Math.round(parsePct(percents[m]) * 100));
      const sumCents = weightsCents.reduce((s, c) => s + c, 0);
      if (total <= 0 || sumCents === 0) {
        return groupMembers.map((m) => ({ name: m, amount: 0 }));
      }
      if (Math.abs(sumCents - 10000) <= 5) {
        // Exact 100%: distribute using largest-remainder so total VND equals displayTotal to the exact đồng!
        const exacts = weightsCents.map((c) => (total * c) / sumCents);
        const floors = exacts.map((e) => Math.floor(e));
        let rem = total - floors.reduce((s, f) => s + f, 0);
        const order = exacts
          .map((e, i) => ({ i, frac: e - floors[i] }))
          .sort((a, b) => b.frac - a.frac);
        for (let k = 0; k < order.length && rem > 0; k += 1) {
          floors[order[k].i] += 1;
          rem -= 1;
        }
        return groupMembers.map((m, idx) => ({ name: m, amount: floors[idx] }));
      }
      return groupMembers.map((m, idx) => ({
        name: m,
        amount: Math.round((total * weightsCents[idx]) / 10000),
      }));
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

  const handleSave = async () => {
    if (!title.trim()) {
      setStatusModal({
        visible: true,
        mood: 'error',
        title: 'Thiếu tên khoản chi',
        subtitle: 'Hãy đặt tên cho hóa đơn này (VD: Lẩu gà lá é) rồi lưu nhé!',
      });
      return;
    }

    if (displayTotal <= 0) {
      setStatusModal({
        visible: true,
        mood: 'error',
        title: 'Chưa có tổng tiền',
        subtitle: 'Vui lòng nhập tổng số tiền lớn hơn 0đ trước khi lưu bill.',
      });
      return;
    }

    if (mode === 'PERCENT' && !isPercentExact100) {
      const diff = Math.round((100 - totalPercentSum) * 100) / 100;
      setStatusModal({
        visible: true,
        mood: 'error',
        title: `Tổng phần trăm đang là ${totalPercentSum}%`,
        subtitle:
          diff > 0
            ? `Còn thiếu ${diff}% nữa mới đủ 100%. Hãy điều chỉnh lại tỉ lệ % nhé!`
            : `Đang dư ${Math.abs(diff)}% so với 100%. Hãy giảm bớt phần trăm thừa nhé!`,
      });
      return;
    }

    const canPersistToServer =
      Boolean(token) &&
      !selectedGroup.id.startsWith('demo-') &&
      Boolean(selectedGroup.memberDtos && selectedGroup.memberDtos.length > 0);

    if (canPersistToServer && selectedGroup.memberDtos) {
      const dtos = selectedGroup.memberDtos;
      const payerDto =
        dtos.find((d) => d.displayName.trim().toLowerCase() === paidBy.trim().toLowerCase()) ||
        dtos[0];

      const payload: Record<string, unknown> = {
        title: title.trim(),
        paidByMemberId: payerDto.id,
        totalAmount: displayTotal,
        splitType: mode,
        note: wheelPreset
          ? `Áp dụng Vòng quay: ${wheelPreset.winner} chịu ${formatPct(wheelPreset.winnerPct)}%`
          : undefined,
      };

      if (mode === 'EQUAL') {
        payload.participantMemberIds = equalMembers
          .map((name) => dtos.find((d) => d.displayName === name)?.id)
          .filter(Boolean);
      } else if (mode === 'PERCENT') {
        // Ensure exact integer/decimal sum === 100 for BigDecimal comparison on backend
        const mapped = dtos.map((d) => ({
          memberId: d.id,
          value: parsePct(percents[d.displayName]),
        }));
        const sumCheck = mapped.reduce((s, x) => s + x.value, 0);
        if (Math.abs(100 - sumCheck) > 0 && Math.abs(100 - sumCheck) <= 0.1 && mapped.length > 0) {
          mapped[0].value = Math.round((mapped[0].value + (100 - sumCheck)) * 100) / 100;
        }
        payload.splits = mapped;
      } else if (mode === 'SHARE') {
        payload.splits = dtos.map((d) => ({
          memberId: d.id,
          value: shares[d.displayName] || 0,
        }));
      } else {
        payload.items = items.map((it) => ({
          name: it.name,
          price: it.price,
          sharedByMemberIds: it.members
            .map((name) => dtos.find((d) => d.displayName === name)?.id)
            .filter(Boolean),
        }));
      }

      if (wheelPreset?.wheelTs && isWheelTsBilled(wheelPreset.wheelTs)) {
        setStatusModal({
          visible: true,
          mood: 'error',
          title: 'Sự kiện đã chia bill',
          subtitle: 'Kết quả vòng quay này đã được lưu bill trước đó, không thể chia lại.',
        });
        return;
      }

      try {
        setSavingExpense(true);
        await api.createExpense(token!, selectedGroup.id, payload);
        const savedTitle = title.trim();
        markGroupEventCompleted(
          selectedGroup.id,
          wheelPreset?.wheelTs,
          'Sự kiện này đã chia bill xong',
          wheelPreset?.eventId || wheelPreset?.eventTitle || savedTitle
        );
        setWheelPreset(null);
        setTitle('');
        setTotalInput('');
        playSfx('success');
        setStatusModal({
          visible: true,
          mood: 'success',
          title: 'Đã lưu hóa đơn lên nhóm!',
          subtitle: `"${savedTitle}" (${formatVnd(displayTotal)}) do ${payerDto.displayName} ứng trước đã đồng bộ vào ${selectedGroup.name}.`,
        });
        return;
      } catch (e: unknown) {
        const cleanMsg =
          e instanceof Error && e.message && !e.message.trim().startsWith('{')
            ? e.message
            : 'Máy chủ chưa phản hồi, vui lòng thử lại sau.';
        setStatusModal({
          visible: true,
          mood: 'error',
          title: 'Chưa lưu được hóa đơn',
          subtitle: cleanMsg,
        });
        return;
      } finally {
        setSavingExpense(false);
      }
    }

    const savedDemoTitle = title.trim();
    markGroupEventCompleted(
      selectedGroup.id,
      wheelPreset?.wheelTs,
      'Sự kiện này đã chia bill xong',
      wheelPreset?.eventId || wheelPreset?.eventTitle || savedDemoTitle
    );
    setWheelPreset(null);
    setTitle('');
    setTotalInput('');
    playSfx('success');
    setStatusModal({
      visible: true,
      mood: 'success',
      title: 'Đã lưu hóa đơn!',
      subtitle: `"${savedDemoTitle}" (${formatVnd(displayTotal)}) do ${paidBy} ứng trước đã chia vào ${selectedGroup.name}.`,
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
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          valid.length === 0 && {
            borderColor: colors.error,
            backgroundColor: isDark ? 'rgba(244,63,94,0.16)' : '#FEF2F2',
          },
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
                      backgroundColor: memberColor(m, groupMembers, sliceColors),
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
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
          )}
          <Text
            style={[
              styles.selectorSummaryText,
              { color: valid.length === 0 ? colors.error : colors.text },
            ]}
            numberOfLines={1}
          >
            {summarizeMembers(valid, groupMembers)}
          </Text>
        </View>

        <View style={[styles.editMembersPill, { backgroundColor: colors.champagne100 }]}>
          <Text style={[styles.editMembersText, { color: colors.champagne600 }]}>Chọn</Text>
          <Ionicons name="chevron-down" size={12} color={colors.champagne600} />
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <MintVioletBackdrop subtle />
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Seamless Inline Header synced with Screen Backdrop */}
        <View style={styles.inlineHeaderRow}>
          <Text style={[styles.inlineHeaderTitle, { color: colors.text }]}>Thêm Bill</Text>
          <View style={styles.inlineHeaderActions}>
            <ThemeToggleButton size={36} />
            <NotificationBellButton size={36} />
          </View>
        </View>

        {/* ZONE 1: Hero Total & Quick Group/Camera Bar */}
        <Animated.View
          entering={FadeInDown.duration(260).springify()}
          style={[
            styles.heroCard,
            shadowStyle,
            !isDark && { backgroundColor: colors.cardDark },
            isDark && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
          ]}
        >
          {isDark ? (
            <Image
              source={require('@/assets/images/twilight-hero-v5.png')}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
              resizeMode="cover"
            />
          ) : null}
          <View style={styles.heroTopRow}>
            <Text style={styles.heroKicker}>TỔNG HÓA ĐƠN</Text>
            <Pressable
              style={({ pressed }) => [styles.scanPill, pressed && styles.pressed]}
              onPress={() => setShowReceiptPicker(true)}
            >
              <Ionicons name="camera" size={14} color="#4C1D95" />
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
            {groupList.map((g) => {
              const active = g.id === selectedGroupId;
              return (
                <Pressable
                  key={g.id}
                  style={[styles.heroGroupChip, active && styles.heroGroupChipActive]}
                  onPress={() => handleSelectGroup(g)}
                >
                  <Text
                    style={[
                      styles.heroGroupText,
                      active && { color: '#4C1D95', fontWeight: '800' },
                    ]}
                  >
                    {g.name} ({g.members.length})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* Compact Receipt Preview Strip */}
        {receiptUri ? (
          <Animated.View
            entering={FadeInDown.springify()}
            style={[styles.receiptStrip, { backgroundColor: colors.card, borderColor: colors.primaryBorder }]}
          >
            <Image source={{ uri: receiptUri }} style={styles.receiptThumb} />
            <View style={styles.flex1}>
              <Text style={[styles.receiptTitle, { color: colors.text }]} numberOfLines={1}>
                Ảnh hóa đơn sẵn sàng
              </Text>
              <Text style={[styles.receiptSub, { color: colors.textMuted }]} numberOfLines={1}>
                Bấm AI Tách Món để điền
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.aiBtn, { backgroundColor: colors.cardDark }, pressed && styles.pressed]}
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
              <Ionicons name="close-circle" size={20} color={colors.textLight} />
            </Pressable>
          </Animated.View>
        ) : null}

        {/* ZONE 2: Title + Scalable Payer Picker + Split Mode */}
        <Animated.View
          entering={FadeInDown.delay(50).duration(280).springify()}
          layout={LinearTransition.springify()}
          style={[styles.mainCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.titleRow}>
            <Ionicons name="receipt-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={[styles.titleInput, { color: colors.text }]}
              value={title}
              onChangeText={setTitle}
              placeholder="Tên khoản chi (VD: Lẩu gà lá é)"
              placeholderTextColor={colors.textLight}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {/* Scalable Payer Picker Button */}
          <View style={styles.inlineRow}>
            <Text style={[styles.inlineLabel, { color: colors.textMuted }]}>Người trả trước</Text>
            <Pressable
              style={({ pressed }) => [
                styles.payerSelectorBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                pressed && styles.pressed,
              ]}
              onPress={() => {
                setPayerSearch('');
                setShowPayerModal(true);
              }}
            >
              <View
                style={[
                  styles.payerAvatar,
                  { backgroundColor: memberColor(paidBy, groupMembers, sliceColors) },
                ]}
              >
                <Text style={styles.payerAvatarText}>{paidBy[0]}</Text>
              </View>
              <Text style={[styles.payerSelectedName, { color: colors.text }]} numberOfLines={1}>
                {paidBy}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>
          </View>

          {/* Lucian Sliding Split Mode */}
          <LucianSegmentedControl<SplitMode>
            compact
            accent="glass"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'EQUAL', label: 'Đều' },
              { value: 'PERCENT', label: '%' },
              { value: 'SHARE', label: 'Phần' },
              { value: 'ITEMIZED', label: 'Theo món' },
            ]}
          />

          {/* EQUAL Mode */}
          {mode === 'EQUAL' ? (
            <View style={styles.itemsSection}>
              <Text style={[styles.inlineLabel, { color: colors.textMuted }]}>Những người tham gia chia đều:</Text>
              {renderAvatarSummaryBar(equalMembers, () => {
                setMemberSearch('');
                setActivePickerTarget('EQUAL');
              })}
            </View>
          ) : null}

          {/* PERCENT Mode */}
          {mode === 'PERCENT' ? (
            <View style={styles.itemsSection}>
              {wheelPreset && wheelPreset.groupId === selectedGroup.id ? (
                <View
                  style={[
                    styles.wheelBannerBox,
                    {
                      backgroundColor: isDark ? 'rgba(45, 212, 191, 0.12)' : colors.primaryLight,
                      borderColor: colors.primaryBorder,
                    },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.wheelBannerTitle, { color: colors.primaryDark }]} numberOfLines={1}>
                      🎯 Áp dụng kết quả Vòng quay
                    </Text>
                    <Text style={[styles.wheelBannerSub, { color: colors.text }]} numberOfLines={2}>
                      {wheelPreset.winner} chịu {formatPct(wheelPreset.winnerPct)}% • phần còn lại ({formatPct(100 - wheelPreset.winnerPct)}%) tự động chia đều
                    </Text>
                  </View>
                  <Pressable hitSlop={8} onPress={() => setWheelPreset(null)}>
                    <Ionicons name="close-circle" size={18} color={colors.primaryDark} />
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.itemsHeader}>
                <Text
                  style={[
                    styles.itemsTitle,
                    { color: isPercentExact100 ? colors.success : colors.error },
                  ]}
                >
                  Tổng: {totalPercentSum}% / 100%
                  {!isPercentExact100
                    ? totalPercentSum < 100
                      ? ` (thiếu ${Math.round((100 - totalPercentSum) * 100) / 100}%)`
                      : ` (dư ${Math.round((totalPercentSum - 100) * 100) / 100}%)`
                    : ' ✓'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {wheelPreset && wheelPreset.groupId === selectedGroup.id ? (
                    <Pressable
                      style={[styles.quickActionLink, { backgroundColor: colors.primaryLight }]}
                      onPress={reapplyWheelPercents}
                    >
                      <Text style={[styles.quickActionLinkText, { color: colors.primaryDark }]}>
                        Theo Wheel
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    style={[styles.quickActionLink, { backgroundColor: colors.champagne100 }]}
                    onPress={distributeEqualPercents}
                  >
                    <Text style={[styles.quickActionLinkText, { color: colors.champagne600 }]}>
                      Chia đều %
                    </Text>
                  </Pressable>
                </View>
              </View>

              {groupMembers.map((m) => {
                const isWheelWinner =
                  wheelPreset &&
                  wheelPreset.groupId === selectedGroup.id &&
                  m.trim().toLowerCase() === wheelPreset.winner.trim().toLowerCase();
                return (
                  <View key={m} style={[styles.splitInputRow, { borderTopColor: colors.border }]}>
                    <View style={styles.memberRowLeft}>
                      <View style={[styles.smallDot, { backgroundColor: memberColor(m, groupMembers, sliceColors) }]} />
                      <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                        {m}
                      </Text>
                      {isWheelWinner ? (
                        <View style={[styles.wheelWinnerBadge, { backgroundColor: colors.champagne100 }]}>
                          <Text style={[styles.wheelWinnerBadgeText, { color: colors.champagne600 }]}>
                            Trúng wheel
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.pctInputBox,
                        { backgroundColor: colors.surfaceSubtle },
                        isWheelWinner && { borderWidth: 1, borderColor: colors.primaryBorder },
                      ]}
                    >
                      <TextInput
                        style={[styles.pctInput, styles.tabular, { color: colors.text }]}
                        keyboardType="decimal-pad"
                        maxLength={6}
                        value={percents[m] ?? '0'}
                        onChangeText={(val) =>
                          setPercents((prev) => ({ ...prev, [m]: sanitizePercentInput(val) }))
                        }
                      />
                      <Text style={[styles.inlineLabel, { color: colors.textMuted }]}>%</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* SHARE Mode */}
          {mode === 'SHARE' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={[styles.itemsTitle, { color: colors.text }]}>
                  Tổng: {groupMembers.reduce((s, m) => s + (shares[m] || 0), 0)} phần
                </Text>
                <Pressable
                  style={[styles.quickActionLink, { backgroundColor: colors.champagne100 }]}
                  onPress={() => {
                    const reset: Record<string, number> = {};
                    groupMembers.forEach((m) => {
                      reset[m] = 1;
                    });
                    setShares(reset);
                  }}
                >
                  <Text style={[styles.quickActionLinkText, { color: colors.champagne600 }]}>Đặt về 1 phần</Text>
                </Pressable>
              </View>
              {groupMembers.map((m) => (
                <View key={m} style={[styles.splitInputRow, { borderTopColor: colors.border }]}>
                  <View style={styles.memberRowLeft}>
                    <View style={[styles.smallDot, { backgroundColor: memberColor(m, groupMembers, sliceColors) }]} />
                    <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                      {m}
                    </Text>
                  </View>
                  <View style={styles.shareStepper}>
                    <Pressable
                      style={[styles.shareBtn, { backgroundColor: colors.surfaceSubtle }]}
                      onPress={() =>
                        setShares((prev) => ({ ...prev, [m]: Math.max(0, (prev[m] || 0) - 1) }))
                      }
                    >
                      <Text style={[styles.shareBtnText, { color: colors.text }]}>−</Text>
                    </Pressable>
                    <Text style={[styles.shareVal, styles.tabular, { color: colors.text }]}>
                      {shares[m] || 0} phần
                    </Text>
                    <Pressable
                      style={[styles.shareBtn, { backgroundColor: colors.surfaceSubtle }]}
                      onPress={() => setShares((prev) => ({ ...prev, [m]: (prev[m] || 0) + 1 }))}
                    >
                      <Text style={[styles.shareBtnText, { color: colors.text }]}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {/* ITEMIZED Mode */}
          {mode === 'ITEMIZED' ? (
            <View style={styles.itemsSection}>
              <View style={styles.itemsHeader}>
                <Text style={[styles.itemsTitle, { color: colors.text }]}>Các món ({items.length})</Text>
                <Pressable
                  style={[styles.addItemPill, { backgroundColor: colors.primary }]}
                  onPress={() => setShowAddItem(true)}
                >
                  <Ionicons name="add" size={15} color={isDark ? '#0B111E' : '#FFFFFF'} />
                  <Text style={[styles.addItemText, isDark && { color: '#0B111E' }]}>Thêm món</Text>
                </Pressable>
              </View>

              {items.map((item, idx) => (
                <Animated.View
                  key={item.id}
                  entering={FadeInDown.springify()}
                  exiting={FadeOutUp.duration(160)}
                  layout={LinearTransition.springify()}
                  style={[styles.itemRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <View style={styles.itemTop}>
                    <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.itemPriceGroup}>
                      <Text style={[styles.itemPrice, styles.tabular, { color: colors.primaryDark }]}>
                        {formatVnd(item.price)}
                      </Text>
                      <Pressable hitSlop={8} onPress={() => handleDeleteItem(item.id)}>
                        <Ionicons name="trash-outline" size={15} color={colors.textLight} />
                      </Pressable>
                    </View>
                  </View>

                  {renderAvatarSummaryBar(item.members, () => {
                    setMemberSearch('');
                    setActivePickerTarget(item.id);
                  })}
                </Animated.View>
              ))}

              {/* VAT / Fee inline */}
              <View style={[styles.vatRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.inlineLabel, { color: colors.textMuted }]}>VAT + Phí − Giảm giá</Text>
                <TextInput
                  style={[styles.vatInput, styles.tabular, { backgroundColor: colors.surfaceSubtle, color: colors.text }]}
                  keyboardType="numeric"
                  value={extraNetInput}
                  onChangeText={setExtraNetInput}
                />
              </View>
            </View>
          ) : null}
        </Animated.View>

        {/* ZONE 3: Breakdown Summary Card + Save CTA */}
        <View style={[styles.breakdownCard, shadowStyle, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.itemsHeader}>
            <Text style={[styles.itemsTitle, { color: colors.text }]}>
              Phân bổ ({groupMembers.length} thành viên)
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => setShowAllBreakdown((v) => !v)}
              style={[styles.quickActionLink, { backgroundColor: colors.champagne100 }]}
            >
              <Text style={[styles.quickActionLinkText, { color: colors.champagne600 }]}>
                {showAllBreakdown ? 'Thu gọn' : 'Xem dạng bảng'}
              </Text>
            </Pressable>
          </View>

          {showAllBreakdown ? (
            <View style={styles.breakdownTable}>
              {breakdown.map((b) => (
                <View key={b.name} style={[styles.breakdownTableRow, { backgroundColor: colors.surfaceSubtle }]}>
                  <View style={styles.memberRowLeft}>
                    <View
                      style={[
                        styles.payerAvatar,
                        { backgroundColor: memberColor(b.name, groupMembers, sliceColors) },
                      ]}
                    >
                      <Text style={styles.payerAvatarText}>{b.name[0]}</Text>
                    </View>
                    <Text style={[styles.breakdownTableName, { color: colors.text }]} numberOfLines={1}>
                      {b.name}
                    </Text>
                  </View>
                  <Text style={[styles.breakdownTableAmt, styles.tabular, { color: colors.primaryDark }]}>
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
                <View
                  key={b.name}
                  style={[
                    styles.breakdownSlidePill,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                >
                  <View
                    style={[
                      styles.payerAvatar,
                      { backgroundColor: memberColor(b.name, groupMembers, sliceColors) },
                    ]}
                  >
                    <Text style={styles.payerAvatarText}>{b.name[0]}</Text>
                  </View>
                  <Text style={[styles.breakdownName, { color: colors.text }]} numberOfLines={1}>
                    {b.name}
                  </Text>
                  <Text style={[styles.breakdownAmt, styles.tabular, { color: colors.primaryDark }]} numberOfLines={1}>
                    {formatVnd(b.amount)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        <LucianButton
          variant="primary"
          icon="checkmark-circle"
          label={savingExpense ? 'Đang lưu...' : 'Lưu bill'}
          disabled={savingExpense}
          onPress={handleSave}
        />
      </ScrollView>

      {/* MODAL 1: Scalable Payer Picker */}
      <Modal visible={showPayerModal} transparent animationType="fade">
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
          onPress={() => setShowPayerModal(false)}
        >
          <Pressable
            style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
            onPress={() => {}}
          >
            <View style={styles.itemsHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Ai là người trả tiền trước?</Text>
              <Pressable hitSlop={8} onPress={() => setShowPayerModal(false)}>
                <Ionicons name="close-circle" size={24} color={colors.textLight} />
              </Pressable>
            </View>

            {groupMembers.length > 5 ? (
              <View style={[styles.modalSearchBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                <Ionicons name="search-outline" size={16} color={colors.textLight} />
                <TextInput
                  style={[styles.modalSearchInput, { color: colors.text }]}
                  placeholder="Tìm tên thành viên..."
                  placeholderTextColor={colors.textLight}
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
                      style={[
                        styles.modalMemberTile,
                        {
                          backgroundColor: active ? colors.primaryLight : colors.surfaceSubtle,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => {
                        setPaidBy(m);
                        setShowPayerModal(false);
                      }}
                    >
                      <View
                        style={[
                          styles.payerAvatar,
                          { backgroundColor: memberColor(m, groupMembers, sliceColors) },
                        ]}
                      >
                        <Text style={styles.payerAvatarText}>{m[0]}</Text>
                      </View>
                      <Text
                        style={[
                          styles.modalMemberName,
                          { color: active ? colors.primaryDark : colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {m}
                      </Text>
                      <Ionicons
                        name={active ? 'radio-button-on' : 'radio-button-off'}
                        size={18}
                        color={active ? colors.primaryDark : colors.textLight}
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
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
          onPress={() => setActivePickerTarget(null)}
        >
          <Animated.View
            entering={ZoomIn.duration(180)}
            style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
          >
            <Pressable style={styles.pickerInner} onPress={() => {}}>
              <View style={styles.itemsHeader}>
                <View style={styles.flex1}>
                  <Text style={[styles.sheetTitle, { color: colors.text }]} numberOfLines={1}>
                    {activePickerTarget === 'EQUAL'
                      ? 'Người tham gia chia đều'
                      : `Ai ăn: ${activeEditingItem?.name || ''}`}
                  </Text>
                  <Text style={[styles.pickerLiveSub, { color: colors.primaryDark }]}>
                    Đã chọn {pickerSelectedMembers.length}/{groupMembers.length} người
                    {activeEditingItem && pickerSelectedMembers.length > 0
                      ? ` • ${formatVnd(activeEditingItem.price / pickerSelectedMembers.length)}/người`
                      : ''}
                  </Text>
                </View>
                <Pressable hitSlop={8} onPress={() => setActivePickerTarget(null)}>
                  <Ionicons name="close-circle" size={24} color={colors.textLight} />
                </Pressable>
              </View>

              <View style={styles.bulkActionRow}>
                <Pressable
                  style={[styles.bulkBtn, { backgroundColor: colors.primaryLight, borderColor: colors.primaryBorder }]}
                  onPress={() => setAllPickerMembers(true)}
                >
                  <Ionicons name="checkmark-done" size={15} color={colors.primaryDark} />
                  <Text style={[styles.bulkBtnText, { color: colors.primaryDark }]}>
                    Chọn cả nhóm ({groupMembers.length})
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.bulkBtnMuted, { backgroundColor: colors.surfaceSubtle }]}
                  onPress={() => setAllPickerMembers(false)}
                >
                  <Text style={[styles.bulkBtnMutedText, { color: colors.textMuted }]}>Bỏ chọn hết</Text>
                </Pressable>
              </View>

              {groupMembers.length > 5 ? (
                <View style={[styles.modalSearchBox, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
                  <Ionicons name="search-outline" size={16} color={colors.textLight} />
                  <TextInput
                    style={[styles.modalSearchInput, { color: colors.text }]}
                    placeholder="Tìm nhanh thành viên..."
                    placeholderTextColor={colors.textLight}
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
                        style={[
                          styles.modalMemberTile,
                          {
                            backgroundColor: checked ? colors.primaryLight : colors.surfaceSubtle,
                            borderColor: checked ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => togglePickerMember(m)}
                      >
                        <View
                          style={[
                            styles.payerAvatar,
                            { backgroundColor: memberColor(m, groupMembers, sliceColors) },
                          ]}
                        >
                          <Text style={styles.payerAvatarText}>{m[0]}</Text>
                        </View>
                        <Text
                          style={[
                            styles.modalMemberName,
                            { color: checked ? colors.primaryDark : colors.text },
                          ]}
                          numberOfLines={1}
                        >
                          {m}
                        </Text>
                        <Ionicons
                          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                          size={19}
                          color={checked ? colors.primaryDark : colors.textLight}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>

              <Pressable
                style={[styles.sheetConfirmFullBtn, { backgroundColor: colors.primary }]}
                onPress={() => setActivePickerTarget(null)}
              >
                <Text style={[styles.sheetConfirmText, isDark && { color: '#0B111E' }]}>
                  Xong ({pickerSelectedMembers.length} người)
                </Text>
              </Pressable>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

      {/* MODAL 3: Add New Dish */}
      <Modal visible={showAddItem} transparent animationType="fade">
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
          onPress={() => setShowAddItem(false)}
        >
          <Pressable
            style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}
            onPress={() => {}}
          >
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Thêm món mới</Text>
            <TextInput
              style={[
                styles.modalInput,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Tên món (VD: Bò nhúng giấm)"
              placeholderTextColor={colors.textMuted}
              value={newItemName}
              onChangeText={setNewItemName}
            />
            <TextInput
              style={[
                styles.modalInput,
                styles.tabular,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Giá tiền VND (VD: 180000)"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={newItemPrice}
              onChangeText={setNewItemPrice}
            />
            <View style={styles.modalBtnRow}>
              <Pressable
                style={[styles.sheetCancelBtn, { backgroundColor: colors.surfaceSubtle }]}
                onPress={() => setShowAddItem(false)}
              >
                <Text style={[styles.sheetCancelText, { color: colors.textMuted }]}>Huỷ</Text>
              </Pressable>
              <Pressable
                style={[styles.sheetConfirmBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddItem}
              >
                <Text style={[styles.sheetConfirmText, isDark && { color: '#0B111E' }]}>Thêm món</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL 4: Camera / Photo Library */}
      <Modal visible={showReceiptPicker} transparent animationType="fade">
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.backdropScrim }]}
          onPress={() => setShowReceiptPicker(false)}
        >
          <View style={[styles.sheetCard, shadowStyle, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Chụp hoặc chọn hóa đơn</Text>
            <Pressable
              style={({ pressed }) => [styles.sheetOption, { backgroundColor: colors.surfaceSubtle }, pressed && styles.pressed]}
              onPress={handleCaptureCamera}
            >
              <Ionicons name="camera" size={20} color={colors.primaryDark} />
              <Text style={[styles.sheetOptionText, { color: colors.text }]}>Chụp ảnh bill bằng Camera</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.sheetOption, { backgroundColor: colors.surfaceSubtle }, pressed && styles.pressed]}
              onPress={handlePickLibrary}
            >
              <Ionicons name="images" size={20} color={colors.cardDark} />
              <Text style={[styles.sheetOptionText, { color: colors.text }]}>Chọn ảnh từ Thư viện</Text>
            </Pressable>
            <Pressable style={styles.sheetCancel} onPress={() => setShowReceiptPicker(false)}>
              <Text style={[styles.sheetCancelText, { color: colors.textMuted }]}>Huỷ</Text>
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
  content: { paddingHorizontal: 16, paddingTop: 6, gap: 12, paddingBottom: 108 },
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
  heroCard: {
    borderRadius: 22,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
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
    borderRadius: 16,
    borderWidth: 1,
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
    borderRadius: 22,
    borderWidth: 1,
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
    borderWidth: 1,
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
    borderWidth: 1,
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
    minWidth: 42,
    textAlign: 'right',
  },
  wheelBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  wheelBannerTitle: { fontSize: 12.5, fontWeight: '800' },
  wheelBannerSub: { fontSize: 11.5, fontWeight: '600', lineHeight: 16 },
  wheelWinnerBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  wheelWinnerBadgeText: { fontSize: 10, fontWeight: '800' },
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
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
  },
  breakdownScroll: { gap: 8 },
  breakdownSlidePill: {
    width: 104,
    borderRadius: 15,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  breakdownName: { fontSize: 12, fontWeight: '700' },
  breakdownAmt: { fontSize: 12, fontWeight: '800' },
  breakdownTable: { gap: 6 },
  breakdownTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  breakdownTableName: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700' },
  breakdownTableAmt: { flexShrink: 0, fontSize: 13, fontWeight: '800' },
  saveBtn: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  tabular: { fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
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
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  modalMemberTileActive: {},
  modalMemberName: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700' },
  modalMemberNameActive: { fontWeight: '800' },
  modalInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  sheetCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  sheetConfirmBtn: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  sheetConfirmFullBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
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
