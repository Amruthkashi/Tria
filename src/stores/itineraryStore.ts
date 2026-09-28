import { create } from 'zustand';
import { Ionicons } from '@expo/vector-icons';
import {
  GenreType,
  detectGenre,
  getGenreDurationMinutes,
  getOperatingHours,
  getSuggestedAttire,
  parseTimeToMinutes,
  minutesToTimeString,
  snapTo15Minutes,
  autoShiftAndResolveConflicts,
  DayScheduleItem,
  TimelineValidationOptions,
} from '@/services/timelineValidator';

export interface ActivityItem {
  id: number | string;
  time: string;
  endTime?: string;
  title: string;
  duration: string;
  icon: keyof typeof Ionicons.glyphMap;
  location?: string;
  imageUrl?: string;
  description?: string;
  genre?: GenreType;
  durationMinutes?: number;
  startMinutes?: number;
  endMinutes?: number;
  openMinutes?: number;
  closeMinutes?: number;
  suggestedAttire?: string;
  warnings?: string[];
  latitude?: number;
  longitude?: number;
  travelTimeMinutes?: number;
  isNextDay?: boolean;
  startTime?: string;
  category?: string;
  placeId?: string;
  isAiAdded?: boolean;
  notes?: string;
  cost?: string;
}

interface ItineraryState {
  destination: string;
  numberOfDays: number;
  itinerary: Record<number, ActivityItem[]>;
  unscheduledPool: Record<number, ActivityItem[]>;
  tripId?: string | null;
  initItinerary: (numberOfDays: number, destination: string, tripId?: string | null) => void;
  addActivity: (day: number, activity: ActivityItem) => void;
  removeActivity: (day: number, activityId: number | string) => void;
  setDayActivities: (day: number, activities: ActivityItem[]) => void;
  updateActivity: (day: number, activityId: number | string, patch: Partial<ActivityItem>) => void;
  swapActivities: (day: number, activityId1: number | string, activityId2: number | string) => void;
  moveActivityToDay: (fromDay: number, toDay: number, activityId: number | string) => void;
  autoResolveDayConflicts: (
    day: number,
    options?: TimelineValidationOptions
  ) => { log: string[]; unscheduledCount: number };
  addUnscheduledToDay: (day: number, activityId: number | string, targetTime?: string) => void;
  removeUnscheduled: (day: number, activityId: number | string) => void;
  loadSavedItinerary: (
    destination: string,
    numberOfDays: number,
    savedItinerary: Record<number, ActivityItem[]>,
    savedUnscheduled?: Record<number, ActivityItem[]>,
    tripId?: string | null
  ) => void;
  resetItinerary: () => void;
}

