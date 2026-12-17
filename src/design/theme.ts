import { Platform } from 'react-native';

/**
 * SEFERÎ tasarım tokenları.
 * Koyu okyanus arka planı, turkuaz vurgular ve buzlu cam yüzeyler.
 */
export const colors = {
  background: '#F4F7FA',
  backgroundDeep: '#123047',
  backgroundSoft: '#EAF0F5',
  surface: '#FFFFFF',
  surfaceStrong: '#FFFFFF',
  surfaceLight: '#F8FAFC',
  border: '#E1E8EF',
  borderStrong: '#9CCBD0',
  turquoise: '#087F8C',
  turquoiseDeep: '#086B78',
  turquoiseDark: '#07545F',
  sky: '#2586B8',
  ice: '#E4F5F6',
  white: '#FFFFFF',
  text: '#172B3A',
  textSecondary: '#43596B',
  textMuted: '#647789',
  textFaint: '#8191A0',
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
  app: ['#F8FAFC', '#F1F5F8', '#EAF0F5'] as const,
  hero: ['#155B68', '#124756', '#103746'] as const,
  primary: ['#16A0A5', '#087F8C', '#086B78'] as const,
  turquoise: ['#16A0A5', '#087F8C'] as const,
  dark: ['#183E52', '#102E40'] as const,
  glass: ['#FFFFFF', '#F8FAFC'] as const,
  danger: ['#E56A78', '#C34455'] as const,
  success: ['#32A879', '#16845B'] as const,
  gold: ['#F2C66D', '#D79A32'] as const,
  mapSky: ['#E8F3F8', '#D6EAF0', '#B9DDE4'] as const,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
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
    shadowOpacity: 0.28,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
  },
  android: { elevation: 12 },
  default: {},
});

export const webShadow = Platform.OS === 'web' ? { boxShadow: '0 18px 50px rgba(0, 0, 0, 0.32)' } : {};

export type TabKey = 'home' | 'trips' | 'alerts' | 'vehicle' | 'profile' | 'live' | 'fleet' | 'reports' | 'maintenance' | 'assistant' | 'documents';
