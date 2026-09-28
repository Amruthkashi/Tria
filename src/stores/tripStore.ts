import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import {
  getTrips,
  getTrip,
  createTrip,
  updateTrip as updateTripApi,
  deleteTrip as deleteTripApi,
  syncUserProfile,
  mapTripResponseToSavedTrip,
  mapSavedTripToCreateDto,
  mapSavedTripToUpdateDto,
  TripResponse,
} from '@/services/tripApi';
import { getTripDateCategory } from '@/services/dateUtils';

export interface SavedTrip {
  id: string;
  title: string;
  destination: string;
  category: string;
  duration: string;
  totalDays: number;
  startDate: string;
  endDate: string;
  dates: string;
  group: string;
  price: string;
  hotel: string;
  flight?: string;
  image: string;
  status: 'Draft' | 'Published' | 'Active' | 'Saved';
  createdAt: string;
  ownerId?: string;
  itineraryData?: any;
  joinCode?: string;
  categories?: { id: string; name: string; slug: string; isActive: boolean }[];
  categoryIds?: string[];
  memberCount?: number;
}

/**
 * Returns a user-scoped AsyncStorage key so trips from Account A never leak to Account B.
 */
function getUserStorageKey(userId?: string | null): string {
  return userId ? `tria_trips_user_${userId}` : 'tria_trips_guest';
}

/**
 * Determines whether a trip is currently running today.
 * Uses getTripDateCategory as single source of truth based on local calendar dates.
 */
export function isTripActiveToday(
  startDateStr?: string,
  endDateStr?: string,
  totalDaysParam?: number
): boolean {
  return getTripDateCategory(startDateStr, endDateStr, totalDaysParam) === 'Ongoing';
}

/**
 * Calculates current day, remaining days, and progress percentage for an ongoing trip.
 */
export function calculateTripProgress(
  startDateStr?: string,
  endDateStr?: string,
  totalDaysParam?: number
) {
  const fallbackDays = totalDaysParam || 7;
  if (!startDateStr) {
    return {
      currentDay: 1,
      totalDays: fallbackDays,
      dayProgress: `Day 1 of ${fallbackDays}`,
      daysLeft: `${fallbackDays - 1} Days remaining`,
      progressPercent: 0.15,
    };
  }

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const start = new Date(startDateStr);
    start.setHours(0, 0, 0, 0);

    const end = endDateStr ? new Date(endDateStr) : new Date(start.getTime() + (fallbackDays - 1) * 86400000);
    end.setHours(23, 59, 59, 999);

    const diffDays = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const currentDay = Math.max(1, Math.min(fallbackDays, diffDays));
    const daysRemaining = Math.max(0, fallbackDays - currentDay);
    const progressPercent = Math.max(0.1, Math.min(1, currentDay / fallbackDays));

    return {
      currentDay,
      totalDays: fallbackDays,
      dayProgress: `Day ${currentDay} of ${fallbackDays}`,
      daysLeft: daysRemaining === 0 ? 'Final day of journey' : `${daysRemaining} Day${daysRemaining > 1 ? 's' : ''} remaining`,
      progressPercent,
    };
  } catch {
    return {
      currentDay: 1,
      totalDays: fallbackDays,
      dayProgress: `Day 1 of ${fallbackDays}`,
      daysLeft: `${fallbackDays - 1} Days remaining`,
      progressPercent: 0.15,
    };
  }
}

interface TripState {
  upcomingTrips: SavedTrip[];
  isLoading: boolean;
  currentUserId: string | null;
  loadTrips: (targetUserId?: string | null) => Promise<void>;
  addTrip: (trip: Omit<SavedTrip, 'id' | 'createdAt'>) => Promise<SavedTrip>;
  updateTrip: (id: string, patch: Partial<SavedTrip>) => Promise<void>;
  removeTrip: (id: string) => Promise<void>;
  clearTrips: (userIdToClear?: string | null) => Promise<void>;
}

