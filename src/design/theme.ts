import { Platform } from 'react-native';

/**
 * SEFERÎ tasarım tokenları.
 * Siyah-beyaz yüzeyler; okunaklı metinler ve anlamlı durum renkleri.
 */
export const colors = {
  background: '#F5F5F4',
  backgroundDeep: '#101114',
  backgroundSoft: '#EBEBEA',
  surface: '#FFFFFF',
  surfaceStrong: '#FFFFFF',
  surfaceLight: '#FAFAF9',
  border: '#E0E0DF',
  borderStrong: '#9A9A99',
  turquoise: '#242528',
  turquoiseDeep: '#17181A',
  turquoiseDark: '#101114',
  sky: '#51535A',
  ice: '#E9E9E8',
  white: '#FFFFFF',
  onPrimary: '#FFFFFF',
  text: '#161719',
  textSecondary: '#424449',
  textMuted: '#606168',
  textFaint: '#686A70',
  success: '#16845B',
  successSoft: '#E5F4EC',
  warning: '#A96A08',
  warningSoft: '#FFF3D9',
  danger: '#C34455',
  dangerSoft: '#FCEBED',
  info: '#2479B5',
  infoSoft: '#E8F2FA',
  violet: '#7157A6',
  violetSoft: '#F0ECF8',
  overlay: 'rgba(15, 35, 50, 0.42)',
  black: '#000000',
} as const;

export const gradients = {
  app: ['#FAFAF9', '#F4F4F3', '#EBEBEA'] as const,
  hero: ['#FDFDFC', '#F7F7F6', '#F0F0EF'] as const,
  primary: ['#34363A', '#242528', '#17181A'] as const,
  turquoise: ['#34363A', '#242528'] as const,
  dark: ['#28292D', '#121315'] as const,
  glass: ['#FFFFFF', '#FAFAF9'] as const,
  danger: ['#E56A78', '#C34455'] as const,
  success: ['#32A879', '#16845B'] as const,
  gold: ['#F2C66D', '#D79A32'] as const,
  mapSky: ['#F2F2F1', '#E7E7E5', '#D5D5D2'] as const,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 28,
  xxl: 34,
  full: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 30,
  xxxl: 40,
} as const;

export const fonts = {
  regular: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }),
  medium: Platform.select({ ios: 'System', android: 'sans-serif-medium', default: 'system-ui' }),
  bold: Platform.select({ ios: 'System', android: 'sans-serif', default: 'system-ui' }),
} as const;

export const shadow = Platform.select({
  ios: {
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 2 },
  default: {},
});

export const webShadow = Platform.OS === 'web' ? { boxShadow: '0 12px 32px rgba(23, 43, 58, 0.10)' } : {};

export type TabKey = 'home' | 'trips' | 'alerts' | 'vehicle' | 'profile' | 'live' | 'fleet' | 'reports' | 'maintenance' | 'assistant' | 'documents';
