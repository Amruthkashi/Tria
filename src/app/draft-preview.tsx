import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  Alert,
  TextInput,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useItineraryStore, type ActivityItem } from '@/stores/itineraryStore';
import { useTripStore } from '@/stores/tripStore';
import {
  restoreItineraryFromData,
  getTrip,
  getCategories,
  type CategoryDto,
  type TripStatus,
} from '@/services/tripApi';
import {
  getTodayDateString,
  getDefaultEndDateString,
  toLocalDateString,
  parseLocalDate,
  parseOptionalDate,
} from '@/services/dateUtils';
import { CalendarPickerModal } from '@/components/ui/CalendarPickerModal';
import {
  DayScheduleItem,
  parseTimeToMinutes,
  minutesToTimeString,
  formatTravelTime,
  isTransportActivity,
} from '@/services/timelineValidator';
import {
  validateAndResolveItinerary,
  buildCanonicalDraftPreview,
  CanonicalDayInput,
  DraftItinerary,
  DraftPreviewResult,
  ItineraryDay,
  TimelineDisplayItem,
} from '@/services/timelineService';
import { useSemiAiStore } from '@/stores/semiAiStore';
import { API_BASE_URL } from '@/lib/api';
import {
  validateManualItinerary,
  fixManualItinerary,
  type ManualModeValidationResult,
  type ManualModeValidationIssue,
} from '@/services/validationApi';
import { useContextualAiStore } from '@/stores/contextualAiStore';
import { ContextualActivityAiPanel } from '@/components/ai/ContextualActivityAiPanel';
import { PlaceDetailsModal } from '@/components/places/PlaceDetailsModal';
import { ContextualUndoBanner } from '@/components/ai/ContextualUndoBanner';
import { useLeaveItineraryGuard } from '@/hooks/useLeaveItineraryGuard';
import { LeaveItineraryModal } from '@/components/navigation/LeaveItineraryModal';
import { ActivityActionMenuModal } from '@/components/itinerary/ActivityActionMenuModal';
import { DeleteActivityConfirmModal } from '@/components/itinerary/DeleteActivityConfirmModal';
import { MoveSameDayModal } from '@/components/itinerary/MoveSameDayModal';
import { SwapAnotherDayModal } from '@/components/itinerary/SwapAnotherDayModal';
import { SemiAiDayDto, SemiAiActivityDto } from '@/services/tripApi';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function DraftPreviewScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // Params passed from Day-by-Day (Step 3)
  const tripNameParam = (params.tripName as string) || 'Trip Itinerary';
  const destinationParam = (params.destination as string) || 'Goa';
  const numDaysParam = Number(params.numberOfDays) || 7;
  const rawStartDate = params.startDate ? String(params.startDate) : '';
  const rawEndDate = params.endDate ? String(params.endDate) : '';
  const startDateParam = rawStartDate;
  const endDateParam = rawEndDate;
  const budgetParam = (params.budget as string) || '50,000';
  const bookingDetailsParam = (params.bookingDetails as string) || '';
  // planningMode — 'manual' shows the 🤖 Validate with AI button; other modes do not
  const planningMode = (params.mode as string) || '';

  // Stores
  const itinerary = useItineraryStore((s) => s.itinerary);
  const addTrip = useTripStore((s) => s.addTrip);
  const updateTrip = useTripStore((s) => s.updateTrip);
  const activeRole = useAuthStore((s) => s.activeRole);
  const isNormalUser = activeRole === 'user';
  const openContextualAi = useContextualAiStore((s) => s.openContextualAi);
  const selectedCardId = useContextualAiStore((s) => s.selectedCardId);
  const setSelectedCardId = useContextualAiStore((s) => s.setSelectedCardId);
  const isPlaceDetailsOpen = useContextualAiStore((s) => s.isPlaceDetailsOpen);
  const selectedPlaceDetails = useContextualAiStore((s) => s.selectedPlaceDetails);
  const openPlaceDetails = useContextualAiStore((s) => s.openPlaceDetails);
  const closePlaceDetails = useContextualAiStore((s) => s.closePlaceDetails);

  const existingTrip = useMemo(() => {
    if (!params.tripId) return null;
    return (
      useTripStore.getState().upcomingTrips.find((t) => t.id === String(params.tripId)) || null
    );
  }, [params.tripId]);

  const [persistedTotalDays, setPersistedTotalDays] = useState<number | null>(() => existingTrip?.totalDays || null);

  useEffect(() => {
    if (existingTrip?.totalDays) {
      setPersistedTotalDays(existingTrip.totalDays);
    }
  }, [existingTrip]);

  // Restore itinerary if opened with tripId and store does not hold this trip
  useEffect(() => {
    if (params.tripId) {
      let isCancelled = false;
      const tripIdStr = String(params.tripId);

      const restoreForTrip = async () => {
        const currentUserId = useAuthStore.getState().user?.id;
        let trip = useTripStore.getState().upcomingTrips.find((t) => t.id === tripIdStr);

        // Guard: If trip is cached locally and owned by someone else, redirect to manage-trip
        if (trip && trip.ownerId && currentUserId && trip.ownerId !== currentUserId) {
          router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });
          return;
        }

        const storeTripId = useItineraryStore.getState().tripId;
        const currentItinerary = useItineraryStore.getState().itinerary;
        const currentKeys = Object.keys(currentItinerary);
        const hasExistingActivities = currentKeys.some(
          (k) => (currentItinerary[Number(k)] || []).length > 0
        );

        // If the store already holds activities for THIS tripId and user is confirmed owner, preserve them
        if (storeTripId === tripIdStr && hasExistingActivities && trip?.ownerId === currentUserId) {
          return;
        }

        if (!trip || !trip.itineraryData || !trip.ownerId) {
          try {
            const remote = await getTrip(tripIdStr);
            if (remote && !isCancelled) {
              // Guard: If remote trip is owned by someone else, redirect to manage-trip
              if (remote.ownerId && currentUserId && remote.ownerId !== currentUserId) {
                router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });
                return;
              }

              if (storeTripId === tripIdStr && hasExistingActivities) {
                return;
              }

              if (remote.totalDays) {
                setPersistedTotalDays(remote.totalDays);
              }
              if (remote.startDate && !params.startDate) {
                const s = parseOptionalDate(remote.startDate);
                setPublishStartDate(s);
                const dur = remote.totalDays || numDaysParam || 1;
                if (s && dur > 0) {
                  setPublishEndDate(new Date(s.getFullYear(), s.getMonth(), s.getDate() + dur - 1));
                }
              }
              if (remote.price) {
                const d = remote.price.replace(/[^\d]/g, '');
                if (d) setPackagePriceInput(d);
              }
              if (remote.title) {
                setPackageNameInput(remote.title);
              }
              const restored = restoreItineraryFromData(remote.itineraryData);
              useItineraryStore.getState().loadSavedItinerary(
                remote.destination || destinationParam,
                remote.totalDays || numDaysParam,
                restored,
                {},
                tripIdStr
              );
              return;
            }
          } catch (e) {
            console.error('Failed to fetch remote trip in draft-preview:', e);
          }
        }

        if (isCancelled) return;

        if (trip?.itineraryData) {
          if (trip.totalDays) {
            setPersistedTotalDays(trip.totalDays);
          }
          if (trip.startDate && !params.startDate) {
            const s = parseOptionalDate(trip.startDate);
            setPublishStartDate(s);
            const dur = trip.totalDays || numDaysParam || 1;
            if (s && dur > 0) {
              setPublishEndDate(new Date(s.getFullYear(), s.getMonth(), s.getDate() + dur - 1));
            }
          }
          if (trip.price) {
            const d = trip.price.replace(/[^\d]/g, '');
            if (d) setPackagePriceInput(d);
          }
          if (trip.title) {
            setPackageNameInput(trip.title);
          }
          const restored = restoreItineraryFromData(trip.itineraryData);
          useItineraryStore.getState().loadSavedItinerary(
            trip.destination || destinationParam,
            trip.totalDays || numDaysParam,
            restored,
            {},
            tripIdStr
          );
        }
      };

      restoreForTrip();
      return () => {
        isCancelled = true;
      };
    }
  }, [params.tripId]);

  // Navigation to Day-by-Day planner
  const handleGoToDayPlanner = () => {
    router.push({
      pathname: '/day-by-day',
      params: {
        tripId: params.tripId as string,
        tripName: tripNameParam,
        destination: destinationParam,
        startDate: startDateParam,
        endDate: endDateParam,
        numberOfDays: String(numDaysParam),
        budget: budgetParam,
        bookingDetails: bookingDetailsParam,
      },
    } as any);
  };

  // Parse booking details
  const parsedBookings = useMemo(() => {
    try {
      if (!bookingDetailsParam) return null;
      return JSON.parse(bookingDetailsParam);
    } catch {
      return null;
    }
  }, [bookingDetailsParam]);

  const semiAiItinerary = useSemiAiStore((s) => s.generatedItinerary);

  // Synchronize generated itinerary from Semi-AI store if itineraryStore is currently empty or missing days
  useEffect(() => {
    if (semiAiItinerary?.days && semiAiItinerary.days.length > 0) {
      const currentStore = useItineraryStore.getState().itinerary;
      const storeTripId = useItineraryStore.getState().tripId;
      const currentTripId = (params.tripId as string) || null;
      const hasAnyActs = Object.values(currentStore).some((acts) => acts && acts.length > 0);
      const hasAllDays = semiAiItinerary.days.every((d) => {
        const acts = currentStore[d.dayNumber];
        return Array.isArray(acts) && acts.length > 0;
      });

      if (!hasAnyActs || (currentTripId && storeTripId !== currentTripId) || !hasAllDays) {
        const initialMap: Record<number, ActivityItem[]> = {};
        semiAiItinerary.days.forEach((d) => {
          initialMap[d.dayNumber] = (d.activities || []).map((a, i) => {
            const startMin = a.startTime ? parseTimeToMinutes(a.startTime) : 600;
            const endMin = a.endTime ? parseTimeToMinutes(a.endTime) : startMin + (a.durationMinutes || 60);
            return {
              id: a.id || `act-d${d.dayNumber}-${i + 1}`,
              title: a.title,
              time: a.startTime || minutesToTimeString(startMin),
              endTime: a.endTime || minutesToTimeString(endMin),
              startMinutes: startMin,
              endMinutes: endMin,
              durationMinutes: a.durationMinutes || 60,
              duration: a.durationMinutes >= 60 ? `${(a.durationMinutes / 60).toFixed(1).replace('.0', '')} hrs` : `${a.durationMinutes} mins`,
              location: a.location,
              imageUrl: a.imageUrl,
              description: a.description,
              genre: (a.category as any) || 'General',
              icon: (a as any).icon || 'location-outline',
              travelTimeMinutes: a.travelTimeMinutes || 0,
              isAiAdded: a.isAiAdded,
            } as ActivityItem;
          });
        });
        useItineraryStore.getState().loadSavedItinerary(
          destinationParam || (semiAiItinerary as any).destination || 'Destination',
          semiAiItinerary.days.length,
          initialMap,
          {},
          (params.tripId as string) || null
        );
      }
    }
  }, [semiAiItinerary, destinationParam, params.tripId]);

  // ── Prepare Draft Payload & Run Engine ──────────────────────────────────────
  const draftResult: DraftPreviewResult = useMemo(() => {
    // 1. Build canonical days directly from the authoritative itinerary data
    const canonicalDays: CanonicalDayInput[] = [];

    // Determine total days count
    const totalDaysCount = Math.max(
      numDaysParam,
      semiAiItinerary?.days?.length || 0,
      Object.keys(itinerary).length
    ) || 1;

    for (let d = 1; d <= totalDaysCount; d++) {
      let activities = itinerary[d];
      if ((!activities || activities.length === 0) && semiAiItinerary?.days) {
        const foundDay = semiAiItinerary.days.find((day) => day.dayNumber === d);
        if (foundDay?.activities) {
          activities = foundDay.activities as any;
        }
      }
      activities = activities || [];
      const validActs = activities.filter((act) => !isTransportActivity(act));

      canonicalDays.push({
        dayNumber: d,
        activities: validActs.map((act) => ({
          ...act,
          id: act.id,
          title: act.title,
          time: act.time || act.startTime,
          startTime: act.startTime || act.time,
          endTime: act.endTime,
          durationMinutes: act.durationMinutes,
          travelTimeMinutes: act.travelTimeMinutes || 0,
          location: act.location,
          imageUrl: act.imageUrl,
          description: act.description,
          genre: act.genre || act.category,
          category: act.category || act.genre,
        })),
      });
    }

    // 2. Normalize flight & hotel bookings
    const rawFlights = parsedBookings?.flights || (parsedBookings?.flight ? [parsedBookings.flight] : []);
    const flights = Array.isArray(rawFlights) ? rawFlights : [];

    const rawHotels = parsedBookings?.hotels || (parsedBookings?.hotel ? [parsedBookings.hotel] : []);
    const hotels = (Array.isArray(rawHotels) ? rawHotels : []).map((h: any) => ({
      hotelName: h?.hotelName || h?.name || 'Hotel',
      name: h?.hotelName || h?.name || 'Hotel',
      ...h,
    }));

    return buildCanonicalDraftPreview({
      destination: destinationParam,
      startDate: startDateParam,
      endDate: endDateParam,
      budget: budgetParam,
      bookings: {
        flights,
        hotels,
        transport: parsedBookings?.transport,
      },
      days: canonicalDays,
    });
  }, [
    itinerary,
    semiAiItinerary,
    numDaysParam,
    destinationParam,
    startDateParam,
    endDateParam,
    budgetParam,
    parsedBookings,
  ]);

  // ── Conflicts & Timing Adjustments ──────────────────────────────────────────
  const [showConflictDetails, setShowConflictDetails] = useState(false);

  const adjustments = useMemo(() => {
    return (draftResult.shield.conflictsFixedLog || []).filter(
      (log) => !log.toLowerCase().includes('no timing conflicts detected')
    );
  }, [draftResult.shield.conflictsFixedLog]);

  const hasAdjustments = adjustments.length > 0;

  // ── AI Validation State (Manual Mode only) ──────────────────────────────────
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<ManualModeValidationResult | null>(null);
  const [validationSheetVisible, setValidationSheetVisible] = useState(false);

  // ── Naming Modals State ─────────────────────────────────────────────────────
  // 1. Move to Draft Modal
  const [draftModalVisible, setDraftModalVisible] = useState(false);
  const [draftNameInput, setDraftNameInput] = useState(
    tripNameParam.toLowerCase().includes('draft')
      ? tripNameParam
      : tripNameParam !== 'Trip Itinerary'
      ? `${tripNameParam} Draft`
      : `${destinationParam} Vacation Draft`
  );

  // 2. Accept & Publish Modal
  const [publishModalVisible, setPublishModalVisible] = useState(false);
  const [packageNameInput, setPackageNameInput] = useState(
    tripNameParam.toLowerCase().includes('package')
      ? tripNameParam
      : tripNameParam !== 'Trip Itinerary'
      ? `${tripNameParam.replace(/\s*draft/i, '')} Tour Package`
      : `${destinationParam} Complete Tour Package`
  );

  // ── Package Details Confirmation State (Publishing Step) ───────────────────
  const itineraryTotalDays = useMemo(() => {
    if (persistedTotalDays && persistedTotalDays > 0) {
      return persistedTotalDays;
    }
    if (existingTrip?.totalDays && existingTrip.totalDays > 0) {
      return existingTrip.totalDays;
    }
    if (draftResult?.statistics?.totalDays && draftResult.statistics.totalDays > 0) {
      return draftResult.statistics.totalDays;
    }
    if (draftResult?.days?.length && draftResult.days.length > 0) {
      return draftResult.days.length;
    }
    return numDaysParam > 0 ? numDaysParam : 1;
  }, [persistedTotalDays, existingTrip?.totalDays, draftResult?.statistics?.totalDays, draftResult?.days?.length, numDaysParam]);

  const [publishStartDate, setPublishStartDate] = useState<Date | null>(() => {
    return (
      parseOptionalDate(params.startDate) ||
      (existingTrip?.startDate ? parseOptionalDate(existingTrip.startDate) : null)
    );
  });
  const [publishEndDate, setPublishEndDate] = useState<Date | null>(() => {
    const s =
      parseOptionalDate(params.startDate) ||
      (existingTrip?.startDate ? parseOptionalDate(existingTrip.startDate) : null);
    const dur = existingTrip?.totalDays || (numDaysParam > 0 ? numDaysParam : 1);
    if (s && dur > 0) {
      return new Date(s.getFullYear(), s.getMonth(), s.getDate() + dur - 1);
    }
    return (
      parseOptionalDate(params.endDate) ||
      (existingTrip?.endDate ? parseOptionalDate(existingTrip.endDate) : null)
    );
  });

  useEffect(() => {
    if (publishStartDate && itineraryTotalDays > 0) {
      const calculatedEnd = new Date(
        publishStartDate.getFullYear(),
        publishStartDate.getMonth(),
        publishStartDate.getDate() + itineraryTotalDays - 1
      );
      if (
        !publishEndDate ||
        publishEndDate.getFullYear() !== calculatedEnd.getFullYear() ||
        publishEndDate.getMonth() !== calculatedEnd.getMonth() ||
        publishEndDate.getDate() !== calculatedEnd.getDate()
      ) {
        setPublishEndDate(calculatedEnd);
      }
    }
  }, [publishStartDate, itineraryTotalDays]);

  const [packagePriceInput, setPackagePriceInput] = useState<string>(() => {
    if (existingTrip?.price) {
      const d = existingTrip.price.replace(/[^\d]/g, '');
      if (d) return d;
    }
    if (budgetParam) {
      const d = budgetParam.replace(/[^\d]/g, '');
      if (d) return d;
    }
    return '50000';
  });

  const [calendarPickerVisible, setCalendarPickerVisible] = useState(false);
  const [normalUserDatePickerVisible, setNormalUserDatePickerVisible] = useState(false);

  // Categories for package publishing
  const [availableCategories, setAvailableCategories] = useState<CategoryDto[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);

  useEffect(() => {
    let isMounted = true;
    getCategories()
      .then((cats) => {
        if (isMounted && Array.isArray(cats)) {
          setAvailableCategories(cats);
        }
      })
      .catch((err) => {
        console.warn('Failed to load categories in draft-preview:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (existingTrip?.categoryIds && existingTrip.categoryIds.length > 0) {
      setSelectedCategoryIds(existingTrip.categoryIds);
    } else if (existingTrip?.categories && existingTrip.categories.length > 0) {
      setSelectedCategoryIds(existingTrip.categories.map((c) => c.id));
    }
  }, [existingTrip]);

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const parsedPriceNumber = useMemo(() => {
    const n = Number(packagePriceInput.replace(/[^\d]/g, ''));
    return isNaN(n) ? 0 : n;
  }, [packagePriceInput]);

  const isPriceValid = parsedPriceNumber > 0;

  const computedDurationDays = useMemo(() => {
    if (!publishStartDate || !publishEndDate) return 0;
    const s = new Date(
      publishStartDate.getFullYear(),
      publishStartDate.getMonth(),
      publishStartDate.getDate()
    ).getTime();
    const e = new Date(
      publishEndDate.getFullYear(),
      publishEndDate.getMonth(),
      publishEndDate.getDate()
    ).getTime();
    const diff = e - s;
    if (diff < 0) return 0;
    return Math.round(diff / (1000 * 60 * 60 * 24)) + 1;
  }, [publishStartDate, publishEndDate]);

  const areDatesValid = !!(
    publishStartDate &&
    publishEndDate &&
    computedDurationDays === itineraryTotalDays
  );

  const isPublishFormValid =
    packageNameInput.trim().length > 0 &&
    isPriceValid &&
    areDatesValid &&
    selectedCategoryIds.length >= 1;

  const formatSummaryDate = (date: Date): string => {
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  // ── Finalizing Trip Loading Modal State & Animations ───────────────────────
  const [finalizingVisible, setFinalizingVisible] = useState(false);
  const [isDraftSaving, setIsDraftSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(15);
  const [loadingStageText, setLoadingStageText] = useState('Validating itinerary package...');

  const rocketTranslateY = useSharedValue(0);
  const rocketScale = useSharedValue(1);

  useEffect(() => {
    if (finalizingVisible) {
      rocketTranslateY.value = withRepeat(
        withTiming(-12, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
      rocketScale.value = withRepeat(
        withTiming(1.08, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      rocketScale.value = 1;
      rocketTranslateY.value = 0;
    }
  }, [finalizingVisible]);

  const animatedRocketStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: rocketScale.value },
      { translateY: rocketTranslateY.value },
    ],
  }));

  // Common Trip Data Helper
  const buildTripData = (
    status: 'Draft' | 'Published' | 'Saved',
    chosenTitle: string,
    publishOverrides?: {
      price?: string;
      startDate?: string;
      endDate?: string;
      totalDays?: number;
      categoryIds?: string[];
    }
  ) => {
    const rawHotel = parsedBookings?.hotels?.[0] || parsedBookings?.hotel;
    const primaryHotel = rawHotel?.hotelName || rawHotel?.name || 'Boutique Hotel';

    const rawFlight = parsedBookings?.flights?.[0] || parsedBookings?.flight;
    const primaryFlight = rawFlight?.airline
      ? `${rawFlight.airline} ${rawFlight.flightNumber || ''}`.trim()
      : undefined;

    const coverImage =
      draftResult.days[0]?.activities.find((a) => a.activity?.imageUrl)?.activity?.imageUrl ||
      'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg/400px-Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg';

    const rawFlights = parsedBookings?.flights || (parsedBookings?.flight ? [parsedBookings.flight] : []);
    const flights = Array.isArray(rawFlights) ? rawFlights : [];

    const rawHotels = parsedBookings?.hotels || (parsedBookings?.hotel ? [parsedBookings.hotel] : []);
    const hotels = (Array.isArray(rawHotels) ? rawHotels : []).map((h: any) => ({
      hotelName: h?.hotelName || h?.name || 'Hotel',
      name: h?.hotelName || h?.name || 'Hotel',
      ...h,
    }));

    const finalStartDate =
      publishOverrides?.startDate !== undefined
        ? publishOverrides.startDate
        : startDateParam;
    const finalEndDate =
      publishOverrides?.endDate !== undefined
        ? publishOverrides.endDate
        : endDateParam;
    const finalTotalDays =
      publishOverrides?.totalDays !== undefined
        ? publishOverrides.totalDays
        : itineraryTotalDays;
    const finalPrice =
      status === 'Saved'
        ? ''
        : publishOverrides?.price !== undefined
        ? publishOverrides.price
        : (draftResult.statistics.totalCost || '₹50,000');

    const itineraryDataToSave = {
      ...draftResult,
      bookings: {
        destination: destinationParam,
        startDate: finalStartDate,
        endDate: finalEndDate,
        budget: budgetParam,
        flights,
        hotels,
        transport: parsedBookings?.transport,
      },
    };

    return {
      title: chosenTitle.trim(),
      destination: destinationParam,
      category:
        status === 'Draft'
          ? 'DRAFT ITINERARY'
          : status === 'Saved'
          ? 'MY TRIP'
          : 'PUBLISHED PACKAGE',
      duration: `${finalTotalDays} Days`,
      totalDays: finalTotalDays,
      startDate: finalStartDate,
      endDate: finalEndDate,
      dates:
        finalStartDate && finalEndDate
          ? `${finalStartDate} – ${finalEndDate}`
          : `${draftResult.days[0]?.formattedDate.split(',')[0] || 'Day 1'} – ${
              draftResult.days[draftResult.days.length - 1]?.formattedDate.split(',')[0] || ''
            }`,
      group: 'Solo / Group Adventure',
      price: finalPrice,
      hotel: primaryHotel,
      flight: primaryFlight,
      image: coverImage,
      status,
      itineraryData: itineraryDataToSave,
      categoryIds:
        publishOverrides?.categoryIds !== undefined
          ? publishOverrides.categoryIds
          : selectedCategoryIds.length > 0
          ? selectedCategoryIds
          : undefined,
    };
  };

  // Leave Itinerary Protection (Phase 5)
  const leaveGuard = useLeaveItineraryGuard({
    onSaveAndExit: async () => {
      const tripData = buildTripData('Draft', tripNameParam || `${destinationParam} Vacation Draft`);
      if (params.tripId) {
        await updateTrip(params.tripId as string, {
          title: tripNameParam || `${destinationParam} Vacation Draft`,
          status: 'Draft',
          itineraryData: tripData.itineraryData,
        });
      } else {
        await addTrip(tripData);
      }
    },
  });

  // Action Menu & Modals State (Phase 5)
  const [actionMenuAct, setActionMenuAct] = useState<{ id: string; title: string; day: number } | null>(null);
  const [actionMenuVisible, setActionMenuVisible] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [moveSameDayVisible, setMoveSameDayVisible] = useState(false);
  const [swapAnotherDayVisible, setSwapAnotherDayVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);

  const allDaysForSwap: SemiAiDayDto[] = useMemo(() => {
    return draftResult.days.map((d) => {
      const acts = (itinerary[d.day] || []).filter((a) => !isTransportActivity(a));
      return {
        dayNumber: d.day,
        date: d.date,
        title: d.formattedDate || d.date || `Day ${d.day}`,
        activities: acts.map((a) => ({
          id: String(a.id),
          type: 'activity',
          title: a.title,
          category: a.genre || 'Attraction',
          startTime: a.time,
          endTime: a.endTime || a.time,
          durationMinutes: a.durationMinutes || 60,
          travelTimeMinutes: a.travelTimeMinutes || 0,
          location: a.location,
          latitude: a.latitude,
          longitude: a.longitude,
          imageUrl: a.imageUrl,
          description: a.description,
          isFixed: Boolean((a as any).isFixed),
        })),
      };
    });
  }, [draftResult.days, itinerary]);

  const currentDayActsForMove: SemiAiActivityDto[] = useMemo(() => {
    if (!actionMenuAct) return [];
    const acts = (itinerary[actionMenuAct.day] || []).filter((a) => !isTransportActivity(a));
    return acts.map((a) => ({
      id: String(a.id),
      type: 'activity',
      title: a.title,
      category: a.genre || 'Attraction',
      startTime: a.time,
      endTime: a.endTime || a.time,
      durationMinutes: a.durationMinutes || 60,
      travelTimeMinutes: a.travelTimeMinutes || 0,
      location: a.location,
      latitude: a.latitude,
      longitude: a.longitude,
      imageUrl: a.imageUrl,
      description: a.description,
      isFixed: Boolean((a as any).isFixed),
    }));
  }, [actionMenuAct, itinerary]);

  const mapBackendActsToStore = (backendActs: any[], dayNum: number): ActivityItem[] => {
    const cDayActs = ((useItineraryStore.getState().itinerary[dayNum] || []) as ActivityItem[]);
    return backendActs.map((upAct: any, i: number) => {
      const existing = cDayActs.find((ca) => String(ca.id) === String(upAct.id));
      const newStartMin = upAct.startTime ? parseTimeToMinutes(upAct.startTime) : (existing?.startMinutes || 600);
      const newEndMin = upAct.endTime ? parseTimeToMinutes(upAct.endTime) : (existing?.endMinutes || 660);
      const durMin = upAct.durationMinutes || (newEndMin - newStartMin);
      const durLabel = durMin >= 60 ? `${(durMin / 60).toFixed(1).replace('.0', '')} hrs` : `${durMin} mins`;
      return {
        id: existing ? existing.id : (upAct.id != null ? upAct.id : Date.now() + i),
        title: upAct.title,
        time: upAct.startTime || existing?.time || '10:00 AM',
        endTime: upAct.endTime || existing?.endTime,
        startMinutes: newStartMin,
        endMinutes: newEndMin,
        durationMinutes: durMin,
        duration: durLabel,
        icon: existing?.icon || upAct.icon || 'location-outline',
        location: upAct.location || existing?.location,
        latitude: upAct.latitude ?? existing?.latitude,
        longitude: upAct.longitude ?? existing?.longitude,
        imageUrl: upAct.imageUrl || existing?.imageUrl,
        description: upAct.description || existing?.description,
        genre: (upAct.category as any) || existing?.genre || 'Attraction',
        travelTimeMinutes: upAct.travelTimeMinutes ?? existing?.travelTimeMinutes,
        isAiAdded: upAct.isAiAdded ?? existing?.isAiAdded,
        warnings: upAct.warnings ?? existing?.warnings,
      };
    });
  };

  const handleDraftActivityReplaced = (res: any) => {
    const dayNum = res.dayNumber || actionMenuAct?.day || 1;
    if (res.updatedDayActivities) {
      const mapped = mapBackendActsToStore(res.updatedDayActivities, dayNum);
      useItineraryStore.getState().setDayActivities(dayNum, mapped);
    }
    if (res.targetDayNumber && res.updatedTargetDayActivities) {
      const targetMapped = mapBackendActsToStore(res.updatedTargetDayActivities, res.targetDayNumber);
      useItineraryStore.getState().setDayActivities(res.targetDayNumber, targetMapped);
    }
  };

  const handleDraftDayRestored = (restoredActivities: any[], dayNum: number, restoredTargetActivities?: any[], targetDayNum?: number) => {
    if (restoredActivities) {
      const mapped = mapBackendActsToStore(restoredActivities, dayNum);
      useItineraryStore.getState().setDayActivities(dayNum, mapped);
    }
    if (targetDayNum && restoredTargetActivities) {
      const targetMapped = mapBackendActsToStore(restoredTargetActivities, targetDayNum);
      useItineraryStore.getState().setDayActivities(targetDayNum, targetMapped);
    }
  };

  const handleOpenActionMenu = (act: { id: string; title: string; day: number }) => {
    setActionMenuAct(act);
    setActionMenuVisible(true);
  };

  const handleConfirmDelete = async () => {
    if (!actionMenuAct) return;
    setIsDeleting(true);
    try {
      const dayActs = itinerary[actionMenuAct.day] || [];
      const actIdx = dayActs.findIndex((a) => String(a.id) === actionMenuAct.id);
      const prev = actIdx > 0 ? dayActs[actIdx - 1] : undefined;
      const next = actIdx < dayActs.length - 1 ? dayActs[actIdx + 1] : undefined;
      const targetAct = dayActs[actIdx];

      const dayActsPayload = dayActs.map((act) => ({
        id: String(act.id),
        title: act.title,
        category: act.genre || 'Attraction',
        startTime: act.time,
        endTime: act.endTime || act.time,
        durationMinutes: act.durationMinutes || 60,
        travelTimeMinutes: act.travelTimeMinutes || 0,
        location: act.location,
        latitude: act.latitude,
        longitude: act.longitude,
        imageUrl: act.imageUrl,
        description: act.description,
        isFixed: (act as any).isFixed || false,
      }));

      useContextualAiStore.setState({
        activeContext: {
          id: actionMenuAct.id,
          title: actionMenuAct.title,
          category: targetAct?.genre || 'Attraction',
          destination: destinationParam || 'Destination',
          time: targetAct?.time || '10:00 AM',
          endTime: targetAct?.endTime,
          durationMinutes: targetAct?.durationMinutes || 60,
          location: targetAct?.location,
          latitude: targetAct?.latitude,
          longitude: targetAct?.longitude,
          description: targetAct?.description,
          imageUrl: targetAct?.imageUrl,
          dayNumber: actionMenuAct.day,
          date: '',
          isFixed: false,
          previousActivity: prev ? {
            title: prev.title,
            category: prev.genre,
            location: prev.location,
            time: prev.time,
            latitude: prev.latitude,
            longitude: prev.longitude,
          } : undefined,
          nextActivity: next ? {
            title: next.title,
            category: next.genre,
            location: next.location,
            time: next.time,
            latitude: next.latitude,
            longitude: next.longitude,
          } : undefined,
        },
        dayActivities: dayActsPayload,
        tripId: (params.tripId as string) || undefined,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
      });

      setDeleteConfirmVisible(false);
      await useContextualAiStore.getState().executeAction(
        'delete_as_free_time',
        true
      );
      setActionMenuAct(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmMoveSameDay = async (newPosition: number) => {
    if (!actionMenuAct) return;
    setIsMoving(true);
    try {
      const dayActs = itinerary[actionMenuAct.day] || [];
      const actIdx = dayActs.findIndex((a) => String(a.id) === actionMenuAct.id);
      const prev = actIdx > 0 ? dayActs[actIdx - 1] : undefined;
      const next = actIdx < dayActs.length - 1 ? dayActs[actIdx + 1] : undefined;
      const targetAct = dayActs[actIdx];

      const dayActsPayload = dayActs.map((act) => ({
        id: String(act.id),
        title: act.title,
        category: act.genre || 'Attraction',
        startTime: act.time,
        endTime: act.endTime || act.time,
        durationMinutes: act.durationMinutes || 60,
        travelTimeMinutes: act.travelTimeMinutes || 0,
        location: act.location,
        latitude: act.latitude,
        longitude: act.longitude,
        imageUrl: act.imageUrl,
        description: act.description,
        isFixed: (act as any).isFixed || false,
      }));

      useContextualAiStore.setState({
        activeContext: {
          id: actionMenuAct.id,
          title: actionMenuAct.title,
          category: targetAct?.genre || 'Attraction',
          destination: destinationParam || 'Destination',
          time: targetAct?.time || '10:00 AM',
          endTime: targetAct?.endTime,
          durationMinutes: targetAct?.durationMinutes || 60,
          location: targetAct?.location,
          latitude: targetAct?.latitude,
          longitude: targetAct?.longitude,
          description: targetAct?.description,
          imageUrl: targetAct?.imageUrl,
          dayNumber: actionMenuAct.day,
          date: '',
          isFixed: false,
          previousActivity: prev ? {
            title: prev.title,
            category: prev.genre,
            location: prev.location,
            time: prev.time,
            latitude: prev.latitude,
            longitude: prev.longitude,
          } : undefined,
          nextActivity: next ? {
            title: next.title,
            category: next.genre,
            location: next.location,
            time: next.time,
            latitude: next.latitude,
            longitude: next.longitude,
          } : undefined,
        },
        dayActivities: dayActsPayload,
        tripId: (params.tripId as string) || undefined,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
      });

      setMoveSameDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'move_same_day',
        false,
        { targetPosition: newPosition }
      );
      setActionMenuAct(null);
    } finally {
      setIsMoving(false);
    }
  };

  const handleConfirmSwapAnotherDay = async (targetDayNumber: number, targetSwapActivityId?: string) => {
    if (!actionMenuAct) return;
    setIsSwapping(true);
    try {
      const dayActs = itinerary[actionMenuAct.day] || [];
      const actIdx = dayActs.findIndex((a) => String(a.id) === actionMenuAct.id);
      const prev = actIdx > 0 ? dayActs[actIdx - 1] : undefined;
      const next = actIdx < dayActs.length - 1 ? dayActs[actIdx + 1] : undefined;
      const targetAct = dayActs[actIdx];

      const dayActsPayload = dayActs.map((act) => ({
        ...act,
        id: String(act.id),
        placeId: (act as any).placeId || (act as any).PlaceId || undefined,
        title: act.title,
        category: act.genre || (act as any).category || 'Attraction',
        startTime: act.time,
        endTime: act.endTime || act.time,
        durationMinutes: act.durationMinutes || 60,
        travelTimeMinutes: act.travelTimeMinutes || 0,
        location: act.location,
        latitude: act.latitude,
        longitude: act.longitude,
        imageUrl: act.imageUrl,
        description: act.description,
        isFixed: Boolean((act as any).isFixed),
        isAiAdded: Boolean((act as any).isAiAdded),
        notes: (act as any).notes,
        cost: (act as any).cost,
        suggestedAttire: (act as any).suggestedAttire,
        icon: (act as any).icon,
      }));

      const targetDayActs = (itinerary[targetDayNumber] || []).map((act) => ({
        ...act,
        id: String(act.id),
        placeId: (act as any).placeId || (act as any).PlaceId || undefined,
        title: act.title,
        category: act.genre || (act as any).category || 'Attraction',
        startTime: act.time,
        endTime: act.endTime || act.time,
        durationMinutes: act.durationMinutes || 60,
        travelTimeMinutes: act.travelTimeMinutes || 0,
        location: act.location,
        latitude: act.latitude,
        longitude: act.longitude,
        imageUrl: act.imageUrl,
        description: act.description,
        isFixed: Boolean((act as any).isFixed),
        isAiAdded: Boolean((act as any).isAiAdded),
        notes: (act as any).notes,
        cost: (act as any).cost,
        suggestedAttire: (act as any).suggestedAttire,
        icon: (act as any).icon,
      }));

      useContextualAiStore.setState({
        activeContext: {
          id: actionMenuAct.id,
          title: actionMenuAct.title,
          category: targetAct?.genre || 'Attraction',
          destination: destinationParam || 'Destination',
          time: targetAct?.time || '10:00 AM',
          endTime: targetAct?.endTime,
          durationMinutes: targetAct?.durationMinutes || 60,
          location: targetAct?.location,
          latitude: targetAct?.latitude,
          longitude: targetAct?.longitude,
          description: targetAct?.description,
          imageUrl: targetAct?.imageUrl,
          dayNumber: actionMenuAct.day,
          date: '',
          isFixed: false,
          previousActivity: prev ? {
            title: prev.title,
            category: prev.genre,
            location: prev.location,
            time: prev.time,
            latitude: prev.latitude,
            longitude: prev.longitude,
          } : undefined,
          nextActivity: next ? {
            title: next.title,
            category: next.genre,
            location: next.location,
            time: next.time,
            latitude: next.latitude,
            longitude: next.longitude,
          } : undefined,
        },
        dayActivities: dayActsPayload,
        tripId: (params.tripId as string) || undefined,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
      });

      setSwapAnotherDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'swap_another_day',
        false,
        {
          targetDayNumber,
          targetDayActivities: targetDayActs,
          targetSwapActivityId,
        }
      );
      setActionMenuAct(null);
    } finally {
      setIsSwapping(false);
    }
  };

  const handleOpenAddPlaceForFreeTime = (item: any, dayItem: any, idx: number) => {
    const prevItem = idx > 0 ? dayItem.activities[idx - 1] : undefined;
    const nextItem = idx < dayItem.activities.length - 1 ? dayItem.activities[idx + 1] : undefined;
    const currentDayActs = (useItineraryStore.getState().itinerary[dayItem.day] || []).filter((a) => !isTransportActivity(a));
    const dayActsPayload = currentDayActs.map((act) => ({
      id: String(act.id),
      title: act.title,
      category: act.genre || 'Attraction',
      startTime: act.time,
      endTime: act.endTime || act.time,
      durationMinutes: act.durationMinutes || 60,
      travelTimeMinutes: act.travelTimeMinutes || 0,
      location: act.location,
      latitude: act.latitude,
      longitude: act.longitude,
      imageUrl: act.imageUrl,
      description: act.description,
      isFixed: (act as any).isFixed || false,
    }));

    setActionMenuAct({ id: String(item.id), title: item.title, day: dayItem.day });

    openContextualAi(
      {
        id: item.id,
        title: item.title,
        category: item.genre || (item.activity as any)?.category,
        destination: destinationParam || 'Destination',
        time: item.time,
        endTime: item.endTime,
        durationMinutes: item.durationMinutes,
        location: item.activity?.location,
        latitude: item.activity?.latitude,
        longitude: item.activity?.longitude,
        description: item.description,
        imageUrl: item.activity?.imageUrl,
        dayNumber: dayItem.day,
        date: dayItem.date,
        isFixed: (item.activity as any)?.isFixed || false,
        previousActivity: prevItem ? {
          title: prevItem.title,
          category: prevItem.genre || (prevItem.activity as any)?.category,
          location: prevItem.activity?.location,
          time: prevItem.time,
          latitude: prevItem.activity?.latitude,
          longitude: prevItem.activity?.longitude,
        } : undefined,
        nextActivity: nextItem ? {
          title: nextItem.title,
          category: nextItem.genre || (nextItem.activity as any)?.category,
          location: nextItem.activity?.location,
          time: nextItem.time,
          latitude: nextItem.activity?.latitude,
          longitude: nextItem.activity?.longitude,
        } : undefined,
      },
      {
        tripId: (params.tripId as string) || undefined,
        dayActivities: dayActsPayload,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
        initialActionType: 'suggest_alternatives',
        initialUserPrompt: 'Suggest places to visit during this free time',
      }
    );
  };

  // ── Handler 1: Move to Draft ───────────────────────────────────────────────


  const handleOpenAskAiItem = (item: any, dayItem: any, idx: number) => {
    const rawStoreActs = useItineraryStore.getState().itinerary[dayItem.day] || [];
    const storeDayActs = (rawStoreActs || []).filter((a) => !isTransportActivity(a));
    const fallbackDayActs = (dayItem.activities || []).filter((a: any) => !isTransportActivity(a) && !a.isConnector);
    const effectiveDayActs = storeDayActs.length > 0 ? storeDayActs : fallbackDayActs;

    const realIdx = effectiveDayActs.findIndex((a: any) => String(a.id) === String(item.id));
    const prevItem = realIdx > 0 ? effectiveDayActs[realIdx - 1] : undefined;
    const nextItem = realIdx >= 0 && realIdx < effectiveDayActs.length - 1 ? effectiveDayActs[realIdx + 1] : undefined;

    const dayActsPayload = effectiveDayActs.map((act: any) => ({
      id: String(act.id),
      title: act.title,
      category: act.genre || (act as any).category || 'Attraction',
      startTime: act.time,
      endTime: act.endTime || act.time,
      durationMinutes: act.durationMinutes || 60,
      travelTimeMinutes: act.travelTimeMinutes || 0,
      location: act.location,
      latitude: act.latitude,
      longitude: act.longitude,
      imageUrl: act.imageUrl,
      description: act.description,
      isFixed: (act as any).isFixed || false,
    }));

    setActionMenuAct({ id: String(item.id), title: item.title, day: dayItem.day });

    openContextualAi(
      {
        id: String(item.id),
        title: item.title,
        category: item.genre || (item.activity as any)?.category,
        destination: destinationParam || 'Destination',
        time: item.time,
        endTime: item.endTime,
        durationMinutes: item.durationMinutes,
        location: item.location || item.activity?.location,
        latitude: item.latitude || item.activity?.latitude,
        longitude: item.longitude || item.activity?.longitude,
        description: item.description,
        imageUrl: item.imageUrl || item.activity?.imageUrl,
        dayNumber: Number(dayItem.day),
        date: dayItem.date,
        isFixed: (item.activity as any)?.isFixed || false,
        previousActivity: prevItem ? {
          title: prevItem.title,
          category: prevItem.genre || (prevItem.activity as any)?.category || (prevItem as any).category,
          location: prevItem.location || prevItem.activity?.location,
          time: prevItem.time || prevItem.startTime,
          latitude: prevItem.latitude || prevItem.activity?.latitude,
          longitude: prevItem.longitude || prevItem.activity?.longitude,
        } : undefined,
        nextActivity: nextItem ? {
          title: nextItem.title,
          category: nextItem.genre || (nextItem.activity as any)?.category || (nextItem as any).category,
          location: nextItem.location || nextItem.activity?.location,
          time: nextItem.time || nextItem.startTime,
          latitude: nextItem.latitude || nextItem.activity?.latitude,
          longitude: nextItem.longitude || nextItem.activity?.longitude,
        } : undefined,
        rawActivity: item,
      },
      {
        tripId: params.tripId ? String(params.tripId) : undefined,
        dayActivities: dayActsPayload,
        onActivityReplaced: handleDraftActivityReplaced,
        onDayRestored: handleDraftDayRestored,
      }
    );
  };

  const handleOpenDraftModal = () => {
    setDraftModalVisible(true);
  };

  const handleConfirmMoveToDraft = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setIsDraftSaving(true);

    const finalName = draftNameInput.trim() || `${destinationParam} Vacation Draft`;
    setDraftModalVisible(false);

    setFinalizingVisible(true);
    setProgressPercent(20);
    setLoadingStageText('Validating draft itinerary...');

    const tripData = buildTripData('Draft', finalName);

    try {
      setTimeout(() => {
        setProgressPercent(60);
        setLoadingStageText('Saving draft to library...');
      }, 600);

      setTimeout(async () => {
        if (params.tripId) {
          await updateTrip(params.tripId as string, {
            title: finalName,
            status: 'Draft',
            itineraryData: tripData.itineraryData,
          });
        } else {
          await addTrip(tripData);
        }

        setProgressPercent(100);
        setLoadingStageText('Draft Saved to Library!');

        setTimeout(() => {
          setFinalizingVisible(false);
          setIsSubmitting(false);
          if (isNormalUser) {
            router.replace({ pathname: '/(tabs)/wallet', params: { openDrafts: 'true' } } as any);
          } else {
            router.replace({ pathname: '/(tabs)', params: { openDrafts: 'true' } } as any);
          }
        }, 500);
      }, 1400);
    } catch (err: any) {
      setFinalizingVisible(false);
      setIsSubmitting(false);
      Alert.alert(
        'Error Saving Draft',
        err?.message || 'Could not save draft itinerary. Please try again.'
      );
    }
  };

  // ── Handler: Normal User Add to My Trips ─────────────────────────────────────
  const executeNormalUserAddToMyTrips = async (selectedStart?: Date | null, selectedEnd?: Date | null) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setIsDraftSaving(false);

    const sDate = selectedStart || publishStartDate;
    const finalTotalDays = itineraryTotalDays;
    let confirmedStartDate: string | undefined = undefined;
    let confirmedEndDate: string | undefined = undefined;

    if (sDate) {
      const calculatedEnd = new Date(
        sDate.getFullYear(),
        sDate.getMonth(),
        sDate.getDate() + finalTotalDays - 1
      );
      confirmedStartDate = toLocalDateString(sDate);
      confirmedEndDate = toLocalDateString(calculatedEnd);
    } else if (startDateParam) {
      confirmedStartDate = startDateParam;
      const s = parseLocalDate(startDateParam);
      if (s) {
        const calculatedEnd = new Date(
          s.getFullYear(),
          s.getMonth(),
          s.getDate() + finalTotalDays - 1
        );
        confirmedEndDate = toLocalDateString(calculatedEnd);
      } else {
        confirmedEndDate = endDateParam;
      }
    }

    const finalTripName =
      draftNameInput.trim() ||
      (params.tripName as string)?.trim() ||
      `${destinationParam} Vacation`;

    setFinalizingVisible(true);
    setProgressPercent(20);
    setLoadingStageText('Saving your private itinerary...');

    const tripData = buildTripData('Saved', finalTripName, {
      price: '',
      startDate: confirmedStartDate,
      endDate: confirmedEndDate,
      totalDays: finalTotalDays,
    });

    try {
      setTimeout(() => {
        setProgressPercent(65);
        setLoadingStageText('Finalizing schedule & places...');
      }, 500);

      setTimeout(async () => {
        if (params.tripId) {
          await updateTrip(params.tripId as string, {
            title: finalTripName,
            status: 'Saved',
            startDate: tripData.startDate,
            endDate: tripData.endDate,
            totalDays: finalTotalDays,
            duration: `${finalTotalDays} Days`,
            category: 'MY TRIP',
            itineraryData: tripData.itineraryData,
            price: undefined,
          });
        } else {
          await addTrip(tripData as any);
        }

        setProgressPercent(100);
        setLoadingStageText('Trip Added to My Trips! 🎉');

        setTimeout(() => {
          setFinalizingVisible(false);
          setIsSubmitting(false);
          router.replace('/(tabs)/wallet' as any);
        }, 800);
      }, 1200);
    } catch (err: any) {
      setFinalizingVisible(false);
      setIsSubmitting(false);
      Alert.alert(
        'Error Adding Trip',
        err?.message || 'Could not save trip. Please try again.'
      );
    }
  };

  const handleNormalUserAddToMyTrips = () => {
    const hasValidStart = !!publishStartDate || (!!startDateParam && !isNaN(new Date(startDateParam).getTime()));
    const hasValidEnd = !!publishEndDate || (!!endDateParam && !isNaN(new Date(endDateParam).getTime()));

    if (hasValidStart && hasValidEnd) {
      executeNormalUserAddToMyTrips(publishStartDate, publishEndDate);
    } else {
      // Dates are missing -> Do NOT save yet! Open simple date selection modal
      setNormalUserDatePickerVisible(true);
    }
  };

  const handleAddToMyTrips = async () => {
    handleNormalUserAddToMyTrips();
  };

  // ── Handler 2: Accept & Publish (Agent Mode) ───────────────────────────────
  const handleOpenPublishModal = () => {
    setPublishModalVisible(true);
  };

  const handleConfirmPublish = async () => {
    if (isSubmitting || !isPublishFormValid) return;
    setIsSubmitting(true);
    setIsDraftSaving(false);

    const finalPackageName =
      packageNameInput.trim() || `${destinationParam} Complete Tour Package`;
    const formattedPrice = `₹${parsedPriceNumber.toLocaleString('en-IN')}`;
    const confirmedStartDate = toLocalDateString(publishStartDate!);
    const calculatedEndDate = new Date(
      publishStartDate!.getFullYear(),
      publishStartDate!.getMonth(),
      publishStartDate!.getDate() + itineraryTotalDays - 1
    );
    const confirmedEndDate = toLocalDateString(calculatedEndDate);
    const finalTotalDays = itineraryTotalDays;

    setPublishModalVisible(false);

    // Run the publishing progress animation
    setFinalizingVisible(true);
    setProgressPercent(15);
    setLoadingStageText('Validating itinerary package...');

    const tripData = buildTripData('Published', finalPackageName, {
      price: formattedPrice,
      startDate: confirmedStartDate,
      endDate: confirmedEndDate,
      totalDays: finalTotalDays,
      categoryIds: selectedCategoryIds,
    });

    setTimeout(() => {
      setProgressPercent(45);
      setLoadingStageText('Publishing package to client portal...');
    }, 500);

    setTimeout(() => {
      setProgressPercent(85);
      setLoadingStageText('Finalizing day logistics & bookings...');
    }, 1100);

    setTimeout(async () => {
      try {
        if (params.tripId) {
          await updateTrip(params.tripId as string, {
            title: finalPackageName,
            status: 'Published',
            price: tripData.price,
            startDate: tripData.startDate,
            endDate: tripData.endDate,
            totalDays: tripData.totalDays,
            duration: tripData.duration,
            category: 'PUBLISHED PACKAGE',
            itineraryData: tripData.itineraryData,
            categoryIds: selectedCategoryIds,
          });
        } else {
          await addTrip(tripData);
        }

        setProgressPercent(100);
        setLoadingStageText('Package Published Successfully!');

        setTimeout(() => {
          setFinalizingVisible(false);
          setIsSubmitting(false);
          router.replace('/(tabs)');
        }, 500);
      } catch (err: any) {
        setFinalizingVisible(false);
        setIsSubmitting(false);
        Alert.alert(
          'Error Publishing Package',
          err?.message || 'Could not publish package. Please try again.'
        );
      }
    }, 1800);
  };

  // ── AI Validation State (Manual Mode only) ──────────────────────────────────
  const [isFixingWithAi, setIsFixingWithAi] = useState(false);

  // Helper to build the complete manual itinerary payload for AI validation/fixing
  const buildManualItineraryPayload = () => {
    const days = [];
    for (let d = 1; d <= numDaysParam; d++) {
      const activities = itinerary[d] || [];
      days.push({
        dayNumber: d,
        activities: activities.map((act) => ({
          id: String(act.id),
          title: act.title,
          startTime: act.startMinutes != null
            ? `${String(Math.floor(act.startMinutes / 60)).padStart(2, '0')}:${String(act.startMinutes % 60).padStart(2, '0')}`
            : act.time,
          endTime: act.endMinutes != null
            ? `${String(Math.floor(act.endMinutes / 60)).padStart(2, '0')}:${String(act.endMinutes % 60).padStart(2, '0')}`
            : act.endTime,
          durationMinutes: act.durationMinutes || 60,
          latitude: act.latitude,
          longitude: act.longitude,
          openTime: act.openMinutes != null
            ? `${String(Math.floor(act.openMinutes / 60)).padStart(2, '0')}:${String(act.openMinutes % 60).padStart(2, '0')}`
            : undefined,
          closeTime: act.closeMinutes != null
            ? `${String(Math.floor(act.closeMinutes / 60)).padStart(2, '0')}:${String(act.closeMinutes % 60).padStart(2, '0')}`
            : undefined,
          category: act.genre || undefined,
          travelTimeMinutes: act.travelTimeMinutes ?? undefined,
        })),
      });
    }

    const rawFlights = parsedBookings?.flights || (parsedBookings?.flight ? [parsedBookings.flight] : []);
    const flights = Array.isArray(rawFlights) ? rawFlights : [];

    const rawHotels = parsedBookings?.hotels || (parsedBookings?.hotel ? [parsedBookings.hotel] : []);
    const hotel = rawHotels?.[0] || undefined;

    const rawTransport = parsedBookings?.transport;
    const bookings = rawTransport
      ? [{ type: 'transport', title: rawTransport?.type || 'Airport Transport', notes: rawTransport?.details }]
      : [];

    return {
      destination: destinationParam,
      numberOfDays: numDaysParam,
      startDate: startDateParam || undefined,
      endDate: endDateParam || undefined,
      days,
      flights,
      hotel,
      bookings,
    };
  };

  // ── Handler 3: 🤖 Validate with AI (Manual Mode only — NO SAVE REQUIRED) ───
  const handleValidateWithAI = async () => {
    if (isValidating) return;

    setIsValidating(true);
    setValidationResult(null);

    try {
      const payload = buildManualItineraryPayload();
      const result = await validateManualItinerary(payload);

      setValidationResult(result);
      setValidationSheetVisible(true);
    } catch (err: any) {
      const msg = err?.message || 'Could not complete AI validation. Please check your connection and try again.';
      Alert.alert('Validation Failed', msg);
    } finally {
      setIsValidating(false);
    }
  };

  // ── Handler 4: ✨ Ask AI to Fix (Manual Mode only — NO AUTO-SAVE/PUBLISH) ────
  const handleAskAiToFix = async () => {
    if (isFixingWithAi || !validationResult || validationResult.issues.length === 0) return;
    setIsFixingWithAi(true);

    try {
      const basePayload = buildManualItineraryPayload();
      const fixResult = await fixManualItinerary({
        ...basePayload,
        issues: validationResult.issues,
      });

      if (fixResult.success && fixResult.days && fixResult.days.length > 0) {
        // Apply fixed timings to the existing itinerary store
        for (const fixedDay of fixResult.days) {
          const currentActivities = useItineraryStore.getState().itinerary[fixedDay.dayNumber] || [];
          const updatedActivities = currentActivities.map((act) => {
            const matchingFixed = fixedDay.activities.find(
              (fa) => (fa.id && fa.id === String(act.id)) ||
                      fa.title.trim().toLowerCase() === act.title.trim().toLowerCase()
            );
            if (matchingFixed) {
              const newStartMin = matchingFixed.startTime ? parseTimeToMinutes(matchingFixed.startTime) : act.startMinutes;
              const newEndMin = matchingFixed.endTime ? parseTimeToMinutes(matchingFixed.endTime) : act.endMinutes;
              const durMin = matchingFixed.durationMinutes || (newStartMin != null && newEndMin != null ? newEndMin - newStartMin : act.durationMinutes);
              const durLabel = durMin && durMin >= 60 ? `${(durMin / 60).toFixed(1).replace('.0', '')} hrs` : `${durMin} mins`;
              return {
                ...act,
                time: matchingFixed.startTime ? minutesToTimeString(parseTimeToMinutes(matchingFixed.startTime)) : act.time,
                endTime: matchingFixed.endTime ? minutesToTimeString(parseTimeToMinutes(matchingFixed.endTime)) : act.endTime,
                startMinutes: newStartMin,
                endMinutes: newEndMin,
                durationMinutes: durMin,
                duration: durLabel,
              };
            }
            return act;
          });
          useItineraryStore.getState().setDayActivities(fixedDay.dayNumber, updatedActivities);
        }

        // Update validation result to show All Clear
        setValidationResult({
          isValid: true,
          issues: [],
          summary: { errors: 0, warnings: 0, infos: 0, totalIssues: 0 },
        });

        Alert.alert(
          '✨ Schedule Optimized by AI',
          fixResult.message || 'Timings and travel buffers have been adjusted to resolve conflicts. Review the updated schedule in Draft Preview.'
        );
      } else {
        Alert.alert('AI Fix Notice', fixResult.message || 'Could not resolve all conflicts automatically.');
      }
    } catch (err: any) {
      Alert.alert('AI Fix Failed', err?.message || 'Could not optimize schedule. Please check your connection.');
    } finally {
      setIsFixingWithAi(false);
    }
  };

  // ── Minimal, Refined Color System (Monochrome + Signature Navy) ────────────
  const colors = {
    bg: isDark ? '#0A0E1A' : '#F8FAFC',
    card: isDark ? '#121829' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    cardBorderSubtle: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F1F5F9',
    textPrimary: isDark ? '#F1F5F9' : '#0F172A',
    textSecondary: isDark ? '#94A3B8' : '#475569',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    navyPrimary: '#1d4c7d',
    navyAccent: isDark ? '#93C5FD' : '#1d4c7d',
    navySubtle: isDark ? 'rgba(29, 76, 125, 0.22)' : '#F0F4F8',
    pillBg: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
    inputBg: isDark ? 'rgba(255, 255, 255, 0.06)' : '#F8FAFC',
    warningBorder: isDark ? 'rgba(245, 158, 11, 0.3)' : '#FDE68A',
    warningBg: isDark ? 'rgba(245, 158, 11, 0.06)' : '#FFFBEB',
    warningText: isDark ? '#FCD34D' : '#B45309',
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      {/* ── A. APP BAR ──────────────────────────────────────────────────────── */}
      <View style={[styles.appBar, { borderBottomColor: colors.cardBorder }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
          onPress={leaveGuard.handleHeaderBack}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.appBarCenter}>
          <Text style={[styles.appBarTitle, { color: colors.textPrimary }]}>
            {planningMode === 'ai' ? 'Trip Preview' : 'Draft Preview'}
          </Text>
          <Text style={[styles.appBarSubtitle, { color: colors.textMuted }]}>
            {planningMode === 'ai' ? 'REVIEW & SAVE' : 'STEP 4 OF 4'}
          </Text>
        </View>

        {/* Top Right Edit Option (Replaced 'Review' text per user request) */}
        <TouchableOpacity
          style={[styles.topEditBtn, { backgroundColor: colors.navySubtle, borderColor: colors.cardBorder }]}
          onPress={handleGoToDayPlanner}
          activeOpacity={0.7}
        >
          <Ionicons name="create-outline" size={13} color={colors.navyAccent} style={{ marginRight: 4 }} />
          <Text style={[styles.topEditText, { color: colors.navyAccent }]}>Edit</Text>
        </TouchableOpacity>
      </View>

      {/* ── B. MINIMAL 4-STEP BREADCRUMB BAR (Manual Mode Only) ──────────────── */}
      {planningMode !== 'ai' && (
        <View style={[styles.breadcrumbBar, { backgroundColor: colors.card, borderBottomColor: colors.cardBorder }]}>
          {[
            { label: 'Bookings', step: 1 },
            { label: 'Explore', step: 2 },
            { label: 'Schedule', step: 3 },
            { label: 'Preview', step: 4 },
          ].map((item, idx) => {
            const isCurrent = item.step === 4;
            return (
              <React.Fragment key={item.label}>
                <View style={styles.breadcrumbItem}>
                  <View
                    style={[
                      styles.breadcrumbDot,
                      {
                        backgroundColor: isCurrent ? colors.navyPrimary : colors.pillBg,
                        borderColor: isCurrent ? colors.navyPrimary : colors.cardBorder,
                      },
                    ]}
                  >
                    {isCurrent ? (
                      <View style={styles.breadcrumbInnerDot} />
                    ) : (
                      <Ionicons name="checkmark" size={10} color={colors.textSecondary} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.breadcrumbLabel,
                      {
                        color: isCurrent ? colors.textPrimary : colors.textMuted,
                        fontWeight: isCurrent ? '700' : '500',
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </View>
                {idx < 3 && (
                  <View
                    style={[
                      styles.breadcrumbConnector,
                      { backgroundColor: colors.cardBorder },
                    ]}
                  />
                )}
              </React.Fragment>
            );
          })}
        </View>
      )}

      {/* ── MAIN SCROLLABLE BODY ────────────────────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + (planningMode === 'manual' ? 140 : 95) }]}
      >
        {/* ── C. HERO TRIP SUMMARY CARD (DEEP UNDERSTATED NAVY) ──────────────── */}
        <LinearGradient
          colors={
            isDark
              ? ['#142338', '#0D1726']
              : ['#1d4c7d', '#153c66']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroHeaderRow}>
            <View style={styles.heroTitleRow}>
              <Text style={styles.heroDestinationName}>{destinationParam}</Text>
            </View>
            <View style={styles.completeItineraryPill}>
              <Text style={styles.completeItineraryText}>ITINERARY PREVIEW</Text>
            </View>
          </View>

          {/* Clean Monochrome Stat Pills */}
          <View style={styles.heroStatsRow}>
            <View style={styles.heroStatPill}>
              <Text style={styles.heroStatValue}>{draftResult.statistics.totalDays} Days</Text>
            </View>
            <View style={styles.heroStatPill}>
              <Text style={styles.heroStatValue}>{draftResult.statistics.totalPlaces} Places</Text>
            </View>
            <View style={styles.heroStatPill}>
              <Text style={styles.heroStatValue}>{draftResult.statistics.totalCost}</Text>
            </View>
          </View>

          {/* Logistics Summary Badges */}
          <View style={styles.heroLogisticsRow}>
            {parsedBookings?.flight ? (
              <View style={styles.heroBadgeItem}>
                <Ionicons name="airplane-outline" size={13} color="rgba(255,255,255,0.7)" />
                <Text style={styles.heroBadgeText} numberOfLines={1}>
                  {parsedBookings.flight.from || 'Origin'} → {parsedBookings.flight.to || destinationParam} •{' '}
                  {parsedBookings.flight.airline || 'Flight'}{' '}
                  {parsedBookings.flight.flightNumber || ''}
                </Text>
              </View>
            ) : (
              <View style={styles.heroBadgeItem}>
                <Ionicons name="compass-outline" size={13} color="rgba(255,255,255,0.7)" />
                <Text style={styles.heroBadgeText}>Self-Arranged Travel • Direct Itinerary</Text>
              </View>
            )}

            {parsedBookings?.hotel && (
              <View style={styles.heroBadgeItem}>
                <Ionicons name="business-outline" size={13} color="rgba(255,255,255,0.7)" />
                <Text style={styles.heroBadgeText} numberOfLines={1}>
                  {parsedBookings.hotel.hotelName || 'Accommodations'} • {startDateParam} → {endDateParam}
                </Text>
              </View>
            )}
          </View>
        </LinearGradient>

        {/* ── D. MINIMAL CONFLICT & OPTIMIZATION NOTIFICATION ────────────────── */}
        {hasAdjustments ? (
          <View
            style={[
              styles.minimalAlertCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <View style={styles.minimalAlertHeader}>
              <Ionicons
                name="checkmark-done-circle"
                size={18}
                color={colors.navyAccent}
                style={{ marginRight: 8 }}
              />
              <View style={styles.minimalAlertTextCol}>
                <Text style={[styles.minimalAlertTitle, { color: colors.textPrimary }]}>
                  Schedule Optimized
                </Text>
                <Text style={[styles.minimalAlertSubtitle, { color: colors.textSecondary }]}>
                  {adjustments.length} timing adjustment{adjustments.length > 1 ? 's' : ''} applied for travel buffers & venue hours.
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowConflictDetails((prev) => !prev)}
                style={[styles.toggleDetailsBtn, { backgroundColor: colors.pillBg }]}
                activeOpacity={0.7}
              >
                <Text style={[styles.toggleDetailsBtnText, { color: colors.textSecondary }]}>
                  {showConflictDetails ? 'Hide' : 'View'}
                </Text>
                <Ionicons
                  name={showConflictDetails ? 'chevron-up' : 'chevron-down'}
                  size={12}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {showConflictDetails && (
              <View style={[styles.minimalDetailsList, { borderTopColor: colors.cardBorder }]}>
                {adjustments.map((adj, idx) => (
                  <View key={idx} style={styles.minimalItemRow}>
                    <Text style={[styles.minimalItemBullet, { color: colors.textMuted }]}>•</Text>
                    <Text style={[styles.minimalItemText, { color: colors.textSecondary }]}>
                      {adj}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : (
          <View
            style={[
              styles.minimalAllClearRow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
              },
            ]}
          >
            <Ionicons name="checkmark-circle-outline" size={16} color={colors.textSecondary} />
            <Text style={[styles.minimalAllClearText, { color: colors.textSecondary }]}>
              Schedule verified • All travel buffers & bookings conflict-free.
            </Text>
          </View>
        )}

        {/* ── E. MISSING ACCOMMODATION NOTICE (SUBTLE & REFINED) ─────────────── */}
        {draftResult.shield.gapNights > 0 && (
          <View
            style={[
              styles.gapNoticeBox,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningBorder,
              },
            ]}
          >
            <View style={styles.gapNoticeLeft}>
              <Ionicons name="information-circle-outline" size={18} color={colors.warningText} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={[styles.gapNoticeTitle, { color: colors.warningText }]}>
                  {draftResult.shield.gapNights} unbooked hotel night{draftResult.shield.gapNights > 1 ? 's' : ''} detected
                </Text>
                <Text style={[styles.gapNoticeSubtitle, { color: colors.warningText }]}>
                  {draftResult.shield.gapNightDates.join(', ')}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.resolveHotelBtn, { borderColor: colors.warningBorder }]}
              onPress={() => router.push('/trip-details' as any)}
              activeOpacity={0.7}
            >
              <Text style={[styles.resolveHotelText, { color: colors.warningText }]}>Add Hotel</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── F. DAY-BY-DAY TIMELINE LIST ───────────────────────────────────── */}
        <View style={styles.timelineSectionHeader}>
          <Text style={[styles.timelineSectionTitle, { color: colors.textPrimary }]}>
            Day-by-Day Schedule
          </Text>
          <Text style={[styles.timelineSectionSubtitle, { color: colors.textMuted }]}>
            Verified with commute buffers and synchronized bookings.
          </Text>
        </View>

        {draftResult.days.map((dayItem: ItineraryDay) => (
          <View key={dayItem.day} style={styles.dayBlock}>
            {/* 1. Day Header Bar */}
            <View style={[styles.dayHeaderBar, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={[styles.dayNumberSquare, { backgroundColor: colors.navyPrimary }]}>
                <Text style={styles.dayNumberSquareText}>{dayItem.day}</Text>
              </View>

              <View style={styles.dayHeaderTextCol}>
                <Text style={[styles.dayDateTitle, { color: colors.textPrimary }]}>
                  Day {dayItem.day} • {dayItem.formattedDate}
                </Text>
                <Text style={[styles.dayThemeText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {dayItem.theme}
                </Text>
              </View>

              <View style={[styles.dayBadgePill, { backgroundColor: colors.pillBg }]}>
                <Text style={[styles.dayBadgePillText, { color: colors.textSecondary }]}>
                  {dayItem.activitiesCount} places
                </Text>
              </View>
            </View>

            {/* 2. Vertical Timeline Rail & Cards */}
            <View style={styles.timelineRailContainer}>
              {dayItem.activities.map((item: TimelineDisplayItem, idx: number) => {
                const isLastItem = idx === dayItem.activities.length - 1;
                const isActivity = item.type === 'activity';

                const dotColor = isActivity ? colors.navyAccent : colors.textMuted;

                return (
                  <View key={item.id} style={styles.timelineItemRow}>
                    {/* Rail Column with Node Dot and Line */}
                    <View style={styles.railColumn}>
                      <View
                        style={[
                          styles.nodeDot,
                          {
                            backgroundColor: isActivity ? dotColor : 'transparent',
                            borderColor: dotColor,
                            borderWidth: isActivity ? 0 : 1.5,
                          },
                        ]}
                      />
                      {!isLastItem && (
                        <View style={[styles.railLine, { backgroundColor: colors.cardBorder }]} />
                      )}
                    </View>

                    {/* Content Card */}
                    <View style={styles.itemContentCol}>
                      {/* Inbound Travel Connector between activities */}
                      {(() => {
                        const travelMins = item.travelTimeMinutes || item.activity?.travelTimeMinutes || 0;
                        if (idx > 0 && travelMins > 0 && travelMins < 720) {
                          return (
                            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, paddingLeft: 2 }}>
                              <Ionicons name="arrow-down" size={13} color={colors.navyAccent} style={{ marginRight: 6 }} />
                              <View style={{ backgroundColor: colors.pillBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.cardBorder }}>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.navyAccent }}>
                                  ↓ {formatTravelTime(travelMins)} travel
                                </Text>
                              </View>
                            </View>
                          );
                        }
                        return null;
                      })()}

                      {isActivity ? (
                        /* Attraction / Activity Card */
                        <>
                          {(() => {
                            const itemId = item.id ? String(item.id) : '';
                            const isSelected = Boolean(itemId && selectedCardId != null && String(selectedCardId) === itemId);
                            const handleCardPress = () => {
                              if (isSelected) {
                                setSelectedCardId(null);
                              } else if (itemId) {
                                setSelectedCardId(itemId);
                              }
                            };

                            return (
                              <TouchableOpacity
                                activeOpacity={0.92}
                                onPress={handleCardPress}
                                style={[
                                  styles.activityCard,
                                  {
                                    backgroundColor: isSelected
                                      ? (isDark ? 'rgba(37, 99, 235, 0.12)' : '#F0F7FF')
                                      : colors.card,
                                    borderColor: isSelected ? '#2563EB' : colors.cardBorder,
                                    borderWidth: isSelected ? 1.5 : 1,
                                  },
                                ]}
                              >
                                <View style={styles.activityCardInner}>
                                  {/* Inner card content (taps bubble to outer card for 1st tap selection / 2nd tap details) */}
                                  <View
                                    style={{ flexDirection: 'row', flex: 1 }}
                                  >
                                    {item.activity?.imageUrl ? (
                                      <Image
                                        source={{
                                          uri: item.activity.imageUrl.startsWith('/')
                                            ? `${API_BASE_URL}${item.activity.imageUrl}`
                                            : item.activity.imageUrl,
                                        }}
                                        style={styles.activityThumb}
                                        resizeMode="cover"
                                      />
                                    ) : (
                                      <View style={[styles.activityThumbFallback, { backgroundColor: colors.pillBg }]}>
                                        <Ionicons name="image-outline" size={20} color={colors.textMuted} />
                                      </View>
                                    )}

                                    <View style={styles.activityInfoCol}>
                                      <View style={styles.activityTitleRow}>
                                        <Text style={[styles.activityTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                                          {item.title}
                                        </Text>
                                      </View>

                                      {item.description ? (
                                        <Text style={[styles.activityDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                                          {item.description}
                                        </Text>
                                      ) : null}

                                      {/* Minimalist Monochromatic Badges Row */}
                                      <View style={styles.activityBadgesRow}>
                                        <View style={[styles.timePill, { backgroundColor: colors.navySubtle }]}>
                                          <Ionicons name="time-outline" size={11} color={colors.navyAccent} />
                                          <Text style={[styles.timePillText, { color: colors.navyAccent }]}>
                                            {item.time} — {item.endTime}
                                          </Text>
                                        </View>

                                        {item.genre && (
                                          <View style={[styles.genrePill, { backgroundColor: colors.pillBg }]}>
                                            <Text style={[styles.genrePillText, { color: colors.textSecondary }]}>
                                              {item.genre} • {item.durationMinutes}m
                                            </Text>
                                          </View>
                                        )}

                                        {Boolean((item.activity as any)?.isAiAdded || (item as any)?.isAiAdded || (item.activity as any)?.notes?.includes('AI Added')) && (
                                          <View style={[styles.genrePill, { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF', borderColor: isDark ? 'rgba(129, 140, 248, 0.4)' : '#C7D2FE', borderWidth: 1 }]}>
                                            <Text style={[styles.genrePillText, { color: isDark ? '#A5B4FC' : '#4F46E5', fontWeight: '700' }]}>
                                              ✨ AI Added
                                            </Text>
                                          </View>
                                        )}

                                        </View>

                                        {item.suggestedAttire ? (
                                        <View style={styles.attireRow}>
                                          <Ionicons name="shirt-outline" size={11} color={colors.textMuted} />
                                          <Text style={[styles.attireText, { color: colors.textMuted }]} numberOfLines={1}>
                                            {item.suggestedAttire}
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                  </View>

                                  {/* Ask AI & Action Menu buttons */}
                                  {(() => {
                                    const isFreeTime =
                                      (item.genre as string)?.toLowerCase() === 'leisure' ||
                                      (item.activity as any)?.category?.toLowerCase() === 'leisure' ||
                                      item.title?.toLowerCase().includes('free time') ||
                                      item.title?.toLowerCase().includes('leisure');

                                    return (
                                      <View style={{ position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center' }}>
                                        {isFreeTime && (
                                          <TouchableOpacity
                                            style={[
                                              styles.addPlaceBtn,
                                              {
                                                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
                                                borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#A7F3D0',
                                                marginRight: isSelected ? 6 : 0,
                                              },
                                            ]}
                                            onPress={(e) => {
                                              e?.stopPropagation?.();
                                              handleOpenAddPlaceForFreeTime(item, dayItem, idx);
                                            }}
                                            activeOpacity={0.75}
                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                            accessibilityLabel={`Add place during free time`}
                                          >
                                            <Ionicons name="add" size={13} color="#10B981" style={{ marginRight: 2 }} />
                                            <Text style={[styles.addPlaceBtnText, { color: '#10B981' }]}>+ Add Place</Text>
                                          </TouchableOpacity>
                                        )}

                                        {isSelected && (
                                          <>
                                            <TouchableOpacity
                                              style={[
                                                styles.askAiCardBtn,
                                                {
                                                  backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
                                                  borderColor: isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
                                                  marginRight: 6,
                                                },
                                              ]}
                                              onPress={(e) => {
                                                e?.stopPropagation?.();
                                                handleOpenAskAiItem(item, dayItem, idx);
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={`Ask AI about ${item.title}`}
                                            >
                                              <Ionicons
                                                name="sparkles"
                                                size={11}
                                                color={isDark ? '#A5B4FC' : '#4F46E5'}
                                                style={{ marginRight: 3 }}
                                              />
                                              <Text
                                                style={[
                                                  styles.askAiCardBtnText,
                                                  { color: isDark ? '#A5B4FC' : '#4F46E5' },
                                                ]}
                                              >
                                                Ask AI
                                              </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                              style={[
                                                styles.threeDotCardBtn,
                                                {
                                                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                                                  borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#CBD5E1',
                                                },
                                              ]}
                                              onPress={(e) => {
                                                e?.stopPropagation?.();
                                                handleOpenActionMenu({ id: String(item.id), title: item.title, day: dayItem.day });
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={`More actions for ${item.title}`}
                                            >
                                              <Ionicons
                                                name="ellipsis-horizontal"
                                                size={13}
                                                color={isDark ? '#E2E8F0' : '#475569'}
                                              />
                                            </TouchableOpacity>
                                          </>
                                        )}
                                      </View>
                                    );
                                  })()}
                                </View>
                              </TouchableOpacity>
                            );
                          })()}
                        </>
                      ) : item.type === 'free_slot' ? (
                        /* Free Time Slot Card */
                        <View
                          style={[
                            styles.freeTimeCard,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.cardBorder,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            <Ionicons name="time-outline" size={14} color={colors.textMuted} style={{ marginRight: 8 }} />
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.freeTimeTitle, { color: colors.textPrimary }]}>
                                {item.title}
                              </Text>
                              <Text style={[styles.freeTimeSub, { color: colors.textSecondary }]}>
                                {item.time} — {item.endTime} ({item.placeDetails || 'Open window'})
                              </Text>
                            </View>
                          </View>
                          <TouchableOpacity
                            style={[
                              styles.addPlaceBtn,
                              {
                                backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
                                borderColor: isDark ? 'rgba(16, 185, 129, 0.4)' : '#A7F3D0',
                              },
                            ]}
                            onPress={() => handleOpenAddPlaceForFreeTime(item, dayItem, idx)}
                            activeOpacity={0.75}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Ionicons name="add" size={13} color="#10B981" style={{ marginRight: 2 }} />
                            <Text style={[styles.addPlaceBtnText, { color: '#10B981' }]}>+ Add Place</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        /* Logistics Card */
                        <View
                          style={[
                            styles.logisticCard,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.cardBorder,
                            },
                          ]}
                        >
                          <View style={styles.logisticHeaderRow}>
                            <Ionicons
                              name={
                                item.icon === 'airplane'
                                  ? 'airplane-outline'
                                  : item.icon === 'car'
                                  ? 'car-outline'
                                  : item.icon === 'business'
                                  ? 'business-outline'
                                  : 'calendar-outline'
                              }
                              size={14}
                              color={colors.textSecondary}
                              style={{ marginRight: 8 }}
                            />
                            <Text style={[styles.logisticTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                              {item.title}
                            </Text>
                          </View>

                          <View style={styles.logisticMetaRow}>
                            <Text style={[styles.logisticTime, { color: colors.textSecondary }]}>
                              {item.time} — {item.endTime}
                            </Text>
                            {item.placeDetails ? (
                              <Text style={[styles.logisticDetails, { color: colors.textMuted }]}>
                                • {item.placeDetails}
                              </Text>
                            ) : null}
                            {item.ticketInfo ? (
                              <Text style={[styles.logisticTicket, { color: colors.textSecondary }]}>
                                • {item.ticketInfo}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      {/* ── G. FIXED BOTTOM ACTION BAR ──────────────────────────────────────── */}
      <View
        style={[
          styles.bottomActionBar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.cardBorder,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {/* 🤖 Validate with AI — Manual Mode only */}
        {planningMode === 'manual' && (
          <TouchableOpacity
            style={[
              styles.validateAiBtn,
              {
                backgroundColor: isValidating
                  ? colors.navySubtle
                  : isDark ? 'rgba(29, 76, 125, 0.18)' : '#EEF4FB',
                borderColor: isDark ? 'rgba(29, 76, 125, 0.4)' : '#C5D8EE',
                opacity: isValidating ? 0.7 : 1,
              },
            ]}
            onPress={handleValidateWithAI}
            activeOpacity={0.75}
            disabled={isValidating}
          >
            {isValidating ? (
              <>
                <Ionicons name="hourglass-outline" size={15} color={colors.navyAccent} style={{ marginRight: 6 }} />
                <Text style={[styles.validateAiBtnText, { color: colors.navyAccent }]}>Analysing Itinerary...</Text>
              </>
            ) : (
              <>
                <Text style={{ fontSize: 14, marginRight: 6 }}>🤖</Text>
                <Text style={[styles.validateAiBtnText, { color: colors.navyAccent }]}>Validate with AI</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Two-button row: Save as Draft + Add to My Trips (User) / Publish Package (Agent) */}
        <View style={styles.bottomTwoButtonRow}>
          {/* Button 1: Save as Draft */}
          <TouchableOpacity
            style={[styles.draftActionBtn, { borderColor: colors.cardBorder, backgroundColor: colors.card }]}
            onPress={handleOpenDraftModal}
            activeOpacity={0.7}
          >
            <Ionicons name="bookmark-outline" size={16} color={colors.textPrimary} style={{ marginRight: 6 }} />
            <Text style={[styles.draftActionBtnText, { color: colors.textPrimary }]}>
              {isNormalUser ? 'Save as Draft' : 'Save as Draft'}
            </Text>
          </TouchableOpacity>

          {/* Button 2: Add to My Trips (Normal User) OR Publish Package (Travel Agent) */}
          <TouchableOpacity
            style={[
              styles.publishActionBtn,
              { backgroundColor: isNormalUser ? '#2563EB' : colors.navyPrimary },
            ]}
            onPress={isNormalUser ? handleNormalUserAddToMyTrips : handleOpenPublishModal}
            activeOpacity={0.85}
          >
            <Ionicons
              name={isNormalUser ? 'checkmark-circle-outline' : 'paper-plane-outline'}
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.publishActionBtnText}>
              {isNormalUser ? 'Add to My Trips' : 'Publish Package'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── G2. AI VALIDATION RESULT SHEET (Manual Mode) ──────────────────────── */}
      <Modal
        visible={validationSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setValidationSheetVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setValidationSheetVisible(false)}
        >
          <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
        </Pressable>

        <View
          style={[
            styles.validationSheet,
            { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
          ]}
        >
          {/* Sheet Header */}
          <View style={[styles.validationSheetHeader, { borderBottomColor: colors.cardBorderSubtle }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Text style={{ fontSize: 18, marginRight: 8 }}>🤖</Text>
              <Text style={[styles.validationSheetTitle, { color: colors.textPrimary }]}>
                AI Validation Report
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setValidationSheetVisible(false)}
              style={[styles.dialogCloseBtn, { backgroundColor: colors.pillBg }]}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Summary Badge Row */}
          {validationResult && (
            <View style={styles.validationSummaryRow}>
              {validationResult.summary.errors > 0 && (
                <View style={[styles.validationSummaryBadge, { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
                  <Ionicons name="close-circle" size={13} color="#EF4444" />
                  <Text style={[styles.validationSummaryBadgeText, { color: '#EF4444' }]}>
                    {validationResult.summary.errors} Error{validationResult.summary.errors !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
              {validationResult.summary.warnings > 0 && (
                <View style={[styles.validationSummaryBadge, { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)' }]}>
                  <Ionicons name="warning" size={13} color="#F59E0B" />
                  <Text style={[styles.validationSummaryBadgeText, { color: '#F59E0B' }]}>
                    {validationResult.summary.warnings} Warning{validationResult.summary.warnings !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
              {validationResult.summary.infos > 0 && (
                <View style={[styles.validationSummaryBadge, { backgroundColor: 'rgba(99, 102, 241, 0.08)', borderColor: 'rgba(99, 102, 241, 0.25)' }]}>
                  <Ionicons name="information-circle" size={13} color="#6366F1" />
                  <Text style={[styles.validationSummaryBadgeText, { color: '#6366F1' }]}>
                    {validationResult.summary.infos} Tip{validationResult.summary.infos !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
              {validationResult.summary.totalIssues === 0 && (
                <View style={[styles.validationSummaryBadge, { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
                  <Ionicons name="checkmark-circle" size={13} color="#10B981" />
                  <Text style={[styles.validationSummaryBadgeText, { color: '#10B981' }]}>All Clear</Text>
                </View>
              )}
            </View>
          )}

          {/* Issues List or All-Clear Message */}
          <ScrollView
            style={styles.validationIssuesList}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 8 }}
          >
            {validationResult?.summary.totalIssues === 0 ? (
              <View style={styles.validationAllClearBox}>
                <Text style={{ fontSize: 36, marginBottom: 10 }}>✅</Text>
                <Text style={[styles.validationAllClearTitle, { color: colors.textPrimary }]}>
                  Itinerary Looks Great!
                </Text>
                <Text style={[styles.validationAllClearSubtitle, { color: colors.textSecondary }]}>
                  No scheduling conflicts, timing issues, or geographic inefficiencies were detected. You're good to publish.
                </Text>
              </View>
            ) : (
              validationResult?.issues.map((issue, idx) => {
                const isError = issue.severity === 'Error';
                const isInfo = issue.severity === 'Info';
                const accentColor = isError ? '#EF4444' : isInfo ? '#6366F1' : '#F59E0B';
                const accentBg = isError
                  ? 'rgba(239, 68, 68, 0.07)'
                  : isInfo
                  ? 'rgba(99, 102, 241, 0.06)'
                  : 'rgba(245, 158, 11, 0.07)';
                const accentBorder = isError
                  ? 'rgba(239, 68, 68, 0.2)'
                  : isInfo
                  ? 'rgba(99, 102, 241, 0.2)'
                  : 'rgba(245, 158, 11, 0.2)';
                const iconName: keyof typeof Ionicons.glyphMap = isError
                  ? 'close-circle-outline'
                  : isInfo
                  ? 'information-circle-outline'
                  : 'warning-outline';

                return (
                  <View
                    key={idx}
                    style={[
                      styles.validationIssueCard,
                      { backgroundColor: accentBg, borderColor: accentBorder },
                    ]}
                  >
                    <View style={styles.validationIssueTopRow}>
                      <View style={[styles.validationIssueSeverityPill, { backgroundColor: accentColor + '22', borderColor: accentColor + '55' }]}>
                        <Ionicons name={iconName} size={11} color={accentColor} />
                        <Text style={[styles.validationIssueSeverityText, { color: accentColor }]}>
                          {issue.severity} • Day {issue.day}
                        </Text>
                      </View>
                    </View>
                    {issue.activity ? (
                      <Text style={[styles.validationIssueActivity, { color: colors.textPrimary }]} numberOfLines={1}>
                        {issue.activity}{issue.nextActivity ? ` → ${issue.nextActivity}` : ''}
                      </Text>
                    ) : null}
                    <Text style={[styles.validationIssueMessage, { color: colors.textSecondary }]}>
                      {issue.message}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Action Buttons */}
          <View style={[styles.validationActionsRow, { borderTopColor: colors.cardBorderSubtle }]}>
            <TouchableOpacity
              style={[styles.validationFixManualBtn, { borderColor: colors.cardBorder, backgroundColor: colors.pillBg }]}
              onPress={() => {
                setValidationSheetVisible(false);
                handleGoToDayPlanner();
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="create-outline" size={15} color={colors.textPrimary} style={{ marginRight: 5 }} />
              <Text style={[styles.validationFixManualBtnText, { color: colors.textPrimary }]}>
                Fix Manually
              </Text>
            </TouchableOpacity>

            {validationResult && !validationResult.isValid && (
              <TouchableOpacity
                style={[
                  styles.validationAskAiBtn,
                  {
                    backgroundColor: colors.navyPrimary,
                    opacity: isFixingWithAi ? 0.7 : 1,
                  },
                ]}
                onPress={handleAskAiToFix}
                disabled={isFixingWithAi}
                activeOpacity={0.85}
              >
                {isFixingWithAi ? (
                  <>
                    <Ionicons name="hourglass-outline" size={14} color="#FFFFFF" style={{ marginRight: 5 }} />
                    <Text style={styles.validationAskAiBtnText}>Fixing Schedule...</Text>
                  </>
                ) : (
                  <>
                    <Text style={{ fontSize: 13, marginRight: 5 }}>✨</Text>
                    <Text style={styles.validationAskAiBtnText}>Ask AI to Fix</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* ── H. MODAL 1: MOVE TO DRAFT NAMING MODAL ──────────────────────────── */}
      <Modal visible={draftModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[styles.namingDialogCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
            <View style={styles.dialogHeaderRow}>
              <Ionicons name="bookmark-outline" size={20} color={colors.navyAccent} style={{ marginRight: 8 }} />
              <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>Save as Draft</Text>
            </View>
            <Text style={[styles.dialogSubtitle, { color: colors.textSecondary }]}>
              Name this draft itinerary to access and edit it later from your drafts.
            </Text>

            <TextInput
              style={[
                styles.dialogTextInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.cardBorder,
                  color: colors.textPrimary,
                },
              ]}
              value={draftNameInput}
              onChangeText={setDraftNameInput}
              placeholder="e.g. Goa 7-Day Explorer Draft"
              placeholderTextColor={colors.textMuted}
              autoFocus
              selectTextOnFocus
            />

            <View style={styles.dialogButtonsRow}>
              <TouchableOpacity
                style={[styles.dialogCancelBtn, { backgroundColor: colors.pillBg }]}
                onPress={() => setDraftModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dialogCancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.dialogConfirmBtn, { backgroundColor: colors.navyPrimary }]}
                onPress={handleConfirmMoveToDraft}
                activeOpacity={0.85}
              >
                <Text style={styles.dialogConfirmBtnText}>Save as Draft</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── I. MODAL 2: ACCEPT & PUBLISH PACKAGE DETAILS CONFIRMATION ─────── */}
      <Modal
        visible={publishModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPublishModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPublishModalVisible(false)}
          >
            <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
          </Pressable>

          <View
            style={[
              styles.packageDetailsCard,
              { backgroundColor: colors.card, borderColor: colors.cardBorder },
            ]}
          >
            {/* Header */}
            <View style={styles.dialogHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <Ionicons
                  name="paper-plane-outline"
                  size={20}
                  color={colors.navyAccent}
                  style={{ marginRight: 8 }}
                />
                <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
                  Package Details
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPublishModalVisible(false)}
                hitSlop={10}
                style={[styles.dialogCloseBtn, { backgroundColor: colors.pillBg }]}
              >
                <Ionicons name="close" size={17} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.dialogSubtitle, { color: colors.textSecondary }]}>
              Confirm required package information before publishing to the client portal.
            </Text>

            <ScrollView
              style={styles.packageDetailsScrollView}
              showsVerticalScrollIndicator={true}
              contentContainerStyle={styles.packageDetailsScrollContent}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled={true}
            >
              {/* 1. PACKAGE NAME */}
              <View style={styles.formFieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PACKAGE NAME (REQUIRED)
                </Text>
                <TextInput
                  style={[
                    styles.dialogTextInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: !packageNameInput.trim() ? '#EF4444' : colors.cardBorder,
                      color: colors.textPrimary,
                    },
                  ]}
                  value={packageNameInput}
                  onChangeText={setPackageNameInput}
                  placeholder="e.g. Goa Coastal Gateway Package"
                  placeholderTextColor={colors.textMuted}
                />
                {!packageNameInput.trim() && (
                  <Text style={styles.fieldErrorText}>* Package name is required</Text>
                )}
              </View>

              {/* 2. PACKAGE AMOUNT / CUSTOMER PRICE */}
              <View style={styles.formFieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  PACKAGE AMOUNT / PRICE (REQUIRED)
                </Text>
                <View
                  style={[
                    styles.priceInputRow,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: !isPriceValid ? '#EF4444' : colors.cardBorder,
                    },
                  ]}
                >
                  <Text style={[styles.currencyPrefix, { color: colors.navyAccent }]}>₹</Text>
                  <TextInput
                    style={[styles.priceTextInput, { color: colors.textPrimary }]}
                    value={packagePriceInput}
                    onChangeText={(val) => {
                      const clean = val.replace(/[^\d]/g, '');
                      setPackagePriceInput(clean);
                    }}
                    placeholder="50000"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                  />
                </View>
                {!isPriceValid && (
                  <Text style={styles.fieldErrorText}>* Amount must be greater than ₹0</Text>
                )}
              </View>

              {/* 3. EXACT TRAVEL DATES */}
              <View style={styles.formFieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  TRAVEL DATES ({itineraryTotalDays} {itineraryTotalDays === 1 ? 'DAY' : 'DAYS'} REQUIRED)
                </Text>
                <TouchableOpacity
                  style={[
                    styles.datePickerTrigger,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: !areDatesValid ? '#EF4444' : colors.cardBorder,
                    },
                  ]}
                  onPress={() => setCalendarPickerVisible(true)}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={17}
                    color={areDatesValid ? colors.navyAccent : '#EF4444'}
                    style={{ marginRight: 8 }}
                  />
                  <View style={{ flex: 1 }}>
                    {areDatesValid ? (
                      <Text style={[styles.dateTriggerText, { color: colors.textPrimary }]}>
                        {formatSummaryDate(publishStartDate!)} – {formatSummaryDate(publishEndDate!)} ({itineraryTotalDays} {itineraryTotalDays === 1 ? 'day' : 'days'})
                      </Text>
                    ) : (
                      <Text style={[styles.dateTriggerPlaceholder, { color: colors.textMuted }]}>
                        Tap to select start date ({itineraryTotalDays} {itineraryTotalDays === 1 ? 'day' : 'days'})...
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                </TouchableOpacity>
                {!areDatesValid && (
                  <Text style={styles.fieldErrorText}>* Exact start date ({itineraryTotalDays} days) is required</Text>
                )}
              </View>

              {/* 4. PACKAGE CATEGORIES (REQUIRED FOR PUBLISHING) */}
              <View style={styles.formFieldGroup}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                  }}
                >
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginBottom: 0 }]}>
                    PACKAGE CATEGORIES (AT LEAST 1 REQUIRED)
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      color: selectedCategoryIds.length > 0 ? colors.navyAccent : '#EF4444',
                      fontWeight: '700',
                    }}
                  >
                    {selectedCategoryIds.length} selected
                  </Text>
                </View>
                <View style={styles.categoryChipsContainer}>
                  {availableCategories.length === 0 ? (
                    <View style={{ paddingVertical: 12, alignItems: 'center', width: '100%' }}>
                      <ActivityIndicator size="small" color={colors.navyAccent} />
                    </View>
                  ) : (
                    availableCategories.map((cat) => {
                    const isSelected = selectedCategoryIds.includes(cat.id);
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => toggleCategory(cat.id)}
                        activeOpacity={0.7}
                        style={[
                          styles.categoryChip,
                          {
                            backgroundColor: isSelected
                              ? colors.navyPrimary
                              : colors.inputBg,
                            borderColor: isSelected
                              ? colors.navyPrimary
                              : colors.cardBorder,
                          },
                        ]}
                      >
                        {isSelected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={13}
                            color="#FFFFFF"
                            style={{ marginRight: 4 }}
                          />
                        )}
                        <Text
                          style={[
                            styles.categoryChipText,
                            {
                              color: isSelected ? '#FFFFFF' : colors.textPrimary,
                              fontWeight: isSelected ? '700' : '500',
                            },
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
                </View>
                {selectedCategoryIds.length === 0 && (
                  <Text style={[styles.fieldErrorText, { marginTop: 4, marginBottom: 4 }]}>
                    * Please select at least 1 category before publishing
                  </Text>
                )}
              </View>

              {/* 5. COMPACT FINAL PACKAGE SUMMARY REVIEW */}
              <View
                style={[
                  styles.summaryReviewCard,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                    borderColor: colors.cardBorder,
                    marginTop: 10,
                    marginBottom: 6,
                  },
                ]}
              >
                <Text style={[styles.summaryReviewHeader, { color: colors.textMuted }]}>
                  FINAL PACKAGE SUMMARY
                </Text>

                <View style={styles.summaryReviewRow}>
                  <Text style={[styles.summaryReviewLabel, { color: colors.textSecondary }]}>
                    Package
                  </Text>
                  <Text
                    style={[styles.summaryReviewValue, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {packageNameInput.trim() || '—'}
                  </Text>
                </View>

                <View style={styles.summaryReviewRow}>
                  <Text style={[styles.summaryReviewLabel, { color: colors.textSecondary }]}>
                    Price
                  </Text>
                  <Text
                    style={[
                      styles.summaryReviewValue,
                      { color: colors.navyAccent, fontWeight: '800' },
                    ]}
                  >
                    {isPriceValid ? `₹${parsedPriceNumber.toLocaleString('en-IN')}` : '—'}
                  </Text>
                </View>

                <View style={styles.summaryReviewRow}>
                  <Text style={[styles.summaryReviewLabel, { color: colors.textSecondary }]}>
                    Dates
                  </Text>
                  <Text style={[styles.summaryReviewValue, { color: colors.textPrimary }]}>
                    {areDatesValid
                      ? `${formatSummaryDate(publishStartDate!)} – ${formatSummaryDate(publishEndDate!)}`
                      : 'Dates required'}
                  </Text>
                </View>

                <View style={styles.summaryReviewRow}>
                  <Text style={[styles.summaryReviewLabel, { color: colors.textSecondary }]}>
                    Duration
                  </Text>
                  <Text style={[styles.summaryReviewValue, { color: colors.textPrimary }]}>
                    {areDatesValid ? `${computedDurationDays} Days` : `${itineraryTotalDays} Days`}
                  </Text>
                </View>

                <View style={styles.summaryReviewRow}>
                  <Text style={[styles.summaryReviewLabel, { color: colors.textSecondary }]}>
                    Categories
                  </Text>
                  <Text
                    style={[
                      styles.summaryReviewValue,
                      {
                        color:
                          selectedCategoryIds.length > 0
                            ? colors.textPrimary
                            : '#EF4444',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedCategoryIds.length > 0
                      ? availableCategories
                          .filter((c) => selectedCategoryIds.includes(c.id))
                          .map((c) => c.name)
                          .join(', ')
                      : 'At least 1 required'}
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* ACTION BUTTONS (FIXED AT BOTTOM) */}
            <View
              style={[
                styles.dialogButtonsRow,
                {
                  paddingTop: 12,
                  marginTop: 8,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.cardBorder,
                },
              ]}
            >
              <TouchableOpacity
                style={[styles.dialogCancelBtn, { backgroundColor: colors.pillBg }]}
                onPress={() => setPublishModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dialogCancelBtnText, { color: colors.textSecondary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.dialogConfirmBtn,
                  {
                    backgroundColor: isPublishFormValid
                      ? colors.navyPrimary
                      : isDark
                      ? '#1E293B'
                      : '#CBD5E1',
                  },
                ]}
                disabled={!isPublishFormValid}
                onPress={handleConfirmPublish}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="paper-plane"
                  size={15}
                  color={isPublishFormValid ? '#FFFFFF' : colors.textMuted}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.dialogConfirmBtnText,
                    { color: isPublishFormValid ? '#FFFFFF' : colors.textMuted },
                  ]}
                >
                  Publish Package
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── CALENDAR PICKER MODAL FOR PACKAGE DATES (TRAVEL AGENT) ───────── */}
      <CalendarPickerModal
        visible={calendarPickerVisible}
        onClose={() => setCalendarPickerVisible(false)}
        startDate={publishStartDate}
        endDate={publishEndDate}
        fixedDurationDays={itineraryTotalDays}
        onSelectDates={(s, e) => {
          if (s) {
            const calculatedEnd =
              e ||
              new Date(
                s.getFullYear(),
                s.getMonth(),
                s.getDate() + itineraryTotalDays - 1
              );
            setPublishStartDate(s);
            setPublishEndDate(calculatedEnd);
          }
        }}
        accentColor={colors.navyPrimary}
        title={`Select Package Dates (${itineraryTotalDays} ${itineraryTotalDays === 1 ? 'Day' : 'Days'})`}
      />

      {/* ── CALENDAR PICKER MODAL FOR NORMAL USER TRIP DATES (IF DATES WERE MISSING) ── */}
      <CalendarPickerModal
        visible={normalUserDatePickerVisible}
        onClose={() => setNormalUserDatePickerVisible(false)}
        startDate={publishStartDate}
        endDate={publishEndDate}
        fixedDurationDays={itineraryTotalDays}
        onSelectDates={(s, e) => {
          if (s) {
            const calculatedEnd =
              e ||
              new Date(
                s.getFullYear(),
                s.getMonth(),
                s.getDate() + itineraryTotalDays - 1
              );
            setPublishStartDate(s);
            setPublishEndDate(calculatedEnd);
            setNormalUserDatePickerVisible(false);
            executeNormalUserAddToMyTrips(s, calculatedEnd);
          }
        }}
        accentColor="#2563EB"
        title={`Select Dates for ${destinationParam} (${itineraryTotalDays} ${itineraryTotalDays === 1 ? 'Day' : 'Days'})`}
      />

      {/* ── J. "FINALIZING YOUR TRIP" LOADING MODAL ─────────────────────────── */}
      <Modal visible={finalizingVisible} transparent animationType="fade">
        <View style={styles.finalizingOverlay}>
          <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />

          <View style={styles.finalizingCard}>
            <Animated.View style={[styles.rocketWrap, animatedRocketStyle]}>
              <Text style={{ fontSize: 40 }}>{isDraftSaving ? '📝' : '🚀'}</Text>
            </Animated.View>

            <Text style={styles.finalizingTitle}>
              {isDraftSaving ? 'SAVING DRAFT' : (isNormalUser ? 'SAVING TRIP' : 'PUBLISHING ITINERARY')}
            </Text>
            <Text style={styles.finalizingSubtitle}>
              {isDraftSaving ? draftNameInput : (isNormalUser ? (draftNameInput || `${destinationParam} Vacation`) : packageNameInput)}
            </Text>

            <View style={styles.progressBarTrack}>
              <View
                style={[
                  styles.progressBarFill,
                  { width: `${progressPercent}%`, backgroundColor: colors.navyAccent },
                ]}
              />
            </View>

            <View style={styles.progressTextRow}>
              <Text style={[styles.progressPercentText, { color: colors.navyAccent }]}>{progressPercent}%</Text>
              <Text style={styles.stageStatusText}>{loadingStageText}</Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── CONTEXTUAL ACTIVITY AI EDITING PANEL (PHASE 1) ───────────────── */}
      <ContextualActivityAiPanel />

      {/* ── PLACE DETAILS MODAL (PHASE 4) ────────────────────────────────── */}
      <PlaceDetailsModal
        visible={isPlaceDetailsOpen}
        onClose={closePlaceDetails}
        place={selectedPlaceDetails}
      />

      {/* ── LEAVE ITINERARY GUARD MODAL (PHASE 5) ────────────────────────── */}
      <LeaveItineraryModal {...leaveGuard.modalProps} />

      {/* ── ACTIVITY ACTION MENU MODAL (PHASE 5) ─────────────────────────── */}
      <ActivityActionMenuModal
        visible={actionMenuVisible}
        activityTitle={actionMenuAct?.title || ''}
        onClose={() => {
          setActionMenuVisible(false);
        }}
        onMoveSameDay={() => {
          setActionMenuVisible(false);
          setMoveSameDayVisible(true);
        }}
        onSwapAnotherDay={() => {
          setActionMenuVisible(false);
          setSwapAnotherDayVisible(true);
        }}
        onDeleteActivity={() => {
          setActionMenuVisible(false);
          setDeleteConfirmVisible(true);
        }}
      />

      {/* ── DELETE ACTIVITY CONFIRM MODAL (PHASE 5) ──────────────────────── */}
      <DeleteActivityConfirmModal
        visible={deleteConfirmVisible}
        activityTitle={actionMenuAct?.title || ''}
        isDeleting={isDeleting}
        onCancel={() => {
          setDeleteConfirmVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmRemove={handleConfirmDelete}
      />

      {/* ── MOVE SAME DAY MODAL (PHASE 5) ─────────────────────────────────── */}
      <MoveSameDayModal
        visible={moveSameDayVisible}
        targetActivityId={actionMenuAct?.id || ''}
        activities={currentDayActsForMove}
        dayNumber={actionMenuAct?.day || 1}
        isMoving={isMoving}
        onClose={() => {
          setMoveSameDayVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmMove={handleConfirmMoveSameDay}
      />

      {/* ── SWAP ANOTHER DAY MODAL (PHASE 5) ─────────────────────────────── */}
      <SwapAnotherDayModal
        visible={swapAnotherDayVisible}
        activityTitle={actionMenuAct?.title || ''}
        currentDayNumber={actionMenuAct?.day || 1}
        allDays={allDaysForSwap}
        isSwapping={isSwapping}
        onClose={() => {
          setSwapAnotherDayVisible(false);
          setActionMenuAct(null);
        }}
        onConfirmSwap={handleConfirmSwapAnotherDay}
      />

      {/* ── CONTEXTUAL UNDO BANNER (PHASE 4+) ────────────────────────────── */}
      <ContextualUndoBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  appBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarCenter: {
    flex: 1,
    marginLeft: 12,
  },
  appBarTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  appBarSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 1,
  },
  topEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  topEditText: {
    fontSize: 12,
    fontWeight: '700',
  },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  breadcrumbItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  breadcrumbDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breadcrumbInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  breadcrumbLabel: {
    fontSize: 11,
  },
  breadcrumbConnector: {
    flex: 1,
    height: 1,
    marginHorizontal: 6,
  },
  scrollContent: {
    padding: 16,
  },
  heroCard: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroDestinationName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  completeItineraryPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  completeItineraryText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  heroStatPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroLogisticsRow: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    paddingTop: 10,
  },
  heroBadgeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroBadgeText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
  },
  minimalAlertCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  minimalAlertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  minimalAlertTextCol: {
    flex: 1,
  },
  minimalAlertTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  minimalAlertSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  toggleDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 2,
    marginLeft: 6,
  },
  toggleDetailsBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  minimalDetailsList: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 4,
  },
  minimalItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  minimalItemBullet: {
    fontSize: 12,
    lineHeight: 16,
  },
  minimalItemText: {
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },
  minimalAllClearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  minimalAllClearText: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
  },
  gapNoticeBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gapNoticeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  gapNoticeTitle: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  gapNoticeSubtitle: {
    fontSize: 10.5,
    marginTop: 1,
  },
  resolveHotelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  resolveHotelText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  timelineSectionHeader: {
    marginBottom: 10,
  },
  timelineSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  timelineSectionSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  dayBlock: {
    marginBottom: 16,
  },
  dayHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  dayNumberSquare: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  dayNumberSquareText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  dayHeaderTextCol: {
    flex: 1,
  },
  dayDateTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dayThemeText: {
    fontSize: 11,
    marginTop: 1,
  },
  dayBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dayBadgePillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  timelineRailContainer: {
    paddingLeft: 4,
  },
  timelineItemRow: {
    flexDirection: 'row',
  },
  railColumn: {
    width: 20,
    alignItems: 'center',
  },
  nodeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 14,
  },
  railLine: {
    width: 1.5,
    flex: 1,
    marginVertical: 4,
  },
  itemContentCol: {
    flex: 1,
    paddingLeft: 8,
    paddingBottom: 8,
  },
  activityCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  activityCardInner: {
    flexDirection: 'row',
  },
  activityThumb: {
    width: 54,
    height: 54,
    borderRadius: 8,
    marginRight: 10,
  },
  activityThumbFallback: {
    width: 54,
    height: 54,
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityInfoCol: {
    flex: 1,
  },
  activityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  activityTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    marginRight: 6,
  },
  askAiCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  askAiCardBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  threeDotCardBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  addPlaceBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  activityDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 5,
  },
  activityBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 3,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  timePillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  genrePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  genrePillText: {
    fontSize: 10,
    fontWeight: '500',
  },
  attireRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  attireText: {
    fontSize: 9.5,
  },
  freeTimeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  freeTimeTitle: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  freeTimeSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  logisticCard: {
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  logisticHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  logisticTitle: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  logisticMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  logisticTime: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  logisticDetails: {
    fontSize: 10.5,
    marginLeft: 4,
  },
  logisticTicket: {
    fontSize: 10.5,
    fontWeight: '500',
    marginLeft: 4,
  },
  bottomActionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'column',
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  bottomTwoButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  draftActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  publishActionBtn: {
    flex: 1.2,
    height: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  validateAiBtn: {
    width: '100%',
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  validateAiBtnText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  // ── Validation Result Sheet ────────────────────────────────────────────────
  validationSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  validationSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  validationSheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  validationSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
  },
  validationSummaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  validationSummaryBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  validationIssuesList: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  validationAllClearBox: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 24,
  },
  validationAllClearTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  validationAllClearSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    fontWeight: '500',
  },
  validationIssueCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  validationIssueTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  validationIssueSeverityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  validationIssueSeverityText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  validationIssueActivity: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  validationIssueMessage: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  validationActionsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  validationFixManualBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  validationFixManualBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  validationAskAiBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  validationAskAiBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 26, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  namingDialogCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  packageDetailsCard: {
    width: '100%',
    maxWidth: 420,
    height: Math.min(Math.round(SCREEN_HEIGHT * 0.82), 700),
    maxHeight: '90%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
    display: 'flex',
    flexDirection: 'column',
  },
  packageDetailsScrollView: {
    flex: 1,
    width: '100%',
  },
  packageDetailsScrollContent: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  dialogCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formFieldGroup: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  priceInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '800',
    marginRight: 6,
  },
  priceTextInput: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    height: '100%',
  },
  datePickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  dateTriggerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dateTriggerPlaceholder: {
    fontSize: 13,
    fontWeight: '500',
  },
  fieldErrorText: {
    color: '#EF4444',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 3,
  },
  summaryReviewCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
    marginBottom: 6,
  },
  summaryReviewHeader: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  summaryReviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  summaryReviewLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryReviewValue: {
    fontSize: 12.5,
    fontWeight: '700',
    maxWidth: '65%',
    textAlign: 'right',
  },
  categoryChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  categoryChipText: {
    fontSize: 12,
  },
  dialogHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  dialogSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 14,
  },
  dialogTextInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '600',
    marginBottom: 0,
  },
  dialogButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dialogCancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogCancelBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dialogConfirmBtn: {
    flex: 1.3,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogConfirmBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  finalizingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 26, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  finalizingCard: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    padding: 20,
  },
  rocketWrap: {
    marginBottom: 14,
  },
  finalizingTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  finalizingSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 18,
  },
  progressBarTrack: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  progressPercentText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  stageStatusText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '500',
  },
});
