export interface EventDishItem {
  name: string;
  qty: number;
  price: number;
  eatenBy: string[];
}

export interface EventMemberSplit {
  memberName: string;
  amount: number;
  isPayer?: boolean;
}

export interface GroupEventItem {
  id: string;
  groupId: string;
  title: string;
  totalAmount: number;
  extraAmount?: number;
  splitType: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARE' | 'ITEMIZED' | 'WHEEL';
  paidByName: string;
  dateLabel: string;
  location: string;
  note: string;
  receiptUrl?: string;
  photoUrls: string[];
  items?: EventDishItem[];
  splits: EventMemberSplit[];
}

export const SPLIT_TYPE_LABELS: Record<GroupEventItem['splitType'], string> = {
  EQUAL: 'Chia đều',
  EXACT: 'Số tiền cụ thể',
  PERCENT: 'Chia theo %',
  SHARE: 'Chia theo phần',
  ITEMIZED: 'Chia theo món',
  WHEEL: 'Vòng quay chốt đơn',
};

export const DEMO_GROUP_EVENTS: GroupEventItem[] = [
  {
    id: 'e1',
    groupId: 'demo-dalat',
    title: 'Lẩu gà lá é Tao Ngộ',
    totalAmount: 550000,
    extraAmount: 50000,
    splitType: 'ITEMIZED',
    paidByName: 'An',
    dateLabel: '19:30 • 09/12/2026',
    location: '27 Lê Hồng Phong, TP. Đà Lạt',
    note: 'Trời lạnh 14 độ ăn nồi lẩu lá é đỉnh của chóp! An quẹt thẻ trả trước cho cả bàn.',
    receiptUrl: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=800&q=80',
    photoUrls: [
      'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?auto=format&fit=crop&w=800&q=80',
    ],
    items: [
      { name: 'Nồi lẩu gà lá é lớn', qty: 1, price: 300000, eatenBy: ['An', 'Bình', 'Cường', 'Dũng'] },
      { name: 'Đĩa hải sản thêm', qty: 1, price: 150000, eatenBy: ['An', 'Bình'] },
      { name: 'Nước ngọt & Khăn lạnh', qty: 4, price: 50000, eatenBy: ['An', 'Bình', 'Cường', 'Dũng'] },
    ],
    splits: [
      { memberName: 'An', amount: 178750, isPayer: true },
      { memberName: 'Bình', amount: 178750 },
      { memberName: 'Cường', amount: 96250 },
      { memberName: 'Dũng', amount: 96250 },
    ],
  },
  {
    id: 'e2',
    groupId: 'demo-dalat',
    title: 'Vé xe giường nằm khứ hồi',
    totalAmount: 1200000,
    splitType: 'EQUAL',
    paidByName: 'Bình',
    dateLabel: '22:00 • 08/12/2026',
    location: 'Bến xe Miền Đông → Đà Lạt',
    note: 'Bình đặt vé online hộ 4 anh em trên app nhà xe.',
    receiptUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
    photoUrls: [
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80',
    ],
    splits: [
      { memberName: 'Bình', amount: 300000, isPayer: true },
      { memberName: 'An', amount: 300000 },
      { memberName: 'Cường', amount: 300000 },
      { memberName: 'Dũng', amount: 300000 },
    ],
  },
  {
    id: 'e3',
    groupId: 'demo-dalat',
    title: 'Cà phê Túi Mơ To & Acoustic',
    totalAmount: 240000,
    splitType: 'WHEEL',
    paidByName: 'Cường',
    dateLabel: '09:15 • 09/12/2026',
    location: 'Hẻm 31 Sào Nam, Đà Lạt',
    note: 'Quay Wheel trúng ngay Chủ tịch Cường bao trọn chầu cà phê sáng!',
    photoUrls: [
      'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
    ],
    splits: [
      { memberName: 'Cường', amount: 240000, isPayer: true },
      { memberName: 'An', amount: 0 },
      { memberName: 'Bình', amount: 0 },
      { memberName: 'Dũng', amount: 0 },
    ],
  },
];
