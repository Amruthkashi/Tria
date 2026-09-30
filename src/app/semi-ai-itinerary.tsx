// src/app/semi-ai-itinerary.tsx
// Semi-AI Mode: Generated Draft Itinerary Screen
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { parseTimeToMinutes, minutesToTimeString, isTransportActivity } from '@/services/timelineValidator';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useSemiAiStore } from '@/stores/semiAiStore';
import { useAiModeStore } from '@/stores/aiModeStore';
import { useAiRefinementStore } from '@/stores/aiRefinementStore';
import { useAuthStore } from '@/stores/authStore';
import { API_BASE_URL } from '@/lib/api';
import { AiRefinementSheet } from '@/components/ai/AiRefinementSheet';
import { useContextualAiStore } from '@/stores/contextualAiStore';
import { ContextualActivityAiPanel } from '@/components/ai/ContextualActivityAiPanel';
import { ContextualUndoBanner } from '@/components/ai/ContextualUndoBanner';
import { PlaceDetailsModal } from '@/components/places/PlaceDetailsModal';
import { useLeaveItineraryGuard } from '@/hooks/useLeaveItineraryGuard';
import { LeaveItineraryModal } from '@/components/navigation/LeaveItineraryModal';
import { ActivityActionMenuModal } from '@/components/itinerary/ActivityActionMenuModal';
import { DeleteActivityConfirmModal } from '@/components/itinerary/DeleteActivityConfirmModal';
import { MoveSameDayModal } from '@/components/itinerary/MoveSameDayModal';
import { SwapAnotherDayModal } from '@/components/itinerary/SwapAnotherDayModal';
import {
  getTrip,
  updateTrip,
  SemiAiGenerationResponse,
  SemiAiDayDto,
  SemiAiActivityDto,
} from '@/services/tripApi';

