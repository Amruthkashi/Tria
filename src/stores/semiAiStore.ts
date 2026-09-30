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
  selectedPlacesDestination: string | null;
  tripContext: SemiAiTripContext | null;
  generatedItinerary: SemiAiGenerationResponse | null;

  // Actions
  togglePlaceSelection: (place: NormalizedPlace, dest?: string) => void;
  removeSelectedPlace: (placeId: string) => void;
  clearSelectedPlaces: () => void;
  setSelectedPlacesDestination: (dest: string | null) => void;
  setTripContext: (context: SemiAiTripContext) => void;
  setBackendTripId: (tripId: string) => void;
  setGeneratedItinerary: (itinerary: SemiAiGenerationResponse | null) => void;
  isPlaceSelected: (placeId: string) => boolean;
}

export const useSemiAiStore = create<SemiAiState>((set, get) => ({
  selectedPlaces: [],
  selectedPlacesDestination: null,
  tripContext: null,
  generatedItinerary: null,

  togglePlaceSelection: (place: NormalizedPlace, dest?: string) => {
    const current = get().selectedPlaces;
    const exists = current.some((p) => p.id === place.id);
    const activeDest = dest || get().tripContext?.destination || get().selectedPlacesDestination || null;

    if (exists) {
      const remaining = current.filter((p) => p.id !== place.id);
      set({
        selectedPlaces: remaining,
        selectedPlacesDestination: remaining.length === 0 ? null : get().selectedPlacesDestination,
      });
    } else {
      set({
        selectedPlaces: [...current, place],
        selectedPlacesDestination: activeDest,
      });
    }
  },

  removeSelectedPlace: (placeId: string) => {
    const remaining = get().selectedPlaces.filter((p) => p.id !== placeId);
    set({
      selectedPlaces: remaining,
      selectedPlacesDestination: remaining.length === 0 ? null : get().selectedPlacesDestination,
    });
  },

  clearSelectedPlaces: () => {
    set({ selectedPlaces: [], selectedPlacesDestination: null });
  },

  setSelectedPlacesDestination: (dest: string | null) => {
    set({ selectedPlacesDestination: dest });
  },

  setTripContext: (context: SemiAiTripContext) => {
    const currentDest = get().selectedPlacesDestination;
    set({
      tripContext: context,
      selectedPlacesDestination: currentDest || (get().selectedPlaces.length > 0 ? context.destination : null),
    });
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

