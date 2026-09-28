import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  TextInput,
  Pressable,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useItineraryStore, ActivityItem } from '@/stores/itineraryStore';
import { useTripStore } from '@/stores/tripStore';
import { restoreItineraryFromData, getTrip } from '@/services/tripApi';
import {
  buildDayTimeline,
  TimelineDisplayItem,
  BookingPayload,
} from '@/services/timelineService';
import {
  parseTimeToMinutes,
  minutesToTimeString,
  snapTo15Minutes,
  formatTravelTime,
} from '@/services/timelineValidator';
import { ClockTimePicker } from '@/components/ui/ClockTimePicker';
import {
  getTodayDateString,
  getDefaultEndDateString,
  parseLocalDate,
  calculateCurrentTripDay,
} from '@/services/dateUtils';

export default function DayByDayItineraryScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // ── PARAMETERS PASSED FROM TRIP DETAILS SCREEN ─────────────────────────────
  const tripName =
    (params.tripName as string) ||
    (params.destination ? `${params.destination} Vacation` : 'Travel Vacation');
  const destination = (params.destination as string) || 'Goa';
  const numDaysParam = Number(params.numberOfDays) || 7;
  const startDateParam = (params.startDate as string) || getTodayDateString();
  const endDateParam = (params.endDate as string) || getDefaultEndDateString(numDaysParam, parseLocalDate(startDateParam));
  const budgetParam = (params.budget as string) || '50,000';

  const bookingDetailsParam = params.bookingDetails as string | undefined;
  const bookingsData: BookingPayload | null = useMemo(() => {
    if (!bookingDetailsParam) return null;
    try {
      return JSON.parse(bookingDetailsParam);
    } catch {
      return null;
    }
  }, [bookingDetailsParam]);

  // ── CURRENT / SELECTED DAY INITIALIZATION ──
  const initialTargetDay = useMemo(() => {
    const passedDay = Number(params.selectedDay || params.initialDay || params.day);
    if (!isNaN(passedDay) && passedDay >= 1) {
      return Math.min(passedDay, Math.max(1, numDaysParam));
    }
    return calculateCurrentTripDay(startDateParam, endDateParam, numDaysParam);
  }, [params.selectedDay, params.initialDay, params.day, startDateParam, endDateParam, numDaysParam]);

  const [selectedDay, setSelectedDay] = useState(initialTargetDay);
  const dayPillsScrollRef = useRef<ScrollView>(null);
  const dayPillOffsets = useRef<Record<number, number>>({});

  // Sync selected day if parameters change or async trip details arrive
  useEffect(() => {
    const passedDay = Number(params.selectedDay || params.initialDay || params.day);
    if (!isNaN(passedDay) && passedDay >= 1) {
      setSelectedDay(Math.min(passedDay, Math.max(1, numDaysParam)));
    } else if (startDateParam) {
      const current = calculateCurrentTripDay(startDateParam, endDateParam, numDaysParam);
      setSelectedDay(current);
    }
  }, [params.selectedDay, params.initialDay, params.day, startDateParam, endDateParam, numDaysParam]);

  // Auto-scroll horizontal day tabs to selectedDay
  useEffect(() => {
    if (selectedDay > 1) {
      const timer = setTimeout(() => {
        const xOffset = dayPillOffsets.current[selectedDay];
        if (typeof xOffset === 'number') {
          dayPillsScrollRef.current?.scrollTo({ x: Math.max(0, xOffset - 16), animated: true });
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [selectedDay]);


  // Store integration
  const itinerary = useItineraryStore((s) => s.itinerary);
  const unscheduledPool = useItineraryStore((s) => s.unscheduledPool);
  const initItinerary = useItineraryStore((s) => s.initItinerary);
  const removeActivity = useItineraryStore((s) => s.removeActivity);
  const addActivity = useItineraryStore((s) => s.addActivity);
  const updateActivity = useItineraryStore((s) => s.updateActivity);
  const swapActivities = useItineraryStore((s) => s.swapActivities);
  const moveActivityToDay = useItineraryStore((s) => s.moveActivityToDay);
  const autoResolveDayConflicts = useItineraryStore((s) => s.autoResolveDayConflicts);
  const addUnscheduledToDay = useItineraryStore((s) => s.addUnscheduledToDay);
  const removeUnscheduled = useItineraryStore((s) => s.removeUnscheduled);
  const addTrip = useTripStore((s) => s.addTrip);
  const updateTrip = useTripStore((s) => s.updateTrip);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  const handleSaveDraft = async () => {
    if (isSavingDraft) return;
    setIsSavingDraft(true);

    try {
      const days = [];
      for (let d = 1; d <= numDaysParam; d++) {
        const acts = itinerary[d] || [];
        days.push({
          dayNumber: d,
          activities: acts.map((act) => ({
            id: String(act.id),
            title: act.title,
            time: act.time,
            duration: act.duration,
            location: act.location,
            description: act.description,
            imageUrl: act.imageUrl,
            latitude: act.latitude,
            longitude: act.longitude,
          })),
        });
      }

      const rawHotel = (bookingsData as any)?.hotels?.[0] || (bookingsData as any)?.hotel;
      const hotelName = rawHotel?.hotelName || rawHotel?.name || 'Hotel';
      const rawFlight = (bookingsData as any)?.flights?.[0] || (bookingsData as any)?.flight;
      const flightName = rawFlight?.airline ? `${rawFlight.airline} ${rawFlight.flightNumber || ''}`.trim() : undefined;
      const firstImage = days[0]?.activities?.find((a: any) => a.imageUrl)?.imageUrl || '';

      const tripDataPayload = {
        title: tripName || `${destination} Vacation Draft`,
        destination,
        category: 'MANUAL ITINERARY',
        status: 'Draft' as const,
        duration: `${numDaysParam} Days`,
        totalDays: numDaysParam,
        startDate: startDateParam || undefined,
        endDate: endDateParam || undefined,
        dates: startDateParam && endDateParam ? `${startDateParam} – ${endDateParam}` : `${numDaysParam} Days`,
        group: 'Personal Trip',
        price: budgetParam ? `₹${budgetParam}` : '₹50,000',
        hotel: hotelName,
        flight: flightName,
        image: firstImage,
        itineraryData: {
          days,
          bookings: bookingsData,
        },
      };

      const existingTripId = (params.tripId as string) || useItineraryStore.getState().tripId;
      if (existingTripId) {
        await updateTrip(existingTripId, {
          title: tripDataPayload.title,
          status: 'Draft',
          itineraryData: tripDataPayload.itineraryData,
          totalDays: numDaysParam,
          startDate: tripDataPayload.startDate,
          endDate: tripDataPayload.endDate,
        });
      } else {
        const created = await addTrip(tripDataPayload as any);
        useItineraryStore.setState({ tripId: created.id });
      }

      Alert.alert('Draft Saved', 'Your itinerary has been saved to your private drafts.', [
        { text: 'Keep Editing', style: 'cancel' },
        { text: 'Go to My Trips', onPress: () => router.replace('/(tabs)/wallet' as any) },
      ]);
    } catch (err: any) {
      console.error('Failed to save manual draft:', err);
      Alert.alert('Error', err?.message || 'Could not save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Initialize store with days and destination or restore from tripId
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

        // If store already holds activities for THIS tripId and user is confirmed owner, preserve them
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

              const restored = restoreItineraryFromData(remote.itineraryData);
              useItineraryStore.getState().loadSavedItinerary(
                remote.destination || destination,
                remote.totalDays || numDaysParam,
                restored,
                {},
                tripIdStr
              );
              return;
            }
          } catch (e) {
            console.error('Failed to fetch remote trip in day-by-day:', e);
          }
        }

        if (isCancelled) return;

        if (trip?.itineraryData) {
          const restored = restoreItineraryFromData(trip.itineraryData);
          useItineraryStore.getState().loadSavedItinerary(
            trip.destination || destination,
            trip.totalDays || numDaysParam,
            restored,
            {},
            tripIdStr
          );
        } else {
          // Trip exists but has no itineraryData yet -> initialize empty days without wiping
          initItinerary(numDaysParam, destination, tripIdStr);
        }
      };

      restoreForTrip();
      return () => {
        isCancelled = true;
      };
    } else {
      // New manual draft creation without a tripId -> preserve if already has activities for this destination
      const currentItinerary = useItineraryStore.getState().itinerary;
      const currentKeys = Object.keys(currentItinerary);
      const hasExistingActivities = currentKeys.some(
        (k) => (currentItinerary[Number(k)] || []).length > 0
      );
      const prevDestination = useItineraryStore.getState().destination;
      const isSameDestination =
        Boolean(prevDestination) &&
        prevDestination.trim().toLowerCase() === destination.trim().toLowerCase();

      if (hasExistingActivities && isSameDestination) {
        return;
      }

      initItinerary(numDaysParam, destination, null);
    }
  }, [numDaysParam, destination, params.tripId]);

  // ── MODALS STATE ───────────────────────────────────────────────────────────
  // 1. Edit Time Modal
  const [editingActivity, setEditingActivity] = useState<ActivityItem | null>(null);
  const [editTimeValue, setEditTimeValue] = useState('');

  // 2. Move to Day Modal
  const [movingActivity, setMovingActivity] = useState<ActivityItem | null>(null);

  // 3. Swap Activities Modal
  const [swappingActivity, setSwappingActivity] = useState<ActivityItem | null>(null);

  // 4. Quick Fallback Add Place Modal
  const [addPlaceModalVisible, setAddPlaceModalVisible] = useState(false);
  const [newPlaceTitle, setNewPlaceTitle] = useState('');
  const [newPlaceTime, setNewPlaceTime] = useState('12:30 PM');
  const [newPlaceDuration, setNewPlaceDuration] = useState('1 hour');

  // 5. Travel Time Modal
  const [travelModalActivity, setTravelModalActivity] = useState<ActivityItem | null>(null);
  const [travelModalNextTitle, setTravelModalNextTitle] = useState('');
  const [travelMinutesInput, setTravelMinutesInput] = useState<number | null>(null);
  const [customTravelText, setCustomTravelText] = useState('');

  // ── DATE PARSER ────────────────────────────────────────────────────────────
  const parseDate = (dateValue: any): Date => {
    return parseLocalDate(dateValue);
  };

  const formatShortDate = (date: Date) => {
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });
  };

  const formatFullDate = (date: Date) => {
    return date.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });
  };

  // ── DYNAMIC TRIP DAYS BASED ON USER INPUT ─────────────────────────────────
  const tripDays = useMemo(() => {
    const days = [];
    const start = parseDate(startDateParam);
    const totalDays = Math.max(1, numDaysParam);

    for (let i = 0; i < totalDays; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(start.getDate() + i);

      days.push({
        dayNumber: i + 1,
        date: currentDate,
        shortDate: formatShortDate(currentDate),
        fullDate: formatFullDate(currentDate),
      });
    }
    return days;
  }, [startDateParam, numDaysParam]);

  const currentDay = tripDays.find((day) => day.dayNumber === selectedDay) || tripDays[0];
  const currentActivities = itinerary[selectedDay] || [];
  const currentUnscheduled = unscheduledPool[selectedDay] || [];

  // ── BUILD TIMELINE ITEMS (Combines Bookings, Transport, User Activities & Free Slots) ─
  const timelineResult = useMemo(() => {
    return buildDayTimeline({
      dayNumber: selectedDay,
      totalDays: numDaysParam,
      destination,
      originCity: bookingsData?.flight?.from?.split('(')[0]?.trim() || 'Mumbai',
      date: currentDay?.date || new Date(),
      activities: currentActivities,
      bookings: bookingsData,
    });
  }, [selectedDay, numDaysParam, destination, currentActivities, bookingsData, currentDay]);

  const scheduledItems = timelineResult.timeline;

  // ── AUTO-RESOLVE CONFLICTS HANDLER (Section 3.C) ───────────────────────────
  const handleAutoResolveConflicts = () => {
    const hasFlight = Boolean(
      bookingsData?.flight &&
        (bookingsData.flight.airline ||
          bookingsData.flight.pnr ||
          bookingsData.flight.flightNumber ||
          bookingsData.flight.departureTime ||
          bookingsData.flight.arrivalTime)
    );
    const hasHotel = Boolean(
      bookingsData?.hotel &&
        (bookingsData.hotel.hotelName || bookingsData.hotel.confirmationCode)
    );

    const result = autoResolveDayConflicts(selectedDay, {
      isArrivalDay: selectedDay === 1,
      isDepartureDay: selectedDay === numDaysParam,
      hasFlight,
      hasHotel,
    });

    if (result.log.length > 0) {
      Alert.alert(
        '⚡ Schedule Auto-Resolved!',
        `The engine adjusted your schedule to satisfy 30-min commute buffers and operating hours:\n\n• ${result.log.join(
          '\n• '
        )}`
      );
    } else {
      Alert.alert('All Clear! ✨', 'No conflicts detected on this day.');
    }
  };

  // ── EDIT TIME HANDLERS (15-Min Snapping) ──────────────────────────────────
  const openEditTimeModal = (act: ActivityItem) => {
    setEditingActivity(act);
    setEditTimeValue(act.time);
  };

  const handleShiftEditTime = (deltaMinutes: number) => {
    const currentMin = parseTimeToMinutes(editTimeValue);
    const shifted = snapTo15Minutes(currentMin + deltaMinutes);
    setEditTimeValue(minutesToTimeString(shifted));
  };

  const handleSaveEditedTime = () => {
    if (!editingActivity) return;
    const snappedMin = snapTo15Minutes(parseTimeToMinutes(editTimeValue));
    const newTime = minutesToTimeString(snappedMin);
    const durMin = editingActivity.durationMinutes || 60;
    const endMin = snappedMin + durMin;

    updateActivity(selectedDay, editingActivity.id, {
      time: newTime,
      startMinutes: snappedMin,
      endMinutes: endMin,
      endTime: minutesToTimeString(endMin),
    });

    setEditingActivity(null);
  };

  // ── TRAVEL TIME HANDLERS ──────────────────────────────────────────────────
  const openTravelTimeModal = (act: ActivityItem, nextTitle: string) => {
    setTravelModalActivity(act);
    setTravelModalNextTitle(nextTitle);
    const curr = act.travelTimeMinutes ?? null;
    setTravelMinutesInput(curr);
    setCustomTravelText(curr ? String(curr) : '');
  };

  const handleSaveTravelTime = () => {
    if (!travelModalActivity) return;
    const customNum = customTravelText.trim() ? parseInt(customTravelText.trim(), 10) : null;
    const minutesToSave =
      !isNaN(Number(customNum)) && Number(customNum) > 0 ? Number(customNum) : travelMinutesInput;

    updateActivity(selectedDay, travelModalActivity.id, {
      travelTimeMinutes: minutesToSave && minutesToSave > 0 ? minutesToSave : undefined,
    });
    setTravelModalActivity(null);
  };

  const handleRemoveTravelTime = () => {
    if (!travelModalActivity) return;
    updateActivity(selectedDay, travelModalActivity.id, {
      travelTimeMinutes: undefined,
    });
    setTravelModalActivity(null);
  };

  // ── SWAP ACTIVITIES HANDLER ───────────────────────────────────────────────
  const handlePerformSwap = (otherActivityId: number | string) => {
    if (!swappingActivity) return;
    swapActivities(selectedDay, swappingActivity.id, otherActivityId);
    setSwappingActivity(null);
  };

  // ── MOVE TO DAY HANDLER ───────────────────────────────────────────────────
  const handlePerformMove = (targetDayNumber: number) => {
    if (!movingActivity) return;
    moveActivityToDay(selectedDay, targetDayNumber, movingActivity.id);
    setMovingActivity(null);
  };

  // ── QUICK MANUAL ADD PLACE ───────────────────────────────────────────────
  const handleSavePlace = () => {
    if (!newPlaceTitle.trim()) {
      Alert.alert('Required', 'Please enter a place or attraction name.');
      return;
    }

    const newActivity: ActivityItem = {
      id: Date.now(),
      title: newPlaceTitle.trim(),
      time: newPlaceTime.trim() || '12:30 PM',
      duration: newPlaceDuration.trim() || '1 hour',
      icon: 'location-outline',
    };

    addActivity(selectedDay, newActivity);
    setNewPlaceTitle('');
    setAddPlaceModalVisible(false);
  };

  const handleRemoveActivity = (activityId: number | string) => {
    removeActivity(selectedDay, activityId);
  };

  const handleReviewItinerary = () => {
    router.push({
      pathname: '/draft-preview',
      params: {
        tripId: params.tripId as string,
        tripName,
        destination,
        startDate: startDateParam,
        endDate: endDateParam,
        numberOfDays: String(numDaysParam),
        budget: budgetParam,
        bookingDetails: bookingDetailsParam,
        mode: (params.mode as string) || 'manual',
      },
    } as any);
  };

  // ── THEME COLORS (New App Design System) ───────────────────────────────────
  const bgColor = isDark ? '#0D1120' : '#FFFFFF';
  const cardBg = isDark ? 'rgba(18, 25, 42, 0.92)' : '#FFFFFF';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : '#EAEAEA';
  const textPrimary = isDark ? '#D8DDED' : '#242424';
  const textSec = isDark ? '#8792A8' : '#8A98A4';
  const accentColor = '#1d4c7d';

  // Helper to get matching icon for timeline item
  const getTimelineIcon = (item: TimelineDisplayItem): keyof typeof Ionicons.glyphMap => {
    if (item.icon === 'car') return 'car-outline';
    if (item.icon === 'airplane') return 'airplane-outline';
    if (item.icon === 'briefcase') return 'briefcase-outline';
    if (item.icon === 'sunny') return 'sunny-outline';
    if (item.icon === 'business') return 'business-outline';
    if (item.activity?.icon) return item.activity.icon;
    return 'location-outline';
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: bgColor }]} edges={['top', 'bottom']}>
      <View style={[styles.container, { backgroundColor: bgColor }]}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: cardBg, borderColor: cardBorder }]}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={20} color={textPrimary} />
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={[
                styles.modeBadge,
                { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.22)' : '#E6F0FA' },
              ]}
            >
              <Text style={[styles.modeBadgeText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
                {numDaysParam} DAYS ITINERARY
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.saveDraftBtn, { backgroundColor: cardBg, borderColor: cardBorder }]}
              onPress={handleSaveDraft}
              activeOpacity={0.8}
              disabled={isSavingDraft}
            >
              <Ionicons name="bookmark-outline" size={13} color={accentColor} style={{ marginRight: 4 }} />
              <Text style={[styles.saveDraftBtnText, { color: accentColor }]}>
                {isSavingDraft ? 'Saving...' : 'Save Draft'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* TITLE */}
        <View style={styles.titleSection}>
          <Text style={[styles.title, { color: textPrimary }]}>{tripName}</Text>
          <Text style={[styles.subtitle, { color: textSec }]}>
            Tap any day to view or customize its scheduled places
          </Text>
        </View>

        {/* DYNAMIC DAY TABS */}
        <View>
          <ScrollView
            ref={dayPillsScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayScrollContent}
          >
            {tripDays.map((day) => {
              const isSelected = selectedDay === day.dayNumber;

              return (
                <TouchableOpacity
                  key={day.dayNumber}
                  onLayout={(e) => {
                    dayPillOffsets.current[day.dayNumber] = e.nativeEvent.layout.x;
                  }}
                  style={[
                    styles.dayCard,
                    { backgroundColor: cardBg, borderColor: cardBorder },
                    isSelected && {
                      backgroundColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#EBF3FC',
                      borderColor: accentColor,
                      borderWidth: 1.5,
                    },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedDay(day.dayNumber)}
                >
                  <Text
                    style={[
                      styles.dayCardLabel,
                      { color: textSec },
                      isSelected && { color: isDark ? '#93C5FD' : '#1d4c7d', fontWeight: '800' },
                    ]}
                  >
                    DAY {day.dayNumber}
                  </Text>

                  <Text
                    style={[
                      styles.dayCardDate,
                      { color: textPrimary },
                      isSelected && { color: isDark ? '#FFFFFF' : '#1d4c7d', fontWeight: '800' },
                    ]}
                  >
                    {day.shortDate}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* DIVIDER */}
        <View style={[styles.divider, { backgroundColor: cardBorder }]} />

        {/* MAIN ITINERARY CONTENT */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 }]}
        >
          {/* CURRENT DAY HEADING ROW */}
          <View style={styles.dayHeadingRow}>
            <View>
              <Text style={[styles.dayHeadingLabel, { color: isDark ? '#A5B4FC' : '#626C74' }]}>
                DAY {currentDay?.dayNumber} OF {numDaysParam}
              </Text>
              <Text style={[styles.dayHeadingDate, { color: textPrimary }]}>
                {currentDay?.fullDate}
              </Text>
            </View>

            <TouchableOpacity activeOpacity={0.7} onPress={() => setSelectedDay(1)}>
              <Text style={[styles.viewAllText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
                Jump to Day 1
              </Text>
            </TouchableOpacity>
          </View>

          {/* CONFLICT ALERT BANNER (If any warnings exist on this day) */}
          {timelineResult.warningsCount > 0 && (
            <View
              style={[
                styles.conflictBanner,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
                  borderColor: '#EF4444',
                },
              ]}
            >
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="warning" size={20} color="#EF4444" style={{ marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.conflictBannerTitle, { color: isDark ? '#FCA5A5' : '#B91C1C' }]}>
                    {timelineResult.warningsCount} Scheduling Conflict{timelineResult.warningsCount > 1 ? 's' : ''}
                  </Text>
                  <Text style={[styles.conflictBannerSub, { color: isDark ? '#F87171' : '#DC2626' }]}>
                    Overlaps, travel buffers (&lt;30m), or operating hours require adjustment.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.autoFixBtn}
                activeOpacity={0.8}
                onPress={handleAutoResolveConflicts}
              >
                <Ionicons name="flash" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.autoFixBtnText}>Auto-Fix</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* TIMELINE ITEMS: BOOKINGS, USER ACTIVITIES & FREE TIME SLOTS */}
          <View style={styles.activitiesContainer}>
            {scheduledItems.length > 0 ? (
              scheduledItems.map((item, idx) => {
                // 1. FREE TIME SLOT CARD (Engine Section 6)
                if (item.type === 'free_slot') {
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.freeSlotCard,
                        {
                          borderColor: isDark ? 'rgba(29, 76, 125, 0.45)' : '#C9E2F8',
                          backgroundColor: isDark ? 'rgba(29, 76, 125, 0.1)' : '#F6FAFD',
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <View
                          style={[
                            styles.freeSlotIconWrap,
                            {
                              backgroundColor: isDark
                                ? 'rgba(29, 76, 125, 0.25)'
                                : '#E6F0FA',
                            },
                          ]}
                        >
                          <Ionicons name="sparkles" size={16} color={accentColor} />
                        </View>
                        <View style={{ marginLeft: 10, flex: 1 }}>
                          <Text
                            style={[
                              styles.freeSlotTitle,
                              { color: isDark ? '#93C5FD' : '#1d4c7d' },
                            ]}
                          >
                            ✨ Free Time Available
                          </Text>
                          <Text style={[styles.freeSlotTime, { color: textSec }]}>
                            {item.durationMinutes} mins free • {item.time} – {item.endTime}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[styles.addSpotBtn, { backgroundColor: accentColor }]}
                        activeOpacity={0.8}
                        onPress={() =>
                          router.push({
                            pathname: '/add-place',
                            params: {
                              day: String(selectedDay),
                              destination: destination,
                              suggestedTime: item.time,
                            },
                          } as any)
                        }
                      >
                        <Ionicons name="add" size={14} color="#FFFFFF" style={{ marginRight: 2 }} />
                        <Text style={styles.addSpotBtnText}>+ Add Spot</Text>
                      </TouchableOpacity>
                    </View>
                  );
                }

                const iconName = getTimelineIcon(item);
                const hasWarnings = item.warnings && item.warnings.length > 0;
                const nextAct =
                  item.type === 'activity'
                    ? scheduledItems.slice(idx + 1).find((s) => s.type === 'activity')
                    : undefined;

                return (
                  <React.Fragment key={item.id}>
                    <View
                      style={[
                        styles.activityCard,
                        { backgroundColor: cardBg, borderColor: cardBorder },
                        hasWarnings && { borderColor: '#EF4444', borderWidth: 1.5 },
                      ]}
                    >
                    {/* ICON OR PHOTO */}
                    {item.activity?.imageUrl ? (
                      <Image
                        source={{ uri: item.activity.imageUrl }}
                        style={styles.activityThumbnail}
                        resizeMode="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.activityImage,
                          {
                            backgroundColor: isDark
                              ? 'rgba(29, 76, 125, 0.22)'
                              : '#EDF3F6',
                          },
                        ]}
                      >
                        <Ionicons name={iconName} size={22} color={accentColor} />
                      </View>
                    )}

                    {/* INFO */}
                    <View style={styles.activityInfo}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={[styles.activityTime, { color: textSec }]}>
                          {item.time === item.endTime ? item.time : `${item.time} – ${item.endTime}`}
                        </Text>
                        {item.isBooking && (
                          <View
                            style={[
                              styles.lockPill,
                              { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.2)' : '#EAF2FB' },
                            ]}
                          >
                            <Ionicons name="lock-closed" size={9} color={accentColor} style={{ marginRight: 3 }} />
                            <Text style={[styles.lockPillText, { color: accentColor }]}>Locked</Text>
                          </View>
                        )}
                      </View>

                      <Text style={[styles.activityTitle, { color: textPrimary }]} numberOfLines={1}>
                        {item.title}
                      </Text>

                      {item.description ? (
                        <Text style={[styles.activityLocation, { color: textSec }]} numberOfLines={1}>
                          {item.description}
                        </Text>
                      ) : null}

                      {/* BADGES ROW: ATTIRE, OPERATING HOURS, TRANSIT, PNR */}
                      <View style={styles.tagsRow}>
                        {item.placeDetails ? (
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.15)' : '#F0F7FF' },
                            ]}
                          >
                            <Text style={[styles.tagPillText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
                              {item.placeDetails}
                            </Text>
                          </View>
                        ) : null}

                        {item.operatingHours ? (
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' },
                            ]}
                          >
                            <Text style={[styles.tagPillText, { color: '#10B981' }]}>
                              🕒 {item.operatingHours}
                            </Text>
                          </View>
                        ) : null}

                        {item.suggestedAttire ? (
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF' },
                            ]}
                          >
                            <Text style={[styles.tagPillText, { color: '#6366F1' }]}>
                              👔 {item.suggestedAttire.split(',')[0]}
                            </Text>
                          </View>
                        ) : null}

                        {item.ticketInfo ? (
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' },
                            ]}
                          >
                            <Text style={[styles.tagPillText, { color: '#10B981' }]}>
                              {item.ticketInfo}
                            </Text>
                          </View>
                        ) : null}

                        {item.transport ? (
                          <View
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(147, 51, 234, 0.15)' : '#FAF5FF' },
                            ]}
                          >
                            <Text style={[styles.tagPillText, { color: '#9333EA' }]}>
                              {item.transport}
                            </Text>
                          </View>
                        ) : null}

                        {item.activity?.travelTimeMinutes ? (
                          <TouchableOpacity
                            style={[
                              styles.tagPill,
                              { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.25)' : '#E8F2FD' },
                            ]}
                            activeOpacity={0.7}
                            onPress={() => {
                              if (item.activity) {
                                openTravelTimeModal(
                                  item.activity,
                                  nextAct?.activity?.title || nextAct?.title || 'Next place'
                                );
                              }
                            }}
                          >
                            <Text style={[styles.tagPillText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
                              🚗 Next Travel: {formatTravelTime(item.activity.travelTimeMinutes)}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      {/* CONFLICT WARNING PILLS (Section 3.A & 3.B) */}
                      {hasWarnings && (
                        <View style={{ marginTop: 6, gap: 3 }}>
                          {item.warnings!.map((warning, wIdx) => (
                            <View
                              key={wIdx}
                              style={[
                                styles.cardWarningPill,
                                {
                                  backgroundColor: isDark
                                    ? 'rgba(239, 68, 68, 0.2)'
                                    : '#FEF2F2',
                                },
                              ]}
                            >
                              <Ionicons name="warning-outline" size={11} color="#EF4444" style={{ marginRight: 4 }} />
                              <Text style={[styles.cardWarningText, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>
                                {warning}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>

                    {/* ACTIONS COLUMN */}
                    <View style={{ alignItems: 'flex-end', gap: 6, marginLeft: 8 }}>
                      {item.isBooking ? (
                        <Ionicons
                          name="shield-checkmark-outline"
                          size={16}
                          color={isDark ? '#64748B' : '#94A3B8'}
                        />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {/* Swap button */}
                          {currentActivities.length > 1 && (
                            <TouchableOpacity
                              onPress={() => item.activity && setSwappingActivity(item.activity)}
                              hitSlop={6}
                              style={styles.actionIconBtn}
                            >
                              <Ionicons name="swap-vertical" size={15} color={isDark ? '#93C5FD' : '#1d4c7d'} />
                            </TouchableOpacity>
                          )}

                          {/* Move to Day button */}
                          {numDaysParam > 1 && (
                            <TouchableOpacity
                              onPress={() => item.activity && setMovingActivity(item.activity)}
                              hitSlop={6}
                              style={styles.actionIconBtn}
                            >
                              <Ionicons name="calendar-outline" size={14} color={isDark ? '#93C5FD' : '#1d4c7d'} />
                            </TouchableOpacity>
                          )}

                          {/* Edit Time button */}
                          <TouchableOpacity
                            onPress={() => item.activity && openEditTimeModal(item.activity)}
                            hitSlop={6}
                            style={styles.actionIconBtn}
                          >
                            <Ionicons name="time-outline" size={15} color={isDark ? '#93C5FD' : '#1d4c7d'} />
                          </TouchableOpacity>

                          {/* Delete button */}
                          <TouchableOpacity
                            onPress={() => item.activity && handleRemoveActivity(item.activity.id)}
                            hitSlop={6}
                            style={styles.actionIconBtn}
                          >
                            <Ionicons name="trash-outline" size={15} color={isDark ? '#EF4444' : '#DC2626'} />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Travel Time Connector between this activity and next activity */}
                  {nextAct && (
                    <View style={styles.travelConnectorContainer}>
                      <View
                        style={[
                          item.activity?.travelTimeMinutes
                            ? [styles.travelConnectorLine, { backgroundColor: isDark ? '#3B82F6' : '#1d4c7d' }]
                            : [styles.travelConnectorLineSubtle, { backgroundColor: cardBorder }],
                        ]}
                      />
                      {item.activity?.travelTimeMinutes ? (
                        <TouchableOpacity
                          style={[
                            styles.travelConnectorBadge,
                            {
                              backgroundColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#EBF3FC',
                              borderColor: isDark ? '#3B82F6' : '#1d4c7d',
                            },
                          ]}
                          activeOpacity={0.7}
                          onPress={() =>
                            item.activity &&
                            openTravelTimeModal(
                              item.activity,
                              nextAct.activity?.title || nextAct.title || 'Next place'
                            )
                          }
                        >
                          <Ionicons
                            name="arrow-down"
                            size={13}
                            color={isDark ? '#93C5FD' : '#1d4c7d'}
                            style={{ marginRight: 4 }}
                          />
                          <Text
                            style={[
                              styles.travelConnectorText,
                              { color: isDark ? '#93C5FD' : '#1d4c7d' },
                            ]}
                          >
                            ↓ {formatTravelTime(item.activity.travelTimeMinutes)} travel
                          </Text>
                          <Ionicons
                            name="pencil"
                            size={11}
                            color={isDark ? '#93C5FD' : '#1d4c7d'}
                            style={{ marginLeft: 6 }}
                          />
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.travelConnectorAddBtn,
                            { backgroundColor: cardBg, borderColor: cardBorder },
                          ]}
                          activeOpacity={0.7}
                          onPress={() =>
                            item.activity &&
                            openTravelTimeModal(
                              item.activity,
                              nextAct.activity?.title || nextAct.title || 'Next place'
                            )
                          }
                        >
                          <Ionicons
                            name="car-outline"
                            size={12}
                            color={textSec}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={[styles.travelConnectorAddText, { color: textSec }]}>
                            + Add Travel Time
                          </Text>
                        </TouchableOpacity>
                      )}
                      <View
                        style={[
                          item.activity?.travelTimeMinutes
                            ? [styles.travelConnectorLine, { backgroundColor: isDark ? '#3B82F6' : '#1d4c7d' }]
                            : [styles.travelConnectorLineSubtle, { backgroundColor: cardBorder }],
                        ]}
                      />
                    </View>
                  )}
                </React.Fragment>
              );
              })
            ) : (
              <View style={[styles.emptyActivityContainer, { borderColor: cardBorder, backgroundColor: cardBg }]}>
                <View style={[styles.emptyIconCircle, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.18)' : '#EDF7FF' }]}>
                  <Ionicons name="compass-outline" size={30} color={accentColor} />
                </View>
                <Text style={[styles.emptyTitle, { color: textPrimary }]}>
                  No places added for Day {selectedDay}
                </Text>
                <Text style={[styles.emptySubtitle, { color: textSec }]}>
                  Add tourist attractions, cafes, or relaxation spots to complete this day.
                </Text>
              </View>
            )}
          </View>

          {/* UNSCHEDULED SPOTS TRAY (Section 3.C) */}
          {currentUnscheduled.length > 0 && (
            <View style={[styles.unscheduledSection, { borderColor: cardBorder, backgroundColor: cardBg }]}>
              <View style={styles.unscheduledHeader}>
                <Ionicons name="file-tray-full-outline" size={16} color="#F59E0B" style={{ marginRight: 6 }} />
                <Text style={[styles.unscheduledTitle, { color: textPrimary }]}>
                  Alternative / Unscheduled Spots ({currentUnscheduled.length})
                </Text>
              </View>
              <Text style={[styles.unscheduledSubtitle, { color: textSec }]}>
                Spots moved here during conflict resolution that exceeded daily closing hours:
              </Text>

              {currentUnscheduled.map((unscheduled) => (
                <View key={unscheduled.id} style={[styles.unscheduledCard, { borderColor: cardBorder }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.unscheduledPlaceName, { color: textPrimary }]}>
                      {unscheduled.title}
                    </Text>
                    <Text style={[styles.unscheduledPlaceMeta, { color: textSec }]}>
                      {unscheduled.genre || 'General'} • {unscheduled.duration || '60 min'}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity
                      style={[styles.fitBtn, { backgroundColor: accentColor }]}
                      onPress={() => addUnscheduledToDay(selectedDay, unscheduled.id)}
                    >
                      <Text style={styles.fitBtnText}>+ Fit in Day</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => removeUnscheduled(selectedDay, unscheduled.id)}
                      hitSlop={6}
                      style={{ padding: 4 }}
                    >
                      <Ionicons name="close-circle-outline" size={18} color={textSec} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* ADD PLACE BUTTON (Navigates to /add-place) */}
          <TouchableOpacity
            style={[
              styles.addPlaceButton,
              {
                borderColor: isDark ? 'rgba(29, 76, 125, 0.5)' : '#BBDFFF',
                backgroundColor: isDark ? 'rgba(29, 76, 125, 0.1)' : '#F7FAFD',
              },
            ]}
            activeOpacity={0.8}
            onPress={() => {
              router.push({
                pathname: '/add-place',
                params: {
                  day: String(selectedDay),
                  destination: destination,
                },
              } as any);
            }}
          >
            <Ionicons name="add-circle-outline" size={18} color={accentColor} />
            <Text style={[styles.addPlaceText, { color: isDark ? '#93C5FD' : '#1d4c7d' }]}>
              Add Place to Day {selectedDay}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* BOTTOM FIXED REVIEW BUTTON */}
        <View
          style={[
            styles.bottomContainer,
            {
              backgroundColor: bgColor,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.reviewButton, { backgroundColor: accentColor }]}
            activeOpacity={0.85}
            onPress={handleReviewItinerary}
          >
            <Text style={styles.reviewButtonText}>
              Review Full {numDaysParam}-Day Itinerary
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* MODAL 1: EDIT TIME (15-Minute Snapping) */}
        <Modal
          visible={editingActivity !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setEditingActivity(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setEditingActivity(null)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            {editingActivity && (
              <View style={[styles.addModalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: textPrimary }]}>
                    Edit Visit Time
                  </Text>
                  <TouchableOpacity onPress={() => setEditingActivity(null)} hitSlop={10}>
                    <Ionicons name="close" size={20} color={textPrimary} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalPlaceHeading, { color: accentColor, marginBottom: 8 }]}>
                  {editingActivity.title}
                </Text>

                <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                  <ClockTimePicker
                    value={editTimeValue}
                    onChange={setEditTimeValue}
                    label="VISIT TIME (SELECT ON CLOCK DIAL)"
                    durationMinutes={editingActivity.durationMinutes || 60}
                  />

                  <TouchableOpacity
                    style={[styles.savePlaceBtn, { backgroundColor: accentColor, marginTop: 16, marginBottom: 4 }]}
                    onPress={handleSaveEditedTime}
                  >
                    <Text style={styles.savePlaceBtnText}>Update Time</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            )}
          </View>
        </Modal>

        {/* MODAL 2: SWAP ACTIVITIES */}
        <Modal
          visible={swappingActivity !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSwappingActivity(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSwappingActivity(null)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            {swappingActivity && (
              <View style={[styles.addModalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: textPrimary }]}>
                    Swap Time Slot
                  </Text>
                  <TouchableOpacity onPress={() => setSwappingActivity(null)} hitSlop={10}>
                    <Ionicons name="close" size={20} color={textPrimary} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalPlaceHeading, { color: textSec }]}>
                  Swap <Text style={{ color: accentColor, fontWeight: '800' }}>{swappingActivity.title}</Text> with:
                </Text>

                <ScrollView style={{ maxHeight: 250, marginTop: 12 }}>
                  {currentActivities
                    .filter((a) => a.id !== swappingActivity.id)
                    .map((other) => (
                      <TouchableOpacity
                        key={other.id}
                        style={[styles.swapRow, { borderColor: cardBorder }]}
                        onPress={() => handlePerformSwap(other.id)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.swapPlaceName, { color: textPrimary }]}>
                            {other.title}
                          </Text>
                          <Text style={[styles.swapPlaceTime, { color: textSec }]}>
                            {other.time} – {other.endTime || other.duration}
                          </Text>
                        </View>
                        <Ionicons name="swap-horizontal" size={18} color={accentColor} />
                      </TouchableOpacity>
                    ))}
                </ScrollView>
              </View>
            )}
          </View>
        </Modal>

        {/* MODAL 3: MOVE TO DAY */}
        <Modal
          visible={movingActivity !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setMovingActivity(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setMovingActivity(null)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            {movingActivity && (
              <View style={[styles.addModalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: textPrimary }]}>
                    Move to Another Day
                  </Text>
                  <TouchableOpacity onPress={() => setMovingActivity(null)} hitSlop={10}>
                    <Ionicons name="close" size={20} color={textPrimary} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalPlaceHeading, { color: textSec }]}>
                  Move <Text style={{ color: accentColor, fontWeight: '800' }}>{movingActivity.title}</Text> to:
                </Text>

                <ScrollView style={{ maxHeight: 260, marginTop: 12 }}>
                  {tripDays
                    .filter((d) => d.dayNumber !== selectedDay)
                    .map((target) => (
                      <TouchableOpacity
                        key={target.dayNumber}
                        style={[styles.swapRow, { borderColor: cardBorder }]}
                        onPress={() => handlePerformMove(target.dayNumber)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.swapPlaceName, { color: textPrimary }]}>
                            Day {target.dayNumber} ({target.shortDate})
                          </Text>
                          <Text style={[styles.swapPlaceTime, { color: textSec }]}>
                            {target.fullDate}
                          </Text>
                        </View>
                        <Ionicons name="arrow-forward-circle" size={20} color={accentColor} />
                      </TouchableOpacity>
                    ))}
                </ScrollView>
              </View>
            )}
          </View>
        </Modal>

        {/* MODAL 4: QUICK FALLBACK ADD PLACE */}
        <Modal
          visible={addPlaceModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setAddPlaceModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setAddPlaceModalVisible(false)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            <View style={[styles.addModalCard, { backgroundColor: cardBg, borderColor: cardBorder, maxHeight: '90%' }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: textPrimary }]}>
                  Add Place to Day {selectedDay}
                </Text>
                <TouchableOpacity onPress={() => setAddPlaceModalVisible(false)} hitSlop={10}>
                  <Ionicons name="close" size={20} color={textPrimary} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={[styles.inputLabel, { color: textSec }]}>PLACE / ATTRACTION NAME</Text>
                <TextInput
                  style={[
                    styles.modalInput,
                    {
                      color: textPrimary,
                      borderColor: cardBorder,
                      backgroundColor: isDark ? '#141E33' : '#F8FAFC',
                    },
                  ]}
                  value={newPlaceTitle}
                  onChangeText={setNewPlaceTitle}
                  placeholder="e.g. Marina Beach, Gateway of India"
                  placeholderTextColor={textSec}
                />

                {/* Duration Pills */}
                <Text style={[styles.inputLabel, { color: textSec, marginTop: 14 }]}>ESTIMATED DURATION</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginBottom: 8 }}>
                  {['30 min', '1 hour', '1.5 hours', '2 hours', '3 hours'].map((dur) => {
                    const isSelected = newPlaceDuration === dur;
                    return (
                      <TouchableOpacity
                        key={dur}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 10,
                          backgroundColor: isSelected
                            ? accentColor
                            : isDark
                            ? 'rgba(255,255,255,0.06)'
                            : '#F1F5F9',
                          borderWidth: 1,
                          borderColor: isSelected
                            ? accentColor
                            : isDark
                            ? 'rgba(255,255,255,0.1)'
                            : '#E2E8F0',
                        }}
                        onPress={() => setNewPlaceDuration(dur)}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: isSelected ? '800' : '600',
                            color: isSelected ? '#FFFFFF' : textPrimary,
                          }}
                        >
                          {dur}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Interactive Analog Clock Time Picker */}
                <ClockTimePicker
                  value={newPlaceTime}
                  onChange={setNewPlaceTime}
                  label="START TIME (SELECT ON CLOCK DIAL)"
                  durationMinutes={
                    newPlaceDuration.includes('30 min')
                      ? 30
                      : newPlaceDuration.includes('1.5')
                      ? 90
                      : newPlaceDuration.includes('2')
                      ? 120
                      : newPlaceDuration.includes('3')
                      ? 180
                      : 60
                  }
                />

                <TouchableOpacity
                  style={[styles.savePlaceBtn, { backgroundColor: accentColor, marginTop: 16, marginBottom: 6 }]}
                  onPress={handleSavePlace}
                >
                  <Text style={styles.savePlaceBtnText}>Add to Schedule</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* MODAL 5: TRAVEL TIME MODAL */}
        <Modal
          visible={travelModalActivity !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setTravelModalActivity(null)}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setTravelModalActivity(null)}>
              <BlurView intensity={30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            </Pressable>

            {travelModalActivity && (
              <View style={[styles.addModalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                <View style={styles.modalHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="navigate-outline" size={18} color={accentColor} style={{ marginRight: 8 }} />
                    <Text style={[styles.modalTitle, { color: textPrimary }]}>
                      Set Travel Time
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setTravelModalActivity(null)} hitSlop={10}>
                    <Ionicons name="close" size={20} color={textPrimary} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.modalPlaceHeading, { color: textSec, marginBottom: 12 }]}>
                  From <Text style={{ color: textPrimary, fontWeight: '700' }}>{travelModalActivity.title}</Text>
                  {travelModalNextTitle ? ` → ${travelModalNextTitle}` : ''}
                </Text>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text style={[styles.inputLabel, { color: textSec, marginBottom: 8 }]}>
                    QUICK PRESETS
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                    {[
                      { label: '15 min', val: 15 },
                      { label: '30 min', val: 30 },
                      { label: '45 min', val: 45 },
                      { label: '1 hr', val: 60 },
                      { label: '1.5 hr', val: 90 },
                      { label: '2 hr', val: 120 },
                      { label: '2.5 hr', val: 150 },
                      { label: '3 hr', val: 180 },
                    ].map((preset) => {
                      const isSelected = travelMinutesInput === preset.val;
                      return (
                        <TouchableOpacity
                          key={preset.val}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 10,
                            borderWidth: 1,
                            backgroundColor: isSelected
                              ? accentColor
                              : isDark
                              ? '#141E33'
                              : '#F1F5F9',
                            borderColor: isSelected ? accentColor : cardBorder,
                          }}
                          onPress={() => {
                            setTravelMinutesInput(preset.val);
                            setCustomTravelText(String(preset.val));
                          }}
                        >
                          <Text
                            style={{
                              color: isSelected ? '#FFFFFF' : textPrimary,
                              fontSize: 13,
                              fontWeight: isSelected ? '700' : '500',
                            }}
                          >
                            {preset.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.inputLabel, { color: textSec, marginBottom: 6 }]}>
                    CUSTOM DURATION (MINUTES)
                  </Text>
                  <TextInput
                    style={[
                      styles.modalInput,
                      {
                        color: textPrimary,
                        borderColor: cardBorder,
                        backgroundColor: isDark ? '#141E33' : '#F8FAFC',
                      },
                    ]}
                    value={customTravelText}
                    onChangeText={(val) => {
                      setCustomTravelText(val);
                      const num = parseInt(val, 10);
                      if (!isNaN(num) && num > 0) {
                        setTravelMinutesInput(num);
                      } else {
                        setTravelMinutesInput(null);
                      }
                    }}
                    placeholder="e.g. 35, 75, 120"
                    placeholderTextColor={textSec}
                    keyboardType="number-pad"
                  />

                  {/* Save Button */}
                  <TouchableOpacity
                    style={[styles.savePlaceBtn, { backgroundColor: accentColor, marginTop: 16 }]}
                    onPress={handleSaveTravelTime}
                  >
                    <Text style={styles.savePlaceBtnText}>
                      Save Travel Time
                    </Text>
                  </TouchableOpacity>

                  {/* Remove Button if already set */}
                  {travelModalActivity.travelTimeMinutes ? (
                    <TouchableOpacity
                      style={{
                        marginTop: 10,
                        paddingVertical: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#EF4444',
                        backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2',
                      }}
                      onPress={handleRemoveTravelTime}
                    >
                      <Text style={{ color: '#EF4444', fontWeight: '700', fontSize: 13 }}>
                        Remove Travel Time
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </ScrollView>
              </View>
            )}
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
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
  },
  modeBadge: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5.5,
  },
  modeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  titleSection: {
    marginTop: 10,
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  dayScrollContent: {
    paddingVertical: 4,
    gap: 8,
  },
  dayCard: {
    width: 68,
    height: 54,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCardLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  dayCardDate: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  divider: {
    height: 1,
    marginTop: 12,
    marginBottom: 16,
  },
  scrollContent: {
    paddingTop: 2,
  },
  dayHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  dayHeadingLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  dayHeadingDate: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  viewAllText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  conflictBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  conflictBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  conflictBannerSub: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
  autoFixBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EF4444',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 8,
  },
  autoFixBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  activitiesContainer: {
    width: '100%',
  },
  activityCard: {
    minHeight: 68,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 10,
    elevation: 1,
  },
  activityImage: {
    width: 44,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  activityThumbnail: {
    width: 44,
    height: 44,
    borderRadius: 11,
    marginRight: 11,
  },
  activityInfo: {
    flex: 1,
  },
  activityTime: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 2,
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    marginLeft: 8,
  },
  lockPillText: {
    fontSize: 9,
    fontWeight: '700',
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  activityLocation: {
    fontSize: 11,
    marginTop: 2,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 5,
  },
  tagPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  tagPillText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  cardWarningPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cardWarningText: {
    fontSize: 10,
    fontWeight: '700',
  },
  freeSlotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginBottom: 10,
  },
  freeSlotIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeSlotTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  freeSlotTime: {
    fontSize: 10.5,
    marginTop: 1,
  },
  addSpotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  addSpotBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  actionIconBtn: {
    padding: 4,
  },
  unscheduledSection: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 12,
  },
  unscheduledHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  unscheduledTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  unscheduledSubtitle: {
    fontSize: 11,
    marginBottom: 10,
  },
  unscheduledCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  unscheduledPlaceName: {
    fontSize: 12,
    fontWeight: '700',
  },
  unscheduledPlaceMeta: {
    fontSize: 10,
    marginTop: 1,
  },
  fitBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  fitBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  addPlaceButton: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 16,
    gap: 8,
  },
  addPlaceText: {
    fontSize: 13,
    fontWeight: '800',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  reviewButton: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 3,
  },
  reviewButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  emptyActivityContainer: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  addModalCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalPlaceHeading: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalStepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalStepText: {
    fontSize: 12,
    fontWeight: '800',
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  swapPlaceName: {
    fontSize: 13,
    fontWeight: '700',
  },
  swapPlaceTime: {
    fontSize: 11,
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  modalInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  savePlaceBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  savePlaceBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  travelConnectorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
    paddingHorizontal: 16,
  },
  travelConnectorLine: {
    flex: 1,
    height: 1.5,
    opacity: 0.45,
  },
  travelConnectorLineSubtle: {
    flex: 1,
    height: 1,
    opacity: 0.35,
  },
  travelConnectorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    marginHorizontal: 8,
  },
  travelConnectorText: {
    fontSize: 12,
    fontWeight: '700',
  },
  travelConnectorAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 8,
  },
  travelConnectorAddText: {
    fontSize: 11,
    fontWeight: '600',
  },
  saveDraftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 14,
    borderWidth: 1,
  },
  saveDraftBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
