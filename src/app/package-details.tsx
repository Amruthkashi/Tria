// src/app/package-details.tsx
// Customer-Facing Package Details Screen — Phase 5D-2
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore } from '@/stores/tripStore';
import {
  getPublishedPackageById,
  restoreItineraryFromData,
  type PublishedPackageResponse,
} from '@/services/tripApi';
import { getDestinationCoverImage } from '@/services/presetPlaces';
import type { ActivityItem } from '@/stores/itineraryStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function PackageDetailsScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();

  const user = useAuthStore((s) => s.user);
  const upcomingTrips = useTripStore((s) => s.upcomingTrips);

  const [packageData, setPackageData] = useState<PublishedPackageResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDayTab, setActiveDayTab] = useState(1);

  const theme = useMemo(
    () => ({
      bg: isDark ? '#080D1A' : '#F8FAFC',
      cardBg: isDark ? '#131A2D' : '#FFFFFF',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#64748B',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      accent: '#2563EB',
      accentNavy: '#1E3A8A',
      badgeBg: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
      badgeBorder: isDark ? 'rgba(37, 99, 235, 0.3)' : '#BFDBFE',
      badgeText: isDark ? '#93C5FD' : '#1D4ED8',
      bottomBarBg: isDark ? '#0D1527' : '#FFFFFF',
      sectionBg: isDark ? 'rgba(22, 31, 56, 0.6)' : '#F1F5F9',
    }),
    [isDark]
  );

  useEffect(() => {
    let active = true;
    if (!params.id) {
      setErrorMsg('No package ID specified.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    getPublishedPackageById(params.id, user?.id)
      .then((res) => {
        if (active) {
          setPackageData(res);
        }
      })
      .catch((err) => {
        console.warn('[PackageDetails] Failed to fetch package:', err);
        if (active) {
          setErrorMsg('Failed to load package details. It may no longer be available.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [params.id, user?.id]);

  // Determine membership state (either reported by backend or present in local trip store)
  const isAlreadyMember = useMemo(() => {
    if (!packageData) return false;
    if (packageData.isAlreadyMember) return true;
    if (packageData.id && upcomingTrips.some((t) => t.id === packageData.id)) return true;
    return false;
  }, [packageData, upcomingTrips]);

  // Determine expiration state using consistent Asia/Kolkata date
  const isExpired = useMemo(() => {
    if (!packageData) return false;
    if (packageData.isExpired) return true;
    if (packageData.endDate) {
      const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      return packageData.endDate < todayStr;
    }
    return false;
  }, [packageData]);

  // Restore day-by-day activities
  const restoredDays: Record<number, ActivityItem[]> = useMemo(() => {
    if (!packageData?.itineraryData) return {};
    return restoreItineraryFromData(packageData.itineraryData);
  }, [packageData?.itineraryData]);

  const dayNumbers = useMemo(() => {
    const keys = Object.keys(restoredDays).map(Number).sort((a, b) => a - b);
    if (keys.length > 0) return keys;
    const total = packageData?.totalDays || 1;
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [restoredDays, packageData?.totalDays]);

  const formatDateRange = (start?: string | null, end?: string | null, totalDays?: number) => {
    if (start && end) {
      try {
        const s = new Date(start);
        const e = new Date(end);
        if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
          const sMonth = s.toLocaleString('default', { month: 'short' });
          const eMonth = e.toLocaleString('default', { month: 'short' });
          const sYear = s.getFullYear();
          const eYear = e.getFullYear();
          if (sYear === eYear) {
            return `${s.getDate()} ${sMonth} – ${e.getDate()} ${eMonth}, ${sYear}`;
          }
          return `${s.getDate()} ${sMonth} ${sYear} – ${e.getDate()} ${eMonth} ${eYear}`;
        }
      } catch {
        return `${start} – ${end}`;
      }
    }
    return totalDays ? `${totalDays} Days Adventure` : 'Flexible Dates';
  };

  const handleBookPress = () => {
    if (!packageData?.id) return;
    router.push({
      pathname: '/book-package' as any,
      params: { id: packageData.id },
    });
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.loadingScreen, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
          Loading package details...
        </Text>
      </SafeAreaView>
    );
  }

  if (errorMsg || !packageData) {
    return (
      <SafeAreaView style={[styles.errorScreen, { backgroundColor: theme.bg }]}>
        <Ionicons name="alert-circle-outline" size={56} color="#EF4444" />
        <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>Package Not Found</Text>
        <Text style={[styles.errorSubtitle, { color: theme.textSecondary }]}>
          {errorMsg || 'This package could not be found or has been unpublished.'}
        </Text>
        <TouchableOpacity
          style={[styles.backBtnAction, { backgroundColor: theme.accent }]}
          onPress={() => router.back()}
        >
          <Text style={styles.backBtnActionText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const coverUri = getDestinationCoverImage(packageData.destination, packageData.coverImageUrl);
  const formattedDates = formatDateRange(
    packageData.startDate,
    packageData.endDate,
    packageData.totalDays
  );
  const categories = packageData.categories || [];
  const currentDayActivities = restoredDays[activeDayTab] || [];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
      >
        {/* ── Top Cover Image & Floating Header Controls ──────────────────── */}
        <View style={styles.heroContainer}>
          <Image source={{ uri: coverUri }} style={styles.heroImage} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(0,0,0,0.5)', 'transparent', 'rgba(0,0,0,0.8)']}
            style={StyleSheet.absoluteFill}
          />

          {/* Floating Back Button */}
          <SafeAreaView style={styles.floatingHeader} edges={['top']}>
            <TouchableOpacity
              style={styles.floatingCircleBtn}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            <TouchableOpacity
              style={styles.floatingCircleBtn}
              onPress={() => {
                Alert.alert('Share Package', `Share "${packageData.title}" with friends!`);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </SafeAreaView>

          {/* Floating Hero Labels */}
          <View style={styles.heroBottomContent}>
            <View style={styles.destinationBadgeRow}>
              <Ionicons name="location" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.heroDestinationText}>{packageData.destination}</Text>
              <View style={styles.durationTag}>
                <Ionicons
                  name="time-outline"
                  size={12}
                  color="#FFFFFF"
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.durationTagText}>
                  {packageData.totalDays} {packageData.totalDays === 1 ? 'Day' : 'Days'}
                </Text>
              </View>
              {isAlreadyMember && (
                <View style={[styles.durationTag, { backgroundColor: '#10B981' }]}>
                  <Ionicons name="checkmark-circle" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.durationTagText}>Already Joined</Text>
                </View>
              )}
              {isExpired && !isAlreadyMember && (
                <View style={[styles.durationTag, { backgroundColor: '#EF4444' }]}>
                  <Ionicons name="alert-circle" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.durationTagText}>Expired</Text>
                </View>
              )}
            </View>
            <Text style={styles.heroTitle}>{packageData.title}</Text>
          </View>
        </View>

        {/* ── Quick Info Bar ──────────────────────────────────────────────── */}
        <View
          style={[
            styles.infoBar,
            { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
          ]}
        >
          <View style={styles.infoBarItem}>
            <Ionicons
              name="calendar-outline"
              size={18}
              color={theme.accent}
              style={{ marginBottom: 4 }}
            />
            <Text style={[styles.infoBarLabel, { color: theme.textMuted }]}>Dates</Text>
            <Text style={[styles.infoBarValue, { color: theme.textPrimary }]} numberOfLines={1}>
              {formattedDates}
            </Text>
          </View>

          <View style={[styles.infoBarDivider, { backgroundColor: theme.cardBorder }]} />

          <View style={styles.infoBarItem}>
            <Ionicons
              name="pricetag-outline"
              size={18}
              color="#10B981"
              style={{ marginBottom: 4 }}
            />
            <Text style={[styles.infoBarLabel, { color: theme.textMuted }]}>Package Price</Text>
            <Text style={[styles.infoBarValue, { color: '#10B981', fontWeight: '800' }]}>
              {packageData.price || 'Contact Agent'}
            </Text>
          </View>
        </View>

        {/* ── Creator Attribution ──────────────────────────────────────────── */}
        <View
          style={[
            styles.creatorAttributionRow,
            {
              backgroundColor: theme.cardBg,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.creatorAttributionLeft}>
            <Ionicons name="briefcase-outline" size={16} color={theme.accent} style={{ marginRight: 8 }} />
            <View>
              <Text style={[styles.creatorRoleLabel, { color: theme.textMuted }]}>Travel Agent</Text>
              <Text style={[styles.creatorNameText, { color: theme.textPrimary }]} numberOfLines={1}>
                {packageData.creatorName ? `Created by ${packageData.creatorName}` : 'Created by Travel Agent'}
              </Text>
            </View>
          </View>
        </View>

        {/* ── Category Chips ──────────────────────────────────────────────── */}
        {categories.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={[styles.sectionHeading, { color: theme.textPrimary }]}>
              Package Categories
            </Text>
            <View style={styles.categoriesRow}>
              {categories.map((cat) => (
                <View
                  key={cat.id}
                  style={[
                    styles.categoryChip,
                    {
                      backgroundColor: theme.badgeBg,
                      borderColor: theme.badgeBorder,
                    },
                  ]}
                >
                  <Ionicons
                    name="sparkles"
                    size={12}
                    color={theme.badgeText}
                    style={{ marginRight: 5 }}
                  />
                  <Text style={[styles.categoryChipText, { color: theme.badgeText }]}>
                    {cat.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ── Accommodation & Flights Overview ────────────────────────────── */}
        {(packageData.primaryHotel || packageData.primaryFlight) && (
          <View style={styles.sectionContainer}>
            <Text style={[styles.sectionHeading, { color: theme.textPrimary }]}>
              Package Inclusions
            </Text>
            <View style={styles.inclusionsGrid}>
              {packageData.primaryHotel && (
                <View
                  style={[
                    styles.inclusionCard,
                    { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
                  ]}
                >
                  <View style={[styles.inclusionIconBox, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="bed-outline" size={20} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inclusionLabel, { color: theme.textMuted }]}>
                      Accommodation
                    </Text>
                    <Text
                      style={[styles.inclusionTitle, { color: theme.textPrimary }]}
                      numberOfLines={2}
                    >
                      {packageData.primaryHotel}
                    </Text>
                  </View>
                </View>
              )}

              {packageData.primaryFlight && (
                <View
                  style={[
                    styles.inclusionCard,
                    { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
                  ]}
                >
                  <View style={[styles.inclusionIconBox, { backgroundColor: '#E0E7FF' }]}>
                    <Ionicons name="airplane-outline" size={20} color="#4F46E5" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inclusionLabel, { color: theme.textMuted }]}>
                      Flight / Travel
                    </Text>
                    <Text
                      style={[styles.inclusionTitle, { color: theme.textPrimary }]}
                      numberOfLines={2}
                    >
                      {packageData.primaryFlight}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ── Itinerary Day-by-Day Overview ───────────────────────────────── */}
        <View style={styles.sectionContainer}>
          <View style={styles.itineraryHeaderRow}>
            <Text style={[styles.sectionHeading, { color: theme.textPrimary }]}>
              Itinerary Overview
            </Text>
            <Text style={[styles.daysCountText, { color: theme.accent }]}>
              {packageData.totalDays} {packageData.totalDays === 1 ? 'Day' : 'Days'} Planned
            </Text>
          </View>

          {/* Day Selector Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.daysScroll}
          >
            {dayNumbers.map((d) => {
              const isSelected = activeDayTab === d;
              return (
                <TouchableOpacity
                  key={d}
                  onPress={() => setActiveDayTab(d)}
                  style={[
                    styles.dayTabPill,
                    {
                      backgroundColor: isSelected
                        ? theme.accent
                        : isDark
                        ? '#131A2D'
                        : '#E2E8F0',
                      borderColor: isSelected ? theme.accent : 'transparent',
                    },
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.dayTabPillText,
                      { color: isSelected ? '#FFFFFF' : theme.textSecondary },
                      isSelected && { fontWeight: '700' },
                    ]}
                  >
                    Day {d}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Activities for Selected Day */}
          <View style={styles.activitiesContainer}>
            {currentDayActivities.length === 0 ? (
              <View
                style={[
                  styles.emptyDayBox,
                  { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
                ]}
              >
                <Ionicons name="map-outline" size={28} color={theme.textMuted} />
                <Text style={[styles.emptyDayText, { color: theme.textSecondary }]}>
                  Explore the area and leisure day at your own pace.
                </Text>
              </View>
            ) : (
              currentDayActivities.map((act, idx) => (
                <View
                  key={act.id || idx}
                  style={[
                    styles.activityItemCard,
                    { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
                  ]}
                >
                  <View style={styles.activityTimeCol}>
                    <Text style={[styles.activityTimeText, { color: theme.accent }]}>
                      {act.time}
                    </Text>
                    {act.duration && (
                      <Text style={[styles.activityDurationText, { color: theme.textMuted }]}>
                        {act.duration}
                      </Text>
                    )}
                  </View>

                  <View style={styles.activityInfoCol}>
                    <Text style={[styles.activityTitleText, { color: theme.textPrimary }]}>
                      {act.title}
                    </Text>
                    {act.location ? (
                      <View style={styles.activityLocationRow}>
                        <Ionicons
                          name="location-outline"
                          size={12}
                          color={theme.textMuted}
                          style={{ marginRight: 3 }}
                        />
                        <Text
                          style={[styles.activityLocationText, { color: theme.textMuted }]}
                          numberOfLines={1}
                        >
                          {act.location}
                        </Text>
                      </View>
                    ) : null}
                    {act.description ? (
                      <Text
                        style={[styles.activityDescText, { color: theme.textSecondary }]}
                        numberOfLines={2}
                      >
                        {act.description}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        </View>

        {/* ── Verified Quality Banner ─────────────────────────────────────── */}
        <View
          style={[
            styles.trustBanner,
            { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#ECFDF5' },
          ]}
        >
          <Ionicons name="shield-checkmark" size={24} color="#10B981" style={{ marginRight: 12 }} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.trustBannerTitle, { color: isDark ? '#A7F3D0' : '#065F46' }]}>
              Verified Travel Agent Package
            </Text>
            <Text style={[styles.trustBannerDesc, { color: isDark ? '#6EE7B7' : '#047857' }]}>
              This itinerary was professionally curated and published with complete day-by-day scheduling.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* ── Sticky Bottom Action Bar ──────────────────────────────────────── */}
      <View
        style={[
          styles.bottomStickyBar,
          {
            backgroundColor: theme.bottomBarBg,
            borderColor: theme.cardBorder,
            paddingBottom: insets.bottom > 0 ? insets.bottom + 6 : 14,
          },
        ]}
      >
        <View style={styles.bottomPriceCol}>
          <Text style={[styles.bottomPriceLabel, { color: theme.textMuted }]}>Total Price</Text>
          <Text style={[styles.bottomPriceValue, { color: theme.textPrimary }]}>
            {packageData.price || 'Flexible'}
          </Text>
        </View>

        {isAlreadyMember ? (
          <TouchableOpacity
            style={[styles.bookBtn, { backgroundColor: '#10B981' }]}
            onPress={() => router.replace('/(tabs)/wallet' as any)}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.bookBtnText}>Already Joined • View in My Trips</Text>
          </TouchableOpacity>
        ) : isExpired ? (
          <View style={[styles.bookBtn, { backgroundColor: isDark ? '#334155' : '#94A3B8' }]}>
            <Ionicons name="alert-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.bookBtnText}>Package Expired</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.bookBtn, { backgroundColor: theme.accent }]}
            onPress={handleBookPress}
            activeOpacity={0.85}
          >
            <Ionicons name="ticket-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.bookBtnText}>Join / Book This Trip</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  heroContainer: {
    width: '100%',
    height: 300,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  floatingHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 10,
    zIndex: 10,
  },
  floatingCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottomContent: {
    position: 'absolute',
    bottom: 16,
    left: 18,
    right: 18,
  },
  destinationBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroDestinationText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginRight: 10,
  },
  durationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  durationTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 28,
  },
  infoBar: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: -16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  infoBarItem: {
    flex: 1,
    alignItems: 'center',
  },
  infoBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  infoBarValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  infoBarDivider: {
    width: 1,
    height: '80%',
    alignSelf: 'center',
    marginHorizontal: 8,
  },
  creatorAttributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 18,
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  creatorAttributionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  creatorRoleLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 1,
  },
  creatorNameText: {
    fontSize: 14,
    fontWeight: '700',
  },
  sectionContainer: {
    marginTop: 22,
    paddingHorizontal: 18,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  categoriesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inclusionsGrid: {
    gap: 10,
  },
  inclusionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  inclusionIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  inclusionLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  inclusionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  itineraryHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  daysCountText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  daysScroll: {
    gap: 8,
    paddingBottom: 10,
  },
  dayTabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  dayTabPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  activitiesContainer: {
    marginTop: 4,
    gap: 10,
  },
  activityItemCard: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  activityTimeCol: {
    width: 76,
    borderRightWidth: 1,
    borderRightColor: 'rgba(150, 150, 150, 0.2)',
    paddingRight: 8,
    justifyContent: 'center',
  },
  activityTimeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  activityDurationText: {
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 2,
  },
  activityInfoCol: {
    flex: 1,
    paddingLeft: 10,
    justifyContent: 'center',
  },
  activityTitleText: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  activityLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  activityLocationText: {
    fontSize: 11,
    fontWeight: '500',
  },
  activityDescText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  emptyDayBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  emptyDayText: {
    fontSize: 12.5,
    textAlign: 'center',
    fontWeight: '500',
  },
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 24,
    padding: 14,
    borderRadius: 12,
  },
  trustBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  trustBannerDesc: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  bottomStickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 8,
  },
  bottomPriceCol: {
    flex: 1,
  },
  bottomPriceLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomPriceValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  bookBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
  },
  bookBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  loadingScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  errorScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 6,
  },
  errorSubtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 19,
  },
  backBtnAction: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 12,
  },
  backBtnActionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
