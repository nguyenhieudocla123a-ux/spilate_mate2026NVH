import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export interface AppTheme {
  mode: ThemeMode;
  background: string;
  cream: string;
  card: string;
  cardSolid: string;
  cardDark: string;
  ink900: string;
  ink700: string;
  text: string;
  textMuted: string;
  textLight: string;
  primary: string;
  primaryMid: string;
  primaryDark: string;
  primaryLight: string;
  primaryBorder: string;
  champagne100: string;
  champagne300: string;
  champagne500: string;
  champagne600: string;
  trustBlue: string;
  teal: string;
  border: string;
  surfaceSubtle: string;
  tabBarBg: string;
  modalBg: string;
  backdropScrim: string;
  headerBg: string;
  success: string;
  error: string;
  warning: string;
}

export const LIGHT_THEME: AppTheme = {
  mode: 'light',
  // Option A — Mint-Lavender Silk Mesh + Crisp White Glass Cards
  background: '#E7F9F2',
  cream: '#EEF2F7',
  card: '#FFFFFF',
  cardSolid: '#FFFFFF',
  cardDark: '#7C3AED',
  ink900: '#191F28',
  ink700: '#333D4B',
  text: '#191F28',
  textMuted: '#5B6472',
  textLight: '#8590A0',
  primary: '#00C896',
  primaryMid: '#34D399',
  primaryDark: '#00A87E',
  primaryLight: 'rgba(0, 200, 150, 0.14)',
  primaryBorder: 'rgba(0, 168, 126, 0.25)',
  champagne100: 'rgba(124, 58, 237, 0.11)',
  champagne300: '#FDE68A',
  champagne500: '#F59E0B',
  champagne600: '#7C3AED',
  trustBlue: '#0EA5E9',
  teal: '#00C896',
  border: 'rgba(124, 58, 237, 0.09)',
  surfaceSubtle: '#F3F6FA',
  tabBarBg: '#FFFFFF',
  modalBg: '#FFFFFF',
  backdropScrim: 'rgba(15, 23, 42, 0.45)',
  headerBg: '#E2F8F0',
  success: '#00A87E',
  error: '#EF4444',
  warning: '#F59E0B',
};

export const DARK_THEME: AppTheme = {
  mode: 'dark',
  // Deep Satin Twilight Midnight (#10101F) + Frosted Glass Cards (#1A1B2E)
  background: '#10101F',
  cream: '#161728',
  card: '#1A1B2E',
  cardSolid: '#1F2035',
  cardDark: '#7C3AED',
  ink900: '#F8FAFC',
  ink700: '#E2E8F0',
  text: '#F8FAFC',
  textMuted: '#9BA6BE',
  textLight: '#6E7891',
  primary: '#2DD4BF',
  primaryMid: '#5EEAD4',
  primaryDark: '#2DD4BF',
  primaryLight: 'rgba(45, 212, 191, 0.15)',
  primaryBorder: 'rgba(45, 212, 191, 0.28)',
  champagne100: 'rgba(139, 92, 246, 0.18)',
  champagne300: '#FDE68A',
  champagne500: '#FBBF24',
  champagne600: '#C4B5FD',
  trustBlue: '#38BDF8',
  teal: '#2DD4BF',
  border: 'rgba(255, 255, 255, 0.10)',
  surfaceSubtle: 'rgba(255, 255, 255, 0.06)',
  tabBarBg: '#18192B',
  modalBg: '#1A1B2E',
  backdropScrim: 'rgba(5, 4, 14, 0.80)',
  headerBg: 'transparent',
  success: '#2DD4BF',
  error: '#FB7185',
  warning: '#FBBF24',
};

// Backwards-compatible default export for static fallbacks
export const Theme = LIGHT_THEME;

export const LUXE_SLICE_COLORS = [
  '#15C39A', // Signature Mint
  '#7C3AED', // Signature Violet
  '#14B8A6', // Deep Mint Teal
  '#6D28D9', // Royal Violet
  '#0EA5E9', // Crisp Sky Teal
  '#8B5CF6', // Soft Electric Violet
];

export const DARK_SLICE_COLORS = [
  '#18C49E', // Option C Mint Teal
  '#7C3AED', // Option C Electric Violet
  '#14B8A6', // Deep Teal
  '#6D28D9', // Royal Violet
  '#2DD4BF', // Bright Mint
  '#8B5CF6', // Luminous Violet
];

export function getCardShadow(mode: ThemeMode = 'light') {
  if (mode === 'dark') {
    return Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.34,
        shadowRadius: 16,
      },
      android: {
        // Avoid Android elevation on translucent dark glass cards (prevents inner shadow box artifact)
        elevation: 0,
      },
      default: {},
    });
  }
  return Platform.select({
    ios: {
      shadowColor: '#1E1B4B',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.07,
      shadowRadius: 14,
    },
    android: {
      elevation: 2,
      shadowColor: '#1E1B4B',
    },
    default: {},
  });
}

export const cardShadow = getCardShadow('light');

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
