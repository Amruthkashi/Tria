import { View, Text, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { getThemeColors } from '@/constants/theme';

export default function NotFoundScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View style={[styles.container, { backgroundColor: isDark ? '#080D1A' : '#F4F3F8' }]}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>Page not found</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          This screen doesn't exist.
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 8,
  },
});
