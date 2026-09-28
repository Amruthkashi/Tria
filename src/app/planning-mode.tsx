import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useThemeStore } from '@/stores/themeStore';
import { getThemeColors, Colors } from '@/constants/theme';
import { useAuthStore } from '@/stores/authStore';

type PlanningModeType = 'conversational' | 'semi-ai' | 'manual';

interface PlanningModeOption {
  id: PlanningModeType;
  title: string;
  badge: string;
  description: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
}

const PLANNING_MODES: PlanningModeOption[] = [
  {
    id: 'conversational',
    title: 'Conversational AI Mode',
    badge: 'Fast & Fully Automated',
    description:
      'Interactive chat & voice assistant asks a few quick questions to generate a tailor-made itinerary instantly.',
    iconName: 'chatbubbles',
    iconColor: '#FFFFFF',
    iconBg: '#1d4c7d',
  },
  {
    id: 'semi-ai',
    title: 'Semi-AI Mode',
    badge: 'Smart Collaboration',
    description:
      'You pick your favorite must-visit places, and our AI automatically organizes dates, routes, and timings.',
    iconName: 'flash',
    iconColor: '#7279A8',
    iconBg: 'rgba(114, 121, 168, 0.14)',
  },
  {
    id: 'manual',
    title: 'Manual Mode',
    badge: 'Full Control',
    description:
      'Handcraft your schedule from scratch by manually selecting places, times, and activities.',
    iconName: 'create-outline',
    iconColor: '#4E8FA0',
    iconBg: 'rgba(78, 143, 160, 0.14)',
  },
];

export default function PlanningModeScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);

  const [selectedMode, setSelectedMode] = useState<PlanningModeType>('conversational');

  // Compute initials for avatar
  const displayName = profile?.fullName || profile?.username || user?.user_metadata?.username || 'Sarah';
  const initials = displayName
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'SP';

  const handleContinue = () => {
    if (selectedMode === 'conversational') {
      // AI Mode -> Navigate to dedicated Conversational AI Planner
      router.push('/ai-planner' as any);
    } else if (selectedMode === 'semi-ai') {
      // Semi-AI Mode -> Navigate to existing Trip Details screen
      router.push({
        pathname: '/trip-details',
        params: { mode: 'semi-ai' },
      } as any);
    } else {
      // Manual Mode -> Open Trip Details builder
      router.push({
        pathname: '/trip-details',
        params: { mode: 'manual' },
      } as any);
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: isDark ? '#080D1A' : '#F8FAFC' },
      ]}
      edges={['top', 'bottom']}
    >
      {/* Top Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={isDark ? '#F1F5F9' : '#0F172A'}
          />
        </Pressable>

        <Text style={[styles.headerTitle, { color: isDark ? '#60A5FA' : '#2563EB' }]}>
          Select Planning Mode
        </Text>

        <Pressable
          style={[styles.avatarCircle, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0', borderColor: isDark ? '#3B82F6' : '#2563EB' }]}
          onPress={() => router.push('/(tabs)/profile' as any)}
        >
          <Text style={[styles.avatarText, { color: isDark ? '#93C5FD' : '#2563EB' }]}>
            {initials}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Title & Subtitle */}
        <View style={styles.headingContainer}>
          <Text style={[styles.mainTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
            How would you like to build this trip?
          </Text>
          <Text style={[styles.subTitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
            Select a planning mode to get started.
          </Text>
        </View>

        {/* Mode Cards */}
        <View style={styles.cardsContainer}>
          {PLANNING_MODES.map((mode) => {
            const isSelected = selectedMode === mode.id;

            return (
              <Pressable
                key={mode.id}
                onPress={() => setSelectedMode(mode.id)}
                style={[
                  styles.modeCard,
                  {
                    backgroundColor: isDark
                      ? isSelected
                        ? 'rgba(29, 76, 125, 0.16)'
                        : 'rgba(18, 25, 42, 0.85)'
                      : isSelected
                      ? '#F0F4F8'
                      : '#FFFFFF',
                    borderColor: isSelected
                      ? '#1d4c7d'
                      : isDark
                      ? 'rgba(255,255,255,0.06)'
                      : '#EAECF2',
                    borderWidth: isSelected ? 1.5 : 1,
                  },
                ]}
              >
                {/* Card Top Row: Icon + Title + Badge */}
                <View style={styles.cardHeader}>
                  <View style={[styles.modeIconBox, { backgroundColor: mode.iconBg }]}>
                    <Ionicons name={mode.iconName} size={22} color={mode.iconColor} />
                  </View>

                  <View style={styles.cardHeaderInfo}>
                    <View style={styles.titleBadgeRow}>
                      <Text
                        style={[
                          styles.modeTitle,
                          { color: isDark ? '#D8DDED' : '#1A2235' },
                        ]}
                      >
                        {mode.title}
                      </Text>
                      <View
                        style={[
                          styles.badgePill,
                          {
                            backgroundColor: isDark
                              ? 'rgba(29, 76, 125, 0.2)'
                              : '#E8EEF5',
                            borderColor: isDark ? 'rgba(122, 160, 196, 0.3)' : '#D0DCE8',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: isDark ? '#9EBAD6' : '#3D5F82' },
                          ]}
                        >
                          {mode.badge}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.modeDescription,
                        { color: isDark ? '#8792A8' : '#6B7590' },
                      ]}
                    >
                      {mode.description}
                    </Text>
                  </View>
                </View>

                {/* Selected Indicator Checkmark */}
                {isSelected && (
                  <View style={styles.selectedIndicator}>
                    <Ionicons name="checkmark-circle" size={18} color="#1d4c7d" />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Fixed Bottom Continue Button */}
      <View
        style={[
          styles.bottomContainer,
          {
            backgroundColor: isDark ? '#080D1A' : '#F8FAFC',
            borderTopColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
          },
        ]}
      >
        <Pressable
          style={styles.continueButton}
          onPress={handleContinue}
        >
          <Text style={styles.continueButtonText}>Continue</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={{ marginLeft: 6 }} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
  },
  headingContainer: {
    marginBottom: 28,
  },
  mainTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    lineHeight: 28,
    marginBottom: 8,
  },
  subTitle: {
    fontSize: 14,
    fontWeight: '500',
  },
  cardsContainer: {
    gap: 16,
  },
  modeCard: {
    borderRadius: 20,
    padding: 18,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    position: 'relative',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  modeIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    marginTop: 2,
  },
  cardHeaderInfo: {
    flex: 1,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  modeDescription: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  selectedIndicator: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
  bottomContainer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  continueButton: {
    height: 52,
    backgroundColor: '#1d4c7d',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1d4c7d',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
