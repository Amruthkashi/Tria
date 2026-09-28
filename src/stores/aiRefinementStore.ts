// src/stores/aiRefinementStore.ts
// Dedicated Zustand Store for AI Mode Itinerary Refinement ("Ask AI")
import { create } from 'zustand';
import {
  generateAiModeRefinement,
  getTrip,
  updateTrip,
  SemiAiGenerationResponse,
  AiRefinementChatTurnDto,
  AiModeRefineRequest,
} from '@/services/tripApi';
import type { AiTripContext } from '@/stores/aiModeStore';

interface AiRefinementState {
  // Modal & Sheet Visibility
  isSheetOpen: boolean;

  // Execution & Loading State
  isLoading: boolean;
  error: string | null;

  // Current Input & Scope
  userPrompt: string;
  targetDayNumber: number | null; // null = entire trip, 1..N = specific day

  // Feedback from last refinement
  lastExplanation: string | null;
  lastChangesSummary: string[];
  lastModifiedDays: number[];

  // Undo State (Snapshot of itinerary before latest successful refinement)
  previousItinerary: SemiAiGenerationResponse | null;

  // Lightweight conversational context continuity
  conversationHistory: AiRefinementChatTurnDto[];

  // Actions
  openSheet: (targetDay?: number | null) => void;
  closeSheet: () => void;
  setUserPrompt: (prompt: string) => void;
  setTargetDayNumber: (day: number | null) => void;
  clearError: () => void;
  clearFeedback: () => void;
  reset: () => void;

  // Refinement Execution
  executeRefinement: (
    tripId: string,
    currentItinerary: SemiAiGenerationResponse,
    tripContext: AiTripContext
  ) => Promise<SemiAiGenerationResponse | null>;

  // Single-Step Undo
  undoLastRefinement: (tripId: string) => Promise<SemiAiGenerationResponse | null>;
}

