import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import {
  getPlacesForDestination,
  filterPlaces,
  PlaceCategory,
  PlaceSuggestion,
} from '@/services/placesService';
import { getGenreFallbackImage } from '@/services/presetPlaces';
import { API_BASE_URL } from '@/lib/api';
import {
  fetchWikipediaSummary,
  WikipediaSummary,
  extractSuggestedDuration,
  SuggestedDurationInfo,
} from '@/services/wikipediaService';
import { useItineraryStore } from '@/stores/itineraryStore';
import {
  GenreType,
  detectGenre,
  getGenreDurationMinutes,
  getGenreDurationLabel,
  getOperatingHours,
  getSuggestedAttire,
  parseTimeToMinutes,
  minutesToTimeString,
  snapTo15Minutes,
  OperatingHours,
  calculateFirstFreeSlot,
} from '@/services/timelineValidator';

const CATEGORIES: { label: PlaceCategory; icon: keyof typeof Ionicons.glyphMap }[] = [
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

export default function AddPlaceScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const targetDay = Number(params.day) || 1;
  const destination = (params.destination as string) || 'Goa';
  const suggestedTimeParam = (params.suggestedTime as string) || '';

  const addActivity = useItineraryStore((s) => s.addActivity);
  const itinerary = useItineraryStore((s) => s.itinerary);
  const dayActivities = useMemo(() => itinerary[targetDay] || [], [itinerary, targetDay]);

  // Filter & Search states
  const [selectedCategory, setSelectedCategory] = useState<PlaceCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [allPlaces, setAllPlaces] = useState<PlaceSuggestion[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);

  // Instant in-memory filtered suggestions (no repeated network requests)
  const places = useMemo(() => {
    return filterPlaces(allPlaces, selectedCategory, searchQuery);
  }, [allPlaces, selectedCategory, searchQuery]);

  // Selected place modal state
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(null);
  const [selectedTime, setSelectedTime] = useState(suggestedTimeParam || '10:00 AM');
  const [selectedDuration, setSelectedDuration] = useState('60 min');
  const [selectedGenre, setSelectedGenre] = useState<GenreType>('General');
  const [selectedAttire, setSelectedAttire] = useState<string>('Casual comfortable walking attire');
  const [suggestedDurationInfo, setSuggestedDurationInfo] = useState<SuggestedDurationInfo | null>(null);
  const [customDurationMinutes, setCustomDurationMinutes] = useState<number>(60);
  const [showFullAbout, setShowFullAbout] = useState(false);
  const [timePickerModalVisible, setTimePickerModalVisible] = useState(false);
  const [durationPickerModalVisible, setDurationPickerModalVisible] = useState(false);
  const [selectedHours, setSelectedHours] = useState<OperatingHours>({
    openMinutes: 540,
    closeMinutes: 1260,
    openTime: '09:00 AM',
    closeTime: '09:00 PM',
  });

  // Wikipedia details state for modal
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiData, setWikiData] = useState<WikipediaSummary | null>(null);

  // ── Load destination places once per Add Place session ──────────────────────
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
        console.error('Error loading places:', e);
      } finally {
        if (isMounted) setLoadingPlaces(false);
      }
    };

    loadPlaces();
    return () => {
      isMounted = false;
    };
  }, [destination]);

  // ── Fetch live Wikipedia summary when a place is tapped ─────────────────────
  const handleSelectPlace = async (place: PlaceSuggestion) => {
    setSelectedPlace(place);
    setShowFullAbout(false);

    // 1. Detect genre & calculate duration per Section 1 specification
    const genre = detectGenre(place.name, place.category, place.description);
    const durMin = getGenreDurationMinutes(genre);
    const hours = getOperatingHours(genre);
    const attire = getSuggestedAttire(genre);

    setSelectedGenre(genre);
    setSelectedHours(hours);
    setSelectedAttire(attire);

    // Initial duration from Google Places or place info before Wikipedia returns
    const initialDur: SuggestedDurationInfo = place.estimatedDurationMinutes && place.estimatedDurationMinutes > 0
      ? {
          minutes: place.estimatedDurationMinutes,
          label: `${place.estimatedDurationMinutes} min`,
          explanation: 'Estimated duration based on Google Places data',
          source: 'category',
        }
      : extractSuggestedDuration(place.description || '', place.name, place.category);
    setSuggestedDurationInfo(initialDur);
    setCustomDurationMinutes(initialDur.minutes);
    setSelectedDuration(`${initialDur.minutes} min`);

    // 2. Default visit time to the FIRST FREE SLOT of that day
    const initialFreeSlot = calculateFirstFreeSlot(
      dayActivities,
      initialDur.minutes,
      hours.openMinutes,
      hours.closeMinutes,
      genre
    );
    setSelectedTime(initialFreeSlot);

    setWikiData(null);
    setWikiLoading(true);

    try {
      const summary = await fetchWikipediaSummary(place.name, destination);
      setWikiData(summary);
      if (summary?.extract) {
        const wikiDur = extractSuggestedDuration(summary.extract, place.name, place.category);
        setSuggestedDurationInfo(wikiDur);
        setCustomDurationMinutes(wikiDur.minutes);
        setSelectedDuration(`${wikiDur.minutes} min`);

        // Recalculate first free slot with the actual Wikipedia duration
        const updatedFreeSlot = calculateFirstFreeSlot(
          dayActivities,
          wikiDur.minutes,
          hours.openMinutes,
          hours.closeMinutes,
          genre
        );
        setSelectedTime(updatedFreeSlot);
      }
    } catch {
      // fallback to curated description
    } finally {
      setWikiLoading(false);
    }
  };

  // ── Quick 15-Minute Adjuster ────────────────────────────────────────────────
  const handleShiftTime = (deltaMinutes: number) => {
    const currentMin = parseTimeToMinutes(selectedTime);
    const shifted = snapTo15Minutes(currentMin + deltaMinutes);
    setSelectedTime(minutesToTimeString(shifted));
  };

  // ── About text and duration display helpers ────────────────────────────────
  const aboutText =
    wikiData?.extract ||
    selectedPlace?.description ||
    'Exploring scenic highlights and cultural destinations.';

  const placeSuggestionText = useMemo(() => {
    if (selectedPlace?.suggestions) return selectedPlace.suggestions;
    if (selectedGenre === 'Summer & Beach') {
      return 'Great for sunset vistas, watersports, beach shacks, and sea breezes.';
    }
    if (selectedGenre === 'Culture & History') {
      return 'Allow extra time for photography and exploring historical architecture.';
    }
    if (selectedGenre === 'Food & Culinary') {
      return 'Popular with locals; visit during early lunch or dinner to avoid peak wait times.';
    }
    if (selectedGenre === 'Religious') {
      return 'Modest attire requested covering shoulders and knees. Footwear to be removed outside.';
    }
    if (selectedGenre === 'Adventure') {
      return 'Carry plenty of water, sunscreen, and wear comfortable grip walking footwear.';
    }
    if (selectedGenre === 'Nightlife') {
      return 'Energy peaks after 9:00 PM; check for table reservations or cover charges.';
    }
    return 'Recommended local highlight for memorable sightseeing and photos.';
  }, [selectedPlace, selectedGenre]);

  const durationDisplay = useMemo(() => {
    if (customDurationMinutes >= 60) {
      const hrs = (customDurationMinutes / 60).toFixed(1).replace('.0', '');
      return `${hrs} ${hrs === '1' ? 'hour' : 'hours'}`;
    }
    return `${customDurationMinutes} mins`;
  }, [customDurationMinutes]);

  // ── Check if current selectedTime is outside operating hours ───────────────
  const timingWarning = useMemo(() => {
    if (!selectedPlace) return null;
    const startMin = parseTimeToMinutes(selectedTime);
    const durMin = customDurationMinutes;
    const endMin = startMin + durMin;

    if (selectedGenre === 'Nightlife') {
      if (startMin < selectedHours.openMinutes && startMin >= 120) {
        return `⚠️ Outside nightlife hours (${selectedHours.openTime} – ${selectedHours.closeTime})`;
      }
    } else {
      if (startMin < selectedHours.openMinutes || endMin > selectedHours.closeMinutes) {
        return `⚠️ Outside operating hours (${selectedHours.openTime} – ${selectedHours.closeTime})`;
      }
    }
    return null;
  }, [selectedTime, selectedGenre, selectedHours, selectedPlace, customDurationMinutes]);

  // ── Add to Day Schedule & return ────────────────────────────────────────────
  const handleConfirmAddPlace = () => {
    if (!selectedPlace) return;

    let iconName: keyof typeof Ionicons.glyphMap = 'location-outline';
    if (selectedGenre === 'Summer & Beach') iconName = 'umbrella-outline';
    if (selectedGenre === 'Food & Culinary') iconName = 'restaurant-outline';
    if (selectedGenre === 'Religious') iconName = 'sparkles-outline';
    if (selectedGenre === 'Culture & History') iconName = 'business-outline';
    if (selectedGenre === 'Adventure') iconName = 'compass-outline';
    if (selectedGenre === 'Nightlife') iconName = 'moon-outline';
    if (selectedGenre === 'Shopping') iconName = 'cart-outline';

    const durMin = customDurationMinutes;
    const durLabel = durMin >= 60 ? `${(durMin / 60).toFixed(1).replace('.0', '')} hrs` : `${durMin} mins`;
    const startMin = snapTo15Minutes(parseTimeToMinutes(selectedTime));
    const endMin = startMin + durMin;

    addActivity(targetDay, {
      id: Date.now(),
      title: selectedPlace.name,
      time: minutesToTimeString(startMin),
      endTime: minutesToTimeString(endMin),
      duration: durLabel,
      durationMinutes: durMin,
      startMinutes: startMin,
      endMinutes: endMin,
      openMinutes: selectedHours.openMinutes,
      closeMinutes: selectedHours.closeMinutes,
      genre: selectedGenre,
      suggestedAttire: selectedAttire,
      icon: iconName,
      location: selectedPlace.location,
      latitude: selectedPlace.latitude,
      longitude: selectedPlace.longitude,
      imageUrl: (wikiData?.thumbnailUrl || selectedPlace.imageUrl || '').startsWith('/')
        ? `${API_BASE_URL}${wikiData?.thumbnailUrl || selectedPlace.imageUrl}`
        : (wikiData?.thumbnailUrl || selectedPlace.imageUrl),
      description: wikiData?.extract || selectedPlace.description,
    });

    setSelectedPlace(null);
    // Keep the Add Place screen open so the user can continue adding multiple places to this same day
  };

  // ── Theme colors ────────────────────────────────────────────────────────────
  const colors = {
    bg: isDark ? '#0D1120' : '#FFFFFF',
    card: isDark ? 'rgba(20, 29, 48, 0.94)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E5E7EB',
    textPrimary: isDark ? '#E2E8F0' : '#111827',
    textSecondary: isDark ? '#8A99AD' : '#64748B',
    textMuted: isDark ? '#64748B' : '#9CA3AF',
    inputBg: isDark ? 'rgba(15, 23, 42, 0.8)' : '#FFFFFF',
    primaryBlue: '#1d4c7d',
    pillActiveBg: isDark ? 'rgba(29, 76, 125, 0.35)' : '#BFDBFE',
    pillActiveText: isDark ? '#93C5FD' : '#1d4c7d',
    pillInactiveBg: isDark ? 'rgba(255, 255, 255, 0.04)' : '#FFFFFF',
    badgeBg: isDark ? 'rgba(29, 76, 125, 0.22)' : '#EBF3FC',
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* ── TOP HEADER ────────────────────────────────────────────────────── */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          <View style={[styles.destinationPill, { backgroundColor: colors.badgeBg }]}>
            <Text style={[styles.destinationPillText, { color: colors.primaryBlue }]}>
              Day {targetDay} • {destination}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.headerDoneBtn, { backgroundColor: colors.primaryBlue }]}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <Ionicons name="checkmark-done" size={15} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.headerDoneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* ── TITLE SECTION ─────────────────────────────────────────────────── */}
        <View style={styles.titleSection}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Add a place</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Find places you'd like to visit on Day {targetDay}.
          </Text>
        </View>

        {/* ── SEARCH BAR ────────────────────────────────────────────────────── */}
        <View style={[styles.searchBarWrap, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}>
          <Ionicons name="search-outline" size={19} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.textPrimary }]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={`Search ${destination} places...`}
            placeholderTextColor={colors.textMuted}
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* ── BROWSE BY CATEGORY ────────────────────────────────────────────── */}
        <View style={styles.categorySection}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
            BROWSE BY CATEGORY
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.label;
              return (
                <TouchableOpacity
                  key={cat.label}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: isSelected ? colors.pillActiveBg : colors.pillInactiveBg,
                      borderColor: isSelected ? colors.primaryBlue : colors.cardBorder,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedCategory(cat.label)}
                >
                  <Ionicons
                    name={cat.icon}
                    size={16}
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

        {loadingPlaces ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="small" color={colors.primaryBlue} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Finding attractions in {destination}...
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.placesScrollContent, { paddingBottom: insets.bottom + 90 }]}
          >
            {/* ── POPULAR PLACES LIST ───────────────────────────────────────────── */}
            <View style={styles.placesListHeader}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                POPULAR PLACES ({places.length})
              </Text>
            </View>

            {places.map((place) => {
              const isAdded = dayActivities.some(
                (a) => a.title.trim().toLowerCase() === place.name.trim().toLowerCase()
              );

              return (
                <TouchableOpacity
                  key={place.id}
                  style={[
                    styles.placeCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: isAdded
                        ? isDark
                          ? 'rgba(16, 185, 129, 0.45)'
                          : '#A7F3D0'
                        : colors.cardBorder,
                    },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => handleSelectPlace(place)}
                >
                  {/* Left: Thumbnail Image */}
                  <ExpoImage
                    source={{ uri: place.imageUrl }}
                    style={styles.placeThumb}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={200}
                  />

                  {/* Middle: Place info */}
                  <View style={styles.placeInfo}>
                    <Text style={[styles.placeName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {place.name}
                    </Text>
                    <View style={styles.placeMetaRow}>
                      <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
                      <Text style={[styles.placeMetaText, { color: colors.textSecondary }]}>
                        {place.location}
                      </Text>
                      <Text style={[styles.bullet, { color: colors.textMuted }]}>•</Text>
                      <Ionicons name="star" size={12} color="#F59E0B" />
                      <Text style={[styles.ratingText, { color: colors.textPrimary }]}>
                        {place.rating != null ? place.rating.toFixed(1) : '—'}
                        {place.userRatingCount ? ` (${place.userRatingCount > 999 ? `${(place.userRatingCount / 1000).toFixed(1)}k` : place.userRatingCount})` : ''}
                      </Text>
                    </View>
                  </View>

                  {/* Right: Add or Added status */}
                  {isAdded ? (
                    <View
                      style={[
                        styles.addedBadge,
                        {
                          backgroundColor: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5',
                          borderColor: '#10B981',
                        },
                      ]}
                    >
                      <Ionicons name="checkmark-circle" size={13} color="#10B981" style={{ marginRight: 3 }} />
                      <Text style={styles.addedBadgeText}>Added</Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.addBtnCircle,
                        {
                          backgroundColor: isDark ? 'rgba(29, 76, 125, 0.35)' : '#EBF3FC',
                          borderColor: isDark ? 'rgba(147, 197, 253, 0.3)' : '#BFDBFE',
                        },
                      ]}
                    >
                      <Ionicons name="add" size={14} color={isDark ? '#93C5FD' : colors.primaryBlue} />
                      <Text style={[styles.addBtnText, { color: isDark ? '#93C5FD' : colors.primaryBlue }]}>Add</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}

            {places.length === 0 && (
              <View style={styles.emptyWrap}>
                <Ionicons name="compass-outline" size={42} color={colors.textMuted} />
                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No places found</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                  Try clearing your search query or selecting "All" categories.
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* ── FIXED BOTTOM CART BAR ────────────────────────────────────────── */}
        <View
          style={[
            styles.stickyBottomBar,
            {
              backgroundColor: isDark ? 'rgba(13, 17, 32, 0.96)' : 'rgba(255, 255, 255, 0.96)',
              borderTopColor: colors.cardBorder,
              paddingBottom: Math.max(insets.bottom, 10),
            },
          ]}
        >
          <View style={styles.stickyBottomLeft}>
            <Text style={[styles.stickyBottomDayTitle, { color: colors.textPrimary }]}>
              Day {targetDay} Itinerary
            </Text>
            <Text style={[styles.stickyBottomSubText, { color: colors.textSecondary }]}>
              {dayActivities.length} {dayActivities.length === 1 ? 'place' : 'places'} selected
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.stickyDoneBtn, { backgroundColor: colors.primaryBlue }]}
            onPress={() => router.back()}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark-done" size={16} color="#FFFFFF" style={{ marginRight: 5 }} />
            <Text style={styles.stickyDoneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* ── PLACE DETAIL & SCHEDULE MODAL (NON-SCROLLABLE COMPACT CARD) ─── */}
        <Modal
          visible={selectedPlace !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedPlace(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedPlace(null)}>
              <BlurView intensity={40} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            {selectedPlace && (
              <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
                {/* 0. Top Place Image Banner */}
                <View style={styles.modalImageWrapper}>
                  <ExpoImage
                    source={{
                      uri:
                        selectedPlace.imageUrl ||
                        getGenreFallbackImage(selectedPlace.category || 'General'),
                    }}
                    style={styles.modalImage}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={200}
                  />
                  <TouchableOpacity
                    onPress={() => setSelectedPlace(null)}
                    hitSlop={12}
                    style={styles.modalImageCloseBtn}
                    accessibilityLabel="Close place details"
                  >
                    <Ionicons name="close" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>

                <View style={styles.modalBody}>
                  {/* 1. Header: Place Title, Subtitle */}
                  <View style={styles.modalHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                        {selectedPlace.name}
                        {selectedPlace.location &&
                        !selectedPlace.name
                          .toLowerCase()
                          .includes(selectedPlace.location.toLowerCase())
                          ? `, ${selectedPlace.location.split(',')[0].trim()}`
                          : ''}
                      </Text>
                      <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                        Add to Day {targetDay} Schedule
                      </Text>
                    </View>
                  </View>

                  {/* 2. Soft Blue Information Box: About, Timings, Suggestions */}
                <View style={[styles.infoBox, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.16)' : '#F0F5FA', borderColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#E2E8F0' }]}>
                  <View style={styles.infoBoxHeader}>
                    <View style={styles.aboutBadge}>
                      <Ionicons name="globe-outline" size={15} color={isDark ? '#93C5FD' : '#1d4c7d'} />
                      <Text style={[styles.infoBoxTitle, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>About</Text>
                    </View>
                    {wikiLoading && <ActivityIndicator size="small" color={colors.primaryBlue} />}
                    {aboutText.length > 90 && (
                      <TouchableOpacity onPress={() => setShowFullAbout(!showFullAbout)} hitSlop={6}>
                        <Text style={[styles.readMoreText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
                          {showFullAbout ? 'Show less ▲' : 'Read more ▼'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text
                    style={[styles.infoBoxExtract, { color: isDark ? '#CBD5E1' : '#475569' }]}
                    numberOfLines={showFullAbout ? 6 : 2}
                  >
                    {aboutText}
                  </Text>

                  <View style={[styles.infoDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(29, 76, 125, 0.12)' }]} />

                  <View style={styles.infoMetaRow}>
                    <Ionicons name="time-outline" size={13.5} color={isDark ? '#93C5FD' : '#1d4c7d'} style={{ marginRight: 5 }} />
                    <Text style={[styles.infoMetaText, { color: colors.textPrimary }]}>
                      <Text style={{ fontWeight: '700' }}>Timings: </Text>
                      {selectedHours.openTime} – {selectedHours.closeTime}
                    </Text>
                  </View>

                  <View style={[styles.infoMetaRow, { marginTop: 4 }]}>
                    <Ionicons name="bulb-outline" size={13.5} color="#F59E0B" style={{ marginRight: 5 }} />
                    <Text style={[styles.infoMetaText, { color: colors.textPrimary }]} numberOfLines={2}>
                      <Text style={{ fontWeight: '700' }}>Suggestions: </Text>
                      {placeSuggestionText}
                    </Text>
                  </View>

                  {!!selectedPlace.imageAttribution && (
                    <View style={[styles.infoMetaRow, { marginTop: 4 }]}>
                      <Ionicons name="camera-outline" size={13.5} color={colors.textMuted} style={{ marginRight: 5 }} />
                      <Text style={[styles.infoMetaText, { color: colors.textSecondary }]} numberOfLines={1}>
                        <Text style={{ fontWeight: '700' }}>Photo: </Text>
                        {selectedPlace.imageAttribution}
                      </Text>
                    </View>
                  )}
                </View>

                {/* 3. Two Side-by-Side Selection Boxes: VISIT TIME & EST. DURATION */}
                <View style={styles.twoColumnRow}>
                  {/* Left: VISIT TIME */}
                  <View style={styles.columnBox}>
                    <Text style={[styles.columnLabel, { color: colors.textSecondary }]}>VISIT TIME</Text>
                    <TouchableOpacity
                      style={[styles.columnInput, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}
                      onPress={() => setTimePickerModalVisible(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.columnInputValue, { color: colors.textPrimary }]} numberOfLines={1}>
                        {selectedTime}
                      </Text>
                      <Ionicons name="time-outline" size={15} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  {/* Right: EST. DURATION */}
                  <View style={styles.columnBox}>
                    <Text style={[styles.columnLabel, { color: colors.textSecondary }]}>EST. DURATION</Text>
                    <TouchableOpacity
                      style={[styles.columnInput, { backgroundColor: colors.inputBg, borderColor: colors.cardBorder }]}
                      onPress={() => setDurationPickerModalVisible(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.columnInputValue, { color: colors.textPrimary }]} numberOfLines={1}>
                        {durationDisplay}
                      </Text>
                      <Ionicons name="hourglass-outline" size={15} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* 4. Warning if Outside Operating Hours */}
                {timingWarning && (
                  <View style={[styles.warningBox, { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2', borderColor: '#EF4444' }]}>
                    <Ionicons name="warning-outline" size={14} color="#EF4444" style={{ marginRight: 5 }} />
                    <Text style={[styles.warningText, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>
                      {timingWarning}
                    </Text>
                  </View>
                )}

                {/* 5. Solid Navy Blue Bottom Button */}
                <TouchableOpacity
                  style={[styles.confirmBtn, { backgroundColor: colors.primaryBlue, marginTop: 14 }]}
                  activeOpacity={0.85}
                  onPress={handleConfirmAddPlace}
                >
                  <Ionicons name="add-circle" size={19} color="#FFFFFF" style={{ marginRight: 7 }} />
                  <Text style={styles.confirmBtnText}>Add to Day {targetDay} Itinerary</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          </View>
        </Modal>

        {/* ── TIME PICKER SUB-MODAL ─────────────────────────────────────────── */}
        <Modal
          visible={timePickerModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setTimePickerModalVisible(false)}
        >
          <View style={styles.subModalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setTimePickerModalVisible(false)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            <View style={[styles.subModalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.subModalHeader}>
                <View>
                  <Text style={[styles.subModalTitle, { color: colors.textPrimary }]}>Select Visit Time</Text>
                  <Text style={[styles.subModalSubtitle, { color: colors.textSecondary }]}>
                    Operating: {selectedHours.openTime} – {selectedHours.closeTime}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setTimePickerModalVisible(false)} hitSlop={10}>
                  <Ionicons name="close" size={20} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              {/* Current time display with +/- 15 min steppers */}
              <View style={[styles.timeStepperBox, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.15)' : '#EFF6FF', borderColor: colors.cardBorder }]}>
                <TouchableOpacity
                  style={[styles.stepperBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                  onPress={() => handleShiftTime(-15)}
                >
                  <Ionicons name="remove" size={18} color={colors.textPrimary} />
                  <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>-15m</Text>
                </TouchableOpacity>

                <View style={{ alignItems: 'center' }}>
                  <Text style={[styles.stepperTimeValue, { color: colors.primaryBlue }]}>{selectedTime}</Text>
                  <Text style={{ fontSize: 10, color: colors.textMuted }}>15-min increments</Text>
                </View>

                <TouchableOpacity
                  style={[styles.stepperBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                  onPress={() => handleShiftTime(15)}
                >
                  <Ionicons name="add" size={18} color={colors.textPrimary} />
                  <Text style={[styles.stepperBtnText, { color: colors.textPrimary }]}>+15m</Text>
                </TouchableOpacity>
              </View>

              {/* Quick Slots */}
              <Text style={[styles.quickPickLabel, { color: colors.textSecondary }]}>QUICK PRESET SLOTS</Text>
              <View style={styles.presetGrid}>
                {[
                  '09:00 AM', '10:00 AM', '11:00 AM',
                  '12:30 PM', '02:00 PM', '03:30 PM',
                  '05:00 PM', '06:30 PM', '08:00 PM',
                ].map((timeSlot) => {
                  const isCur = selectedTime === timeSlot;
                  return (
                    <TouchableOpacity
                      key={timeSlot}
                      onPress={() => setSelectedTime(timeSlot)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: isCur ? colors.primaryBlue : isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9',
                          borderColor: isCur ? colors.primaryBlue : colors.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          {
                            color: isCur ? '#FFFFFF' : colors.textPrimary,
                            fontWeight: isCur ? '800' : '600',
                          },
                        ]}
                      >
                        {timeSlot}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Reset to First Free Slot button */}
              <TouchableOpacity
                style={[styles.resetSlotBtn, { borderColor: '#10B981', backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5' }]}
                onPress={() => {
                  const freeSlot = calculateFirstFreeSlot(
                    dayActivities,
                    customDurationMinutes,
                    selectedHours.openMinutes,
                    selectedHours.closeMinutes,
                    selectedGenre
                  );
                  setSelectedTime(freeSlot);
                }}
              >
                <Ionicons name="sparkles" size={14} color="#059669" style={{ marginRight: 6 }} />
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#059669' }}>
                  Reset to First Free Slot ({calculateFirstFreeSlot(dayActivities, customDurationMinutes, selectedHours.openMinutes, selectedHours.closeMinutes, selectedGenre)})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primaryBlue, marginTop: 14 }]}
                onPress={() => setTimePickerModalVisible(false)}
              >
                <Text style={styles.confirmBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* ── DURATION PICKER SUB-MODAL ─────────────────────────────────────── */}
        <Modal
          visible={durationPickerModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setDurationPickerModalVisible(false)}
        >
          <View style={styles.subModalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setDurationPickerModalVisible(false)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            <View style={[styles.subModalCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.subModalHeader}>
                <View>
                  <Text style={[styles.subModalTitle, { color: colors.textPrimary }]}>Select Duration</Text>
                  <Text style={[styles.subModalSubtitle, { color: colors.textSecondary }]}>
                    Wikipedia suggests: {suggestedDurationInfo?.label || '1 hr'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setDurationPickerModalVisible(false)} hitSlop={10}>
                  <Ionicons name="close" size={20} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              <View style={styles.durationChipsGrid}>
                {[
                  { label: '30 mins', mins: 30, hint: 'Quick stop' },
                  { label: '45 mins', mins: 45, hint: 'Brief visit' },
                  { label: '1 hour', mins: 60, hint: 'Standard' },
                  { label: '1.5 hours', mins: 90, hint: 'Recommended' },
                  { label: '2 hours', mins: 120, hint: 'Detailed' },
                  { label: '2.5 hours', mins: 150, hint: 'Extended' },
                  { label: '3 hours', mins: 180, hint: 'Half day' },
                  { label: '4 hours', mins: 240, hint: 'Full trip' },
                ].map((item) => {
                  const isCur = customDurationMinutes === item.mins;
                  return (
                    <TouchableOpacity
                      key={item.label}
                      onPress={() => {
                        setCustomDurationMinutes(item.mins);
                        setSelectedDuration(`${item.mins} min`);
                      }}
                      style={[
                        styles.durationChipItem,
                        {
                          backgroundColor: isCur ? colors.primaryBlue : isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9',
                          borderColor: isCur ? colors.primaryBlue : colors.cardBorder,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.durationChipLabel,
                          {
                            color: isCur ? '#FFFFFF' : colors.textPrimary,
                            fontWeight: isCur ? '800' : '600',
                          },
                        ]}
                      >
                        {item.label}
                      </Text>
                      <Text
                        style={[
                          styles.durationChipHint,
                          { color: isCur ? 'rgba(255,255,255,0.85)' : colors.textMuted },
                        ]}
                      >
                        {item.hint}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primaryBlue, marginTop: 14 }]}
                onPress={() => setDurationPickerModalVisible(false)}
              >
                <Text style={styles.confirmBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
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
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  topHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinationPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 16,
  },
  destinationPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  titleSection: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 3,
  },
  searchBarWrap: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 18,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  categorySection: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  categoryScroll: {
    gap: 8,
    paddingRight: 10,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  categoryPillText: {
    fontSize: 12,
  },
  placesListHeader: {
    marginBottom: 10,
  },
  loaderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 35,
    gap: 10,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '500',
  },
  placesScrollContent: {
    paddingBottom: 20,
  },
  placeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  placeThumb: {
    width: 58,
    height: 58,
    borderRadius: 12,
    marginRight: 12,
  },
  placeInfo: {
    flex: 1,
  },
  placeName: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 3,
  },
  placeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  placeMetaText: {
    fontSize: 11,
    marginLeft: 3,
    fontWeight: '500',
  },
  bullet: {
    marginHorizontal: 6,
    fontSize: 10,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 3,
  },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 45,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 240,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 26, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 24,
    borderWidth: 1,
    padding: 0,
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
  },
  modalImageWrapper: {
    width: '100%',
    height: 135,
    position: 'relative',
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    overflow: 'hidden',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalImageCloseBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  modalBody: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 14,
  },
  infoBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  aboutBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  infoBoxTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  readMoreText: {
    fontSize: 11,
    fontWeight: '700',
  },
  infoBoxExtract: {
    fontSize: 12,
    lineHeight: 17,
  },
  infoDivider: {
    height: 1,
    marginVertical: 8,
  },
  infoMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoMetaText: {
    fontSize: 11.5,
    flex: 1,
    lineHeight: 16,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 6,
  },
  columnBox: {
    flex: 1,
  },
  columnLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  columnInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  columnInputValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 6,
    marginBottom: 2,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  confirmBtn: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  subModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 26, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  subModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    elevation: 12,
  },
  subModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  subModalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  subModalSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  timeStepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  stepperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
  },
  stepperBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stepperTimeValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  quickPickLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11.5,
  },
  resetSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 4,
  },
  durationChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  durationChipItem: {
    width: '48%',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  durationChipLabel: {
    fontSize: 12,
  },
  durationChipHint: {
    fontSize: 9.5,
    fontWeight: '500',
    marginTop: 1,
  },
  headerDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  headerDoneBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  addedBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#10B981',
  },
  addBtnCircle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  addedSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  addedSectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addedCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  addedCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cartEmptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginBottom: 16,
  },
  cartEmptyText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },
  cartEmptyHint: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  addedListContainer: {
    gap: 8,
    marginBottom: 16,
  },
  addedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  addedItemThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 10,
  },
  addedItemThumbFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addedItemInfo: {
    flex: 1,
    marginRight: 8,
  },
  addedItemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  addedItemTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    flex: 1,
    marginRight: 6,
  },
  addedItemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  addedItemMeta: {
    fontSize: 11,
    fontWeight: '500',
  },
  removeActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  stickyBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  stickyBottomLeft: {
    flex: 1,
  },
  stickyBottomDayTitle: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  stickyBottomSubText: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  stickyDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
  },
  stickyDoneBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
