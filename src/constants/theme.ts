// src/constants/theme.ts
// Tria Design System — ported from Flutter app_theme.dart

export const Colors = {
  // Brand Palette
  primary: '#FF6B35',       // Sunset Orange
  secondary: '#00B4D8',     // Ocean Teal
  success: '#06D6A0',       // Tropical Green
  gold: '#FFD166',          // Warm Gold
  coral: '#FF477E',         // Coral Pink
  royal: '#7B2FF7',         // Royal Violet
  error: '#EF4444',         // Rose Red
  indigo: '#6366F1',        // Electric Indigo
  blue: '#2563EB',          // Brand Blue

  // Dark Theme
  dark: {
    scaffoldBg: '#080D1A',
    surface: '#131A2D',
    cardBg: 'rgba(22, 31, 56, 0.65)',
    cardBgAlt: 'rgba(30, 39, 68, 0.65)',
    dialogBg: '#0D1527',
    border: '#1E2D4A',
    borderSubtle: '#1E3A5F',
    textPrimary: '#FFFFFF',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    navBarBg: '#040814',
    iconDefault: 'rgba(255,255,255,0.7)',
    iconMuted: '#64748B',
    shimmer: '#334155',
  },

  // Light Theme
  light: {
    scaffoldBg: '#F4F3F8',
    surface: '#FFFFFF',
    cardBg: 'rgba(255, 255, 255, 0.85)',
    cardBgAlt: 'rgba(241, 240, 246, 0.85)',
    dialogBg: '#FFFFFF',
    border: '#E2E8F0',
    borderSubtle: '#CBD5E1',
    textPrimary: '#0A1628',
    textSecondary: '#64748B',
    textMuted: '#94A3B8',
    navBarBg: '#FFFFFF',
    iconDefault: '#475569',
    iconMuted: '#94A3B8',
    shimmer: '#E2E8F0',
  },
} as const;

export const Gradients = {
  sunset: ['#FF6B35', '#FF477E'] as const,
  ocean: ['#00B4D8', '#06D6A0'] as const,
  tropical: ['#06D6A0', '#FFD166'] as const,
  auroraGlow: ['#FF6B35', '#FF477E', '#7B2FF7'] as const,

  scaffoldDark: ['#080D1A', '#130E26', '#0C191C'] as const,
  scaffoldLight: ['#F3EDFA', '#E4F5F8', '#FFF5E6'] as const,

  splashDark: ['#0A1628', '#020617', '#03001C'] as const,
  splashLight: ['#F8FAFC', '#EFF6FF', '#DBEAFE'] as const,

  headerDark: ['#080D1A', '#161F38'] as const,
  headerLight: ['#FFFFFF', '#F1F0F6'] as const,

  navActiveItem: ['rgba(99,102,241,0.25)', 'rgba(139,92,246,0.25)'] as const,
  navActiveItemLight: ['rgba(99,102,241,0.12)', 'rgba(139,92,246,0.12)'] as const,
} as const;

export const GlassStyles = {
  dark: {
    backgroundColor: 'rgba(22, 31, 56, 0.55)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1.5,
    shadowColor: 'rgba(0, 0, 0, 0.15)',
    shadowBlur: 16,
    shadowOffsetY: 8,
    borderRadius: 24,
  },
  light: {
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderWidth: 1.5,
    shadowColor: 'rgba(79, 70, 229, 0.04)',
    shadowBlur: 16,
    shadowOffsetY: 8,
    borderRadius: 24,
  },
} as const;

export const GlowStyles = {
  dark: (color: string = Colors.primary) => ({
    backgroundColor: 'rgba(22, 31, 56, 0.6)',
    borderColor: color + '4D', // ~0.3 alpha
    borderWidth: 1,
    shadowColor: color + '1A', // ~0.1 alpha
    shadowBlur: 12,
    shadowOffsetY: 4,
    borderRadius: 16,
  }),
  light: (color: string = Colors.primary) => ({
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderColor: color + '33', // ~0.2 alpha
    borderWidth: 1,
    shadowColor: color + '14', // ~0.08 alpha
    shadowBlur: 12,
    shadowOffsetY: 4,
    borderRadius: 16,
  }),
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 100,
} as const;

// Helper to get theme-aware colors
export function getThemeColors(isDark: boolean) {
  return isDark ? Colors.dark : Colors.light;
}

export function getScaffoldGradient(isDark: boolean) {
  return isDark ? [...Gradients.scaffoldDark] : [...Gradients.scaffoldLight];
}