export const useTripStore = create<TripState>((set, get) => ({
  upcomingTrips: [],
  isLoading: false,
  currentUserId: null,

  clearTrips: async (userIdToClear?: string | null) => {
    set({ upcomingTrips: [], isLoading: false, currentUserId: null });
    try {
      if (userIdToClear) {
        await AsyncStorage.removeItem(getUserStorageKey(userIdToClear));
      }
      // Also clean up any legacy global key
      await AsyncStorage.removeItem('tria_upcoming_trips_v1');
    } catch {
      // ignore storage errors on clear
    }
  },

  loadTrips: async (targetUserId?: string | null) => {
    // Determine active user ID
    let activeId = targetUserId;
    if (activeId === undefined) {
      const { data } = await supabase.auth.getSession();
      activeId = data.session?.user?.id || null;
    }

    // If unauthenticated, clear trips and exit immediately
    if (!activeId) {
      set({ upcomingTrips: [], isLoading: false, currentUserId: null });
      return;
    }

    // Reset in-memory trips if switching user or fresh load to prevent flashing old user trips
    if (get().currentUserId !== activeId) {
      set({ upcomingTrips: [], isLoading: true, currentUserId: activeId });
    } else {
      set({ isLoading: true });
    }

    try {
      // 1. Fetch trips from ASP.NET Core backend (authenticated user is source of truth)
      const remoteTrips = await getTrips();

      // Guard: Ensure user did not switch while the request was in flight
      const { data: latestSession } = await supabase.auth.getSession();
      const currentActiveId = latestSession.session?.user?.id || null;
      if (currentActiveId !== activeId) {
        return;
      }

      const mapped = remoteTrips.map(mapTripResponseToSavedTrip);
      set({ upcomingTrips: mapped, isLoading: false, currentUserId: activeId });

      // Cache this user's trips in their user-scoped storage key
      const key = getUserStorageKey(activeId);
      await AsyncStorage.setItem(key, JSON.stringify(mapped));
    } catch (e: any) {
      if (__DEV__) {
        console.warn('[TripStore] Remote fetch failed, checking user local cache:', e?.message || e);
      }

      // Guard: Ensure user did not switch
      const { data: latestSession } = await supabase.auth.getSession();
      if (latestSession.session?.user?.id !== activeId) {
        return;
      }

      // 2. Offline fallback: load ONLY from this specific user's scoped storage
      try {
        const key = getUserStorageKey(activeId);
        const stored = await AsyncStorage.getItem(key);
        if (stored) {
          const parsed: SavedTrip[] = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            set({ upcomingTrips: parsed, currentUserId: activeId });
          }
        } else {
          set({ upcomingTrips: [], currentUserId: activeId });
        }
      } catch (storageErr) {
        console.warn('[TripStore] Failed to load trips from local storage:', storageErr);
        set({ upcomingTrips: [], currentUserId: activeId });
      }
    } finally {
      set({ isLoading: false });
    }
  },

  addTrip: async (tripData) => {
    let savedTrip: SavedTrip;
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUserId = sessionData.session?.user?.id || get().currentUserId;

    try {
      // 1. Create trip record directly on backend with target status (Saved, Published, or Draft)
      const createDto = mapSavedTripToCreateDto(tripData);
      let response: TripResponse;

      try {
        response = await createTrip(createDto);
      } catch (createErr: any) {
        // If profile was not synchronized yet, sync now and retry
        if (createErr?.message?.includes('profile') || createErr?.statusCode === 400) {
          await syncUserProfile().catch(() => {});
          response = await createTrip(createDto);
        } else {
          throw createErr;
        }
      }

      savedTrip = mapTripResponseToSavedTrip(response);
    } catch (e: any) {
      if (__DEV__) {
        console.warn('[TripStore] Backend trip creation failed, falling back to local ID:', e?.message || e);
      }
      // Fallback: create local-only trip if offline/error
      savedTrip = {
        ...tripData,
        id: `trip-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
    }

    const updated = [savedTrip, ...get().upcomingTrips.filter((t) => t.id !== savedTrip.id)];
    set({ upcomingTrips: updated, currentUserId: activeUserId });

    try {
      await AsyncStorage.setItem(getUserStorageKey(activeUserId), JSON.stringify(updated));
    } catch (storageErr) {
      console.warn('[TripStore] Failed to persist trip to AsyncStorage:', storageErr);
    }

    return savedTrip;
  },

  updateTrip: async (id: string, patch: Partial<SavedTrip>) => {
    let existing = get().upcomingTrips.find((t) => t.id === id);
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUserId = sessionData.session?.user?.id || get().currentUserId;
    const isRemoteId = !id.startsWith('trip-');

    // If trip is not cached in upcomingTrips (e.g. created during conversational AI planner flow), fetch from backend
    if (!existing && isRemoteId) {
      try {
        const remote = await getTrip(id);
        if (remote) {
          existing = mapTripResponseToSavedTrip(remote);
        }
      } catch (err: any) {
        if (__DEV__) {
          console.warn('[TripStore] Could not fetch remote trip before update:', err?.message || err);
        }
      }
    }

    if (existing && isRemoteId) {
      try {
        const updateDto = mapSavedTripToUpdateDto(existing, patch);
        const response = await updateTripApi(id, updateDto);
        const updatedTrip = mapTripResponseToSavedTrip(response);

        const existsInStore = get().upcomingTrips.some((t) => t.id === id);
        const updated = existsInStore
          ? get().upcomingTrips.map((t) => (t.id === id ? updatedTrip : t))
          : [updatedTrip, ...get().upcomingTrips];

        set({ upcomingTrips: updated });
        await AsyncStorage.setItem(getUserStorageKey(activeUserId), JSON.stringify(updated));
        return;
      } catch (e: any) {
        if (__DEV__) {
          console.warn('[TripStore] Backend update failed, updating local state only:', e?.message || e);
        }
      }
    }

    // Local state & cache update fallback
    const existsInStore = get().upcomingTrips.some((t) => t.id === id);
    const fallbackTrip = { ...(existing || {}), id, ...patch } as SavedTrip;
    const updated = existsInStore
      ? get().upcomingTrips.map((t) => (t.id === id ? { ...t, ...patch } : t))
      : [fallbackTrip, ...get().upcomingTrips];

    set({ upcomingTrips: updated });
    try {
      await AsyncStorage.setItem(getUserStorageKey(activeUserId), JSON.stringify(updated));
    } catch (e) {
      console.warn('[TripStore] Failed to update trip in storage:', e);
    }
  },

  removeTrip: async (id: string) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const activeUserId = sessionData.session?.user?.id || get().currentUserId;

    try {
      const isRemoteId = !id.startsWith('trip-');
      if (isRemoteId) {
        await deleteTripApi(id);
      }
    } catch (e: any) {
      if (__DEV__) {
        console.warn('[TripStore] Backend delete failed:', e?.message || e);
      }
    }

    const updated = get().upcomingTrips.filter((t) => t.id !== id);
    set({ upcomingTrips: updated });
    try {
      await AsyncStorage.setItem(getUserStorageKey(activeUserId), JSON.stringify(updated));
    } catch (e) {
      console.warn('[TripStore] Failed to remove trip from storage:', e);
    }
  },
}));

