import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { useThemeStore } from '@/stores/themeStore';
import { getThemeColors, Colors } from '@/constants/theme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function ChatScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);
  return (
    <AuroraBackground>
      <SafeAreaView style={styles.container}>
        <Ionicons name="chatbubble" size={64} color={Colors.royal} />
        <Text style={[styles.title, { color: theme.textPrimary }]}>AI Chat</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Your intelligent travel assistant</Text>
      </SafeAreaView>
    </AuroraBackground>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 28, fontWeight: '800', marginTop: 16 },
  subtitle: { fontSize: 14, marginTop: 8 },
});
