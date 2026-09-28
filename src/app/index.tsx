import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';

SplashScreen.preventAutoHideAsync();

export default function WelcomeScreen() {
  const isDark = useThemeStore((state) => state.isDark);
  const restoreSession = useAuthStore((state) => state.restoreSession);

  const scale = useSharedValue(0.94);

  useEffect(() => {
    scale.value = withRepeat(
      withTiming(1.06, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  useEffect(() => {
    const init = async () => {
      // Hide splash screen smoothly
      setTimeout(async () => {
        await SplashScreen.hideAsync();
      }, 400);
    };
    init();
  }, []);

  const darkColors = ['#0A1628', '#020617', '#03001C'] as const;
  const lightColors = ['#F8FAFC', '#EFF6FF', '#DBEAFE'] as const;

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={isDark ? darkColors : lightColors}
        style={StyleSheet.absoluteFill}
      />
      
      <View style={styles.content}>
        <View style={styles.centerContainer}>
          <Animated.View style={[styles.iconContainer, animatedStyle]}>
            <Ionicons name="compass" size={48} color="white" />
          </Animated.View>
          
          <Text style={[styles.title, { color: isDark ? 'white' : '#0F172A' }]}>
            Tria
          </Text>
          <Text style={[styles.subtitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            YOUR AI TRAVEL CONCIERGE
          </Text>
        </View>

        <View style={styles.bottomContainer}>
          <Pressable 
            style={[styles.startButton, { backgroundColor: isDark ? 'white' : '#2563EB' }]}
            onPress={() => router.push('/auth')}
          >
            <Text style={[styles.startButtonText, { color: isDark ? '#020617' : 'white' }]}>
              Start Journey
            </Text>
            <Ionicons name="arrow-forward" size={20} color={isDark ? '#020617' : 'white'} />
          </Pressable>

          <Pressable 
            style={[
              styles.loginButton, 
              { borderColor: isDark ? 'rgba(255,255,255,0.24)' : '#CBD5E1' }
            ]}
            onPress={() => router.push('/auth')}
          >
            <Text style={[styles.loginButtonText, { color: isDark ? 'white' : '#0F172A' }]}>
              Quick Log In
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 48,
    paddingTop: 80,
    justifyContent: 'space-between',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#1d4c7d',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
    shadowColor: '#1d4c7d',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  title: {
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1.2,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 4,
  },
  bottomContainer: {
    gap: 16,
  },
  startButton: {
    width: '100%',
    height: 54,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  loginButton: {
    width: '100%',
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
