// src/app/(tabs)/wallet.tsx
// Role-Aware Tab Screen:
// - Normal User (activeRole === 'user'): "Trips" — Displays real joined/booked package trips
// - Travel Agent (activeRole === 'agent'): "Clients" — Agent client management placeholder
import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore, type SavedTrip } from '@/stores/tripStore';
import { useItineraryStore } from '@/stores/itineraryStore';
import { getThemeColors, Colors } from '@/constants/theme';
import { getDestinationCoverImage } from '@/services/presetPlaces';
import {
  getTripDisplayStatus,
  categorizeAndSortTrips,
  calculateCurrentTripDay,
  type TripDisplayStatus,
  type TripDateCategory,
} from '@/services/dateUtils';
import { restoreItineraryFromData } from '@/services/tripApi';

export default function WalletScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);
  const insets = useSafeAreaInsets();

  const activeRole = useAuthStore((s) => s.activeRole);
  const user = useAuthStore((s) => s.user);

  const upcomingTrips = useTripStore((s) => s.upcomingTrips);
  const isStoreLoading = useTripStore((s) => s.isLoading);
  const loadTrips = useTripStore((s) => s.loadTrips);
  const removeTrip = useTripStore((s) => s.removeTrip);

  const params = useLocalSearchParams<{ openDrafts?: string }>();
  const [refreshing, setRefreshing] = useState(false);
  const [draftsModalVisible, setDraftsModalVisible] = useState(false);
  const [selectedSection, setSelectedSection] = useState<TripDateCategory>('Ongoing');

  useEffect(() => {
    if (params.openDrafts === 'true' || params.openDrafts === '1') {
      setDraftsModalVisible(true);
    }
  }, [params.openDrafts]);

  const isUser = activeRole === 'user';

  // Categorize and sort trips completely driven by actual calendar dates
  const { ongoing, upcoming, completed, drafts } = useMemo(
    () => categorizeAndSortTrips(upcomingTrips),
    [upcomingTrips]
  );
  const draftTrips = drafts;

  const activeTripsList = useMemo(() => {
    if (selectedSection === 'Ongoing') return ongoing;
    if (selectedSection === 'Upcoming') return upcoming;
    return completed;
  }, [selectedSection, ongoing, upcoming, completed]);

  const handleOpenDraft = (draft: SavedTrip) => {
    setDraftsModalVisible(false);
    if (draft.itineraryData) {
      const restored = restoreItineraryFromData(draft.itineraryData);
      useItineraryStore.getState().loadSavedItinerary(
        draft.destination,
        draft.totalDays || 1,
        restored,
        {},
        draft.id
      );
    }
    const savedBookings = draft.itineraryData?.bookings;
    const bookingDetails = savedBookings ? JSON.stringify(savedBookings) : '';

    router.push({
      pathname: '/draft-preview',
      params: {
        tripId: draft.id,
        tripName: draft.title,
        destination: draft.destination,
        startDate: draft.startDate,
        endDate: draft.endDate,
        numberOfDays: String(draft.totalDays || 1),
        budget: draft.price ? draft.price.replace(/[^\d,]/g, '') : '50,000',
        bookingDetails,
        mode: draft.category?.toLowerCase().includes('manual') ? 'manual' : 'ai',
      },
    } as any);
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

  // Load trips on mount or when user changes
  useEffect(() => {
    if (isUser && user?.id) {
      loadTrips(user.id);
    }
  }, [isUser, user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadTrips(user?.id);
    } finally {
      setRefreshing(false);
    }
  };

  const colors = useMemo(
    () => ({
      bg: isDark ? '#080D1A' : '#F8FAFC',
      cardBg: isDark ? '#131A2D' : '#FFFFFF',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#64748B',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      accent: '#2563EB',
      accentLight: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
      badgeBg: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
      badgeBorder: isDark ? 'rgba(37, 99, 235, 0.3)' : '#BFDBFE',
      badgeText: isDark ? '#93C5FD' : '#1D4ED8',
      activeGreen: '#10B981',
      greenBg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
      greenText: isDark ? '#A7F3D0' : '#065F46',
      // Completed (grey)
      completedBg: isDark ? 'rgba(100, 116, 139, 0.18)' : '#F1F5F9',
      completedText: isDark ? '#94A3B8' : '#64748B',
    }),
    [isDark]
  );

  // ── Agent Screen (Clients) ────────────────────────────────────────────────
  if (!isUser) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <SafeAreaView style={styles.centerContainer}>
          <Ionicons name="people" size={56} color={Colors.royal} />
          <Text style={[styles.agentTitle, { color: colors.textPrimary }]}>Clients</Text>
          <Text style={[styles.agentSubtitle, { color: colors.textSecondary }]}>
            Client Groups & Traveler CRM
          </Text>
        </SafeAreaView>
      </View>
    );
  }

  // ── Normal User Screen ("Trips" Tab) ──────────────────────────────────────
  const renderTripCard = ({ item }: { item: SavedTrip }) => {
    const coverUri = getDestinationCoverImage(item.destination, item.image);

    // Derive user-facing status from real today's local date
    const displayStatus: TripDisplayStatus = getTripDisplayStatus(
      item.startDate,
      item.endDate,
      item.status,
      item.totalDays
    );

    const badgeBg =
      displayStatus === 'Ongoing'
        ? colors.greenBg
        : displayStatus === 'Completed'
        ? colors.completedBg
        : colors.badgeBg; // Upcoming, Draft, Published, Active

    const badgeTextColor =
      displayStatus === 'Ongoing'
        ? colors.activeGreen
        : displayStatus === 'Completed'
        ? colors.completedText
        : colors.badgeText;

    const handleCardPress = () => {
      // Open the existing manage-trip/group screen for that trip
      const targetDay = calculateCurrentTripDay(item.startDate, item.endDate, item.totalDays);
      router.push({
        pathname: '/manage-trip' as any,
        params: { id: item.id, selectedDay: String(targetDay) },
      });
    };

    return (
      <TouchableOpacity
        style={[
          styles.tripCard,
          { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
        ]}
        onPress={handleCardPress}
        activeOpacity={0.85}
      >
        <Image source={{ uri: coverUri }} style={styles.tripCardImage} resizeMode="cover" />

        <View style={styles.tripCardContent}>
          {/* Top Row: Destination + Status Badge */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.destinationRow}>
              <Ionicons name="location" size={12} color={colors.accent} style={{ marginRight: 3 }} />
              <Text style={[styles.cardDestinationText, { color: colors.accent }]} numberOfLines={1}>
                {item.destination}
              </Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                { backgroundColor: badgeBg },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: badgeTextColor },
                ]}
              >
                {displayStatus}
              </Text>
            </View>
          </View>

          {/* Title */}
          <Text style={[styles.cardTitleText, { color: colors.textPrimary }]} numberOfLines={2}>
            {item.title}
          </Text>

          {/* Dates & Duration */}
          <View style={styles.cardFooterRow}>
            <View style={styles.datesRow}>
              <Ionicons name="calendar-outline" size={12} color={colors.textMuted} style={{ marginRight: 4 }} />
              <Text style={[styles.cardDatesText, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.dates || `${item.totalDays || 1} Days`}
              </Text>
            </View>

            {item.price ? (
              <Text style={[styles.cardPriceText, { color: colors.textPrimary }]}>
                {item.price}
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    if (isStoreLoading) {
      return (
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary, marginTop: 12 }]}>
            Loading your trips...
          </Text>
        </View>
      );
    }

    if (selectedSection === 'Ongoing') {
      return (
        <View style={styles.emptyContainer}>
          <View style={[styles.emptyIconBadge, { backgroundColor: colors.greenBg }]}>
            <Ionicons name="time-outline" size={36} color={colors.activeGreen} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Ongoing Trips</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            You have no trips in progress today. Check your Upcoming trips to see what is planned next!
          </Text>
          <TouchableOpacity
            style={[styles.exploreBtn, { backgroundColor: colors.accent }]}
            onPress={() => setSelectedSection('Upcoming')}
            activeOpacity={0.85}
          >
            <Ionicons name="calendar-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.exploreBtnText}>View Upcoming Trips</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (selectedSection === 'Completed') {
      return (
        <View style={styles.emptyContainer}>
          <View style={[styles.emptyIconBadge, { backgroundColor: colors.completedBg }]}>
            <Ionicons name="checkmark-circle-outline" size={36} color={colors.completedText} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Completed Trips</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Your past travels and finished journeys will be saved here as travel memories.
          </Text>
          <TouchableOpacity
            style={[styles.exploreBtn, { backgroundColor: colors.accent }]}
            onPress={() => router.push('/planning-mode' as any)}
            activeOpacity={0.85}
          >
            <Ionicons name="sparkles-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.exploreBtnText}>Plan a Trip</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Default: Upcoming empty state
    return (
      <View style={styles.emptyContainer}>
        <View style={[styles.emptyIconBadge, { backgroundColor: colors.accentLight }]}>
          <Ionicons name="map-outline" size={36} color={colors.accent} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Upcoming Trips</Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          Explore published travel packages or create a custom itinerary for your next adventure!
        </Text>
        <TouchableOpacity
          style={[styles.exploreBtn, { backgroundColor: colors.accent }]}
          onPress={() => router.push('/(tabs)/explore' as any)}
          activeOpacity={0.85}
        >
          <Ionicons name="compass-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.exploreBtnText}>Explore Packages</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <SafeAreaView edges={['top']} style={styles.safeTopArea}>
        {/* Header Bar */}
        <View style={[styles.headerBar, { borderBottomColor: colors.cardBorder }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>My Trips</Text>
            <Text style={[styles.screenSub, { color: colors.textMuted }]}>
              Your saved itineraries & joined packages
            </Text>
          </View>

          {/* Top-Right: Drafts Box/Button */}
          <TouchableOpacity
            style={[
              styles.draftsHeaderBox,
              {
                backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
                borderColor: colors.badgeBorder,
              },
            ]}
            onPress={() => setDraftsModalVisible(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="document-text-outline" size={14} color={colors.accent} style={{ marginRight: 5 }} />
            <Text style={[styles.draftsHeaderLabel, { color: colors.accent }]}>Drafts</Text>
            <View style={[styles.draftsHeaderBadge, { backgroundColor: colors.accent }]}>
              <Text style={styles.draftsHeaderBadgeText}>{draftTrips.length}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Section Switcher: Ongoing (Default) | Upcoming | Completed */}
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
            {(['Ongoing', 'Upcoming', 'Completed'] as const).map((tab) => {
              const isSelected = selectedSection === tab;
              const count =
                tab === 'Ongoing'
                  ? ongoing.length
                  : tab === 'Upcoming'
                  ? upcoming.length
                  : completed.length;

              const badgeActiveColor =
                tab === 'Ongoing'
                  ? colors.activeGreen
                  : tab === 'Completed'
                  ? colors.completedText
                  : colors.badgeText;

              const badgeActiveBg =
                tab === 'Ongoing'
                  ? colors.greenBg
                  : tab === 'Completed'
                  ? colors.completedBg
                  : colors.badgeBg;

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
                  onPress={() => setSelectedSection(tab)}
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
                      styles.segmentBadge,
                      {
                        backgroundColor: isSelected
                          ? badgeActiveBg
                          : isDark
                          ? 'rgba(255, 255, 255, 0.06)'
                          : 'rgba(0, 0, 0, 0.06)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentBadgeText,
                        {
                          color: isSelected ? badgeActiveColor : colors.textMuted,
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

        {/* Trips List (Shows active section items sorted by calendar dates) */}
        <FlatList
          data={activeTripsList}
          keyExtractor={(item) => item.id}
          renderItem={renderTripCard}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 80 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      </SafeAreaView>

      {/* ── DRAFTS MODAL SHEET (Private to Normal User) ────────────────────── */}
      <Modal
        visible={draftsModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setDraftsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDraftsModalVisible(false)} />
          <View
            style={[
              styles.draftsModalSheet,
              {
                backgroundColor: colors.cardBg,
                borderColor: colors.cardBorder,
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
          >
            {/* Sheet Handle */}
            <View style={styles.modalHandle} />

            {/* Header */}
            <View style={styles.draftsModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={[styles.draftsModalIconWrap, { backgroundColor: colors.accentLight }]}>
                  <Ionicons name="document-text-outline" size={18} color={colors.accent} />
                </View>
                <View style={{ marginLeft: 10 }}>
                  <Text style={[styles.draftsModalTitle, { color: colors.textPrimary }]}>
                    Draft Itineraries ({draftTrips.length})
                  </Text>
                  <Text style={[styles.draftsModalSub, { color: colors.textMuted }]}>
                    Private work-in-progress itineraries
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.modalCloseBtn, { borderColor: colors.cardBorder }]}
                onPress={() => setDraftsModalVisible(false)}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Drafts List */}
            <ScrollView
              style={styles.draftsScrollView}
              contentContainerStyle={{ paddingVertical: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {draftTrips.length === 0 ? (
                <View style={styles.emptyDraftsContainer}>
                  <Ionicons name="folder-open-outline" size={44} color={colors.textMuted} />
                  <Text style={[styles.emptyDraftsTitle, { color: colors.textPrimary }]}>
                    No Draft Itineraries
                  </Text>
                  <Text style={[styles.emptyDraftsSub, { color: colors.textSecondary }]}>
                    Start planning an itinerary with AI, Semi-AI, or Manual mode and save your unfinished work here.
                  </Text>
                  <TouchableOpacity
                    style={[styles.createPlanBtn, { backgroundColor: colors.accent }]}
                    onPress={() => {
                      setDraftsModalVisible(false);
                      router.push('/planning-mode' as any);
                    }}
                  >
                    <Ionicons name="sparkles-outline" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.createPlanBtnText}>Plan a Trip</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                draftTrips.map((draft) => {
                  const cover = getDestinationCoverImage(draft.destination, draft.image);
                  return (
                    <View
                      key={draft.id}
                      style={[
                        styles.draftCard,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                          borderColor: colors.cardBorder,
                        },
                      ]}
                    >
                      <Image source={{ uri: cover }} style={styles.draftThumb} resizeMode="cover" />
                      <View style={styles.draftInfoCol}>
                        <Text style={[styles.draftTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                          {draft.title}
                        </Text>
                        <Text style={[styles.draftMeta, { color: colors.textSecondary }]}>
                          {draft.destination} • {draft.dates || `${draft.totalDays || 1} Days`}
                        </Text>
                        <View style={styles.draftActionsRow}>
                          <TouchableOpacity
                            style={[styles.resumeBtn, { backgroundColor: colors.accent }]}
                            onPress={() => handleOpenDraft(draft)}
                            activeOpacity={0.85}
                          >
                            <Ionicons name="create-outline" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                            <Text style={styles.resumeBtnText}>Resume</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.deleteDraftBtn, { borderColor: colors.cardBorder }]}
                            onPress={() => handleDeleteDraft(draft.id, draft.title)}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="trash-outline" size={15} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  agentTitle: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 16,
  },
  agentSubtitle: {
    fontSize: 14,
    marginTop: 6,
  },

  // ── Header Bar ────────────────────────────────────────────────────────────
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  screenSub: {
    fontSize: 12,
    marginTop: 2,
  },
  countBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // ── Section Segment Switcher ──────────────────────────────────────────────
  segmentWrapper: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
  },
  segmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 10,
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
    fontSize: 13,
    letterSpacing: -0.2,
  },
  segmentBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // ── List & Cards ──────────────────────────────────────────────────────────
  listContent: {
    padding: 16,
    flexGrow: 1,
  },
  tripCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  tripCardImage: {
    width: 90,
    height: 90,
    borderRadius: 12,
    marginRight: 12,
  },
  tripCardContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 6,
  },
  cardDestinationText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardTitleText: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    marginVertical: 4,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cardDatesText: {
    fontSize: 12,
  },
  cardPriceText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // ── Empty State ───────────────────────────────────────────────────────────
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyIconBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
  },
  exploreBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  // ── Drafts Header Box & Modal ─────────────────────────────────────────────
  draftsHeaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  draftsHeaderLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginRight: 6,
  },
  draftsHeaderBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  draftsHeaderBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  draftsModalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '80%',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150, 150, 150, 0.4)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  draftsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150, 150, 150, 0.2)',
  },
  draftsModalIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftsModalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  draftsModalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftsScrollView: {
    marginTop: 4,
  },
  emptyDraftsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyDraftsTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 12,
  },
  emptyDraftsSub: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  createPlanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 18,
  },
  createPlanBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  draftCard: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    alignItems: 'center',
  },
  draftThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    marginRight: 12,
  },
  draftInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  draftTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  draftMeta: {
    fontSize: 12,
    marginTop: 3,
  },
  draftActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  resumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  resumeBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  deleteDraftBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
