import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useThemeStore } from '@/stores/themeStore';
import { GlassStyles } from '@/constants/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  radius?: number;
  intensity?: number;
  noPadding?: boolean;
}

export function GlassCard({ children, style, radius, intensity = 20, noPadding }: GlassCardProps) {
  const isDark = useThemeStore((s) => s.isDark);
  const glass = isDark ? GlassStyles.dark : GlassStyles.light;

  return (
    <View
      style={[
        {
          borderRadius: radius ?? glass.borderRadius,
          borderWidth: glass.borderWidth,
          borderColor: glass.borderColor,
          backgroundColor: glass.backgroundColor,
          shadowColor: glass.shadowColor,
          shadowOffset: { width: 0, height: glass.shadowOffsetY },
          shadowOpacity: 1,
          shadowRadius: glass.shadowBlur / 2,
          elevation: 8,
          overflow: 'hidden',
        },
        !noPadding && { padding: 16 },
        style,
      ]}
    >
      {children}
    </View>
  );
}
