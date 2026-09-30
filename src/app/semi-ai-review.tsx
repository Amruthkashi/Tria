// src/app/semi-ai-review.tsx
// Semi-AI Mode: Step 3 - Review Selected Places Screen
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useSemiAiStore } from '@/stores/semiAiStore';
import {
  createTrip,
  generateSemiAiItinerary,
  SemiAiGenerationRequest,
  SemiAiFlightDto,
  SemiAiHotelDto,
  SemiAiBookingDto,
  SemiAiSelectedPlaceDto,
} from '@/services/tripApi';
import {
  getTodayDateString,
  getDefaultEndDateString,
  parseLocalDate,
} from '@/services/dateUtils';

export default function SemiAiReviewScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // Route params & Store state
  const tripContext = useSemiAiStore((s) => s.tripContext);
  const destination = (params.destination as string) || (tripContext?.destination ?? '');
  const tripName = (params.tripName as string) || `${destination} Vacation`;
  const numberOfDays = Number(params.numberOfDays) || 7;
  const startDate = (params.startDate as string) || getTodayDateString();
  const endDate = (params.endDate as string) || getDefaultEndDateString(numberOfDays, parseLocalDate(startDate));
  const budget = (params.budget as string) || (tripContext?.budget ?? 'Comfort');

  const selectedPlaces = useSemiAiStore((s) => s.selectedPlaces);
  const removeSelectedPlace = useSemiAiStore((s) => s.removeSelectedPlace);
  const setBackendTripId = useSemiAiStore((s) => s.setBackendTripId);
  const setGeneratedItinerary = useSemiAiStore((s) => s.setGeneratedItinerary);

  const [aiInfoVisible, setAiInfoVisible] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStep, setLoadingStep] = useState<string>('');

  // Unmount protection guard
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Format date range
  const formattedDates = `${startDate} to ${endDate}`;

  // Theme colors
  const colors = {
    bg: isDark ? '#080D1A' : '#F8FAFC',
    card: isDark ? 'rgba(20, 29, 48, 0.96)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    textPrimary: isDark ? '#F1F5F9' : '#0F172A',
    textSecondary: isDark ? '#94A3B8' : '#64748B',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    primaryBlue: '#1d4c7d',
    accentBlue: isDark ? '#60A5FA' : '#2563EB',
    badgeBg: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EBF3FC',
    badgeText: isDark ? '#93C5FD' : '#1d4c7d',
    dangerBg: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
    dangerText: '#EF4444',
  };

  const handleGenerateAi = async () => {
    if (isGenerating) return;

    if (selectedPlaces.length === 0) {
      Alert.alert('No Places Selected', 'Please select at least one place before generating an itinerary.');
      return;
    }

    setIsGenerating(true);
    setLoadingStep('Preparing trip context...');

    try {
      // Step 1: Ensure backend trip exists without creating duplicates
      const currentContext = useSemiAiStore.getState().tripContext;
      let tripId = currentContext?.backendTripId;

      if (!tripId) {
        setLoadingStep('Creating trip draft...');
        const newTrip = await createTrip({
          title: tripName || `${destination} Vacation`,
          destination: destination || (tripContext?.destination ?? ''),
          category: 'SEMI-AI ITINERARY',
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          totalDays: numberOfDays || 7,
          price: budget || undefined,
        });

        tripId = newTrip.id;
        setBackendTripId(tripId);
      }

      setLoadingStep('Organizing places with TRIA AI...');

      // Step 2: Map flights, hotel, transport from actual bookingDetails
      const booking = currentContext?.bookingDetails;

      const flights: SemiAiFlightDto[] = [];
      if (
        booking?.flight &&
        (booking.flight.flightNumber || booking.flight.airline || booking.flight.from || booking.flight.to)
      ) {
        const f = booking.flight;
        flights.push({
          type: 'Outbound',
          flightNumber: f.flightNumber || 'Flight',
          airline: f.airline || undefined,
          departureDate: startDate || undefined,
          departureTime: f.departure || undefined,
          departureAirport: f.from || undefined,
          arrivalDate: startDate || undefined,
          arrivalTime: f.arrival || undefined,
          arrivalAirport: f.to || undefined,
          durationMinutes: 0,
        });

        if (
          f.returnFlight &&
          (f.returnFlight.flightNumber || f.returnFlight.airline || f.returnFlight.from || f.returnFlight.to)
        ) {
          const rf = f.returnFlight;
          flights.push({
            type: 'Return',
            flightNumber: rf.flightNumber || 'Return Flight',
            airline: rf.airline || undefined,
            departureDate: endDate || undefined,
            departureTime: rf.departure || undefined,
            departureAirport: rf.from || undefined,
            arrivalDate: endDate || undefined,
            arrivalTime: rf.arrival || undefined,
            arrivalAirport: rf.to || undefined,
            durationMinutes: 0,
          });
        }
      }

      let hotel: SemiAiHotelDto | null = null;
      if (booking?.hotel && (booking.hotel.hotelName || booking.hotel.name || booking.hotel.location)) {
        const h = booking.hotel;
        hotel = {
          name: h.hotelName || h.name || 'Hotel',
          location: h.location || undefined,
          checkInDate: startDate || undefined,
          checkInTime: h.checkIn || undefined,
          checkOutDate: endDate || undefined,
          checkOutTime: h.checkOut || undefined,
        };
      }

      const bookings: SemiAiBookingDto[] = [];
      if (booking?.transport && (booking.transport.type || booking.transport.details || booking.transport.pickup)) {
        const t = booking.transport;
        bookings.push({
          id: 'transport-1',
          type: 'transport',
          title: t.type ? `${t.type} Transfer` : 'Local Transfer',
          location: t.pickup || t.dropoff || undefined,
          notes: t.details || undefined,
        });
      }

      // Step 3: Map selected places
      const placeDtos: SemiAiSelectedPlaceDto[] = selectedPlaces.map((p) => {
        let openingTime: string | undefined = undefined;
        let closingTime: string | undefined = undefined;

        if (p.timings && p.timings.includes('-')) {
          const parts = p.timings.split('-').map((s) => s.trim());
          if (parts.length === 2) {
            openingTime = parts[0];
            closingTime = parts[1];
          }
        }

        return {
          id: p.id,
          name: p.name,
          category: p.category || 'Attractions',
          location: p.location || '',
          latitude: p.latitude,
          longitude: p.longitude,
          estimatedVisitDurationMinutes: p.estimatedDurationMinutes || 90,
          openingTime,
          closingTime,
          rating: p.rating || 4.5,
          description: p.description || '',
          imageUrl: p.imageUrl || '',
          address: p.address || '',
        };
      });

      const requestPayload: SemiAiGenerationRequest = {
        trip: {
          title: tripName || `${destination} Vacation`,
          destination: destination || (tripContext?.destination ?? ''),
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          totalDays: numberOfDays || 7,
          budget: budget || undefined,
          travelers: 1,
        },
        flights,
        hotel,
        bookings,
        selectedPlaces: placeDtos,
      };

      setLoadingStep('Synthesizing routes and schedule...');
      const response = await generateSemiAiItinerary(tripId, requestPayload);

      if (!mountedRef.current) return;

      // Persist in store
      setGeneratedItinerary(response);

      // Navigate to generated itinerary screen
      router.push({
        pathname: '/semi-ai-itinerary',
        params: {
          tripId,
          destination,
          tripName,
          numberOfDays: String(numberOfDays),
          startDate,
          endDate,
        },
      } as any);
    } catch (err: any) {
      if (!mountedRef.current) return;

      console.error('Semi-AI Generation failed:', err);
      const status = err?.statusCode || err?.response?.status;
      let errorMessage = err?.message || 'Failed to generate itinerary with AI.';

      if (status === 503) {
        errorMessage =
          'The AI engine is currently unconfigured or unavailable on the server. Please check the backend GEMINI_API_KEY configuration.';
      } else if (status === 400) {
        errorMessage = `Generation constraint error: ${errorMessage}`;
      }

      Alert.alert(
        'Generation Failed',
        `${errorMessage}\n\nYour selected places have been preserved. You can adjust them or try again.`,
        [{ text: 'OK', style: 'default' }]
      );
    } finally {
      if (mountedRef.current) {
        setIsGenerating(false);
        setLoadingStep('');
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* ── TOP HEADER ────────────────────────────────────────────────────── */}
        <View style={[styles.headerBar, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
          <TouchableOpacity
            style={[
              styles.backButton,
              { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: isGenerating ? 0.4 : 1 },
            ]}
            onPress={() => router.back()}
            disabled={isGenerating}
            activeOpacity={0.7}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          <View style={[styles.stepBadge, { backgroundColor: colors.badgeBg }]}>
            <Text style={[styles.stepText, { color: colors.badgeText }]}>
              SEMI-AI BUILDER • STEP 3
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.addMoreHeaderBtn,
              { borderColor: colors.cardBorder, opacity: isGenerating ? 0.4 : 1 },
            ]}
            onPress={() => router.back()}
            disabled={isGenerating}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={15} color={colors.accentBlue} style={{ marginRight: 2 }} />
            <Text style={[styles.addMoreHeaderBtnText, { color: colors.accentBlue }]}>Add More</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 120 }]}
        >
          {/* ── TITLE SECTION ───────────────────────────────────────────────── */}
          <View style={styles.titleSection}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Review Places</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Confirm your chosen must-visit spots. AI will organize them into your {numberOfDays}-day schedule.
            </Text>
          </View>

          {/* ── TRIP SUMMARY CARD ───────────────────────────────────────────── */}
          <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.summaryTopRow}>
              <View style={styles.summaryTitleCol}>
                <Text style={[styles.summaryDestTitle, { color: colors.textPrimary }]}>{tripName}</Text>
                <Text style={[styles.summaryDates, { color: colors.textSecondary }]}>
                  {numberOfDays} Days • {formattedDates}
                </Text>
              </View>

              <View style={[styles.budgetBadge, { backgroundColor: colors.badgeBg }]}>
                <Ionicons name="wallet-outline" size={13} color={colors.badgeText} style={{ marginRight: 4 }} />
                <Text style={[styles.budgetText, { color: colors.badgeText }]}>
                  {budget === 'Budget' ? '💰 Budget' : budget === 'Comfort' ? '💳 Comfort' : budget === 'Luxury' ? '✨ Luxury' : `₹${budget}`}
                </Text>
              </View>
            </View>

            <View style={[styles.summaryDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]} />

            <View style={styles.summaryInfoRow}>
              <View style={styles.infoChip}>
                <Ionicons name="location" size={13} color={colors.primaryBlue} style={{ marginRight: 4 }} />
                <Text style={[styles.infoChipText, { color: colors.textSecondary }]}>{destination}</Text>
              </View>

              <View style={styles.infoChip}>
                <Ionicons name="calendar-outline" size={13} color={colors.primaryBlue} style={{ marginRight: 4 }} />
                <Text style={[styles.infoChipText, { color: colors.textSecondary }]}>{numberOfDays} Days</Text>
              </View>

              <View style={styles.infoChip}>
                <Ionicons name="bookmark" size={13} color={colors.accentBlue} style={{ marginRight: 4 }} />
                <Text style={[styles.infoChipText, { color: colors.accentBlue, fontWeight: '700' }]}>
                  {selectedPlaces.length} Places Picked
                </Text>
              </View>
            </View>
          </View>

          {/* ── SELECTED PLACES LIST ────────────────────────────────────────── */}
          <View style={styles.listHeaderRow}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              SELECTED PLACES ({selectedPlaces.length})
            </Text>
            {selectedPlaces.length > 0 && (
              <Text style={[styles.listSubtitle, { color: colors.textMuted }]}>
                Tap remove to unselect
              </Text>
            )}
          </View>

          {selectedPlaces.map((place, index) => (
            <View
              key={place.id}
              style={[styles.placeReviewCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            >
              <View style={styles.reviewIndexBadge}>
                <Text style={styles.reviewIndexText}>{index + 1}</Text>
              </View>

              <ExpoImage
                source={{ uri: place.imageUrl }}
                style={styles.reviewThumb}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={200}
              />

              <View style={styles.reviewInfoCol}>
                <Text style={[styles.reviewPlaceName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {place.name}
                </Text>

                <View style={styles.reviewMetaRow}>
                  <View style={[styles.reviewCatBadge, { backgroundColor: colors.badgeBg }]}>
                    <Text style={[styles.reviewCatText, { color: colors.badgeText }]}>{place.category}</Text>
                  </View>

                  <Text style={[styles.dotSep, { color: colors.textMuted }]}>•</Text>

                  <Ionicons name="time-outline" size={12} color={colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.reviewDurationText, { color: colors.textSecondary }]}>
                    {place.duration || '2 hours'}
                  </Text>
                </View>

                <View style={styles.reviewLocationRow}>
                  <Ionicons name="location-outline" size={12} color={colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.reviewLocationText, { color: colors.textSecondary }]} numberOfLines={1}>
                    {place.location}
                  </Text>
                </View>
              </View>

              {/* Remove button */}
              <TouchableOpacity
                style={[styles.removeBtn, { backgroundColor: colors.dangerBg }]}
                onPress={() => removeSelectedPlace(place.id)}
                activeOpacity={0.7}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={16} color={colors.dangerText} />
              </TouchableOpacity>
            </View>
          ))}

          {selectedPlaces.length === 0 && (
            <View style={styles.emptyWrap}>
              <Ionicons name="bookmark-outline" size={48} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No places selected</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                You haven't selected any places yet. Go back to pick your favorite spots.
              </Text>
              <TouchableOpacity
                style={[styles.goBackBtn, { backgroundColor: colors.primaryBlue }]}
                onPress={() => router.back()}
                activeOpacity={0.85}
              >
                <Ionicons name="arrow-back" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.goBackBtnText}>Back to Pick Places</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── AI SCHEDULING NOTICE BOX ────────────────────────────────────── */}
          {selectedPlaces.length > 0 && (
            <View style={[styles.aiNoticeCard, { backgroundColor: colors.badgeBg, borderColor: colors.cardBorder }]}>
              <View style={styles.aiNoticeHeader}>
                <Ionicons name="sparkles" size={18} color={colors.accentBlue} style={{ marginRight: 6 }} />
                <Text style={[styles.aiNoticeTitle, { color: colors.accentBlue }]}>How Semi-AI Works</Text>
              </View>
              <Text style={[styles.aiNoticeText, { color: colors.textSecondary }]}>
                TRIA's AI will cluster these {selectedPlaces.length} places geographically, check opening hours, allocate
                comfortable travel times, and generate a balanced day-by-day itinerary.
              </Text>
            </View>
          )}
        </ScrollView>

        {/* ── STICKY BOTTOM ACTIONS ─────────────────────────────────────────── */}
        <View
          style={[
            styles.bottomStickyBar,
            {
              backgroundColor: isDark ? 'rgba(8, 13, 26, 0.97)' : 'rgba(255, 255, 255, 0.97)',
              borderTopColor: colors.cardBorder,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.bottomAddMoreBtn,
              { borderColor: colors.cardBorder, backgroundColor: colors.card, opacity: isGenerating ? 0.4 : 1 },
            ]}
            onPress={() => router.back()}
            disabled={isGenerating}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={16} color={colors.textPrimary} style={{ marginRight: 4 }} />
            <Text style={[styles.bottomAddMoreText, { color: colors.textPrimary }]}>Add More</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.generateAiBtn,
              {
                backgroundColor: selectedPlaces.length > 0 ? colors.primaryBlue : isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                opacity: selectedPlaces.length > 0 && !isGenerating ? 1 : isGenerating ? 0.85 : 0.6,
              },
            ]}
            onPress={handleGenerateAi}
            disabled={selectedPlaces.length === 0 || isGenerating}
            activeOpacity={0.85}
          >
            {isGenerating ? (
              <>
                <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={[styles.generateAiBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
                  {loadingStep || 'Generating Itinerary...'}
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="sparkles"
                  size={16}
                  color={selectedPlaces.length > 0 ? '#FFFFFF' : colors.textMuted}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.generateAiBtnText,
                    { color: selectedPlaces.length > 0 ? '#FFFFFF' : colors.textMuted },
                  ]}
                >
                  Generate AI Itinerary 🪄
                </Text>
              </>
            )}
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
  stepBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  stepText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  addMoreHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  addMoreHeaderBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  titleSection: {
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  summaryCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitleCol: {
    flex: 1,
    marginRight: 8,
  },
  summaryDestTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  summaryDates: {
    fontSize: 12,
    marginTop: 2,
  },
  budgetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  budgetText: {
    fontSize: 12,
    fontWeight: '800',
  },
  summaryDivider: {
    height: 1,
    marginVertical: 12,
  },
  summaryInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listHeaderRow: {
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
  listSubtitle: {
    fontSize: 11,
    fontWeight: '500',
  },
  placeReviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  reviewIndexBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  reviewIndexText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  reviewThumb: {
    width: 58,
    height: 58,
    borderRadius: 12,
  },
  reviewInfoCol: {
    flex: 1,
    marginLeft: 10,
    marginRight: 6,
  },
  reviewPlaceName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  reviewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  reviewCatBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  reviewCatText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  dotSep: {
    marginHorizontal: 4,
    fontSize: 10,
  },
  reviewDurationText: {
    fontSize: 11,
    fontWeight: '500',
  },
  reviewLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reviewLocationText: {
    fontSize: 11,
    flexShrink: 1,
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  goBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  goBackBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  aiNoticeCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  aiNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  aiNoticeTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  aiNoticeText: {
    fontSize: 12,
    lineHeight: 17,
  },
  bottomStickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  bottomAddMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  bottomAddMoreText: {
    fontSize: 13,
    fontWeight: '700',
  },
  generateAiBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
  },
  generateAiBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