export const useAiRefinementStore = create<AiRefinementState>((set, get) => ({
  isSheetOpen: false,
  isLoading: false,
  error: null,
  userPrompt: '',
  targetDayNumber: null,
  lastExplanation: null,
  lastChangesSummary: [],
  lastModifiedDays: [],
  previousItinerary: null,
  conversationHistory: [],

  openSheet: (targetDay = null) => {
    set({
      isSheetOpen: true,
      error: null,
      targetDayNumber: targetDay !== undefined ? targetDay : get().targetDayNumber,
    });
  },

  closeSheet: () => {
    set({ isSheetOpen: false });
  },

  setUserPrompt: (prompt) => {
    set({ userPrompt: prompt });
  },

  setTargetDayNumber: (day) => {
    set({ targetDayNumber: day });
  },

  clearError: () => {
    set({ error: null });
  },

  clearFeedback: () => {
    set({
      lastExplanation: null,
      lastChangesSummary: [],
      lastModifiedDays: [],
    });
  },

  reset: () => {
    set({
      isSheetOpen: false,
      isLoading: false,
      error: null,
      userPrompt: '',
      targetDayNumber: null,
      lastExplanation: null,
      lastChangesSummary: [],
      lastModifiedDays: [],
      previousItinerary: null,
      conversationHistory: [],
    });
  },

  executeRefinement: async (tripId, currentItinerary, tripContext) => {
    const { userPrompt, targetDayNumber, conversationHistory, isLoading } = get();

    // Guard against simultaneous or empty submissions
    if (isLoading) return null;
    const trimmedPrompt = userPrompt.trim();
    if (!trimmedPrompt) {
      set({ error: 'Please enter a request for the AI.' });
      return null;
    }

    set({ isLoading: true, error: null });

    try {
      // Map trip context to backend profile
      const tripProfile = {
        destination: tripContext.destination || '',
        startDate: tripContext.startDate,
        endDate: tripContext.endDate,
        numberOfDays: tripContext.numberOfDays || currentItinerary.days.length || 3,
        travellerCount: tripContext.travellerCount || 1,
        travellerType: tripContext.travellerType || 'General',
        travelStyle: tripContext.travelStyle || [],
        interests: tripContext.interests || [],
        pace: tripContext.pace || 'Balanced',
        budget: tripContext.budget || 'Moderate',
        thingsToAvoid: tripContext.thingsToAvoid || [],
        specialRequirements: tripContext.specialRequirements,
        preferredStartTime: tripContext.preferredStartTime,
        preferredEndTime: tripContext.preferredEndTime,
        freeTimePreference: tripContext.freeTimePreference,
      };

      const payload: AiModeRefineRequest = {
        userPrompt: trimmedPrompt,
        currentItinerary,
        tripProfile,
        flights: tripContext.flightDetails ? [tripContext.flightDetails] : [],
        hotel: tripContext.hotelDetails || null,
        bookings: tripContext.otherBookings || [],
        targetDayNumber,
        conversationHistory,
      };

      const response = await generateAiModeRefinement(tripId, payload);

      // Check if backend completed with an impossible conflict explanation or real update
      if (response && response.itinerary && response.itinerary.days && response.itinerary.days.length > 0) {
        // Successful refinement: save snapshot of old itinerary for single-step Undo
        const newHistory: AiRefinementChatTurnDto[] = [
          ...conversationHistory,
          { role: 'user', text: trimmedPrompt },
          { role: 'assistant', text: response.aiExplanation || 'Itinerary updated successfully.' },
        ];

        // Cap conversational history at last 10 turns
        const trimmedHistory = newHistory.slice(-10);

        set({
          isLoading: false,
          previousItinerary: currentItinerary,
          lastExplanation: response.aiExplanation,
          lastChangesSummary: response.changesSummary || [],
          lastModifiedDays: response.modifiedDayNumbers || [],
          conversationHistory: trimmedHistory,
          userPrompt: '',
          error: null,
        });

        return response.itinerary;
      } else {
        // Fallback: explanation given without modifying schedule
        set({
          isLoading: false,
          lastExplanation: response.aiExplanation || 'The AI could not accommodate this change request.',
          lastChangesSummary: response.changesSummary || [],
          error: null,
        });
        return currentItinerary;
      }
    } catch (err: any) {
      console.error('AI Refinement failed:', err);
      const status = err?.statusCode || err?.response?.status;
      const backendMessage = err?.response?.data?.message || err?.message || '';

      let friendlyError = 'Failed to update itinerary with AI. Please try again.';

      if (status === 503) {
        friendlyError = 'The AI refinement service is temporarily unavailable. Please try again in a few moments.';
      } else if (status === 401) {
        friendlyError = 'Your session has expired. Please log in again.';
      } else if (status === 400) {
        friendlyError = backendMessage.length > 0
          ? `Could not apply change: ${backendMessage}`
          : 'Could not apply that change due to flight, hotel, or booking schedule constraints.';
      } else if (err?.code === 'ECONNABORTED' || err?.message?.includes('timeout')) {
        friendlyError = 'AI took longer than expected to process your changes. Please try a simpler request.';
      } else if (!navigator.onLine && typeof navigator !== 'undefined') {
        friendlyError = 'Network connection lost. Please check your internet connection.';
      }

      set({
        isLoading: false,
        error: friendlyError,
      });

      // Itinerary safety: return null so caller keeps current itinerary unchanged
      return null;
    }
  },

  undoLastRefinement: async (tripId) => {
    const { previousItinerary, isLoading } = get();
    if (!previousItinerary || isLoading) return null;

    set({ isLoading: true, error: null });

    try {
      // Sync reverted itinerary to backend PostgreSQL draft
      const trip = await getTrip(tripId);
      await updateTrip(tripId, {
        title: trip.title,
        destination: trip.destination,
        category: trip.category ?? undefined,
        status: (trip.status as any) ?? undefined,
        startDate: trip.startDate ?? undefined,
        endDate: trip.endDate ?? undefined,
        totalDays: trip.totalDays,
        price: trip.price ?? undefined,
        clientGroup: trip.clientGroup ?? undefined,
        coverImageUrl: trip.coverImageUrl ?? undefined,
        primaryHotel: trip.primaryHotel ?? undefined,
        primaryFlight: trip.primaryFlight ?? undefined,
        itineraryData: previousItinerary as any,
      });

      set({
        isLoading: false,
        previousItinerary: null, // Single-step undo consumed
        lastExplanation: 'Reverted to previous itinerary state.',
        lastChangesSummary: ['Previous modifications undone.'],
        lastModifiedDays: [],
        error: null,
      });

      return previousItinerary;
    } catch (err) {
      console.error('Failed to sync undone itinerary to backend:', err);
      // Still allow local rollback even if network save hiccuped
      set({
        isLoading: false,
        previousItinerary: null,
        lastExplanation: 'Reverted to previous itinerary state locally.',
        lastChangesSummary: ['Previous modifications undone.'],
      });
      return previousItinerary;
    }
  },
}));
