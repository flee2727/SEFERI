import { Platform } from 'react-native';

/**
 * SEFERÎ tasarım tokenları.
 * Siyah-beyaz yüzeyler; okunaklı metinler ve anlamlı durum renkleri.
 */
export const colors = {
  background: '#181B20',
  backgroundDeep: '#101216',
  backgroundSoft: '#242830',
  surface: '#23272E',
  surfaceStrong: '#2D323A',
  surfaceLight: '#2B3038',
  border: '#3D434D',
  borderStrong: '#75808D',
  turquoise: '#8BD8CE',
  turquoiseDeep: '#27736B',
  turquoiseDark: '#164B46',
  action: '#24665F',
  sky: '#B1C8D5',
  ice: '#283D40',
  white: '#FFFFFF',
  onPrimary: '#FFFFFF',
  text: '#F4F5F7',
  textSecondary: '#D4D9E0',
  textMuted: '#B0B8C4',
  textFaint: '#9BA6B5',
  success: '#78CEA3',
  successSoft: '#203D32',
  warning: '#F2CB7B',
  warningSoft: '#443620',
  danger: '#FF9CA7',
  dangerSoft: '#462C35',
  dangerStrong: '#A1394A',
  info: '#97C9F4',
  infoSoft: '#263B50',
  violet: '#C7B5F6',
  violetSoft: '#39324E',
  overlay: 'rgba(8, 10, 14, 0.75)',
  black: '#000000',
} as const;

export const gradients = {
  app: ['#20242B', '#181B20', '#15181D'] as const,
  hero: ['#30363F', '#262B33', '#20252C'] as const,
  primary: ['#326F68', '#24665F', '#194C48'] as const,
  turquoise: ['#2D6F68', '#194C48'] as const,
  dark: ['#282D35', '#171B21'] as const,
  glass: ['#2D333C', '#23272E'] as const,
  danger: ['#B94B5E', '#8E2D40'] as const,
  success: ['#287A57', '#1B6244'] as const,
  gold: ['#F2C66D', '#D79A32'] as const,
  mapSky: ['#303941', '#283038', '#20262D'] as const,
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
