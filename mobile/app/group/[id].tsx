import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '@/context/AuthContext';
import { api, ExpenseDto, SimplifiedDebtDto } from '@/services/api';
import { cardShadow, formatVnd, Theme } from '@/constants/Theme';

const DEMO_EXPENSES: ExpenseDto[] = [
  {
    id: 'e1',
    title: 'Lẩu gà lá é',
    totalAmount: 550000,
    splitType: 'ITEMIZED',
    receiptUrl: 'https://example.com/bill.jpg',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'e2',
    title: 'Vé xe khứ hồi',
    totalAmount: 1200000,
    splitType: 'EQUAL',
    receiptUrl: 'https://example.com/bus.jpg',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'e3',
    title: 'Cà phê Túi Mơ To',
    totalAmount: 240000,
    splitType: 'WHEEL',
    createdAt: new Date().toISOString(),
  },
];

const DEMO_DEBTS: SimplifiedDebtDto[] = [
  {
    fromMemberId: 'm2',
    fromName: 'Bình',
    toMemberId: 'm1',
    toName: 'An',
    amount: 150000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload: '00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454061500005802VN62180814SplitMate DaLat6304ABCD',
  },
  {
    fromMemberId: 'm4',
    fromName: 'Dũng',
    toMemberId: 'm1',
    toName: 'An',
    amount: 200000,
    toBankShortName: 'VCB',
    toBankAccountNo: '1012345678',
    vietQrPayload: '00020101021238540010A00000072701240006970436011010123456780208QRIBFTTA530370454062000005802VN62180814SplitMate DaLat6304EF12',
  },
];

