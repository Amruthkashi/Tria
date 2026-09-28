import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useThemeStore } from '@/stores/themeStore';

// Prevent auto-hiding splash screen
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const isDark = useThemeStore((s) => s.isDark);
  const loadTheme = useThemeStore((s) => s.loadTheme);

  useEffect(() => {
    loadTheme();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: isDark ? '#080D1A' : '#F4F3F8' },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen
          name="auth"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="planning-mode"
          options={{
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="trip-details"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="day-by-day"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="add-place"
          options={{
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="package-details"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="book-package"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}