// Helper to guarantee every activity in the itinerary has a globally unique ID
export const ensureUniqueActivityIds = (resp: SemiAiGenerationResponse | null): SemiAiGenerationResponse | null => {
  if (!resp) return resp;
  const rawDays = resp.days || (resp as any).Days;
  if (!Array.isArray(rawDays)) return resp;
  const seenIds = new Set<string>();

  const days = rawDays.map((rawDay: any, dayIdx: number) => {
    const dayNum = Number(rawDay.dayNumber ?? rawDay.DayNumber ?? rawDay.day ?? dayIdx + 1);
    const rawActs = rawDay.activities || rawDay.Activities || [];

    const activities = (Array.isArray(rawActs) ? rawActs : []).map((act: any, actIdx: number) => {
      let currentId = act.id != null ? String(act.id).trim() : '';
      if (!currentId || seenIds.has(currentId)) {
        currentId = `act-d${dayNum}-${actIdx + 1}`;
        let suffix = 1;
        while (seenIds.has(currentId)) {
          currentId = `act-d${dayNum}-${actIdx + 1}-${suffix++}`;
        }
      }
      seenIds.add(currentId);
      return {
        ...act,
        id: currentId,
      };
    });

    return {
      ...rawDay,
      dayNumber: dayNum,
      activities,
    };
  });

  return {
    ...resp,
    days,
  };
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function SemiAiItineraryScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const activeRole = useAuthStore((s) => s.activeRole);
  const isNormalUser = activeRole === 'user';

  const tripId = (params.tripId as string) || '';
  const destinationParam = (params.destination as string) || 'Trip';
  const tripNameParam = (params.tripName as string) || `${destinationParam} Vacation`;
  const startDateParam = (params.startDate as string) || '';
  const endDateParam = (params.endDate as string) || '';
  const modeParam = (params.mode as string) || '';

  // AI Mode Detection: explicit mode param OR trip name tag OR matching AI Mode store context
  const aiModeBackendTripId = useAiModeStore((s) => s.tripContext.backendTripId);
  const aiModeDestination = useAiModeStore((s) => s.tripContext.destination);

  const isAiMode =
    modeParam === 'ai' ||
    tripNameParam.includes('AI Itinerary') ||
    (!!aiModeBackendTripId && aiModeBackendTripId === tripId) ||
    (!!aiModeDestination && !!destinationParam && aiModeDestination.toLowerCase() === destinationParam.toLowerCase());

  // Refinement Store
  const openRefinementSheet = useAiRefinementStore((s) => s.openSheet);
  const previousItinerary = useAiRefinementStore((s) => s.previousItinerary);
  const undoLastRefinement = useAiRefinementStore((s) => s.undoLastRefinement);
  const lastExplanation = useAiRefinementStore((s) => s.lastExplanation);

  // Contextual Activity AI & Place Details Store (Phase 4)
  const openContextualAi = useContextualAiStore((s) => s.openContextualAi);
  const selectedCardId = useContextualAiStore((s) => s.selectedCardId);
  const setSelectedCardId = useContextualAiStore((s) => s.setSelectedCardId);
  const isPlaceDetailsOpen = useContextualAiStore((s) => s.isPlaceDetailsOpen);
  const selectedPlaceDetails = useContextualAiStore((s) => s.selectedPlaceDetails);
  const openPlaceDetails = useContextualAiStore((s) => s.openPlaceDetails);
  const closePlaceDetails = useContextualAiStore((s) => s.closePlaceDetails);
  const ignoreCardPressRef = useRef<number>(0);

  // Store state
  const storedItinerary = useSemiAiStore((s) => s.generatedItinerary);

  const [itinerary, setItinerary] = useState<SemiAiGenerationResponse | null>(() => ensureUniqueActivityIds(storedItinerary));
  const [loading, setLoading] = useState(!storedItinerary && !!tripId);
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(1);
  const [showUnscheduled, setShowUnscheduled] = useState<boolean>(false);

  // Leave Itinerary Protection (Phase 5)
  const leaveGuard = useLeaveItineraryGuard({
    onSaveAndExit: async () => {
      if (tripId && itinerary) {
        await updateTrip(tripId, {
          title: tripNameParam || `${destinationParam || 'Trip'} Itinerary`,
          destination: destinationParam || 'Destination',
          totalDays: itinerary.days.length,
          itineraryData: itinerary as any,
        });
      }
    },
  });

  // Action Menu & Modals State (Phase 5)
  const [actionMenuAct, setActionMenuAct] = useState<SemiAiActivityDto | null>(null);
  const [actionMenuVisible, setActionMenuVisible] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [moveSameDayVisible, setMoveSameDayVisible] = useState(false);
  const [swapAnotherDayVisible, setSwapAnotherDayVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);

  const buildActivityContext = (
    act: SemiAiActivityDto,
    day: SemiAiDayDto,
    prev?: SemiAiActivityDto,
    next?: SemiAiActivityDto
  ) => ({
    id: String(act.id),
    title: act.title,
    category: act.category,
    destination: destinationParam || aiModeDestination || '',
    time: act.startTime,
    endTime: act.endTime,
    durationMinutes: act.durationMinutes,
    location: act.location,
    latitude: act.latitude,
    longitude: act.longitude,
    description: act.description,
    imageUrl: act.imageUrl,
    dayNumber: Number(day.dayNumber ?? (day as any).DayNumber ?? (day as any).day ?? 1),
    date: day.date || (day as any).Date,
    isFixed: act.isFixed,
    notes: act.notes,
    previousActivity: prev
      ? {
          title: prev.title,
          category: prev.category,
          location: prev.location,
          time: prev.startTime,
          latitude: prev.latitude,
          longitude: prev.longitude,
        }
      : undefined,
    nextActivity: next
      ? {
          title: next.title,
          category: next.category,
          location: next.location,
          time: next.startTime,
          latitude: next.latitude,
          longitude: next.longitude,
        }
      : undefined,
    rawActivity: act,
  });

  const handleActivityReplaced = (res: any) => {
    if (!itinerary) return;
    const targetDayNum = res.dayNumber || currentDay?.dayNumber;
    const updatedDays = itinerary.days.map((d) => {
      if (d.dayNumber === targetDayNum) {
        return { ...d, activities: res.updatedDayActivities as SemiAiActivityDto[] };
      }
      if (res.targetDayNumber && d.dayNumber === res.targetDayNumber && res.updatedTargetDayActivities) {
        return { ...d, activities: res.updatedTargetDayActivities as SemiAiActivityDto[] };
      }
      return d;
    });
    const updatedItinerary: SemiAiGenerationResponse = ensureUniqueActivityIds({
      ...itinerary,
      summary: {
        ...itinerary.summary,
        totalDays: updatedDays.length,
      },
      days: updatedDays,
    })!;
    setItinerary(updatedItinerary);
    useSemiAiStore.getState().setGeneratedItinerary(updatedItinerary);

    // Update selection to the new replaced activity ID or clear it
    if (res.replacedActivity?.id) {
      setSelectedCardId(String(res.replacedActivity.id));
    } else {
      setSelectedCardId(null);
    }

    if (tripId) {
      updateTrip(tripId, {
        title: tripNameParam || `${destinationParam || 'Trip'} Itinerary`,
        destination: destinationParam || 'Destination',
        totalDays: updatedDays.length,
        itineraryData: updatedItinerary as any,
      }).catch((err) =>
        console.error('Failed to sync replaced activity to backend:', err)
      );
    }
  };

  const handleDayRestored = (restoredActivities: any[], dayNum: number, restoredTargetActivities?: any[], targetDayNum?: number) => {
    if (!itinerary) return;
    const updatedDays = itinerary.days.map((d) => {
      if (d.dayNumber === dayNum) {
        return { ...d, activities: restoredActivities as SemiAiActivityDto[] };
      }
      if (targetDayNum && d.dayNumber === targetDayNum && restoredTargetActivities) {
        return { ...d, activities: restoredTargetActivities as SemiAiActivityDto[] };
      }
      return d;
    });
    const updatedItinerary: SemiAiGenerationResponse = ensureUniqueActivityIds({
      ...itinerary,
      summary: {
        ...itinerary.summary,
        totalDays: updatedDays.length,
      },
      days: updatedDays,
    })!;
    setItinerary(updatedItinerary);
    useSemiAiStore.getState().setGeneratedItinerary(updatedItinerary);
    setSelectedCardId(null);
    if (tripId) {
      updateTrip(tripId, {
        title: tripNameParam || `${destinationParam || 'Trip'} Itinerary`,
        destination: destinationParam || 'Destination',
        totalDays: updatedDays.length,
        itineraryData: updatedItinerary as any,
      }).catch((err) =>
        console.error('Failed to sync restored itinerary to backend:', err)
      );
    }
  };

  const handleOpenActionMenu = (act: SemiAiActivityDto) => {
    setSelectedCardId(act.id);
    setActionMenuAct(act);
    setActionMenuVisible(true);
  };

  const handleConfirmDelete = async () => {
    if (!actionMenuAct || !currentDay) return;
    setIsDeleting(true);
    try {
      const actIdx = realActivities.findIndex((a) => a.id === actionMenuAct.id);
      const prev = actIdx > 0 ? realActivities[actIdx - 1] : undefined;
      const next = actIdx >= 0 && actIdx < realActivities.length - 1 ? realActivities[actIdx + 1] : undefined;

      useContextualAiStore.setState({
        activeContext: buildActivityContext(actionMenuAct, currentDay, prev, next),
        dayActivities: realActivities,
        tripId: tripId || undefined,
        onActivityReplaced: handleActivityReplaced,
        onDayRestored: handleDayRestored,
      });

      setDeleteConfirmVisible(false);
      await useContextualAiStore.getState().executeAction(
        'delete_as_free_time',
        true
      );
      setSelectedCardId(null);
      setActionMenuAct(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmMoveSameDay = async (newPosition: number) => {
    if (!actionMenuAct || !currentDay) return;
    setIsMoving(true);
    try {
      const actId = actionMenuAct.id;
      const actIdx = realActivities.findIndex((a) => a.id === actId);
      const prev = actIdx > 0 ? realActivities[actIdx - 1] : undefined;
      const next = actIdx >= 0 && actIdx < realActivities.length - 1 ? realActivities[actIdx + 1] : undefined;

      useContextualAiStore.setState({
        activeContext: buildActivityContext(actionMenuAct, currentDay, prev, next),
        dayActivities: realActivities,
        tripId: tripId || undefined,
        onActivityReplaced: handleActivityReplaced,
        onDayRestored: handleDayRestored,
      });

      setMoveSameDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'move_same_day',
        false,
        { targetPosition: newPosition }
      );
      setSelectedCardId(actId);
      setActionMenuAct(null);
    } finally {
      setIsMoving(false);
    }
  };

  const handleConfirmSwapAnotherDay = async (targetDayNumber: number, targetSwapActivityId?: string) => {
    if (!actionMenuAct || !currentDay) return;
    setIsSwapping(true);
    try {
      const actIdx = realActivities.findIndex((a) => a.id === actionMenuAct.id);
      const prev = actIdx > 0 ? realActivities[actIdx - 1] : undefined;
      const next = actIdx >= 0 && actIdx < realActivities.length - 1 ? realActivities[actIdx + 1] : undefined;
      const targetDay = days.find((d) => d.dayNumber === targetDayNumber);
      const targetDayActivities = (targetDay?.activities || []).filter((a) => !isTransportActivity(a));

      useContextualAiStore.setState({
        activeContext: buildActivityContext(actionMenuAct, currentDay, prev, next),
        dayActivities: realActivities,
        tripId: tripId || undefined,
        onActivityReplaced: handleActivityReplaced,
        onDayRestored: handleDayRestored,
      });

      setSwapAnotherDayVisible(false);
      await useContextualAiStore.getState().executeAction(
        'swap_another_day',
        false,
        {
          targetDayNumber,
          targetDayActivities,
          targetSwapActivityId,
        }
      );
      setSelectedCardId(null);
      setActionMenuAct(null);
    } finally {
      setIsSwapping(false);
    }
  };

  const handleOpenAddPlaceForFreeTime = (act: SemiAiActivityDto, index: number) => {
    if (!currentDay) return;
    const actIdx = realActivities.findIndex((a) => a.id === act.id);
    const prev = actIdx > 0 ? realActivities[actIdx - 1] : undefined;
    const next = actIdx >= 0 && actIdx < realActivities.length - 1 ? realActivities[actIdx + 1] : undefined;
    openContextualAi(
      buildActivityContext(act, currentDay, prev, next),
      {
        tripId: tripId || undefined,
        dayActivities: realActivities,
        onActivityReplaced: handleActivityReplaced,
        onDayRestored: handleDayRestored,
        initialActionType: 'suggest_alternatives',
        initialUserPrompt: 'Suggest places to visit during this free time',
      }
    );
  };

  // If store lacks itinerary (e.g. reload), fetch from backend trip
  useEffect(() => {
    if (!itinerary && tripId) {
      let isMounted = true;
      setLoading(true);
      getTrip(tripId)
        .then((trip) => {
          if (isMounted && trip.itineraryData) {
            setItinerary(ensureUniqueActivityIds(trip.itineraryData as unknown as SemiAiGenerationResponse));
          }
        })
        .catch((err) => {
          console.error('Failed to load saved Semi-AI itinerary:', err);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [tripId, itinerary]);

  // Sync if storedItinerary changes
  useEffect(() => {
    if (storedItinerary) {
      setItinerary(ensureUniqueActivityIds(storedItinerary));
    }
  }, [storedItinerary]);

  // Color palette
  const colors = {
    bg: isDark ? '#080D1A' : '#F8FAFC',
    card: isDark ? 'rgba(20, 29, 48, 0.96)' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    cardSelectedBorder: isDark ? '#60A5FA' : '#1d4c7d',
    cardSelectedBg: isDark ? 'rgba(29, 76, 125, 0.25)' : '#F0F7FF',
    textPrimary: isDark ? '#F1F5F9' : '#0F172A',
    textSecondary: isDark ? '#94A3B8' : '#64748B',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    primaryBlue: '#1d4c7d',
    accentBlue: isDark ? '#60A5FA' : '#2563EB',
    badgeBg: isDark ? 'rgba(29, 76, 125, 0.25)' : '#EBF3FC',
    badgeText: isDark ? '#93C5FD' : '#1d4c7d',
    successBg: isDark ? 'rgba(16, 185, 129, 0.18)' : '#ECFDF5',
    successText: '#10B981',
    warningBg: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FFFBEB',
    warningText: '#F59E0B',
    insightCardBg: isDark ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.07)',
    insightCardBorder: isDark ? 'rgba(99, 102, 241, 0.3)' : 'rgba(99, 102, 241, 0.2)',
    insightText: isDark ? '#C7D2FE' : '#4338CA',
  };

  const days: SemiAiDayDto[] = useMemo(() => {
    const rawDays = itinerary?.days || (itinerary as any)?.Days;
    if (!Array.isArray(rawDays)) return [];
    return rawDays.map((d: any, idx: number) => ({
      ...d,
      dayNumber: Number(d.dayNumber ?? d.DayNumber ?? d.day ?? idx + 1),
      activities: d.activities || d.Activities || [],
    }));
  }, [itinerary]);

  const currentDay = useMemo(() => {
    return days.find((d) => Number(d.dayNumber) === Number(selectedDayNumber)) || days[0];
  }, [days, selectedDayNumber]);

  const realActivities = useMemo(() => {
    const rawActs = currentDay?.activities || (currentDay as any)?.Activities || [];
    return (rawActs || []).filter((a: any) => !isTransportActivity(a));
  }, [currentDay?.activities, (currentDay as any)?.Activities]);

  const unscheduledPlaces = itinerary?.unscheduledPlaces || (itinerary as any)?.UnscheduledPlaces || [];

  // Synchronize and clean up selection when switching days or when activities change
  useEffect(() => {
    if (selectedCardId && currentDay) {
      const exists = realActivities.some((a) => String(a.id) === String(selectedCardId));
      if (!exists) {
        setSelectedCardId(null);
      }
    }
  }, [selectedDayNumber, itinerary, currentDay, realActivities, selectedCardId, setSelectedCardId]);
  const summary = itinerary?.summary;

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.accentBlue} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading your saved itinerary...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!itinerary || days.length === 0) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={56} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No Itinerary Available</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Could not find or load the generated itinerary for this trip.
          </Text>
          <TouchableOpacity
            style={[styles.backToReviewBtn, { backgroundColor: colors.primaryBlue }]}
            onPress={() => router.back()}
          >
            <Text style={styles.backToReviewBtnText}>Back to Review</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* ── TOP HEADER ────────────────────────────────────────────────────── */}
        <View
          style={[
            styles.headerBar,
            { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' },
          ]}
        >
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            onPress={leaveGuard.handleHeaderBack}
            activeOpacity={0.7}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          {/* ITINERARY STATUS BADGE */}
          <View style={[styles.statusBadge, { backgroundColor: isAiMode ? colors.badgeBg : colors.successBg }]}>
            <Ionicons
              name={isAiMode ? 'sparkles' : 'cloud-done-outline'}
              size={13}
              color={isAiMode ? colors.accentBlue : colors.successText}
              style={{ marginRight: 4 }}
            />
            <Text style={[styles.statusText, { color: isAiMode ? colors.accentBlue : colors.successText }]}>
              {isAiMode ? 'ITINERARY READY' : 'DRAFT • SAVED'}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.doneHeaderBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
            onPress={() => {
              if (isNormalUser) {
                router.replace('/(tabs)/wallet' as any);
              } else {
                router.replace('/(tabs)' as any);
              }
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.doneHeaderBtnText, { color: colors.textPrimary }]}>Done</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 85 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* ── TITLE & SUMMARY ──────────────────────────────────────────────── */}
          <View style={styles.titleSection}>
            <Text style={[styles.screenTitle, { color: colors.textPrimary }]}>
              {destinationParam} Itinerary
            </Text>
            <Text style={[styles.screenSubtitle, { color: colors.textSecondary }]}>
              {tripNameParam} {startDateParam && endDateParam ? `• ${startDateParam} to ${endDateParam}` : ''}
            </Text>
          </View>

          {/* ── STATS ROW ────────────────────────────────────────────────────── */}
          {summary && (
            <View style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: colors.accentBlue }]}>{summary.totalDays}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Days</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
              <View style={styles.statItem}>
                <Text style={[styles.statValue, { color: colors.successText }]}>
                  {summary.scheduledPlaces}
                </Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Scheduled</Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: colors.cardBorder }]} />
              <View style={styles.statItem}>
                <Text
                  style={[
                    styles.statValue,
                    { color: summary.unscheduledPlaces > 0 ? colors.warningText : colors.textMuted },
                  ]}
                >
                  {summary.unscheduledPlaces}
                </Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Unscheduled</Text>
              </View>
            </View>
          )}

          {/* ── UNDO NOTIFICATION BAR (AI Mode) ──────────────────────────────── */}
          {isAiMode && previousItinerary && (
            <View style={[styles.undoNotificationBar, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
              <View style={styles.undoNotificationLeft}>
                <Ionicons name="sparkles" size={15} color={colors.accentBlue} style={{ marginRight: 6 }} />
                <Text style={[styles.undoNotificationText, { color: colors.textPrimary }]} numberOfLines={1}>
                  {lastExplanation ? 'AI updated your schedule' : 'Itinerary modified by AI'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.undoPillBtn, { borderColor: colors.accentBlue }]}
                onPress={async () => {
                  const reverted = await undoLastRefinement(tripId);
                  if (reverted) {
                    setItinerary(reverted);
                    useSemiAiStore.getState().setGeneratedItinerary(reverted);
                  }
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-undo-outline" size={12} color={colors.accentBlue} style={{ marginRight: 4 }} />
                <Text style={[styles.undoPillBtnText, { color: colors.accentBlue }]}>Undo</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── DAY SELECTOR TABS ────────────────────────────────────────────── */}
          <View style={styles.daySelectorWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.daySelectorContent}
            >
              {days.map((day) => {
                const isSelected = Number(day.dayNumber) === Number(selectedDayNumber);
                return (
                  <TouchableOpacity
                    key={`day-tab-${day.dayNumber}`}
                    style={[
                      styles.dayTab,
                      {
                        backgroundColor: isSelected ? colors.cardSelectedBg : colors.card,
                        borderColor: isSelected ? colors.cardSelectedBorder : colors.cardBorder,
                      },
                    ]}
                    onPress={() => setSelectedDayNumber(Number(day.dayNumber))}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.dayTabTitle,
                        { color: isSelected ? colors.accentBlue : colors.textSecondary, fontWeight: isSelected ? '800' : '600' },
                      ]}
                    >
                      Day {day.dayNumber}
                    </Text>
                    <Text
                      style={[
                        styles.dayTabSub,
                        { color: isSelected ? colors.accentBlue : colors.textMuted },
                      ]}
                    >
                      {day.activities.length} acts
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* ── ACTIVE DAY OVERVIEW & AI INSIGHT ─────────────────────────────── */}
          {currentDay && (
            <View style={styles.currentDaySection}>
              <View style={styles.currentDayHeader}>
                <Text style={[styles.currentDayTitle, { color: colors.textPrimary }]}>
                  {currentDay.title || `Day ${currentDay.dayNumber}`}
                </Text>
                {currentDay.date ? (
                  <Text style={[styles.currentDayDate, { color: colors.textSecondary }]}>
                    {currentDay.date}
                  </Text>
                ) : null}
              </View>

              {/* AI Insight Box */}
              {currentDay.aiInsight ? (
                <View
                  style={[
                    styles.aiInsightCard,
                    { backgroundColor: colors.insightCardBg, borderColor: colors.insightCardBorder },
                  ]}
                >
                  <View style={styles.aiInsightHeader}>
                    <Ionicons name="sparkles" size={14} color={colors.insightText} style={{ marginRight: 6 }} />
                    <Text style={[styles.aiInsightTitle, { color: colors.insightText }]}>AI Day Strategy</Text>
                  </View>
                  <Text style={[styles.aiInsightBody, { color: colors.textPrimary }]}>
                    {currentDay.aiInsight}
                  </Text>
                </View>
              ) : null}

              {/* Day-specific Ask AI Chip (AI Mode only) */}
              {isAiMode && (
                <TouchableOpacity
                  style={[
                    styles.dayAskAiChip,
                    {
                      backgroundColor: isDark ? 'rgba(99, 102, 241, 0.12)' : '#EEF2FF',
                      borderColor: isDark ? 'rgba(99, 102, 241, 0.3)' : '#C7D2FE',
                    },
                  ]}
                  onPress={() => openRefinementSheet(currentDay.dayNumber)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="sparkles" size={13} color={isDark ? '#A5B4FC' : '#4F46E5'} style={{ marginRight: 6 }} />
                  <Text style={[styles.dayAskAiChipText, { color: isDark ? '#C7D2FE' : '#4338CA' }]}>
                    Ask AI to adjust Day {currentDay.dayNumber}
                  </Text>
                  <Ionicons name="chevron-forward" size={12} color={isDark ? '#A5B4FC' : '#4F46E5'} style={{ marginLeft: 4 }} />
                </TouchableOpacity>
              )}

              {/* ── ACTIVITIES TIMELINE ────────────────────────────────────────── */}
              <View style={styles.timelineContainer}>
                {realActivities.length === 0 ? (
                  <View style={[styles.emptyDayBox, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
                    <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>
                      No activities scheduled for Day {currentDay.dayNumber}.
                    </Text>
                  </View>
                ) : (
                  realActivities.map((act, index) => {
                    const travelMins = typeof act.travelTimeMinutes === 'number' && !isNaN(act.travelTimeMinutes) ? act.travelTimeMinutes : 0;
                    const hasTravel = index > 0 && travelMins > 0 && travelMins < 720;
                    const formattedTravel = travelMins >= 60
                      ? `${Math.floor(travelMins / 60)}h ${travelMins % 60 > 0 ? `${travelMins % 60}m` : ''}`.trim()
                      : `${travelMins} min`;

                    return (
                      <View key={`act-${act.id || index}-${index}`}>
                        {/* Travel Connector */}
                        {hasTravel && (
                          <View style={styles.travelConnector}>
                            <View style={[styles.travelLine, { backgroundColor: colors.cardBorder }]} />
                            <View
                              style={[
                                styles.travelBadge,
                                { backgroundColor: colors.card, borderColor: colors.cardBorder },
                              ]}
                            >
                              <Ionicons name="car-outline" size={12} color={colors.accentBlue} style={{ marginRight: 4 }} />
                              <Text style={[styles.travelText, { color: colors.textSecondary }]}>
                                {formattedTravel} travel
                              </Text>
                            </View>
                            <View style={[styles.travelLine, { backgroundColor: colors.cardBorder }]} />
                          </View>
                        )}

                        {/* Activity Card */}
                        {(() => {
                          const isSelected = Boolean(act.id != null && selectedCardId != null && String(selectedCardId) === String(act.id));
                          const handleCardPress = () => {
                            if (Date.now() - ignoreCardPressRef.current < 450) {
                              return;
                            }
                            if (isSelected) {
                              setSelectedCardId(null);
                            } else {
                              setSelectedCardId(String(act.id));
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
                              <View style={styles.activityHeaderRow}>
                                {(() => {
                                  const sMin = parseTimeToMinutes(act.startTime);
                                  const eMin = parseTimeToMinutes(act.endTime);
                                  const isNextDay = Boolean(
                                    act.isNextDay ||
                                    (sMin >= 1200 && eMin <= 360)
                                  );
                                  let displayEnd = act.endTime;
                                  if (!isNextDay && eMin < sMin) {
                                    displayEnd = minutesToTimeString(sMin + (act.durationMinutes || 60));
                                  }

                                  return (
                                    <View style={styles.timeWrapper}>
                                      <Text style={[styles.timeText, { color: colors.accentBlue }]}>
                                        {act.startTime} - {displayEnd}
                                      </Text>
                                      {isNextDay && (
                                        <View style={styles.nextDayBadge}>
                                          <Text style={styles.nextDayBadgeText}>Next day</Text>
                                        </View>
                                      )}
                                      <Text style={[styles.durationSub, { color: colors.textMuted }]}>
                                        ({act.durationMinutes} min)
                                      </Text>
                                    </View>
                                  );
                                })()}

                                <View style={styles.tagGroup}>
                                  {act.isFixed && (
                                    <View style={[styles.categoryTag, { backgroundColor: colors.warningBg, marginRight: 6 }]}>
                                      <Text style={[styles.categoryTagText, { color: colors.warningText }]}>
                                        FIXED
                                      </Text>
                                    </View>
                                  )}
                                  {Boolean(act.isAiAdded || act.notes?.includes('AI Added')) && (
                                    <View style={[styles.categoryTag, { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.18)' : '#EEF2FF', borderColor: isDark ? 'rgba(129, 140, 248, 0.4)' : '#C7D2FE', borderWidth: 1, marginRight: 6 }]}>
                                      <Ionicons name="sparkles" size={10} color={isDark ? '#A5B4FC' : '#4F46E5'} style={{ marginRight: 3 }} />
                                      <Text style={[styles.categoryTagText, { color: isDark ? '#A5B4FC' : '#4F46E5', fontWeight: '700' }]}>
                                        AI Added
                                      </Text>
                                    </View>
                                  )}
                                  {(() => {
                                    const isFreeTime =
                                      act.category?.toLowerCase() === 'leisure' ||
                                      act.title?.toLowerCase().includes('free time') ||
                                      act.title?.toLowerCase().includes('leisure');

                                    return (
                                      <>
                                        <View style={[styles.categoryTag, { backgroundColor: isFreeTime ? (isDark ? 'rgba(16, 185, 129, 0.2)' : '#ECFDF5') : colors.badgeBg, marginRight: (isSelected || isFreeTime) ? 6 : 0 }]}>
                                          <Text style={[styles.categoryTagText, { color: isFreeTime ? '#10B981' : colors.badgeText }]}>
                                            {act.category || 'Attraction'}
                                          </Text>
                                        </View>

                                        {/* Free Time Add Place button */}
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
                                              handleOpenAddPlaceForFreeTime(act, index);
                                            }}
                                            activeOpacity={0.75}
                                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                            accessibilityLabel={`Add place during free time`}
                                          >
                                            <Ionicons name="add" size={13} color="#10B981" style={{ marginRight: 2 }} />
                                            <Text style={[styles.addPlaceBtnText, { color: '#10B981' }]}>
                                              + Add Place
                                            </Text>
                                          </TouchableOpacity>
                                        )}

                                        {/* Ask AI & Action Menu buttons appear ONLY when card is selected */}
                                        {isSelected && (
                                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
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
                                                ignoreCardPressRef.current = Date.now();
                                                const prev = index > 0 ? realActivities[index - 1] : undefined;
                                                const next = index < realActivities.length - 1 ? realActivities[index + 1] : undefined;
                                                openContextualAi(
                                                  buildActivityContext(act, currentDay, prev, next),
                                                  {
                                                    tripId: tripId || undefined,
                                                    dayActivities: realActivities,
                                                    onActivityReplaced: handleActivityReplaced,
                                                    onDayRestored: handleDayRestored,
                                                  }
                                                );
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={`Ask AI about ${act.title}`}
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
                                                ignoreCardPressRef.current = Date.now();
                                                handleOpenActionMenu(act);
                                              }}
                                              activeOpacity={0.75}
                                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                              accessibilityLabel={`More actions for ${act.title}`}
                                            >
                                              <Ionicons
                                                name="ellipsis-horizontal"
                                                size={13}
                                                color={isDark ? '#E2E8F0' : '#475569'}
                                              />
                                            </TouchableOpacity>
                                          </View>
                                        )}
                                      </>
                                    );
                                  })()}
                                </View>
                              </View>

                              {/* Inner card content (taps bubble to outer card for 1st tap selection / 2nd tap details) */}
                              <View
                                style={styles.activityBodyRow}
                                accessibilityLabel={`View details for ${act.title}`}
                              >
                                {act.imageUrl ? (
                                  <ExpoImage
                                    source={{
                                      uri: act.imageUrl.startsWith('/')
                                        ? `${API_BASE_URL}${act.imageUrl}`
                                        : act.imageUrl,
                                    }}
                                    style={styles.activityThumb}
                                    contentFit="cover"
                                    transition={200}
                                  />
                                ) : null}

                                <View style={styles.activityInfoCol}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Text style={[styles.activityTitle, { color: colors.textPrimary, flex: 1 }]}>
                                      {act.title}
                                    </Text>
                                    <TouchableOpacity
                                      onPress={(e) => {
                                        e?.stopPropagation?.();
                                        ignoreCardPressRef.current = Date.now();
                                        openPlaceDetails({
                                          id: act.id,
                                          name: act.title,
                                          title: act.title,
                                          category: act.category,
                                          imageUrl: act.imageUrl,
                                          description: act.description,
                                          location: act.location,
                                          durationMinutes: act.durationMinutes,
                                          startTime: act.startTime,
                                          endTime: act.endTime,
                                          isFixed: act.isFixed,
                                          notes: act.notes,
                                        });
                                      }}
                                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                      accessibilityLabel={`View place details for ${act.title}`}
                                    >
                                      <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} style={{ marginLeft: 4 }} />
                                    </TouchableOpacity>
                                  </View>

                                  {act.location ? (
                                    <View style={styles.locationRow}>
                                      <Ionicons
                                        name="location-outline"
                                        size={12}
                                        color={colors.textMuted}
                                        style={{ marginRight: 3 }}
                                      />
                                      <Text
                                        style={[styles.locationText, { color: colors.textMuted }]}
                                        numberOfLines={1}
                                      >
                                        {act.location}
                                      </Text>
                                    </View>
                                  ) : null}

                                  {act.description ? (
                                    <Text
                                      style={[styles.activityDescription, { color: colors.textSecondary }]}
                                      numberOfLines={2}
                                    >
                                      {act.description}
                                    </Text>
                                  ) : null}

                                  {act.notes ? (
                                    <Text
                                      style={[styles.activityNotes, { color: colors.accentBlue }]}
                                      numberOfLines={1}
                                    >
                                      💡 {act.notes}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>
                            </TouchableOpacity>
                          );
                        })()}
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          )}

          {/* ── UNSCHEDULED PLACES (if any) ─────────────────────────────────── */}
          {unscheduledPlaces.length > 0 && (
            <View style={styles.unscheduledSection}>
              <TouchableOpacity
                style={[
                  styles.unscheduledHeader,
                  { backgroundColor: colors.card, borderColor: colors.cardBorder },
                ]}
                onPress={() => setShowUnscheduled(!showUnscheduled)}
                activeOpacity={0.7}
              >
                <View style={styles.unscheduledHeaderLeft}>
                  <Ionicons name="information-circle-outline" size={16} color={colors.warningText} style={{ marginRight: 6 }} />
                  <Text style={[styles.unscheduledTitle, { color: colors.textPrimary }]}>
                    Unscheduled Places ({unscheduledPlaces.length})
                  </Text>
                </View>
                <Ionicons
                  name={showUnscheduled ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textMuted}
                />
              </TouchableOpacity>

              {showUnscheduled && (
                <View style={[styles.unscheduledList, { borderColor: colors.cardBorder }]}>
                  {unscheduledPlaces.map((un: any, idx: number) => (
                    <View
                      key={`un-${un.placeId || idx}`}
                      style={[
                        styles.unscheduledItem,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.cardBorder,
                          borderTopWidth: idx > 0 ? 1 : 0,
                        },
                      ]}
                    >
                      <Text style={[styles.unscheduledItemName, { color: colors.textPrimary }]}>
                        {un.name}
                      </Text>
                      <Text style={[styles.unscheduledItemReason, { color: colors.textSecondary }]}>
                        {un.reason}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Planning Engine telemetry notes are internal diagnostics preserved in backend server logs & DTO, hidden from user-facing UI */}
        </ScrollView>

        {/* ── BOTTOM STICKY BAR ──────────────────────────────────────────────── */}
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
          {isAiMode ? (
            <TouchableOpacity
              style={[
                styles.bottomSecondaryBtn,
                {
                  borderColor: isDark ? 'rgba(99, 102, 241, 0.5)' : '#818CF8',
                  backgroundColor: isDark ? 'rgba(99, 102, 241, 0.18)' : '#EEF2FF',
                },
              ]}
              onPress={() => openRefinementSheet(selectedDayNumber)}
              activeOpacity={0.8}
            >
              <Ionicons name="sparkles" size={15} color={isDark ? '#A5B4FC' : '#4F46E5'} style={{ marginRight: 5 }} />
              <Text style={[styles.bottomSecondaryText, { color: isDark ? '#A5B4FC' : '#4F46E5', fontWeight: '800' }]}>
                ✨ Ask AI
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.bottomSecondaryBtn, { borderColor: colors.cardBorder, backgroundColor: colors.card }]}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Ionicons name="options-outline" size={15} color={colors.textPrimary} style={{ marginRight: 4 }} />
              <Text style={[styles.bottomSecondaryText, { color: colors.textPrimary }]}>Adjust Places</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.bottomPrimaryBtn, { backgroundColor: colors.primaryBlue }]}
            onPress={() => {
              router.push({
                pathname: '/draft-preview',
                params: {
                  tripId,
                  destination: destinationParam,
                  tripName: tripNameParam,
                  numberOfDays: String(days.length),
                  startDate: startDateParam,
                  endDate: endDateParam,
                  mode: isAiMode ? 'ai' : undefined,
                },
              } as any);
            }}
            activeOpacity={0.85}
          >
            <Ionicons
              name={isNormalUser ? 'document-text-outline' : (isAiMode ? 'document-text-outline' : 'paper-plane')}
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.bottomPrimaryText}>
              {isNormalUser ? 'Review Itinerary' : (isAiMode ? 'Review Itinerary' : 'Preview & Publish')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── AI MODE REFINEMENT BOTTOM SHEET ──────────────────────────────── */}
        {isAiMode && (
          <AiRefinementSheet
            tripId={tripId}
            totalDays={days.length}
            currentDayNumber={selectedDayNumber}
            onItineraryUpdated={(updated) => {
              setItinerary(updated);
            }}
          />
        )}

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
          activities={realActivities}
          dayNumber={currentDay?.dayNumber || 1}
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
          currentDayNumber={currentDay?.dayNumber || 1}
          allDays={days}
          isSwapping={isSwapping}
          onClose={() => {
            setSwapAnotherDayVisible(false);
            setActionMenuAct(null);
          }}
          onConfirmSwap={handleConfirmSwapAnotherDay}
        />

        {/* ── CONTEXTUAL UNDO BANNER (PHASE 4+) ────────────────────────────── */}
        <ContextualUndoBanner />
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
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 14,
    fontWeight: '600',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 18,
  },
  backToReviewBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backToReviewBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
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
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  doneHeaderBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  doneHeaderBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  titleSection: {
    marginBottom: 12,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 12.5,
    marginTop: 3,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 24,
  },
  daySelectorWrapper: {
    marginHorizontal: -16,
    marginBottom: 14,
  },
  daySelectorContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  dayTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 72,
  },
  dayTabTitle: {
    fontSize: 13,
  },
  dayTabSub: {
    fontSize: 10,
    marginTop: 2,
  },
  currentDaySection: {
    marginBottom: 14,
  },
  currentDayHeader: {
    marginBottom: 10,
  },
  currentDayTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  currentDayDate: {
    fontSize: 12,
    marginTop: 2,
  },
  aiInsightCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  aiInsightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  aiInsightTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  aiInsightBody: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  timelineContainer: {
    gap: 8,
  },
  emptyDayBox: {
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyDayText: {
    fontSize: 13,
  },
  travelConnector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  travelLine: {
    flex: 1,
    height: 1,
  },
  travelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    marginHorizontal: 8,
  },
  travelText: {
    fontSize: 11,
    fontWeight: '600',
  },
  activityCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  activityHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timeText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  durationSub: {
    fontSize: 11,
  },
  nextDayBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginHorizontal: 4,
    borderWidth: 0.5,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  nextDayBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#D97706',
    textTransform: 'uppercase',
  },
  tagGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  categoryTagText: {
    fontSize: 10,
    fontWeight: '700',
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
  activityBodyRow: {
    flexDirection: 'row',
  },
  activityThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    marginRight: 10,
  },
  activityInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  locationText: {
    fontSize: 11,
    flexShrink: 1,
  },
  activityDescription: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  activityNotes: {
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  unscheduledSection: {
    marginTop: 10,
    marginBottom: 10,
  },
  unscheduledHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  unscheduledHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unscheduledTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  unscheduledList: {
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    overflow: 'hidden',
    marginTop: -2,
    borderWidth: 1,
    borderTopWidth: 0,
  },
  unscheduledItem: {
    padding: 10,
  },
  unscheduledItemName: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  unscheduledItemReason: {
    fontSize: 11,
    marginTop: 2,
  },
  notesCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 6,
  },
  notesCardTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 3,
  },
  bulletDot: {
    fontSize: 12,
    marginRight: 6,
    lineHeight: 16,
  },
  bulletText: {
    fontSize: 11.5,
    flexShrink: 1,
    lineHeight: 16,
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
  bottomSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  bottomSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bottomPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
  },
  bottomPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  undoNotificationBar: {
    marginHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  undoNotificationLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  undoNotificationText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  undoPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  undoPillBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dayAskAiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 10,
    marginBottom: 6,
  },
  dayAskAiChipText: {
    fontSize: 12,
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
});
