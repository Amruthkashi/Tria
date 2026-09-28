import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

interface ThemeState {
  isDark: boolean;
  toggleTheme: () => void;
  setDark: (dark: boolean) => void;
  loadTheme: () => Promise<void>;
}

const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const useThemeStore = create<ThemeState>((set, get) => ({
  isDark: true, // Default to dark theme like the Flutter app
  toggleTheme: () => {
    const newValue = !get().isDark;
    set({ isDark: newValue });
    if (!isServer && typeof window !== 'undefined') {
      AsyncStorage.setItem('theme_mode', newValue ? 'dark' : 'light').catch(() => {});
    }
  },
  setDark: (dark: boolean) => {
    set({ isDark: dark });
    if (!isServer && typeof window !== 'undefined') {
      AsyncStorage.setItem('theme_mode', dark ? 'dark' : 'light').catch(() => {});
    }
  },
  loadTheme: async () => {
    try {
      if (isServer || typeof window === 'undefined') {
        return;
      }
      const stored = await AsyncStorage.getItem('theme_mode');
      if (stored) {
        set({ isDark: stored === 'dark' });
      }
    } catch (e) {
      // Use default
    }
  },
}));