export const useItineraryStore = create<ItineraryState>((set, get) => ({
  destination: '',
  numberOfDays: 7,
  itinerary: {},
  unscheduledPool: {},
  tripId: null,

  loadSavedItinerary: (
    destination,
    numberOfDays,
    savedItinerary,
    savedUnscheduled = {},
    tripId = null
  ) => {
    set({
      destination,
      numberOfDays,
      itinerary: savedItinerary,
      unscheduledPool: savedUnscheduled,
      tripId: tripId ?? null,
    });
  },

  initItinerary: (numberOfDays: number, destination: string, tripId = null) => {
    const current = get().itinerary;
    const currentUnscheduled = get().unscheduledPool;
    const prevDestination = get().destination;
    const isSameDestination =
      Boolean(prevDestination) &&
      prevDestination.trim().toLowerCase() === destination.trim().toLowerCase();

    const initial: Record<number, ActivityItem[]> = {};
    const initialUnscheduled: Record<number, ActivityItem[]> = {};

    for (let d = 1; d <= numberOfDays; d++) {
      initial[d] = isSameDestination ? current[d] || [] : [];
      initialUnscheduled[d] = isSameDestination ? currentUnscheduled[d] || [] : [];
    }

    set({
      destination,
      numberOfDays,
      itinerary: initial,
      unscheduledPool: initialUnscheduled,
      tripId: tripId ?? null,
    });
  },

  addActivity: (day: number, activity: ActivityItem) => {
    // Enrich activity with genre, duration, and operating hours if missing
    const detected = activity.genre || detectGenre(activity.title, activity.location, activity.description);
    const durMin = activity.durationMinutes || getGenreDurationMinutes(detected);
    const startMin = activity.startMinutes || parseTimeToMinutes(activity.time);
    const endMin = activity.endMinutes || startMin + durMin;
    const hours = getOperatingHours(detected);
    const attire = activity.suggestedAttire || getSuggestedAttire(detected);

    const enriched: ActivityItem = {
      ...activity,
      genre: detected,
      durationMinutes: durMin,
      startMinutes: startMin,
      endMinutes: endMin,
      endTime: activity.endTime || minutesToTimeString(endMin),
      openMinutes: hours.openMinutes,
      closeMinutes: hours.closeMinutes,
      suggestedAttire: attire,
    };

    set((state) => ({
      itinerary: {
        ...state.itinerary,
        [day]: [...(state.itinerary[day] || []), enriched],
      },
    }));
  },

  removeActivity: (day: number, activityId: number | string) => {
    set((state) => ({
      itinerary: {
        ...state.itinerary,
        [day]: (state.itinerary[day] || []).filter((a) => String(a.id) !== String(activityId)),
      },
    }));
  },

  setDayActivities: (day: number, activities: ActivityItem[]) => {
    set((state) => ({
      itinerary: {
        ...state.itinerary,
        [day]: activities,
      },
    }));
  },

  updateActivity: (day: number, activityId: number | string, patch: Partial<ActivityItem>) => {
    set((state) => {
      const currentList = state.itinerary[day] || [];
      const updated = currentList.map((a) => {
        if (String(a.id) !== String(activityId)) return a;

        const merged = { ...a, ...patch };
        // Recalculate start and end times if time was modified
        if (patch.time && !patch.startMinutes) {
          merged.startMinutes = parseTimeToMinutes(patch.time);
          const dur = merged.durationMinutes || getGenreDurationMinutes(merged.genre || 'General');
          merged.endMinutes = merged.startMinutes + dur;
          merged.endTime = minutesToTimeString(merged.endMinutes);
        }
        return merged;
      });

      return {
        itinerary: {
          ...state.itinerary,
          [day]: updated,
        },
      };
    });
  },

  swapActivities: (day: number, activityId1: number | string, activityId2: number | string) => {
    set((state) => {
      const list = [...(state.itinerary[day] || [])];
      const idx1 = list.findIndex((a) => String(a.id) === String(activityId1));
      const idx2 = list.findIndex((a) => String(a.id) === String(activityId2));
      if (idx1 === -1 || idx2 === -1) return state;

      const act1 = list[idx1];
      const act2 = list[idx2];

      // Swap their scheduled start times
      const time1 = act1.time;
      const startMin1 = act1.startMinutes || parseTimeToMinutes(time1);

      const time2 = act2.time;
      const startMin2 = act2.startMinutes || parseTimeToMinutes(time2);

      const dur1 = act1.durationMinutes || 60;
      const dur2 = act2.durationMinutes || 60;

      list[idx1] = {
        ...act1,
        time: time2,
        startMinutes: startMin2,
        endMinutes: startMin2 + dur1,
        endTime: minutesToTimeString(startMin2 + dur1),
      };

      list[idx2] = {
        ...act2,
        time: time1,
        startMinutes: startMin1,
        endMinutes: startMin1 + dur2,
        endTime: minutesToTimeString(startMin1 + dur2),
      };

      return {
        itinerary: {
          ...state.itinerary,
          [day]: list,
        },
      };
    });
  },

  moveActivityToDay: (fromDay: number, toDay: number, activityId: number | string) => {
    const fromList = get().itinerary[fromDay] || [];
    const item = fromList.find((a) => String(a.id) === String(activityId));
    if (!item) return;

    // Find the first free time slot in toDay or start at 09:00 AM
    const toList = get().itinerary[toDay] || [];
    let nextStart = 540; // 09:00 AM
    if (toList.length > 0) {
      const sorted = [...toList].sort(
        (a, b) => (a.startMinutes || 0) - (b.startMinutes || 0)
      );
      const last = sorted[sorted.length - 1];
      nextStart = snapTo15Minutes((last.endMinutes || 600) + 30);
    }

    const dur = item.durationMinutes || 60;
    const movedItem: ActivityItem = {
      ...item,
      time: minutesToTimeString(nextStart),
      startMinutes: nextStart,
      endMinutes: nextStart + dur,
      endTime: minutesToTimeString(nextStart + dur),
    };

    set((state) => ({
      itinerary: {
        ...state.itinerary,
        [fromDay]: (state.itinerary[fromDay] || []).filter((a) => String(a.id) !== String(activityId)),
        [toDay]: [...(state.itinerary[toDay] || []), movedItem],
      },
    }));
  },

  autoResolveDayConflicts: (day: number, options: TimelineValidationOptions = {}) => {
    const currentList = get().itinerary[day] || [];
    if (currentList.length === 0) {
      return { log: [], unscheduledCount: 0 };
    }

    // Map ActivityItem[] to DayScheduleItem[]
    const scheduleItems: DayScheduleItem[] = currentList.map((a) => {
      const detected = a.genre || detectGenre(a.title, a.location, a.description);
      const dur = a.durationMinutes || getGenreDurationMinutes(detected);
      const startMin = a.startMinutes || parseTimeToMinutes(a.time);
      const hours = getOperatingHours(detected);

      return {
        id: a.id,
        place: {
          id: String(a.id),
          name: a.title,
          genre: detected,
          imageUrl: a.imageUrl || '',
          description: a.description || '',
          rating: 4.5,
          estimatedCost: 'Free',
          address: a.location || '',
          durationMinutes: dur,
          openMinutes: hours.openMinutes,
          closeMinutes: hours.closeMinutes,
        },
        scheduledTime: a.time,
        endTime: a.endTime || minutesToTimeString(startMin + dur),
        startMinutes: startMin,
        endMinutes: a.endMinutes || startMin + dur,
        travelTimeMinutes: a.travelTimeMinutes,
      };
    });

    const shiftResult = autoShiftAndResolveConflicts(scheduleItems, options);

    // Map back to ActivityItem
    const resolvedActivities: ActivityItem[] = shiftResult.resolvedItems.map((s) => {
      const original = currentList.find((a) => a.id === Number(s.id))!;
      return {
        ...original,
        time: s.scheduledTime,
        endTime: s.endTime || minutesToTimeString(s.endMinutes),
        startMinutes: s.startMinutes,
        endMinutes: s.endMinutes,
        travelTimeMinutes: s.travelTimeMinutes ?? original.travelTimeMinutes,
        warnings: [],
      };
    });

    const unscheduledActivities: ActivityItem[] = shiftResult.unscheduledPool.map((s) => {
      const original = currentList.find((a) => a.id === Number(s.id))!;
      return original;
    });

    set((state) => ({
      itinerary: {
        ...state.itinerary,
        [day]: resolvedActivities,
      },
      unscheduledPool: {
        ...state.unscheduledPool,
        [day]: [...(state.unscheduledPool[day] || []), ...unscheduledActivities],
      },
    }));

    return {
      log: shiftResult.log,
      unscheduledCount: unscheduledActivities.length,
    };
  },

  addUnscheduledToDay: (day: number, activityId: number | string, targetTime?: string) => {
    const pool = get().unscheduledPool[day] || [];
    const item = pool.find((a) => String(a.id) === String(activityId));
    if (!item) return;

    const timeToUse = targetTime || item.time || '12:00 PM';
    const startMin = parseTimeToMinutes(timeToUse);
    const dur = item.durationMinutes || 60;

    const enriched: ActivityItem = {
      ...item,
      time: timeToUse,
      startMinutes: startMin,
      endMinutes: startMin + dur,
      endTime: minutesToTimeString(startMin + dur),
      warnings: [],
    };

    set((state) => ({
      unscheduledPool: {
        ...state.unscheduledPool,
        [day]: (state.unscheduledPool[day] || []).filter((a) => String(a.id) !== String(activityId)),
      },
      itinerary: {
        ...state.itinerary,
        [day]: [...(state.itinerary[day] || []), enriched],
      },
    }));
  },

  removeUnscheduled: (day: number, activityId: number | string) => {
    set((state) => ({
      unscheduledPool: {
        ...state.unscheduledPool,
        [day]: (state.unscheduledPool[day] || []).filter((a) => String(a.id) !== String(activityId)),
      },
    }));
  },

  resetItinerary: () => set({ itinerary: {}, unscheduledPool: {}, tripId: null }),
}));
