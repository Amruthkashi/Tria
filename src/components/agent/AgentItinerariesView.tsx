// src/components/agent/AgentItinerariesView.tsx
// Travel Agent Dedicated Itineraries Screen — Role-Specific Navigation

import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore, SavedTrip } from '@/stores/tripStore';
import { useItineraryStore } from '@/stores/itineraryStore';
import {
  categorizeAndSortTrips,
  calculateCurrentTripDay,
  getTripDisplayStatus,
  TripDisplayStatus,
} from '@/services/dateUtils';
import { getDestinationCoverImage } from '@/services/presetPlaces';
import { restoreItineraryFromData } from '@/services/tripApi';

type AgentTabCategory = 'Ongoing' | 'Upcoming' | 'Completed' | 'Drafts';

export function AgentItinerariesView() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();

  const user = useAuthStore((s) => s.user);
  const upcomingTrips = useTripStore((s) => s.upcomingTrips);
  const isStoreLoading = useTripStore((s) => s.isLoading);
  const loadTrips = useTripStore((s) => s.loadTrips);
  const removeTrip = useTripStore((s) => s.removeTrip);

  const [selectedTab, setSelectedTab] = useState<AgentTabCategory>('Ongoing');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Reload trips on mount or when returning to screen
  useFocusEffect(
    useCallback(() => {
      if (user?.id) {
        loadTrips(user.id);
      }
    }, [user?.id, loadTrips])
  );

  const onRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (user?.id) {
        await loadTrips(user.id);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  // 1. STRICT AGENT OWNERSHIP FILTERING
  // Travel Agent Itineraries must contain ONLY trips belonging to the currently authenticated Travel Agent.
  // Never include unowned trips, customer discovery packages, or other agents' packages.
  const agentTrips = useMemo(() => {
    if (!user?.id) return [];
    return upcomingTrips.filter((t) => t.ownerId === user.id);
  }, [upcomingTrips, user?.id]);

  // 2. STATUS SEGMENTATION
  // Drafts must always go into Drafts regardless of dates.
  // Non-Draft trips are sorted into Ongoing, Upcoming, Completed driven by calendar dates.
  const { ongoing, upcoming, completed, drafts } = useMemo(
    () => categorizeAndSortTrips(agentTrips),
    [agentTrips]
  );

  // Active section list based on selected segment tab
  const currentSectionTrips = useMemo(() => {
    let list: SavedTrip[];
    if (selectedTab === 'Ongoing') list = ongoing;
    else if (selectedTab === 'Upcoming') list = upcoming;
    else if (selectedTab === 'Completed') list = completed;
    else list = drafts;

    if (!searchQuery.trim()) return list;

    const q = searchQuery.trim().toLowerCase();
    return list.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.destination?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
    );
  }, [selectedTab, ongoing, upcoming, completed, drafts, searchQuery]);

  // Dynamic Theme Colors
  const colors = useMemo(
    () => ({
      bg: isDark ? '#080D1A' : '#F8FAFC',
      cardBg: isDark ? '#131A2D' : '#FFFFFF',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#64748B',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      accent: '#0284C7',
      accentLight: isDark ? 'rgba(2, 132, 199, 0.15)' : '#E0F2FE',
      // Status badges
      ongoingBg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
      ongoingText: isDark ? '#34D399' : '#059669',
      upcomingBg: isDark ? 'rgba(2, 132, 199, 0.15)' : '#EFF6FF',
      upcomingText: isDark ? '#38BDF8' : '#0284C7',
      completedBg: isDark ? 'rgba(100, 116, 139, 0.18)' : '#F1F5F9',
      completedText: isDark ? '#94A3B8' : '#64748B',
      draftBg: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
      draftText: isDark ? '#FBBF24' : '#D97706',
      publishedBg: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
      publishedText: isDark ? '#818CF8' : '#4F46E5',
    }),
    [isDark]
  );

  // Navigate to existing agent group management flow or draft editor
  const handleTripPress = (item: SavedTrip) => {
    if (item.status === 'Draft') {
      if (item.itineraryData) {
        const restored = restoreItineraryFromData(item.itineraryData);
        useItineraryStore.getState().loadSavedItinerary(
          item.destination,
          item.totalDays || 1,
          restored,
          {},
          item.id
        );
      }
      const savedBookings = item.itineraryData?.bookings;
      const bookingDetails = savedBookings ? JSON.stringify(savedBookings) : '';

      router.push({
        pathname: '/draft-preview',
        params: {
          tripId: item.id,
          tripName: item.title,
          destination: item.destination,
          startDate: item.startDate,
          endDate: item.endDate,
          numberOfDays: String(item.totalDays || 1),
          budget: item.price ? item.price.replace(/[^\d,]/g, '') : '50,000',
          bookingDetails,
          mode: item.category?.toLowerCase().includes('manual') ? 'manual' : 'ai',
        },
      } as any);
      return;
    }

    // Non-draft trips: Open group management flow (/manage-trip)
    const targetDay = calculateCurrentTripDay(item.startDate, item.endDate, item.totalDays);
    router.push({
      pathname: '/manage-trip' as any,
      params: { id: item.id, selectedDay: String(targetDay) },
    });
  };

  const handleDeleteDraft = (draftId: string, title: string) => {
    Alert.alert(
      'Delete Draft',
      `Are you sure you want to delete "${title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeTrip(draftId);
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Could not delete draft.');
            }
          },
        },
      ]
    );
  };

  // Render individual trip card
  const renderTripCard = ({ item }: { item: SavedTrip }) => {
    const coverUri = getDestinationCoverImage(item.destination, item.image);

    // Derive display status
    const displayStatus: TripDisplayStatus = getTripDisplayStatus(
      item.startDate,
      item.endDate,
      item.status,
      item.totalDays
    );

    let badgeBg = colors.upcomingBg;
    let badgeText = colors.upcomingText;

    if (item.status === 'Draft') {
      badgeBg = colors.draftBg;
      badgeText = colors.draftText;
    } else if (displayStatus === 'Ongoing') {
      badgeBg = colors.ongoingBg;
      badgeText = colors.ongoingText;
    } else if (displayStatus === 'Completed') {
      badgeBg = colors.completedBg;
      badgeText = colors.completedText;
    } else if (item.status === 'Published') {
      badgeBg = colors.publishedBg;
      badgeText = colors.publishedText;
    }

    // Traveler Count strictly means joined members (excluding owner)
    const travelerCount = typeof item.memberCount === 'number' ? item.memberCount : 0;
    const travelerLabel = travelerCount === 1 ? '1 Traveler' : `${travelerCount} Travelers`;

    return (
      <TouchableOpacity
        style={[
          styles.tripCard,
          { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
        ]}
        onPress={() => handleTripPress(item)}
        activeOpacity={0.85}
      >
        <Image source={{ uri: coverUri }} style={styles.tripCardImage} resizeMode="cover" />

        <View style={styles.tripCardContent}>
          {/* Top Row: Destination + Status Badge */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.destinationRow}>
              <Ionicons name="location" size={13} color={colors.accent} style={{ marginRight: 3 }} />
              <Text style={[styles.cardDestinationText, { color: colors.accent }]} numberOfLines={1}>
                {item.destination}
              </Text>
            </View>

            <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.statusBadgeText, { color: badgeText }]}>
                {item.status === 'Draft' ? 'Draft' : displayStatus}
              </Text>
            </View>
          </View>

          {/* Title */}
          <Text style={[styles.cardTitleText, { color: colors.textPrimary }]} numberOfLines={2}>
            {item.title}
          </Text>

          {/* Dates & Duration */}
          <View style={styles.metaRow}>
            <View style={styles.dateMetaWrap}>
              <Ionicons name="calendar-outline" size={12} color={colors.textMuted} style={{ marginRight: 4 }} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.dates || `${item.totalDays || 1} Days`}
              </Text>
            </View>

            <Text style={[styles.metaDot, { color: colors.textMuted }]}>•</Text>

            <Text style={[styles.durationBadgeText, { color: colors.textSecondary }]}>
              {item.totalDays || 1} {item.totalDays === 1 ? 'Day' : 'Days'}
            </Text>
          </View>

          {/* Bottom Row: Traveler Count & Actions */}
          <View style={styles.cardFooterRow}>
            <View style={styles.travelerWrap}>
              <Ionicons name="people-outline" size={13} color={colors.accent} style={{ marginRight: 4 }} />
              <Text style={[styles.travelerCountText, { color: colors.textPrimary }]}>
                {travelerLabel}
              </Text>
            </View>

            {item.status === 'Draft' ? (
              <TouchableOpacity
                style={styles.deleteDraftBtn}
                onPress={() => handleDeleteDraft(item.id, item.title)}
                hitSlop={8}
                accessibilityLabel="Delete Draft"
              >
                <Ionicons name="trash-outline" size={16} color="#EF4444" />
              </TouchableOpacity>
            ) : item.price ? (
              <Text style={[styles.cardPriceText, { color: colors.textPrimary }]}>
                {item.price}
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // Render context-specific empty states
  const renderEmptyState = () => {
    if (isStoreLoading && !isRefreshing) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary, marginTop: 12 }]}>
            Loading your itineraries...
          </Text>
        </View>
      );
    }

    if (searchQuery.trim().length > 0) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name="search-outline" size={40} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.textPrimary, marginTop: 12 }]}>
            No Results Found
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            No itineraries match "{searchQuery}". Try a different search term.
          </Text>
        </View>
      );
    }

    let iconName: any = 'map-outline';
    let title = 'No Itineraries';
    let subtitle = 'Create a custom itinerary or package to get started.';

    if (selectedTab === 'Ongoing') {
      iconName = 'time-outline';
      title = 'No Ongoing Trips';
      subtitle = 'None of your packages are currently running today.';
    } else if (selectedTab === 'Upcoming') {
      iconName = 'calendar-outline';
      title = 'No Upcoming Trips';
      subtitle = 'You have no future trips scheduled. Plan a new itinerary for your travelers!';
    } else if (selectedTab === 'Completed') {
      iconName = 'checkmark-circle-outline';
      title = 'No Completed Trips';
      subtitle = 'Finished itineraries and past traveler journeys will appear here.';
    } else if (selectedTab === 'Drafts') {
      iconName = 'document-text-outline';
      title = 'No Saved Drafts';
      subtitle = 'Unpublished itinerary drafts and templates will be listed here.';
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={[styles.emptyIconBadge, { backgroundColor: colors.accentLight }]}>
          <Ionicons name={iconName} size={36} color={colors.accent} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: colors.accent }]}
          onPress={() => router.push('/planning-mode' as any)}
          activeOpacity={0.85}
        >
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.createBtnText}>Create New Itinerary</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <SafeAreaView edges={['top']} style={styles.safeTopArea}>
        {/* Top Header Bar */}
        <View style={[styles.headerBar, { borderBottomColor: colors.cardBorder }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>My Itineraries</Text>
            <Text style={[styles.screenSub, { color: colors.textMuted }]}>
              Managed packages & custom itineraries
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.headerCreateBtn, { backgroundColor: colors.accent }]}
            onPress={() => router.push('/planning-mode' as any)}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.headerCreateBtnText}>New</Text>
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#FFFFFF',
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder="Search your itineraries or destinations..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Section Switcher: Ongoing | Upcoming | Completed | Drafts */}
        <View style={styles.segmentWrapper}>
          <View
            style={[
              styles.segmentContainer,
              {
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
                borderColor: colors.cardBorder,
              },
            ]}
          >
            {(['Ongoing', 'Upcoming', 'Completed', 'Drafts'] as const).map((tab) => {
              const isSelected = selectedTab === tab;
              const count =
                tab === 'Ongoing'
                  ? ongoing.length
                  : tab === 'Upcoming'
                  ? upcoming.length
                  : tab === 'Completed'
                  ? completed.length
                  : drafts.length;

              return (
                <TouchableOpacity
                  key={tab}
                  style={[
                    styles.segmentTab,
                    isSelected && [
                      styles.segmentTabActive,
                      {
                        backgroundColor: colors.cardBg,
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
                      },
                    ],
                  ]}
                  onPress={() => setSelectedTab(tab)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.segmentTabText,
                      {
                        color: isSelected ? colors.textPrimary : colors.textMuted,
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                  >
                    {tab}
                  </Text>
                  <View
                    style={[
                      styles.countBadge,
                      {
                        backgroundColor: isSelected
                          ? colors.accentLight
                          : isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : '#E2E8F0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.countBadgeText,
                        {
                          color: isSelected ? colors.accent : colors.textMuted,
                        },
                      ]}
                    >
                      {count}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Itinerary Cards List */}
        <FlatList
          data={currentSectionTrips}
          keyExtractor={(item) => item.id}
          renderItem={renderTripCard}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={[
            styles.listContainer,
            { paddingBottom: insets.bottom + 90 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeTopArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  screenSub: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  headerCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  headerCreateBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  searchRow: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  segmentWrapper: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
  },
  segmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
    gap: 4,
  },
  segmentTabActive: {
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentTabText: {
    fontSize: 12,
  },
  countBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
  },
  countBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  tripCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  tripCardImage: {
    width: '100%',
    height: 140,
  },
  tripCardContent: {
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  cardDestinationText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardTitleText: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  dateMetaWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  metaDot: {
    marginHorizontal: 6,
    fontSize: 12,
  },
  durationBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.15)',
    paddingTop: 10,
    marginTop: 2,
  },
  travelerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  travelerCountText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardPriceText: {
    fontSize: 14,
    fontWeight: '800',
  },
  deleteDraftBtn: {
    padding: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyIconBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
});