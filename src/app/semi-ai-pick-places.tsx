// src/app/semi-ai-pick-places.tsx
// Semi-AI Mode: Step 2 - Multi-Select Pick Places Screen
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useSemiAiStore } from '@/stores/semiAiStore';
import {
  getPlacesForDestination,
  NormalizedPlace,
  PlaceCategory,
} from '@/services/placesService';

type FilterCategory =
  | 'All'
  | 'Attractions'
  | 'Beaches'
  | 'Nature'
  | 'Culture'
  | 'Religious'
  | 'Food'
  | 'Shopping'
  | 'Nightlife'
  | 'Activities';

const CATEGORIES: { label: FilterCategory; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: 'All', icon: 'sparkles' },
  { label: 'Attractions', icon: 'compass-outline' },
  { label: 'Beaches', icon: 'umbrella-outline' },
  { label: 'Nature', icon: 'leaf-outline' },
  { label: 'Culture', icon: 'color-palette-outline' },
  { label: 'Religious', icon: 'moon-outline' },
  { label: 'Food', icon: 'restaurant-outline' },
  { label: 'Shopping', icon: 'cart-outline' },
  { label: 'Nightlife', icon: 'wine-outline' },
  { label: 'Activities', icon: 'bicycle-outline' },
];

export default function SemiAiPickPlacesScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // Trip context from route params or store
  const destination = (params.destination as string) || (useSemiAiStore.getState().tripContext?.destination ?? '');
  const tripName = (params.tripName as string) || `${destination} Vacation`;
  const numberOfDays = Number(params.numberOfDays) || 7;
  const startDate = (params.startDate as string) || '';
  const endDate = (params.endDate as string) || '';
  const budget = (params.budget as string) || (useSemiAiStore.getState().tripContext?.budget ?? 'Comfort');

  // Semi-AI Store
  const selectedPlaces = useSemiAiStore((s) => s.selectedPlaces);
  const togglePlaceSelection = useSemiAiStore((s) => s.togglePlaceSelection);
  const isPlaceSelected = useSemiAiStore((s) => s.isPlaceSelected);
  const setTripContext = useSemiAiStore((s) => s.setTripContext);

  // Safety guard: if store has selected places for a different destination, clear them immediately
  useEffect(() => {
    const storeDest = useSemiAiStore.getState().selectedPlacesDestination;
    if (storeDest && destination && storeDest.trim().toLowerCase() !== destination.trim().toLowerCase()) {
      useSemiAiStore.getState().clearSelectedPlaces();
    }
  }, [destination]);

  // Filter & Search states
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [allPlaces, setAllPlaces] = useState<NormalizedPlace[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(true);
  const [viewMode, setViewMode] = useState<'LIST' | 'MAP'>('LIST');

  // Sync trip context into store while preserving bookingDetails and backendTripId
  useEffect(() => {
    const existing = useSemiAiStore.getState().tripContext;
    let parsedBooking = existing?.bookingDetails;
    if (!parsedBooking && params.bookingDetails) {
      try {
        parsedBooking = typeof params.bookingDetails === 'string' ? JSON.parse(params.bookingDetails) : params.bookingDetails;
      } catch (e) {
        // ignore
      }
    }

    setTripContext({
      tripName,
      destination,
      startDate,
      endDate,
      numberOfDays,
      budget,
      bookingDetails: parsedBooking,
      backendTripId: existing?.backendTripId,
    });
  }, [tripName, destination, startDate, endDate, numberOfDays, budget, params.bookingDetails, setTripContext]);

  // Load places once per session using shared place discovery service
  useEffect(() => {
    let isMounted = true;
    const loadPlaces = async () => {
      setLoadingPlaces(true);
      try {
        const results = await getPlacesForDestination(destination, 'All', '');
        if (isMounted) {
          setAllPlaces(results);
        }
      } catch (e) {
        console.error('Error loading places for Semi-AI:', e);
      } finally {
        if (isMounted) setLoadingPlaces(false);
      }
    };

    loadPlaces();
    return () => {
      isMounted = false;
    };
  }, [destination]);

  // Instant in-memory filtering (zero repeated network calls)
  const filteredPlaces = useMemo(() => {
    let list = allPlaces;

    if (selectedCategory === 'Activities') {
      list = list.filter((p) => {
        const lowerName = p.name.toLowerCase();
        const lowerDesc = (p.description || '').toLowerCase();
        const types = (p.types || []).join(' ').toLowerCase();
        return (
          types.includes('park') ||
          types.includes('adventure') ||
          types.includes('hiking') ||
          types.includes('campground') ||
          types.includes('tourist_attraction') ||
          lowerName.includes('island') ||
          lowerName.includes('cruise') ||
          lowerName.includes('trek') ||
          lowerName.includes('safari') ||
          lowerName.includes('waterfall') ||
          lowerDesc.includes('activity') ||
          lowerDesc.includes('watersports')
        );
      });
    } else if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === (selectedCategory as PlaceCategory));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q))
      );
    }

    return list;
  }, [allPlaces, selectedCategory, searchQuery]);

  const selectedCount = selectedPlaces.length;

  const handleReviewSelected = () => {
    if (selectedCount === 0) return;
    router.push({
      pathname: '/semi-ai-review',
      params: {
        destination,
        tripName,
        numberOfDays: String(numberOfDays),
        startDate,
        endDate,
        budget,
      },
    } as any);
  };

  // Color palette following TRIA design guidelines
  const colors = {
    bg: isDark ? '#080D1A' : '#F8FAFC',
    card: isDark ? 'rgba(20, 29, 48, 0.96)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    cardSelectedBorder: isDark ? '#60A5FA' : '#1d4c7d',
    cardSelectedBg: isDark ? 'rgba(29, 76, 125, 0.22)' : '#F0F7FF',
    textPrimary: isDark ? '#F1F5F9' : '#0F172A',
    textSecondary: isDark ? '#94A3B8' : '#64748B',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    inputBg: isDark ? 'rgba(15, 23, 42, 0.85)' : '#FFFFFF',
    primaryBlue: '#1d4c7d',
    accentBlue: isDark ? '#60A5FA' : '#2563EB',
    pillActiveBg: isDark ? 'rgba(29, 76, 125, 0.4)' : '#DBEAFE',
    pillActiveText: isDark ? '#93C5FD' : '#1d4c7d',
    pillInactiveBg: isDark ? 'rgba(255, 255, 255, 0.04)' : '#FFFFFF',
    badgeBg: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EBF3FC',
    badgeText: isDark ? '#93C5FD' : '#1d4c7d',
    successGreen: '#10B981',
    successBg: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5',
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* ── TOP HEADER ────────────────────────────────────────────────────── */}
        <View style={[styles.headerBar, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            onPress={() => router.back()}
            activeOpacity={0.7}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          {/* Center: Selected Counter Badge */}
          <View style={[styles.selectedCountBadge, { backgroundColor: colors.badgeBg }]}>
            <Ionicons name="bookmark" size={13} color={colors.badgeText} style={{ marginRight: 4 }} />
            <Text style={[styles.selectedCountBadgeText, { color: colors.badgeText }]}>
              {selectedCount} Selected
            </Text>
          </View>

          {/* Right: LIST / MAP Toggle */}
          <View style={[styles.toggleWrap, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
            <TouchableOpacity
              style={[
                styles.toggleBtn,
                viewMode === 'LIST' && [styles.toggleBtnActive, { backgroundColor: colors.primaryBlue }],
              ]}
              onPress={() => setViewMode('LIST')}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'LIST' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                LIST
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.toggleBtn,
                viewMode === 'MAP' && [styles.toggleBtnActive, { backgroundColor: colors.primaryBlue }],
              ]}
              onPress={() => setViewMode('MAP')}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: viewMode === 'MAP' ? '#FFFFFF' : colors.textSecondary },
                ]}
              >
                MAP
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── TITLE SECTION ─────────────────────────────────────────────────── */}
        <View style={styles.titleSection}>
          <View style={styles.stepRow}>
            <View style={[styles.stepBadge, { backgroundColor: colors.badgeBg }]}>
              <Text style={[styles.stepText, { color: colors.badgeText }]}>
                SEMI-AI BUILDER • STEP 2
              </Text>
            </View>
            <Text style={[styles.destinationLabel, { color: colors.textSecondary }]}>
              {destination}
            </Text>
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>PICK PLACES</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            You choose what to include. AI will organize the rest.
          </Text>
        </View>

        {/* ── SEARCH BAR ────────────────────────────────────────────────────── */}
        <View style={[styles.searchBarWrap, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="search-outline" size={19} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.textPrimary }]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search attractions, beaches, restaurants, experiences"
            placeholderTextColor={colors.textMuted}
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* ── CATEGORY FILTERS ──────────────────────────────────────────────── */}
        <View style={styles.categorySection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.label;
              return (
                <TouchableOpacity
                  key={cat.label}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: isSelected ? colors.pillActiveBg : colors.pillInactiveBg,
                      borderColor: isSelected ? colors.cardSelectedBorder : colors.cardBorder,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedCategory(cat.label)}
                >
                  <Ionicons
                    name={cat.icon}
                    size={15}
                    color={isSelected ? colors.pillActiveText : colors.textSecondary}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.categoryPillText,
                      {
                        color: isSelected ? colors.pillActiveText : colors.textSecondary,
                        fontWeight: isSelected ? '800' : '600',
                      },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* ── PLACES CONTENT ────────────────────────────────────────────────── */}
        {loadingPlaces ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="small" color={colors.primaryBlue} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Finding attractions in {destination}...
            </Text>
          </View>
        ) : viewMode === 'MAP' ? (
          <View style={styles.mapPlaceholder}>
            <Ionicons name="map-outline" size={56} color={colors.textMuted} />
            <Text style={[styles.mapPlaceholderTitle, { color: colors.textPrimary }]}>
              Map View
            </Text>
            <Text style={[styles.mapPlaceholderSubtitle, { color: colors.textSecondary }]}>
              {filteredPlaces.length} attractions available across {destination}. Switch to List view to add places.
            </Text>
            <TouchableOpacity
              style={[styles.switchToListBtn, { backgroundColor: colors.primaryBlue }]}
              onPress={() => setViewMode('LIST')}
            >
              <Text style={styles.switchToListBtnText}>Switch to List View</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.placesScrollContent,
              { paddingBottom: insets.bottom + 95 },
            ]}
          >
            <View style={styles.placesListHeader}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                AVAILABLE PLACES ({filteredPlaces.length})
              </Text>
              {selectedCount > 0 && (
                <Text style={[styles.selectedHeaderHint, { color: colors.accentBlue }]}>
                  {selectedCount} added to trip
                </Text>
              )}
            </View>

            {filteredPlaces.map((place) => {
              const selected = isPlaceSelected(place.id);

              return (
                <TouchableOpacity
                  key={place.id}
                  style={[
                    styles.placeCard,
                    {
                      backgroundColor: selected ? colors.cardSelectedBg : colors.card,
                      borderColor: selected ? colors.cardSelectedBorder : colors.cardBorder,
                      borderWidth: selected ? 1.8 : 1,
                    },
                  ]}
                  activeOpacity={0.82}
                  onPress={() => togglePlaceSelection(place)}
                >
                  {/* Thumbnail Image with ExpoImage memory-disk cache */}
                  <View style={styles.thumbWrapper}>
                    <ExpoImage
                      source={{ uri: place.imageUrl }}
                      style={styles.placeThumb}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={200}
                    />
                    {selected && (
                      <View style={[styles.selectedOverlayBadge, { backgroundColor: colors.primaryBlue }]}>
                        <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                      </View>
                    )}
                  </View>

                  {/* Middle Place Details */}
                  <View style={styles.placeInfo}>
                    <View style={styles.nameRow}>
                      <Text
                        style={[styles.placeName, { color: colors.textPrimary }]}
                        numberOfLines={1}
                      >
                        {place.name}
                      </Text>
                    </View>

                    {/* Metadata: Category & Duration */}
                    <View style={styles.metaRow}>
                      <View style={[styles.categoryBadge, { backgroundColor: colors.badgeBg }]}>
                        <Text style={[styles.categoryBadgeText, { color: colors.badgeText }]}>
                          {place.category}
                        </Text>
                      </View>

                      <Text style={[styles.dotSep, { color: colors.textMuted }]}>•</Text>

                      <Ionicons name="time-outline" size={12} color={colors.textSecondary} style={{ marginRight: 3 }} />
                      <Text style={[styles.durationText, { color: colors.textSecondary }]}>
                        {place.duration || '2 hours'}
                      </Text>
                    </View>

                    {/* Location & Rating */}
                    <View style={styles.locationRow}>
                      <Ionicons name="location-outline" size={13} color={colors.textSecondary} style={{ marginRight: 3 }} />
                      <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={1}>
                        {place.location}
                      </Text>

                      <Text style={[styles.dotSep, { color: colors.textMuted }]}>•</Text>

                      <Ionicons name="star" size={12} color="#F59E0B" style={{ marginRight: 3 }} />
                      <Text style={[styles.ratingText, { color: colors.textPrimary }]}>
                        {place.rating != null ? place.rating.toFixed(1) : '—'}
                        {place.userRatingCount ? ` (${place.userRatingCount > 999 ? `${(place.userRatingCount / 1000).toFixed(1)}k` : place.userRatingCount})` : ''}
                      </Text>
                    </View>
                  </View>

                  {/* Right Action Button (+ Add / ✓ Added) */}
                  <TouchableOpacity
                    style={[
                      styles.actionButton,
                      selected
                        ? [styles.actionButtonSelected, { backgroundColor: colors.successBg, borderColor: colors.successGreen }]
                        : [styles.actionButtonUnselected, { backgroundColor: colors.badgeBg, borderColor: isDark ? 'rgba(96, 165, 250, 0.3)' : '#BFDBFE' }],
                    ]}
                    onPress={() => togglePlaceSelection(place)}
                    activeOpacity={0.8}
                  >
                    {selected ? (
                      <>
                        <Ionicons name="checkmark-circle" size={14} color={colors.successGreen} style={{ marginRight: 4 }} />
                        <Text style={[styles.actionBtnText, { color: colors.successGreen, fontWeight: '700' }]}>
                          Added
                        </Text>
                      </>
                    ) : (
                      <>
                        <Ionicons name="add" size={14} color={colors.accentBlue} style={{ marginRight: 2 }} />
                        <Text style={[styles.actionBtnText, { color: colors.accentBlue, fontWeight: '700' }]}>
                          Add
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}

            {filteredPlaces.length === 0 && (
              <View style={styles.emptyWrap}>
                <Ionicons name="compass-outline" size={44} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No places found</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                  Try clearing your search query or selecting "All" categories.
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* ── STICKY BOTTOM CTA BAR ─────────────────────────────────────────── */}
        <View
          style={[
            styles.bottomCtaBar,
            {
              backgroundColor: isDark ? 'rgba(8, 13, 26, 0.97)' : 'rgba(255, 255, 255, 0.97)',
              borderTopColor: colors.cardBorder,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={styles.bottomLeft}>
            <Text style={[styles.bottomCountText, { color: colors.textPrimary }]}>
              {selectedCount} {selectedCount === 1 ? 'Place' : 'Places'} Selected
            </Text>
            <Text style={[styles.bottomHelperText, { color: selectedCount > 0 ? colors.textSecondary : '#EF4444' }]}>
              {selectedCount > 0 ? 'AI will schedule them across days' : 'Select at least 1 place to continue'}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.reviewBtn,
              {
                backgroundColor: selectedCount > 0 ? colors.primaryBlue : isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                opacity: selectedCount > 0 ? 1 : 0.6,
              },
            ]}
            onPress={handleReviewSelected}
            disabled={selectedCount === 0}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.reviewBtnText,
                { color: selectedCount > 0 ? '#FFFFFF' : colors.textMuted },
              ]}
            >
              Review Places →
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  selectedCountBadgeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  toggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    padding: 2,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  toggleBtnActive: {},
  toggleText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  titleSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  stepBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 8,
  },
  stepText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  destinationLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 3,
    lineHeight: 18,
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  categorySection: {
    marginBottom: 8,
  },
  categoryScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  categoryPillText: {
    fontSize: 12,
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 40,
  },
  loadingText: {
    fontSize: 13,
    marginTop: 10,
  },
  placesScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  placesListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectedHeaderHint: {
    fontSize: 11,
    fontWeight: '700',
  },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  thumbWrapper: {
    position: 'relative',
    width: 72,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
  },
  placeThumb: {
    width: '100%',
    height: '100%',
  },
  selectedOverlayBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  placeInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  placeName: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  dotSep: {
    marginHorizontal: 5,
    fontSize: 11,
  },
  durationText: {
    fontSize: 11,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationText: {
    fontSize: 11,
    flexShrink: 1,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    minWidth: 70,
  },
  actionButtonSelected: {},
  actionButtonUnselected: {},
  actionBtnText: {
    fontSize: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  mapPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  mapPlaceholderTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 14,
  },
  mapPlaceholderSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  switchToListBtn: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  switchToListBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  bottomCtaBar: {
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
  },
  bottomLeft: {
    flex: 1,
    marginRight: 12,
  },
  bottomCountText: {
    fontSize: 15,
    fontWeight: '800',
  },
  bottomHelperText: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  reviewBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
  },
  reviewBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
