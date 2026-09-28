import React from 'react';
import { View, ViewStyle } from 'react-native';
import { useThemeStore } from '@/stores/themeStore';
import { Colors } from '@/constants/theme';

interface GlowCardProps {
  children: React.ReactNode;
  color?: string;
  glowColor?: string;
  radius?: number;
  style?: ViewStyle;
}

export function GlowCard({ children, color, glowColor, radius = 16, style }: GlowCardProps) {
  const isDark = useThemeStore((s) => s.isDark);
  const c = glowColor ?? color ?? Colors.primary;

  return (
    <View
      style={[
        {
          backgroundColor: isDark ? 'rgba(22, 31, 56, 0.6)' : 'rgba(255, 255, 255, 0.85)',
          borderRadius: radius,
          borderWidth: 1,
          borderColor: isDark ? c + '4D' : c + '33',
          shadowColor: c,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: isDark ? 0.1 : 0.08,
          shadowRadius: 6,
          elevation: 4,
          padding: 16,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
