import { Platform } from 'react-native';

/**
 * SEFERÎ tasarım tokenları.
 * Koyu okyanus arka planı, turkuaz vurgular ve buzlu cam yüzeyler.
 */
export const colors = {
  background: '#03121B',
  backgroundDeep: '#020A10',
  backgroundSoft: '#062330',
  surface: 'rgba(9, 33, 46, 0.74)',
  surfaceStrong: 'rgba(7, 27, 39, 0.94)',
  surfaceLight: 'rgba(21, 58, 75, 0.55)',
  border: 'rgba(153, 236, 255, 0.13)',
  borderStrong: 'rgba(130, 232, 255, 0.32)',
  turquoise: '#35E0E8',
  turquoiseDeep: '#0EA5B7',
  turquoiseDark: '#0B5F6C',
  sky: '#8FE5FF',
  ice: '#C9F8FF',
  white: '#F2FBFF',
  text: '#EDF9FD',
  textSecondary: '#9BB8C6',
  textMuted: '#698B9C',
  textFaint: '#4D6B7A',
  success: '#5BE7C4',
  successSoft: 'rgba(91, 231, 196, 0.14)',
  warning: '#F7C867',
  warningSoft: 'rgba(247, 200, 103, 0.14)',
  danger: '#FF7695',
  dangerSoft: 'rgba(255, 118, 149, 0.13)',
  info: '#78C8FF',
  infoSoft: 'rgba(120, 200, 255, 0.14)',
  violet: '#C6B9FF',
  violetSoft: 'rgba(198, 185, 255, 0.13)',
  overlay: 'rgba(1, 8, 12, 0.58)',
  black: '#000000',
} as const;

export const gradients = {
  app: ['#061E2A', '#03121B', '#020A10'] as const,
  hero: ['#0C4A57', '#0A3544', '#082A37'] as const,
  primary: ['#5CF0EE', '#22C9DD', '#0D93B5'] as const,
  turquoise: ['#23D6E4', '#0B849D'] as const,
  dark: ['#0C2B39', '#071C27'] as const,
  glass: ['rgba(23, 57, 72, 0.82)', 'rgba(7, 27, 38, 0.78)'] as const,
  danger: ['#FF8CA6', '#E2466B'] as const,
  success: ['#73F1D5', '#20B596'] as const,
  gold: ['#FFE29C', '#E4A83D'] as const,
  mapSky: ['#DFF9FF', '#A9EEF5', '#6FD6E4'] as const,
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
