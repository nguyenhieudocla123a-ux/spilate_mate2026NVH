import { Platform } from 'react-native';

export const Theme = {
  // Gen-Z Playful Pop Palette (High-Contrast Lavender Surface + Crisp White Cards)
  background: '#E8ECF8',     // Soft Periwinkle/Lavender Canvas (cards pop cleanly)
  cream: '#DCE2F5',
  card: '#FFFFFF',
  cardDark: '#7C3AED',       // Vibrant Pop Violet for Hero Cards
  ink900: '#1E1B4B',
  ink700: '#312E81',
  text: '#1E1B4B',
  textMuted: '#4B5563',      // Higher contrast muted text
  textLight: '#6B7280',
  primary: '#00C896',        // Fresh Pop Mint
  primaryMid: '#34D399',
  primaryDark: '#00A87E',
  primaryLight: '#E6FBF5',
  primaryBorder: '#A7F3D0',
  champagne100: '#EDE9FE',   // Lavender Pill
  champagne300: '#FDE047',   // Sunny Yellow Highlight
  champagne500: '#FF9500',   // Pop Tangerine
  champagne600: '#7C3AED',   // Pop Violet Icon
  trustBlue: '#00B4D8',
  teal: '#00C896',
  border: '#D4DCF0',         // Crisp visible border against #E8ECF8
  success: '#00A87E',
  error: '#EF4444',
  warning: '#FFB800',
};

export const LUXE_SLICE_COLORS = [
  '#00C896', // Pop Mint
  '#7C3AED', // Pop Violet
  '#FF5A5F', // Pop Coral
  '#FFB800', // Sunny Yellow
  '#00B4D8', // Sky Cyan
  '#FF6B9D', // Bubblegum Pink
];

export const cardShadow = Platform.select({
  ios: {
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  android: {
    elevation: 3,
  },
  default: {},
});

export function formatVnd(amount: number): string {
  const rounded = Math.round(amount);
  return rounded.toLocaleString('vi-VN') + ' đ';
}

export const VIETNAM_BANKS = [
  { bin: '970436', shortName: 'VCB', name: 'Vietcombank', brandColor: '#006837', logoUrl: 'https://api.vietqr.io/img/VCB.png' },
  { bin: '970407', shortName: 'TCB', name: 'Techcombank', brandColor: '#D71920', logoUrl: 'https://api.vietqr.io/img/TCB.png' },
  { bin: '970422', shortName: 'MB', name: 'MB Bank', brandColor: '#1B369B', logoUrl: 'https://api.vietqr.io/img/MB.png' },
  { bin: '970416', shortName: 'ACB', name: 'ACB', brandColor: '#0052A5', logoUrl: 'https://api.vietqr.io/img/ACB.png' },
  { bin: '970418', shortName: 'BIDV', name: 'BIDV', brandColor: '#005640', logoUrl: 'https://api.vietqr.io/img/BIDV.png' },
  { bin: '970415', shortName: 'ICB', name: 'VietinBank', brandColor: '#00599C', logoUrl: 'https://api.vietqr.io/img/ICB.png' },
  { bin: '970405', shortName: 'VBA', name: 'Agribank', brandColor: '#A61D24', logoUrl: 'https://api.vietqr.io/img/VBA.png' },
  { bin: '970423', shortName: 'TPB', name: 'TPBank', brandColor: '#6A2C91', logoUrl: 'https://api.vietqr.io/img/TPB.png' },
  { bin: '970432', shortName: 'VPB', name: 'VPBank', brandColor: '#00864F', logoUrl: 'https://api.vietqr.io/img/VPB.png' },
  { bin: '970403', shortName: 'STB', name: 'Sacombank', brandColor: '#005BAC', logoUrl: 'https://api.vietqr.io/img/STB.png' },
  { bin: '970441', shortName: 'VIB', name: 'VIB', brandColor: '#004C97', logoUrl: 'https://api.vietqr.io/img/VIB.png' },
  { bin: '970437', shortName: 'HDB', name: 'HDBank', brandColor: '#DA2128', logoUrl: 'https://api.vietqr.io/img/HDB.png' },
  { bin: '970443', shortName: 'SHB', name: 'SHB', brandColor: '#F37021', logoUrl: 'https://api.vietqr.io/img/SHB.png' },
  { bin: '970426', shortName: 'MSB', name: 'MSB', brandColor: '#E85322', logoUrl: 'https://api.vietqr.io/img/MSB.png' },
  { bin: '970448', shortName: 'OCB', name: 'OCB', brandColor: '#007A33', logoUrl: 'https://api.vietqr.io/img/OCB.png' },
  { bin: '970440', shortName: 'SEAB', name: 'SeABank', brandColor: '#C8102E', logoUrl: 'https://api.vietqr.io/img/SEAB.png' },
  { bin: '970449', shortName: 'LPB', name: 'LPBank', brandColor: '#63371E', logoUrl: 'https://api.vietqr.io/img/LPB.png' },
  { bin: '970431', shortName: 'EIB', name: 'Eximbank', brandColor: '#0072BC', logoUrl: 'https://api.vietqr.io/img/EIB.png' },
  { bin: '970428', shortName: 'NAB', name: 'Nam A Bank', brandColor: '#004B8D', logoUrl: 'https://api.vietqr.io/img/NAB.png' },
  { bin: '970412', shortName: 'PVCB', name: 'PVcomBank', brandColor: '#005A9C', logoUrl: 'https://api.vietqr.io/img/PVCB.png' },
  { bin: '970409', shortName: 'BAB', name: 'Bac A Bank', brandColor: '#1C3E6E', logoUrl: 'https://api.vietqr.io/img/BAB.png' },
  { bin: '970424', shortName: 'SHBVN', name: 'Shinhan Bank', brandColor: '#0046FF', logoUrl: 'https://api.vietqr.io/img/SHBVN.png' },
  { bin: '963388', shortName: 'TIMO', name: 'Timo', brandColor: '#5A2D82', logoUrl: 'https://api.vietqr.io/img/TIMO.png' },
  { bin: '546034', shortName: 'CAKE', name: 'Cake by VPBank', brandColor: '#E91E63', logoUrl: 'https://api.vietqr.io/img/CAKE.png' },
];
