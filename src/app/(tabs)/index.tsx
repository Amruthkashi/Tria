import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  Pressable,
  Alert,
  Share,
  Modal,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore, SavedTrip, isTripActiveToday, calculateTripProgress } from '@/stores/tripStore';
import { useItineraryStore } from '@/stores/itineraryStore';
import { restoreItineraryFromData } from '@/services/tripApi';
import { getDestinationCoverImage } from '@/services/presetPlaces';
import { calculateCurrentTripDay } from '@/services/dateUtils';
import { NormalUserHome } from '@/components/home/NormalUserHome';

function AgentHomeScreen() {
  const { isDark, toggleTheme } = useThemeStore();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);

  // Trips store integration
  const upcomingTrips = useTripStore((s) => s.upcomingTrips);
  const loadTrips = useTripStore((s) => s.loadTrips);
  const removeTrip = useTripStore((s) => s.removeTrip);
  const loadSavedItinerary = useItineraryStore((s) => s.loadSavedItinerary);

  useEffect(() => {
    if (user?.id) {
      loadTrips(user.id);
    } else {
      useTripStore.getState().clearTrips();
    }
  }, [user?.id]);

  // Filter trips by status
  const draftTrips = useMemo(() => upcomingTrips.filter((t) => t.status === 'Draft'), [upcomingTrips]);
  const publishedTrips = useMemo(() => upcomingTrips.filter((t) => t.status === 'Published'), [upcomingTrips]);

  // Active trips: Real currently running trips (Published AND dates cover today)
  const activeTrips = useMemo(() => {
    return publishedTrips.filter((t) => isTripActiveToday(t.startDate, t.endDate));
  }, [publishedTrips]);

  // Smart Fallback when activeTrips.length === 0:
  // Priority 1: Nearest upcoming published trip whose startDate is today or in the future
  // Priority 2: If no upcoming published trips, most recently published/created trip
  const fallbackTripInfo = useMemo(() => {
    if (activeTrips.length > 0 || publishedTrips.length === 0) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTime = today.getTime();

    // Priority 1: Published trips with start date >= today
    const upcoming = publishedTrips
      .filter((t) => {
        if (!t.startDate) return false;
        const s = new Date(t.startDate);
        if (isNaN(s.getTime())) return false;
        s.setHours(0, 0, 0, 0);
        return s.getTime() >= todayTime;
      })
      .sort((a, b) => {
        const timeA = new Date(a.startDate).getTime();
        const timeB = new Date(b.startDate).getTime();
        return timeA - timeB;
      });

    if (upcoming.length > 0) {
      const trip = upcoming[0];
      const start = new Date(trip.startDate);
      start.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((start.getTime() - todayTime) / (1000 * 60 * 60 * 24));
      const scheduleText =
        diffDays === 0
          ? 'Starts today'
          : diffDays === 1
          ? 'Starts tomorrow'
          : `Starts in ${diffDays} days`;

      return {
        trip,
        type: 'upcoming' as const,
        badgeText: 'UPCOMING PACKAGE',
        scheduleText,
      };
    }

    // Priority 2: If no upcoming published trips, pick the most recently published / created
    const recent = [...publishedTrips].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    const trip = recent[0];
    return {
      trip,
      type: 'recent' as const,
      badgeText: 'PUBLISHED PACKAGE',
      scheduleText: trip.dates || `${trip.totalDays} Days`,
    };
  }, [activeTrips.length, publishedTrips]);

  // Filter state for recent list: 'All' | 'Drafts' | 'Published'
  const params = useLocalSearchParams<{ openDrafts?: string; filter?: string }>();
  const [recentFilter, setRecentFilter] = useState<'All' | 'Drafts' | 'Published'>('All');
  const [draftsModalVisible, setDraftsModalVisible] = useState(false);
  const [publishedModalVisible, setPublishedModalVisible] = useState(false);

  useEffect(() => {
    if (params.openDrafts === 'true' || params.openDrafts === '1' || params.filter === 'Drafts') {
      setDraftsModalVisible(true);
      setRecentFilter('Drafts');
    }
  }, [params.openDrafts, params.filter]);

  const filteredTrips = useMemo(() => {
    if (recentFilter === 'Drafts') return draftTrips;
    if (recentFilter === 'Published') return publishedTrips;
    return upcomingTrips;
  }, [recentFilter, draftTrips, publishedTrips, upcomingTrips]);

  // User display name
  const rawName = profile?.fullName || profile?.username || user?.user_metadata?.username || 'Sarah';
  const firstName = rawName.split(' ')[0] || 'Sarah';

  // Navigation handlers
  const handleOpenPlanner = () => {
    router.push('/planning-mode' as any);
  };

  // Navigates to Draft Preview with restored itinerary activities
  const handleOpenDraftPreview = (trip: SavedTrip) => {
    // Restore activities if itineraryData is available
    if (trip.itineraryData) {
      const restoredItinerary = restoreItineraryFromData(trip.itineraryData);
      loadSavedItinerary(trip.destination, trip.totalDays, restoredItinerary, {}, trip.id);
    }

    const savedBookings = trip.itineraryData?.bookings;
    const bookingDetails = savedBookings
      ? JSON.stringify(savedBookings)
      : JSON.stringify({
          flight: trip.flight ? { airline: trip.flight, flightNumber: trip.flight } : undefined,
          hotel: trip.hotel ? { hotelName: trip.hotel, name: trip.hotel } : undefined,
        });

    router.push({
      pathname: '/draft-preview',
      params: {
        tripId: trip.id,
        tripName: trip.title,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        numberOfDays: String(trip.totalDays),
        budget: trip.price.replace(/[^\d,]/g, ''),
        bookingDetails,
      },
    } as any);
  };

  const handleOpenTrip = (trip: SavedTrip) => {
    if (trip.itineraryData) {
      const restoredItinerary = restoreItineraryFromData(trip.itineraryData);
      loadSavedItinerary(trip.destination, trip.totalDays, restoredItinerary, {}, trip.id);
    }

    if (trip.status === 'Draft' || trip.status === 'Published') {
      handleOpenDraftPreview(trip);
    } else {
      const savedBookings = trip.itineraryData?.bookings;
      const bookingDetails = savedBookings
        ? JSON.stringify(savedBookings)
        : JSON.stringify({
            flight: trip.flight ? { airline: trip.flight, flightNumber: trip.flight } : undefined,
            hotel: trip.hotel ? { hotelName: trip.hotel, name: trip.hotel } : undefined,
          });

      // Active trip -> Open in day-by-day planner / live tracker
      const targetDay = calculateCurrentTripDay(trip.startDate, trip.endDate, trip.totalDays);
      router.push({
        pathname: '/day-by-day',
        params: {
          tripId: trip.id,
          tripName: trip.title,
          destination: trip.destination,
          startDate: trip.startDate,
          endDate: trip.endDate,
          numberOfDays: String(trip.totalDays),
          budget: trip.price.replace(/[^\d,]/g, ''),
          bookingDetails,
          selectedDay: String(targetDay),
          initialDay: String(targetDay),
        },
      } as any);
    }
  };

  const handleDeleteTrip = (tripId: string, tripTitle: string) => {
    Alert.alert(
      'Delete Itinerary',
      `Are you sure you want to remove "${tripTitle}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeTrip(tripId);
          },
        },
      ]
    );
  };

  const handleShareTrip = async (tripTitle: string) => {
    try {
      await Share.share({
        message: `Itinerary details for ${tripTitle} on Tria!`,
      });
    } catch {
      // dismissed
    }
  };

  // ── Palette matching reference image ─────────────────────────────────────────
  const colors = {
    bg: isDark ? '#0B111E' : '#F8FAFC',
    card: isDark ? 'rgba(20, 29, 48, 0.94)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#EAEFF5',
    textPrimary: isDark ? '#E2E8F0' : '#111827',
    textSecondary: isDark ? '#8A99AD' : '#64748B',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    primaryBlue: '#0C4A6E', // Deep ocean navy
    linkBlue: isDark ? '#60A5FA' : '#0284C7',

    // Hero AI Card
    aiBg: isDark ? 'rgba(15, 33, 58, 0.85)' : '#EDF5FD',
    aiBorder: isDark ? 'rgba(56, 130, 200, 0.28)' : '#D7E8F7',
    aiBadgeBg: isDark ? 'rgba(255, 255, 255, 0.1)' : '#FFFFFF',
    aiBadgeText: isDark ? '#93C5FD' : '#0284C7',

    // Stat 1: Drafts (Lilac)
    draftIconBg: isDark ? 'rgba(147, 51, 234, 0.18)' : '#F3E8FF',
    draftIcon: isDark ? '#C084FC' : '#9333EA',

    // Stat 2: Published (Sky)
    pubIconBg: isDark ? 'rgba(2, 132, 199, 0.18)' : '#E0F2FE',
    pubIcon: isDark ? '#38BDF8' : '#0284C7',

    // Ongoing Badge
    ongoingBg: isDark ? 'rgba(16, 185, 129, 0.18)' : '#D1FAE5',
    ongoingText: isDark ? '#34D399' : '#059669',

    // Quick Actions
    actionBg: isDark ? 'rgba(29, 76, 125, 0.22)' : '#EDF5FD',
    actionIcon: isDark ? '#7AA0C4' : '#0E5484',

    // Progress Bar Track
    trackBg: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    trackFill: '#059669',
  };

  const activeCardWidth = Math.min(windowWidth - 40, 360);

  return (
    <View style={[styles.screenContainer, { backgroundColor: colors.bg }]}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── TOP HEADER ──────────────────────────────────────────────────────── */}
        <View style={styles.topHeader}>
          <View>
            <View style={styles.greetingRow}>
              <Text style={[styles.greetingTitle, { color: colors.textPrimary }]}>
                Good morning
              </Text>
              <Text style={styles.waveEmoji}> 👋</Text>
            </View>
            <Text style={[styles.greetingSubtitle, { color: colors.textSecondary }]}>
              Ready to plan your next trip?
            </Text>
          </View>

          {/* Right: Theme toggle, Notification with purple dot, Avatar with green online dot */}
          <View style={styles.headerRightGroup}>
            <Pressable style={styles.themeToggleBtn} onPress={toggleTheme}>
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={20}
                color={colors.textSecondary}
              />
            </Pressable>

            <Pressable
              style={styles.notifBtn}
              onPress={() => Alert.alert('Notifications', 'No new notifications right now.')}
            >
              <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
              <View style={styles.purpleDot} />
            </Pressable>

            <Pressable
              style={styles.avatarWrapper}
              onPress={() => router.push('/(tabs)/profile' as any)}
            >
              <Image
                source={{
                  uri: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
                }}
                style={styles.avatarImage}
              />
              <View style={styles.onlineGreenDot} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 95 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* ── 1. SMART PLANNER AI HERO CARD ──────────────────────────────────── */}
          <View
            style={[
              styles.aiHeroCard,
              {
                backgroundColor: colors.aiBg,
                borderColor: colors.aiBorder,
              },
            ]}
          >
            {/* Decorative dashed arc and airplane in the background */}
            <View style={styles.aiDecorativeWrapper} pointerEvents="none">
              <View style={styles.dashedArcLine} />
              <View style={styles.dashedArcLine2} />
              <Ionicons
                name="airplane"
                size={16}
                color={isDark ? 'rgba(147, 197, 253, 0.4)' : '#93C5FD'}
                style={styles.decorativePlane}
              />
              <View style={[styles.destinationRing, { borderColor: isDark ? 'rgba(147, 197, 253, 0.5)' : '#93C5FD' }]}>
                <View style={[styles.destinationInnerDot, { backgroundColor: isDark ? '#93C5FD' : '#60A5FA' }]} />
              </View>
            </View>

            {/* Smart Planner AI Pill Badge */}
            <View style={[styles.aiBadgePill, { backgroundColor: colors.aiBadgeBg }]}>
              <View style={styles.aiBadgeDot} />
              <Text style={[styles.aiBadgeText, { color: colors.aiBadgeText }]}>
                SMART PLANNER AI
              </Text>
            </View>

            {/* Title & Description */}
            <Text style={[styles.aiHeroTitle, { color: colors.textPrimary }]}>
              Create an Itinerary
            </Text>
            <Text style={[styles.aiHeroSubtitle, { color: colors.textSecondary }]}>
              Build a personalized, branded trip for your clients in minutes.
            </Text>

            {/* Bottom Actions */}
            <View style={styles.aiActionsRow}>
              <Pressable
                style={[styles.createItineraryBtn, { backgroundColor: colors.primaryBlue }]}
                onPress={handleOpenPlanner}
              >
                <Ionicons name="add" size={17} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.createItineraryBtnText}>Create Itinerary</Text>
              </Pressable>

              <Pressable style={styles.templatesLinkRow} onPress={handleOpenPlanner}>
                <Text style={[styles.templatesLinkText, { color: colors.linkBlue }]}>
                  Templates
                </Text>
                <Ionicons name="arrow-forward" size={14} color={colors.linkBlue} style={{ marginLeft: 4 }} />
              </Pressable>
            </View>
          </View>

          {/* ── 2. ACTIVE TRIPS / YOUR NEXT TRIP ── */}
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleWithBadge}>
              <Text style={[styles.sectionTitleText, { color: colors.textPrimary }]}>
                {activeTrips.length > 0 ? 'ACTIVE TRIPS' : fallbackTripInfo ? 'YOUR NEXT TRIP' : 'ACTIVE TRIPS'}
              </Text>
              <View
                style={[
                  styles.liveBadge,
                  {
                    backgroundColor:
                      activeTrips.length > 0
                        ? colors.ongoingBg
                        : fallbackTripInfo
                        ? isDark
                          ? 'rgba(56, 189, 248, 0.15)'
                          : '#E0F2FE'
                        : isDark
                        ? 'rgba(255, 255, 255, 0.06)'
                        : '#F1F5F9',
                  },
                ]}
              >
                <View
                  style={[
                    styles.ongoingDot,
                    {
                      backgroundColor:
                        activeTrips.length > 0
                          ? colors.ongoingText
                          : fallbackTripInfo
                          ? isDark
                            ? '#38BDF8'
                            : '#0284C7'
                          : colors.textMuted,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.liveBadgeText,
                    {
                      color:
                        activeTrips.length > 0
                          ? colors.ongoingText
                          : fallbackTripInfo
                          ? isDark
                            ? '#38BDF8'
                            : '#0284C7'
                          : colors.textMuted,
                    },
                  ]}
                >
                  {activeTrips.length > 0
                    ? `${activeTrips.length} ONGOING`
                    : fallbackTripInfo
                    ? fallbackTripInfo.type === 'upcoming'
                      ? 'UPCOMING'
                      : 'PUBLISHED'
                    : '0 ONGOING'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                if (activeTrips.length > 0 && activeTrips[0]) {
                  handleOpenTrip(activeTrips[0]);
                } else if (fallbackTripInfo) {
                  const targetDay = calculateCurrentTripDay(fallbackTripInfo.trip.startDate, fallbackTripInfo.trip.endDate, fallbackTripInfo.trip.totalDays);
                  router.push(`/manage-trip?id=${fallbackTripInfo.trip.id}&selectedDay=${targetDay}` as any);
                } else {
                  Alert.alert(
                    'No Active Trips',
                    'There are no active or published trips yet. Create or publish a trip to manage it here.'
                  );
                }
              }}
              style={styles.viewAllRow}
            >
              <Text style={[styles.viewAllLinkText, { color: colors.linkBlue }]}>
                {activeTrips.length > 0 ? 'Live Tracker' : fallbackTripInfo ? 'Manage Package' : 'Live Tracker'}
              </Text>
              <Ionicons name="chevron-forward" size={13} color={colors.linkBlue} style={{ marginLeft: 2 }} />
            </Pressable>
          </View>

          {/* Active Trips Carousel, Smart Fallback Card, or Empty State */}
          {activeTrips.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={activeCardWidth + 14}
              decelerationRate="fast"
              contentContainerStyle={styles.activeTripsScrollList}
            >
              {activeTrips.map((trip) => {
                const progress = calculateTripProgress(trip.startDate, trip.endDate, trip.totalDays);
                const coverImage = getDestinationCoverImage(trip.destination, trip.image);

                return (
                  <View
                    key={trip.id}
                    style={[
                      styles.activeProminentCard,
                      {
                        width: activeCardWidth,
                        backgroundColor: colors.card,
                        borderColor: colors.cardBorder,
                      },
                    ]}
                  >
                    {/* Upper Image Banner */}
                    <View style={styles.activeCardBanner}>
                      <Image source={{ uri: coverImage }} style={styles.activeCardCoverImg} resizeMode="cover" />
                      <LinearGradient
                        colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0.85)']}
                        style={StyleSheet.absoluteFill}
                      />

                      {/* Top Badges over image */}
                      <View style={styles.activeBannerTopRow}>
                        <View style={styles.activeCategoryPill}>
                          <Text style={styles.activeCategoryPillText}>{trip.category}</Text>
                        </View>

                        <View style={[styles.activeStatusPill, { backgroundColor: 'rgba(0,0,0,0.65)' }]}>
                          <View style={[styles.activeDot, { backgroundColor: '#10B981' }]} />
                          <Text style={styles.activeStatusPillText}>{progress.dayProgress}</Text>
                        </View>
                      </View>

                      {/* Bottom title & duration over image */}
                      <View style={styles.activeBannerBottomRow}>
                        <Text style={styles.activeBannerTitle} numberOfLines={1}>
                          {trip.title}
                        </Text>
                        <View style={styles.activeDurationBadge}>
                          <Text style={styles.activeDurationBadgeText}>{trip.duration}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Lower Details Content */}
                    <View style={styles.activeCardBody}>
                      {/* Group & Dates */}
                      <View style={styles.activeMetaRow}>
                        <View style={styles.activeMetaItem}>
                          <Ionicons name="people-outline" size={12} color={colors.textSecondary} />
                          <Text style={[styles.activeMetaText, { color: colors.textSecondary }]} numberOfLines={1}>
                            {trip.group}
                          </Text>
                        </View>
                        <View style={styles.activeMetaItem}>
                          <Ionicons name="calendar-outline" size={12} color={colors.textSecondary} />
                          <Text style={[styles.activeMetaText, { color: colors.textSecondary }]}>
                            {trip.dates}
                          </Text>
                        </View>
                      </View>

                      {/* Journey Progress Bar */}
                      <View style={styles.journeyProgressWrap}>
                        <View style={[styles.progressBarTrack, { backgroundColor: colors.trackBg }]}>
                          <View
                            style={[
                              styles.progressBarFill,
                              {
                                width: `${Math.round(progress.progressPercent * 100)}%`,
                                backgroundColor: colors.trackFill,
                              },
                            ]}
                          />
                        </View>
                        <View style={styles.progressTextRow}>
                          <Text style={[styles.progressInfoText, { color: colors.trackFill }]}>
                            ● {progress.dayProgress}
                          </Text>
                          <Text style={[styles.progressDaysLeft, { color: colors.textSecondary }]}>
                            {progress.daysLeft}
                          </Text>
                        </View>
                      </View>

                      {/* Bottom Action & Price Row */}
                      <View style={styles.activeBottomBar}>
                        <View style={styles.activePriceBox}>
                          <Text style={[styles.activePriceLabel, { color: colors.textSecondary }]}>
                            TOTAL
                          </Text>
                          <Text style={[styles.activePriceValue, { color: colors.textPrimary }]}>
                            {trip.price}
                          </Text>
                        </View>

                        <View style={styles.activeButtonCluster}>
                          <Pressable
                            style={[
                              styles.activeShareBtn,
                              {
                                backgroundColor: isDark ? 'rgba(29, 76, 125, 0.2)' : '#EFF6FF',
                                borderColor: isDark ? 'rgba(29, 76, 125, 0.4)' : '#DBEAFE',
                              },
                            ]}
                            onPress={() => handleShareTrip(trip.title)}
                          >
                            <Ionicons name="share-outline" size={13} color={colors.linkBlue} />
                          </Pressable>

                          <Pressable
                            style={[styles.activeManageBtn, { backgroundColor: colors.primaryBlue }]}
                            onPress={() => {
                              const targetDay = calculateCurrentTripDay(trip.startDate, trip.endDate, trip.totalDays);
                              router.push(`/manage-trip?id=${trip.id}&selectedDay=${targetDay}` as any);
                            }}
                          >
                            <Text style={styles.activeManageBtnText}>Manage</Text>
                            <Ionicons name="arrow-forward" size={12} color="#FFFFFF" style={{ marginLeft: 3 }} />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          ) : fallbackTripInfo ? (
            <View
              style={[
                styles.activeProminentCard,
                {
                  width: activeCardWidth,
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorder,
                  marginBottom: 16,
                },
              ]}
            >
              {/* Upper Image Banner */}
              <View style={styles.activeCardBanner}>
                <Image
                  source={{
                    uri: getDestinationCoverImage(
                      fallbackTripInfo.trip.destination,
                      fallbackTripInfo.trip.image
                    ),
                  }}
                  style={styles.activeCardCoverImg}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0.85)']}
                  style={StyleSheet.absoluteFill}
                />

                {/* Top Badges over image */}
                <View style={styles.activeBannerTopRow}>
                  <View style={styles.activeCategoryPill}>
                    <Text style={styles.activeCategoryPillText}>{fallbackTripInfo.trip.category}</Text>
                  </View>

                  <View style={[styles.activeStatusPill, { backgroundColor: 'rgba(0,0,0,0.72)' }]}>
                    <Ionicons
                      name={fallbackTripInfo.type === 'upcoming' ? 'calendar' : 'bookmark'}
                      size={10}
                      color={fallbackTripInfo.type === 'upcoming' ? '#38BDF8' : '#FBBF24'}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[
                        styles.activeStatusPillText,
                        { color: fallbackTripInfo.type === 'upcoming' ? '#38BDF8' : '#FBBF24' },
                      ]}
                    >
                      {fallbackTripInfo.badgeText}
                    </Text>
                  </View>
                </View>

                {/* Bottom title & duration over image */}
                <View style={styles.activeBannerBottomRow}>
                  <Text style={styles.activeBannerTitle} numberOfLines={1}>
                    {fallbackTripInfo.trip.title}
                  </Text>
                  <View style={styles.activeDurationBadge}>
                    <Text style={styles.activeDurationBadgeText}>{fallbackTripInfo.trip.duration}</Text>
                  </View>
                </View>
              </View>

              {/* Lower Details Content */}
              <View style={styles.activeCardBody}>
                {/* Group & Dates */}
                <View style={styles.activeMetaRow}>
                  <View style={styles.activeMetaItem}>
                    <Ionicons name="people-outline" size={12} color={colors.textSecondary} />
                    <Text style={[styles.activeMetaText, { color: colors.textSecondary }]} numberOfLines={1}>
                      {fallbackTripInfo.trip.group}
                    </Text>
                  </View>
                  <View style={styles.activeMetaItem}>
                    <Ionicons name="calendar-outline" size={12} color={colors.textSecondary} />
                    <Text style={[styles.activeMetaText, { color: colors.textSecondary }]}>
                      {fallbackTripInfo.trip.dates}
                    </Text>
                  </View>
                </View>

                {/* Schedule & JoinCode Highlight */}
                <View
                  style={[
                    styles.fallbackScheduleWrap,
                    {
                      backgroundColor: isDark ? 'rgba(56, 189, 248, 0.08)' : '#F0F9FF',
                      borderColor: isDark ? 'rgba(56, 189, 248, 0.22)' : '#BAE6FD',
                    },
                  ]}
                >
                  <View style={styles.fallbackScheduleLeft}>
                    <Ionicons
                      name={fallbackTripInfo.type === 'upcoming' ? 'time-outline' : 'checkmark-circle-outline'}
                      size={14}
                      color={fallbackTripInfo.type === 'upcoming' ? colors.linkBlue : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.fallbackScheduleText,
                        { color: fallbackTripInfo.type === 'upcoming' ? colors.linkBlue : colors.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {fallbackTripInfo.scheduleText}
                    </Text>
                  </View>

                  {fallbackTripInfo.trip.joinCode ? (
                    <View style={styles.fallbackCodePill}>
                      <Text style={styles.fallbackCodeLabel}>JOIN CODE: </Text>
                      <Text style={styles.fallbackCodeValue}>{fallbackTripInfo.trip.joinCode}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Bottom Action & Price Row */}
                <View style={styles.activeBottomBar}>
                  <View style={styles.activePriceBox}>
                    <Text style={[styles.activePriceLabel, { color: colors.textSecondary }]}>
                      TOTAL
                    </Text>
                    <Text style={[styles.activePriceValue, { color: colors.textPrimary }]}>
                      {fallbackTripInfo.trip.price}
                    </Text>
                  </View>

                  <View style={styles.activeButtonCluster}>
                    <Pressable
                      style={[
                        styles.activeShareBtn,
                        {
                          backgroundColor: isDark ? 'rgba(29, 76, 125, 0.2)' : '#EFF6FF',
                          borderColor: isDark ? 'rgba(29, 76, 125, 0.4)' : '#DBEAFE',
                        },
                      ]}
                      onPress={() => handleShareTrip(fallbackTripInfo.trip.title)}
                    >
                      <Ionicons name="share-outline" size={13} color={colors.linkBlue} />
                    </Pressable>

                    <Pressable
                      style={[styles.activeManageBtn, { backgroundColor: colors.primaryBlue }]}
                      onPress={() => {
                        const targetDay = calculateCurrentTripDay(fallbackTripInfo.trip.startDate, fallbackTripInfo.trip.endDate, fallbackTripInfo.trip.totalDays);
                        router.push(`/manage-trip?id=${fallbackTripInfo.trip.id}&selectedDay=${targetDay}` as any);
                      }}
                    >
                      <Text style={styles.activeManageBtnText}>Manage</Text>
                      <Ionicons name="arrow-forward" size={12} color="#FFFFFF" style={{ marginLeft: 3 }} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.noActiveCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorder,
                },
              ]}
            >
              <View style={[styles.noActiveIconCircle, { backgroundColor: colors.actionBg }]}>
                <Ionicons name="airplane-outline" size={24} color={colors.actionIcon} />
              </View>
              <Text style={[styles.noActiveTitle, { color: colors.textPrimary }]}>
                No Trips Yet
              </Text>
              <Text style={[styles.noActiveSubtitle, { color: colors.textSecondary }]}>
                Create and publish package trips to manage itineraries, view group members, and coordinate live travel.
              </Text>
              <Pressable
                style={[styles.noActiveActionBtn, { backgroundColor: colors.primaryBlue }]}
                onPress={handleOpenPlanner}
              >
                <Ionicons name="add" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.noActiveActionBtnText}>Plan New Trip</Text>
              </Pressable>
            </View>
          )}

          {/* ── 3. DRAFTS & PUBLISHED STATS (BROUGHT DOWN & MADE COMPACT / SLIM) ── */}
          <View style={styles.compactStatsRow}>
            {/* Left: Drafts */}
            <Pressable
              style={[
                styles.compactStatCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorder,
                },
              ]}
              onPress={() => setDraftsModalVisible(true)}
            >
              <View style={[styles.compactStatIcon, { backgroundColor: colors.draftIconBg }]}>
                <Ionicons name="create-outline" size={16} color={colors.draftIcon} />
              </View>
              <View style={styles.compactStatContent}>
                <View style={styles.compactStatNumberRow}>
                  <Text style={[styles.compactStatNumber, { color: colors.textPrimary }]}>
                    {draftTrips.length}
                  </Text>
                  <Text style={[styles.compactStatTitle, { color: colors.textPrimary }]}>Drafts</Text>
                </View>
                <Text style={[styles.compactStatSubtitle, { color: colors.textSecondary }]}>In progress</Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
            </Pressable>

            {/* Right: Published */}
            <Pressable
              style={[
                styles.compactStatCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorder,
                },
              ]}
              onPress={() => setPublishedModalVisible(true)}
            >
              <View style={[styles.compactStatIcon, { backgroundColor: colors.pubIconBg }]}>
                <Ionicons name="paper-plane-outline" size={15} color={colors.pubIcon} />
              </View>
              <View style={styles.compactStatContent}>
                <View style={styles.compactStatNumberRow}>
                  <Text style={[styles.compactStatNumber, { color: colors.textPrimary }]}>
                    {publishedTrips.length}
                  </Text>
                  <Text style={[styles.compactStatTitle, { color: colors.textPrimary }]}>Published</Text>
                </View>
                <Text style={[styles.compactStatSubtitle, { color: colors.textSecondary }]}>Client-ready</Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
            </Pressable>
          </View>

          {/* ── 4. QUICK ACTIONS SECTION ───────────────────────────────────────── */}
          <View
            style={[
              styles.quickActionsCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <Text style={[styles.quickActionsHeader, { color: colors.textSecondary }]}>
              QUICK ACTIONS
            </Text>

            <View style={styles.quickActionsRow}>
              {/* Action 1: New Trip */}
              <Pressable style={styles.actionItem} onPress={handleOpenPlanner}>
                <View style={[styles.actionIconCircle, { backgroundColor: colors.actionBg }]}>
                  <Ionicons name="location-outline" size={20} color={colors.actionIcon} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>New Trip</Text>
              </Pressable>

              {/* Action 2: Publish */}
              <Pressable
                style={styles.actionItem}
                onPress={() => Alert.alert('Publish', 'Select an itinerary draft to publish for your clients.')}
              >
                <View style={[styles.actionIconCircle, { backgroundColor: colors.actionBg }]}>
                  <Ionicons name="share-social-outline" size={19} color={colors.actionIcon} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>Publish</Text>
              </Pressable>

              {/* Action 3: My Trips */}
              <Pressable
                style={styles.actionItem}
                onPress={() => {
                  const target = activeTrips[0] || upcomingTrips[0];
                  if (target) handleOpenTrip(target);
                  else Alert.alert('My Trips', 'No trips available yet.');
                }}
              >
                <View style={[styles.actionIconCircle, { backgroundColor: colors.actionBg }]}>
                  <Ionicons name="folder-outline" size={19} color={colors.actionIcon} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>My Trips</Text>
              </Pressable>

              {/* Action 4: Clients */}
              <Pressable
                style={styles.actionItem}
                onPress={() => Alert.alert('Clients Directory', 'Active groups: The Sharma Family (6 Pax), Mehta Reunion (8 Pax).')}
              >
                <View style={[styles.actionIconCircle, { backgroundColor: colors.actionBg }]}>
                  <Ionicons name="people-outline" size={20} color={colors.actionIcon} />
                </View>
                <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>Clients</Text>
              </Pressable>
            </View>
          </View>

          {/* ── 5. RECENT ITINERARIES SECTION ─────────────────────────────────── */}
          <View style={styles.recentHeaderRow}>
            <Text style={[styles.recentHeaderText, { color: colors.textPrimary }]}>
              Recent Itineraries
            </Text>
            <Pressable onPress={handleOpenPlanner} style={styles.viewAllRow}>
              <Text style={[styles.viewAllLinkText, { color: colors.linkBlue }]}>View All</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.linkBlue} style={{ marginLeft: 3 }} />
            </Pressable>
          </View>

          {/* Segmented Filter Pills */}
          <View style={styles.filterPillsRow}>
            {(['All', 'Drafts', 'Published'] as const).map((filter) => {
              const isSel = recentFilter === filter;
              const count =
                filter === 'All'
                  ? upcomingTrips.length
                  : filter === 'Drafts'
                  ? draftTrips.length
                  : publishedTrips.length;
              return (
                <Pressable
                  key={filter}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: isSel
                        ? isDark
                          ? 'rgba(29, 76, 125, 0.45)'
                          : '#E0F2FE'
                        : isDark
                        ? 'rgba(255, 255, 255, 0.05)'
                        : '#F1F5F9',
                      borderColor: isSel
                        ? isDark
                          ? '#60A5FA'
                          : '#0284C7'
                        : colors.cardBorder,
                    },
                  ]}
                  onPress={() => setRecentFilter(filter)}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      {
                        color: isSel
                          ? isDark
                            ? '#93C5FD'
                            : '#0284C7'
                          : colors.textSecondary,
                        fontWeight: isSel ? '700' : '500',
                      },
                    ]}
                  >
                    {filter} ({count})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Dynamic Itinerary Items */}
          {filteredTrips.length === 0 ? (
            <View
              style={[
                styles.emptyRecentBox,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <Ionicons name="calendar-outline" size={28} color={colors.textMuted} />
              <Text style={[styles.emptyRecentTitle, { color: colors.textPrimary }]}>
                No {recentFilter !== 'All' ? recentFilter : 'itineraries'} found
              </Text>
              <Text style={[styles.emptyRecentSubtitle, { color: colors.textSecondary }]}>
                {recentFilter === 'Drafts'
                  ? 'Save your progress in Draft Preview to see drafts here.'
                  : recentFilter === 'Published'
                  ? 'Accept & publish an itinerary to make it client-ready.'
                  : 'Start planning a new trip with Smart Planner AI.'}
              </Text>
            </View>
          ) : (
            filteredTrips.map((trip) => {
              const isDraft = trip.status === 'Draft';
              const isPublished = trip.status === 'Published';

              return (
                <Pressable
                  key={trip.id}
                  style={[
                    styles.recentItemCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.cardBorder,
                    },
                  ]}
                  onPress={() => handleOpenTrip(trip)}
                >
                  <Image
                    source={{
                      uri: getDestinationCoverImage(trip.destination, trip.image),
                    }}
                    style={styles.recentItemThumb}
                  />
                  <View style={styles.recentItemInfo}>
                    <Text style={[styles.recentItemTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                      {trip.title}
                    </Text>
                    <Text style={[styles.recentItemSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                      {trip.duration} • {trip.destination} • {trip.group || 'Custom Group'}
                    </Text>
                    <View style={styles.recentItemTagRow}>
                      <View
                        style={[
                          styles.tagPill,
                          {
                            backgroundColor: isDraft
                              ? isDark
                                ? 'rgba(147, 51, 234, 0.18)'
                                : '#F3E8FF'
                              : isPublished
                              ? isDark
                                ? 'rgba(2, 132, 199, 0.18)'
                                : '#E0F2FE'
                              : isDark
                              ? 'rgba(16, 185, 129, 0.18)'
                              : '#D1FAE5',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tagPillText,
                            {
                              color: isDraft
                                ? isDark
                                  ? '#C084FC'
                                  : '#9333EA'
                                : isPublished
                                ? isDark
                                  ? '#38BDF8'
                                  : '#0284C7'
                                : isDark
                                ? '#34D399'
                                : '#059669',
                            },
                          ]}
                        >
                          {trip.status}
                        </Text>
                      </View>
                      <Text style={[styles.recentPriceText, { color: colors.textPrimary }]}>
                        {trip.price}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </Pressable>
              );
            })
          )}
        </ScrollView>

        {/* ── DRAFTS LIST MODAL ────────────────────────────────────────────── */}
        <Modal
          visible={draftsModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setDraftsModalVisible(false)}
        >
          <View style={styles.sheetModalOverlay}>
            <View
              style={[
                styles.sheetModalContent,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <View style={styles.sheetHeaderRow}>
                <View style={styles.sheetHeaderLeft}>
                  <View style={[styles.sheetHeaderIcon, { backgroundColor: colors.draftIconBg }]}>
                    <Ionicons name="create-outline" size={18} color={colors.draftIcon} />
                  </View>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                    Draft Itineraries ({draftTrips.length})
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.sheetCloseBtn, { backgroundColor: colors.actionBg }]}
                  onPress={() => setDraftsModalVisible(false)}
                >
                  <Ionicons name="close" size={18} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.sheetSubtitle, { color: colors.textSecondary }]}>
                Work-in-progress itineraries. Pick one to resume day schedule planning.
              </Text>

              <ScrollView style={styles.sheetScrollView} showsVerticalScrollIndicator={false}>
                {draftTrips.length === 0 ? (
                  <View style={styles.sheetEmptyBox}>
                    <Ionicons name="folder-open-outline" size={36} color={colors.textMuted} />
                    <Text style={[styles.sheetEmptyText, { color: colors.textSecondary }]}>
                      No draft itineraries saved yet.
                    </Text>
                    <TouchableOpacity
                      style={[styles.sheetCreateBtn, { backgroundColor: colors.primaryBlue }]}
                      onPress={() => {
                        setDraftsModalVisible(false);
                        handleOpenPlanner();
                      }}
                    >
                      <Text style={styles.sheetCreateBtnText}>Create New Itinerary</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  draftTrips.map((draft) => (
                    <View
                      key={draft.id}
                      style={[
                        styles.sheetTripCard,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                          borderColor: colors.cardBorder,
                        },
                      ]}
                    >
                      <View style={styles.sheetTripCardTop}>
                        <Image
                          source={{
                            uri: getDestinationCoverImage(draft.destination, draft.image),
                          }}
                          style={styles.sheetTripThumb}
                        />
                        <View style={styles.sheetTripInfo}>
                          <Text style={[styles.sheetTripTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                            {draft.title}
                          </Text>
                          <Text style={[styles.sheetTripMeta, { color: colors.textSecondary }]}>
                            {draft.duration} • {draft.dates}
                          </Text>
                          <Text style={[styles.sheetTripPrice, { color: colors.textPrimary }]}>
                            {draft.price}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.sheetTripActionsRow, { borderTopColor: colors.cardBorder }]}>
                        <TouchableOpacity
                          style={[styles.sheetActionPrimaryBtn, { backgroundColor: colors.primaryBlue }]}
                          onPress={() => {
                            setDraftsModalVisible(false);
                            handleOpenDraftPreview(draft);
                          }}
                        >
                          <Ionicons name="document-text-outline" size={14} color="#FFFFFF" />
                          <Text style={styles.sheetActionPrimaryBtnText}>Draft Preview</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.sheetActionDeleteBtn, { borderColor: colors.cardBorder }]}
                          onPress={() => handleDeleteTrip(draft.id, draft.title)}
                        >
                          <Ionicons name="trash-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* ── PUBLISHED LIST MODAL ─────────────────────────────────────────── */}
        <Modal
          visible={publishedModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setPublishedModalVisible(false)}
        >
          <View style={styles.sheetModalOverlay}>
            <View
              style={[
                styles.sheetModalContent,
                { backgroundColor: colors.card, borderColor: colors.cardBorder },
              ]}
            >
              <View style={styles.sheetHeaderRow}>
                <View style={styles.sheetHeaderLeft}>
                  <View style={[styles.sheetHeaderIcon, { backgroundColor: colors.pubIconBg }]}>
                    <Ionicons name="paper-plane-outline" size={18} color={colors.pubIcon} />
                  </View>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                    Published Packages ({publishedTrips.length})
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.sheetCloseBtn, { backgroundColor: colors.actionBg }]}
                  onPress={() => setPublishedModalVisible(false)}
                >
                  <Ionicons name="close" size={18} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.sheetSubtitle, { color: colors.textSecondary }]}>
                Verified, client-ready packages ready for presentation and client dispatch.
              </Text>

              <ScrollView style={styles.sheetScrollView} showsVerticalScrollIndicator={false}>
                {publishedTrips.length === 0 ? (
                  <View style={styles.sheetEmptyBox}>
                    <Ionicons name="cloud-upload-outline" size={36} color={colors.textMuted} />
                    <Text style={[styles.sheetEmptyText, { color: colors.textSecondary }]}>
                      No published packages yet.
                    </Text>
                    <TouchableOpacity
                      style={[styles.sheetCreateBtn, { backgroundColor: colors.primaryBlue }]}
                      onPress={() => {
                        setPublishedModalVisible(false);
                        handleOpenPlanner();
                      }}
                    >
                      <Text style={styles.sheetCreateBtnText}>Start New Plan</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  publishedTrips.map((pub) => (
                    <View
                      key={pub.id}
                      style={[
                        styles.sheetTripCard,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                          borderColor: colors.cardBorder,
                        },
                      ]}
                    >
                      <View style={styles.sheetTripCardTop}>
                        <Image
                          source={{
                            uri: getDestinationCoverImage(pub.destination, pub.image),
                          }}
                          style={styles.sheetTripThumb}
                        />
                        <View style={styles.sheetTripInfo}>
                          <Text style={[styles.sheetTripTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                            {pub.title}
                          </Text>
                          <Text style={[styles.sheetTripMeta, { color: colors.textSecondary }]}>
                            {pub.group} • {pub.destination}
                          </Text>
                          <Text style={[styles.sheetTripPrice, { color: colors.textPrimary }]}>
                            {pub.price}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.sheetTripActionsRow, { borderTopColor: colors.cardBorder }]}>
                        <TouchableOpacity
                          style={[styles.sheetActionPrimaryBtn, { backgroundColor: colors.primaryBlue }]}
                          onPress={() => {
                            setPublishedModalVisible(false);
                            router.push(`/manage-trip?id=${pub.id}` as any);
                          }}
                        >
                          <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
                          <Text style={styles.sheetActionPrimaryBtnText}>View Package</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.sheetActionSecondaryBtn,
                            {
                              backgroundColor: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EDF5FD',
                              borderColor: colors.cardBorder,
                            },
                          ]}
                          onPress={() => handleShareTrip(pub.title)}
                        >
                          <Ionicons name="share-social-outline" size={13} color={colors.linkBlue} />
                          <Text style={[styles.sheetActionSecondaryBtnText, { color: colors.linkBlue }]}>
                            Share
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.sheetActionDeleteBtn, { borderColor: colors.cardBorder }]}
                          onPress={() => handleDeleteTrip(pub.id, pub.title)}
                        >
                          <Ionicons name="trash-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

export default function HomeScreen() {
  const activeRole = useAuthStore((s) => s.activeRole);

  if (activeRole === 'user') {
    return <NormalUserHome />;
  }

  return <AgentHomeScreen />;
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  greetingTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  waveEmoji: {
    fontSize: 20,
  },
  greetingSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  themeToggleBtn: {
    padding: 6,
  },
  notifBtn: {
    padding: 6,
    position: 'relative',
  },
  purpleDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#9333EA',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  onlineGreenDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },

  // ── 1. Smart Planner AI Card ───────────────────────────────────────────────
  aiHeroCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 18,
  },
  aiDecorativeWrapper: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 140,
    height: 70,
  },
  dashedArcLine: {
    position: 'absolute',
    top: 24,
    right: 28,
    width: 90,
    height: 45,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 60,
    borderColor: '#93C5FD',
    borderStyle: 'dashed',
    opacity: 0.6,
  },
  dashedArcLine2: {
    position: 'absolute',
    top: 28,
    right: 48,
    width: 60,
    height: 30,
    borderTopWidth: 1.5,
    borderColor: '#BFDBFE',
    borderStyle: 'dashed',
    opacity: 0.5,
  },
  decorativePlane: {
    position: 'absolute',
    top: 14,
    right: 70,
    transform: [{ rotate: '-35deg' }],
  },
  destinationRing: {
    position: 'absolute',
    top: 40,
    right: 10,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinationInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  aiBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    marginBottom: 12,
  },
  aiBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0284C7',
    marginRight: 6,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  aiHeroTitle: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  aiHeroSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '400',
    maxWidth: 240,
    marginBottom: 18,
  },
  aiActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  createItineraryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: '#0C4A6E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  createItineraryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  templatesLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  templatesLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // ── 2. Active Trips (Prominent & Larger) ──────────────────────────────────
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitleText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  liveBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  ongoingDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 4,
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  viewAllLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  activeTripsScrollList: {
    gap: 14,
    paddingRight: 16,
    marginBottom: 16,
  },
  activeProminentCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  activeCardBanner: {
    height: 108,
    position: 'relative',
    justifyContent: 'space-between',
    padding: 10,
  },
  activeCardCoverImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  activeBannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeCategoryPill: {
    backgroundColor: 'rgba(10, 15, 25, 0.7)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  activeCategoryPillText: {
    color: '#FCD34D',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  activeStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 4,
  },
  activeStatusPillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '700',
  },
  activeBannerBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  activeBannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    flex: 1,
    marginRight: 6,
  },
  activeDurationBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  activeDurationBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  activeCardBody: {
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  activeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  activeMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
  },
  activeMetaText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  journeyProgressWrap: {
    marginBottom: 7,
  },
  progressBarTrack: {
    height: 3.5,
    borderRadius: 2,
    width: '100%',
    overflow: 'hidden',
    marginBottom: 3,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressInfoText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  progressDaysLeft: {
    fontSize: 9.5,
    fontWeight: '500',
  },
  activeBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.04)',
    paddingTop: 6,
  },
  activePriceBox: {
    justifyContent: 'center',
  },
  activePriceLabel: {
    fontSize: 7.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  activePriceValue: {
    fontSize: 13.5,
    fontWeight: '900',
    marginTop: 0.5,
  },
  activeButtonCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeShareBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeManageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 7,
    shadowColor: '#0C4A6E',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 2,
  },
  activeManageBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  fallbackScheduleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
    marginBottom: 4,
  },
  fallbackScheduleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  fallbackScheduleText: {
    fontSize: 11,
    fontWeight: '600',
  },
  fallbackCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  fallbackCodeLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  fallbackCodeValue: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0284C7',
    letterSpacing: 1,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },

  // ── 3. Drafts & Published Stats (Compact & Slim Row) ───────────────────────
  compactStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  compactStatCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  compactStatIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  compactStatContent: {
    flex: 1,
  },
  compactStatNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  compactStatNumber: {
    fontSize: 16,
    fontWeight: '800',
  },
  compactStatTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  compactStatSubtitle: {
    fontSize: 9.5,
    fontWeight: '500',
  },

  // ── 4. Quick Actions ──────────────────────────────────────────────────────
  quickActionsCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
    marginBottom: 18,
  },
  quickActionsHeader: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  actionItem: {
    alignItems: 'center',
    width: 68,
  },
  actionIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  actionLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },

  // ── 5. Recent Itineraries ─────────────────────────────────────────────────
  recentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  recentHeaderText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  recentItemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  recentItemThumb: {
    width: 54,
    height: 54,
    borderRadius: 12,
    marginRight: 12,
  },
  recentItemInfo: {
    flex: 1,
  },
  recentItemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  recentItemSubtitle: {
    fontSize: 11,
    fontWeight: '400',
    marginBottom: 5,
  },
  recentItemTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tagPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagPillText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  recentPriceText: {
    fontSize: 12,
    fontWeight: '800',
  },

  // ── Filter Pills & Empty States ───────────────────────────────────────────
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11.5,
  },
  emptyRecentBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyRecentTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 4,
  },
  emptyRecentSubtitle: {
    fontSize: 11.5,
    textAlign: 'center',
    maxWidth: 260,
  },

  // ── Drafts & Published Modal Bottom Sheets ────────────────────────────────
  sheetModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 26, 0.7)',
    justifyContent: 'flex-end',
  },
  sheetModalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '85%',
    paddingBottom: 30,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 6,
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetHeaderIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSubtitle: {
    fontSize: 12,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sheetScrollView: {
    paddingHorizontal: 20,
  },
  sheetTripCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  sheetTripCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sheetTripThumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
    marginRight: 12,
  },
  sheetTripInfo: {
    flex: 1,
  },
  sheetTripTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  sheetTripMeta: {
    fontSize: 11.5,
    marginBottom: 2,
  },
  sheetTripPrice: {
    fontSize: 12,
    fontWeight: '800',
  },
  sheetTripActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  sheetActionPrimaryBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sheetActionPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sheetActionSecondaryBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  sheetActionSecondaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sheetActionDeleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEmptyBox: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEmptyText: {
    fontSize: 13,
    marginTop: 10,
    marginBottom: 16,
    textAlign: 'center',
  },
  sheetCreateBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  sheetCreateBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  // ── Empty State: No Active Trips ──────────────────────────────────────────
  noActiveCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  noActiveIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  noActiveTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  noActiveSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: 14,
  },
  noActiveActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  noActiveActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
