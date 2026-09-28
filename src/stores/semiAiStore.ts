// src/stores/semiAiStore.ts
// Dedicated Zustand Store for Semi-AI Mode Place Selection & Trip Context
import { create } from 'zustand';
import type { NormalizedPlace } from '@/services/placesService';
import type { SemiAiGenerationResponse } from '@/services/tripApi';

export interface SemiAiTripContext {
  tripName: string;
  destination: string;
  startDate: string;
  endDate: string;
  numberOfDays: number;
  budget: string;
  bookingDetails?: any;
  backendTripId?: string;
}

interface SemiAiState {
  // Selected places for AI itinerary scheduling
  selectedPlaces: NormalizedPlace[];
  tripContext: SemiAiTripContext | null;
  generatedItinerary: SemiAiGenerationResponse | null;

  // Actions
  togglePlaceSelection: (place: NormalizedPlace) => void;
  removeSelectedPlace: (placeId: string) => void;
  clearSelectedPlaces: () => void;
  setTripContext: (context: SemiAiTripContext) => void;
  setBackendTripId: (tripId: string) => void;
  setGeneratedItinerary: (itinerary: SemiAiGenerationResponse | null) => void;
  isPlaceSelected: (placeId: string) => boolean;
}

export const useSemiAiStore = create<SemiAiState>((set, get) => ({
  selectedPlaces: [],
  tripContext: null,
  generatedItinerary: null,

  togglePlaceSelection: (place: NormalizedPlace) => {
    const current = get().selectedPlaces;
    const exists = current.some((p) => p.id === place.id);

    if (exists) {
      set({ selectedPlaces: current.filter((p) => p.id !== place.id) });
    } else {
      set({ selectedPlaces: [...current, place] });
    }
  },

  removeSelectedPlace: (placeId: string) => {
    set({
      selectedPlaces: get().selectedPlaces.filter((p) => p.id !== placeId),
    });
  },

  clearSelectedPlaces: () => {
    set({ selectedPlaces: [] });
  },

  setTripContext: (context: SemiAiTripContext) => {
    set({ tripContext: context });
  },

  setBackendTripId: (tripId: string) => {
    const current = get().tripContext;
    if (current) {
      set({ tripContext: { ...current, backendTripId: tripId } });
    }
  },

  setGeneratedItinerary: (itinerary: SemiAiGenerationResponse | null) => {
    set({ generatedItinerary: itinerary });
  },

  isPlaceSelected: (placeId: string) => {
    return get().selectedPlaces.some((p) => p.id === placeId);
  },
}));