export default function GroupDetailScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { token } = useAuth();
  const [tab, setTab] = useState<'expenses' | 'debts'>('expenses');
  const [expenses, setExpenses] = useState<ExpenseDto[]>(DEMO_EXPENSES);
  const [debts, setDebts] = useState<SimplifiedDebtDto[]>(DEMO_DEBTS);
  const [selectedDebt, setSelectedDebt] = useState<SimplifiedDebtDto | null>(null);

  useEffect(() => {
    if (!token || token === 'demo-token' || !id) return;
    api.listExpenses(token, id).then(setExpenses).catch(() => {});
    api.getSimplifiedDebts(token, id).then(setDebts).catch(() => {});
  }, [id, token]);

  const handleMarkPaid = async () => {
    if (!selectedDebt) return;
    if (token && token !== 'demo-token' && id) {
      try {
        await api.createSettlement(token, id, {
          fromMemberId: selectedDebt.fromMemberId,
          toMemberId: selectedDebt.toMemberId,
          amount: selectedDebt.amount,
          autoConfirm: true,
        });
      } catch {
        // Ignore in demo
      }
    }
    setDebts((prev) => prev.filter((d) => d !== selectedDebt));
    setSelectedDebt(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{ title: name || 'Chi tiết nhóm' }} />

      {/* Segmented Tabs */}
      <View style={styles.tabBar}>
        <Pressable
          style={[styles.tabBtn, tab === 'expenses' && styles.tabBtnActive]}
          onPress={() => setTab('expenses')}
        >
          <Text style={[styles.tabText, tab === 'expenses' && styles.tabTextActive]}>
            Chi tiêu ({expenses.length})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, tab === 'debts' && styles.tabBtnActive]}
          onPress={() => setTab('debts')}
        >
          <Text style={[styles.tabText, tab === 'debts' && styles.tabTextActive]}>
            Thanh toán ({debts.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab === 'expenses' ? (
          expenses.map((exp) => (
            <View key={exp.id} style={[styles.card, cardShadow]}>
              <View style={styles.rowBetween}>
                <View style={styles.expLeft}>
                  <View style={styles.iconBadge}>
                    <Ionicons
                      name={exp.splitType === 'WHEEL' ? 'aperture-outline' : 'receipt-outline'}
                      size={18}
                      color={Theme.primary}
                    />
                  </View>
                  <View>
                    <Text style={styles.expTitle}>{exp.title}</Text>
                    <Text style={styles.expMeta}>Chia {exp.splitType}</Text>
                  </View>
                </View>
                <Text style={[styles.expAmount, styles.tabular]}>{formatVnd(exp.totalAmount)}</Text>
              </View>
              {exp.receiptUrl ? (
                <View style={styles.receiptRow}>
                  <Ionicons name="attach-outline" size={14} color={Theme.teal} />
                  <Text style={styles.receiptBadge}>Có ảnh hóa đơn đối chiếu</Text>
                </View>
              ) : null}
            </View>
          ))
        ) : (
          <View style={styles.debtList}>
            {debts.length === 0 ? (
              <View style={[styles.card, cardShadow, styles.emptyBox]}>
                <Ionicons name="checkmark-done-circle" size={36} color={Theme.success} />
                <Text style={styles.emptyText}>Cả nhóm đã thanh toán xong hết!</Text>
              </View>
            ) : (
              debts.map((d, idx) => (
                <View key={idx} style={[styles.card, cardShadow]}>
                  <View style={styles.rowBetween}>
                    <View style={styles.routeRow}>
                      <Text style={styles.debtRoute}>{d.fromName}</Text>
                      <Ionicons name="arrow-forward" size={16} color={Theme.textMuted} />
                      <Text style={styles.debtRoute}>{d.toName}</Text>
                    </View>
                    <Text style={[styles.debtAmount, styles.tabular]}>{formatVnd(d.amount)}</Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.qrBtn, pressed && styles.pressed]}
                    onPress={() => setSelectedDebt(d)}
                  >
                    <Ionicons name="qr-code-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.qrBtnText}>Quét VietQR trả ngay</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* VietQR Modal */}
      <Modal visible={!!selectedDebt} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, cardShadow]}>
            <Text style={styles.modalTitle}>Chuyển khoản VietQR</Text>
            {selectedDebt ? (
              <>
                <View style={styles.qrWrapper}>
                  <QRCode
                    value={
                      selectedDebt.vietQrPayload ||
                      `${selectedDebt.toBankShortName}:${selectedDebt.toBankAccountNo}:${selectedDebt.amount}`
                    }
                    size={190}
                  />
                </View>
                <View style={styles.bankPill}>
                  <Ionicons name="business-outline" size={14} color={Theme.trustBlue} />
                  <Text style={styles.qrMeta}>
                    {selectedDebt.toName} • {selectedDebt.toBankShortName || 'Ngân hàng'} •{' '}
                    {selectedDebt.toBankAccountNo || 'Chưa có STK'}
                  </Text>
                </View>
                <Text style={[styles.qrAmount, styles.tabular]}>{formatVnd(selectedDebt.amount)}</Text>
                <View style={styles.modalActions}>
                  <Pressable style={styles.cancelBtn} onPress={() => setSelectedDebt(null)}>
                    <Text style={styles.cancelText}>Đóng</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.paidBtn, pressed && styles.pressed]}
                    onPress={handleMarkPaid}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.paidText}>Đã chuyển khoản</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Theme.background },
  tabBar: {
    flexDirection: 'row',
    margin: 16,
    marginBottom: 8,
    padding: 4,
    backgroundColor: Theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  tabBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 },
  tabBtnActive: { backgroundColor: Theme.cardDark },
  tabText: { fontSize: 13, fontWeight: '600', color: Theme.textMuted },
  tabTextActive: { color: '#FFFFFF' },
  content: { padding: 16, paddingTop: 8, gap: 10 },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    padding: 14,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  expLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Theme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expTitle: { fontSize: 15, fontWeight: '700', color: Theme.text },
  expAmount: { fontSize: 15, fontWeight: '700', color: Theme.primary },
  expMeta: { fontSize: 12, color: Theme.textMuted, marginTop: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.border,
  },
  receiptBadge: { fontSize: 12, color: Theme.teal, fontWeight: '600' },
  debtList: { gap: 10 },
  emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyText: { fontSize: 14, fontWeight: '600', color: Theme.textMuted },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  debtRoute: { fontSize: 15, fontWeight: '700', color: Theme.text },
  debtAmount: { fontSize: 16, fontWeight: '800', color: Theme.primary },
  qrBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Theme.cardDark,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBtnText: { color: Theme.champagne300, fontSize: 13, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Theme.card,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: Theme.text },
  qrWrapper: { padding: 14, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: Theme.border },
  bankPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.background,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  qrMeta: { fontSize: 12, color: Theme.text, fontWeight: '600' },
  qrAmount: { fontSize: 22, fontWeight: '800', color: Theme.primary },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  cancelText: { fontWeight: '600', color: Theme.textMuted },
  paidBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: Theme.success,
  },
  paidText: { fontWeight: '700', color: '#FFFFFF' },
  pressed: { opacity: 0.85 },
});
