// src/stores/contextualAiStore.ts
// Phase 3: Contextual AI Editing Store for Individual Itinerary Activity Cards
import { create } from 'zustand';
import {
  askContextualActivityAi,
  replaceContextualActivity,
  undoContextualActivity,
  ContextualActivityAiRequest,
  ContextualAdjacentActivityDto,
  ContextualActivityReplaceRequest,
  ContextualActivityReplaceResponse,
  DiscoveredPlaceDto,
  ItineraryImpactDto,
  ActivityImpactDetailDto,
} from '@/services/tripApi';

export interface ContextualActivityContext {
  id: string;
  title: string;
  category?: string;
  destination?: string;
  dayNumber?: number;
  date?: string;
  time?: string;
  endTime?: string;
  durationMinutes?: number;
  location?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  imageUrl?: string;
  isFixed?: boolean;
  notes?: string;
  previousActivity?: ContextualAdjacentActivityDto;
  nextActivity?: ContextualAdjacentActivityDto;
  hotel?: string;
  tripPreferences?: string[];
  rawActivity?: any;
}

export interface SubmittedContextualAction {
  actionType: 'chip' | 'prompt';
  actionName: string;
  promptText: string;
  activity: ContextualActivityContext;
  timestamp: number;
}

export interface OpenContextualAiOptions {
  tripId?: string;
  dayActivities?: any[];
  onActivityReplaced?: (response: ContextualActivityReplaceResponse) => void;
  onDayRestored?: (restoredActivities: any[], dayNumber: number, targetDayActivities?: any[], targetDayNumber?: number) => void;
  initialActionType?: string;
  initialIntent?: string;
  initialUserPrompt?: string;
}

export interface ServerUndoEntry {
  tripId?: string;
  dayNumber: number;
  undoSnapshotId: string;
  replacedTitle: string;
  count: number;
  timestamp: number;
}

export interface ContextualUpdateNotice {
  visible: boolean;
  message: string;
  detail: string;
  dayNumber: number;
  undoSnapshotId?: string;
}

interface ContextualAiState {
  isOpen: boolean;
  activeContext: ContextualActivityContext | null;
  customPrompt: string;
  lastSubmittedAction: SubmittedContextualAction | null;
  lastSubmittedPrompt: string | null;
  statusMessage: string | null;

  // Phase 2 & 3 State
  isLoading: boolean;
  isReplacing: boolean;
  aiResponse: string | null;
  targetCategory: string | null;
  suggestions: DiscoveredPlaceDto[];
  selectedSuggestionId: string | null;
  errorMessage: string | null;
  tripId?: string;
  dayActivities?: any[];
  onActivityReplaced?: (response: ContextualActivityReplaceResponse) => void;
  onDayRestored?: (restoredActivities: any[], dayNumber: number, targetDayActivities?: any[], targetDayNumber?: number) => void;

  // Session-Scoped Seen Places (Phase 4+ Diversity)
  sessionShownPlaceIds: string[];
  lastRequestCategory: string | null;

  // Cascading Confirmation State (Phase 4+ Impact UX)
  isImpactConfirmationVisible: boolean;
  pendingImpact: ItineraryImpactDto | null;
  pendingReplacementResponse: ContextualActivityReplaceResponse | null;

  // Server-Authoritative Undo State (Phase 4+ Undo UX)
  serverUndoStack: ServerUndoEntry[];
  lastUpdateNotice: ContextualUpdateNotice | null;
  undoSuccessNotice: string | null;

  // Card Selection & Place Details (Phase 4)
  selectedCardId: string | null;
  setSelectedCardId: (id: string | number | null) => void;
  isPlaceDetailsOpen: boolean;
  selectedPlaceDetails: any | null;
  openPlaceDetails: (place: any) => void;
  closePlaceDetails: () => void;

  // Conversational Intent Actions
  proposedAction: string | null;
  primaryActionLabel: string | null;
  secondaryActionLabel: string | null;
  pendingActionType: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add' | null;

  // Actions
  openContextualAi: (activity: ContextualActivityContext, options?: OpenContextualAiOptions) => void;
  closeContextualAi: () => void;
  setCustomPrompt: (prompt: string) => void;
  selectSuggestion: (id: string) => void;
  sendRequest: (promptText?: string) => Promise<void>;
  replaceSelectedActivity: (confirmed?: boolean, actionType?: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add') => Promise<ContextualActivityReplaceResponse | null>;
  executeAction: (
    actionType: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add',
    confirmed?: boolean,
    extra?: {
      targetPosition?: number;
      targetDayNumber?: number;
      targetDayActivities?: any[];
      targetSwapActivityId?: string;
      freeTimeDurationMinutes?: number;
      replacementPlace?: DiscoveredPlaceDto;
    }
  ) => Promise<ContextualActivityReplaceResponse | null>;
  confirmPendingReplacement: () => Promise<ContextualActivityReplaceResponse | null>;
  cancelPendingReplacement: () => void;
  chooseAnotherPlace: () => void;
  undoLastChange: () => Promise<boolean>;
  dismissUpdateNotice: () => void;
  submitAction: (actionName: string, promptText?: string) => void;
  clearStatusMessage: () => void;
  reset: () => void;
}

export const useContextualAiStore = create<ContextualAiState>((set, get) => ({
  isOpen: false,
  activeContext: null,
  customPrompt: '',
  lastSubmittedAction: null,
  lastSubmittedPrompt: null,
  statusMessage: null,

  isLoading: false,
  isReplacing: false,
  aiResponse: null,
  targetCategory: null,
  suggestions: [],
  selectedSuggestionId: null,
  errorMessage: null,
  tripId: undefined,
  selectedCardId: null,
  setSelectedCardId: (id: string | number | null) => {
    const current = get().selectedCardId;
    const newId = id !== null && id !== undefined && String(id).trim() !== '' ? String(id).trim() : null;
    if (current === newId) return;

    // When card selection changes, clear any stale suggestions/pending actions from previously selected card
    set({
      selectedCardId: newId,
      ...(newId === null || (get().activeContext && String(get().activeContext?.id) !== newId)
        ? {
            suggestions: [],
            selectedSuggestionId: null,
            customPrompt: '',
            statusMessage: null,
            errorMessage: null,
            aiResponse: null,
            pendingImpact: null,
            pendingReplacementResponse: null,
            isImpactConfirmationVisible: false,
            proposedAction: null,
            primaryActionLabel: null,
            secondaryActionLabel: null,
            pendingActionType: null,
          }
        : {}),
    });
  },
  isPlaceDetailsOpen: false,
  selectedPlaceDetails: null,
  openPlaceDetails: (place: any) => {
    set({ isPlaceDetailsOpen: true, selectedPlaceDetails: place });
  },
  closePlaceDetails: () => {
    set({ isPlaceDetailsOpen: false, selectedPlaceDetails: null });
  },

  // Session & Diverse Alternatives
  sessionShownPlaceIds: [],
  lastRequestCategory: null,

  // Conversational Intent Actions
  proposedAction: null,
  primaryActionLabel: null,
  secondaryActionLabel: null,
  pendingActionType: null,

  // Confirmation state
  isImpactConfirmationVisible: false,
  pendingImpact: null,
  pendingReplacementResponse: null,

  // Undo state
  serverUndoStack: [],
  lastUpdateNotice: null,
  undoSuccessNotice: null,

  openContextualAi: (activity: ContextualActivityContext, options?: OpenContextualAiOptions) => {
    // Synchronize selectedCardId with the opened activity context
    set({
      isOpen: true,
      selectedCardId: activity.id ? String(activity.id).trim() : null,
      activeContext: activity,
      customPrompt: '',
      statusMessage: null,
      isLoading: false,
      isReplacing: false,
      aiResponse: null,
      targetCategory: null,
      suggestions: [],
      selectedSuggestionId: null,
      errorMessage: null,
      lastSubmittedAction: null,
      lastSubmittedPrompt: null,
      tripId: options?.tripId,
      dayActivities: options?.dayActivities,
      onActivityReplaced: options?.onActivityReplaced,
      onDayRestored: options?.onDayRestored,
      sessionShownPlaceIds: [],
      lastRequestCategory: null,
      isImpactConfirmationVisible: false,
      pendingImpact: null,
      pendingReplacementResponse: null,
      proposedAction: null,
      primaryActionLabel: null,
      secondaryActionLabel: null,
      pendingActionType: null,
    });
  },

  closeContextualAi: () => {
    set({
      isOpen: false,
      customPrompt: '',
      statusMessage: null,
      isLoading: false,
      isReplacing: false,
      errorMessage: null,
      tripId: undefined,
      dayActivities: undefined,
      onActivityReplaced: undefined,
      proposedAction: null,
      primaryActionLabel: null,
      secondaryActionLabel: null,
      pendingActionType: null,
    });
  },

  setCustomPrompt: (prompt: string) => {
    set({ customPrompt: prompt });
  },

  selectSuggestion: (id: string) => {
    const current = get().selectedSuggestionId;
    set({ selectedSuggestionId: current === id ? null : id });
  },

  sendRequest: async (promptText?: string) => {
    const { activeContext, customPrompt } = get();
    if (!activeContext) return;

    const query = (promptText || customPrompt).trim();
    if (!query) return;

    set({
      isLoading: true,
      errorMessage: null,
      customPrompt: '',
      lastSubmittedPrompt: query,
      statusMessage: null,
    });

    try {
      const destination = activeContext.destination || 'Destination';
      const req: ContextualActivityAiRequest = {
        selectedActivity: activeContext.title,
        category: activeContext.category,
        destination,
        dayNumber: activeContext.dayNumber,
        date: activeContext.date,
        startTime: activeContext.time,
        endTime: activeContext.endTime,
        durationMinutes: activeContext.durationMinutes,
        location: activeContext.location,
        latitude: activeContext.latitude,
        longitude: activeContext.longitude,
        previousActivity: activeContext.previousActivity,
        nextActivity: activeContext.nextActivity,
        hotel: activeContext.hotel,
        tripPreferences: activeContext.tripPreferences,
        userRequest: query,
        excludedPlaceIds: get().sessionShownPlaceIds,
        currentPlaceId: activeContext.id,
        dayActivities: get().dayActivities,
      };

      const res = await askContextualActivityAi(req);
      if (res && res.success) {
        const newIds = (res.suggestions || []).map((s) => s.id).filter(Boolean);
        const updatedShown = Array.from(new Set([...get().sessionShownPlaceIds, ...newIds]));
        set({
          isLoading: false,
          aiResponse: res.aiResponse,
          targetCategory: res.targetCategory || null,
          suggestions: res.suggestions || [],
          selectedSuggestionId: null,
          statusMessage: null,
          sessionShownPlaceIds: updatedShown,
          lastRequestCategory: res.targetCategory || activeContext.category || null,
          proposedAction: res.proposedAction || (res.suggestions && res.suggestions.length > 0 ? 'replace' : null),
          primaryActionLabel: res.primaryActionLabel || null,
          secondaryActionLabel: res.secondaryActionLabel || null,
        });
      } else {
        set({
          isLoading: false,
          errorMessage: res?.message || 'Could not retrieve AI suggestions.',
        });
      }
    } catch (err: any) {
      console.warn('[contextualAiStore] sendRequest error:', err);
      set({
        isLoading: false,
        errorMessage: err?.message || 'Failed to connect to contextual AI service.',
      });
    }
  },

  executeAction: async (
    actionType: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add',
    confirmed: boolean = false,
    extra: {
      targetPosition?: number;
      targetDayNumber?: number;
      targetDayActivities?: any[];
      targetSwapActivityId?: string;
      freeTimeDurationMinutes?: number;
      replacementPlace?: DiscoveredPlaceDto;
    } = {}
  ): Promise<ContextualActivityReplaceResponse | null> => {
    const { activeContext, selectedSuggestionId, suggestions, dayActivities, tripId, onActivityReplaced } = get();
    if (!activeContext) return null;

    let replacementPlace: DiscoveredPlaceDto | undefined = extra.replacementPlace;
    if (actionType === 'replace') {
      if (!replacementPlace) {
        if (!selectedSuggestionId) return null;
        replacementPlace = suggestions.find((s) => s.id === selectedSuggestionId);
        if (!replacementPlace) return null;
      }
    }

    set({ isReplacing: true, errorMessage: null, pendingActionType: actionType });

    try {
      const payload: ContextualActivityReplaceRequest = {
        destination: activeContext.destination || 'Destination',
        dayNumber: activeContext.dayNumber || 1,
        targetActivityId: activeContext.id,
        selectedPlaceId: selectedSuggestionId || undefined,
        replacementPlace,
        dayActivities: dayActivities || (activeContext.rawActivity ? [activeContext.rawActivity] : []),
        hotel: activeContext.hotel,
        tripPreferences: activeContext.tripPreferences,
        tripId,
        confirmed,
        actionType,
        targetPosition: extra.targetPosition,
        targetDayNumber: extra.targetDayNumber,
        targetDayActivities: extra.targetDayActivities,
        targetSwapActivityId: extra.targetSwapActivityId,
        freeTimeDurationMinutes: extra.freeTimeDurationMinutes,
      };

      const res = await replaceContextualActivity(payload);
      if (res && res.success) {
        // If confirmation is required and not yet confirmed, pop confirmation UI
        if (res.requiresConfirmation && !confirmed) {
          set({
            isReplacing: false,
            isImpactConfirmationVisible: true,
            pendingImpact: res.impact || null,
            pendingReplacementResponse: res,
            pendingActionType: actionType,
          });
          return res;
        }

        // Applied successfully
        set({
          isReplacing: false,
          isImpactConfirmationVisible: false,
          pendingImpact: null,
          pendingReplacementResponse: null,
          pendingActionType: null,
        });

        // Record undo snapshot if returned by server
        if (res.undoSnapshotId) {
          const count = res.changedActivityIds?.length || res.updatedDayActivities?.length || 1;
          const undoEntry: ServerUndoEntry = {
            tripId,
            dayNumber: activeContext.dayNumber || 1,
            undoSnapshotId: res.undoSnapshotId,
            replacedTitle: activeContext.title,
            count,
            timestamp: Date.now(),
          };
          const noticeMsg =
            actionType === 'remove' || actionType === 'delete_as_free_time'
              ? '✓ Converted to free time'
              : actionType === 'free_time'
              ? '✓ Set to free time'
              : actionType === 'move_same_day'
              ? '✓ Activity moved'
              : actionType === 'swap_another_day'
              ? '✓ Swapped to another day'
              : '✓ Itinerary updated';

          set((state) => ({
            serverUndoStack: [...state.serverUndoStack, undoEntry],
            lastUpdateNotice: {
              visible: true,
              message: noticeMsg,
              detail: `${count} ${count === 1 ? 'activity' : 'activities'} adjusted`,
              dayNumber: activeContext.dayNumber || 1,
              undoSnapshotId: res.undoSnapshotId,
            },
          }));
        }

        if (onActivityReplaced) {
          onActivityReplaced(res);
        }
        get().closeContextualAi();
        return res;
      } else {
        set({
          isReplacing: false,
          errorMessage: res?.errorMessage || 'Could not update itinerary.',
        });
        return res;
      }
    } catch (err: any) {
      console.warn('[contextualAiStore] executeAction error:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to update itinerary.';
      set({
        isReplacing: false,
        errorMessage: msg,
      });
      return null;
    }
  },

  replaceSelectedActivity: async (confirmed: boolean = false, actionType?: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add'): Promise<ContextualActivityReplaceResponse | null> => {
    return await get().executeAction(actionType || get().pendingActionType || 'replace', confirmed);
  },

  confirmPendingReplacement: async () => {
    return await get().executeAction(get().pendingActionType || 'replace', true);
  },

  cancelPendingReplacement: () => {
    set({
      isImpactConfirmationVisible: false,
      pendingImpact: null,
      pendingReplacementResponse: null,
    });
  },

  chooseAnotherPlace: () => {
    set({
      isImpactConfirmationVisible: false,
      pendingImpact: null,
      pendingReplacementResponse: null,
      selectedSuggestionId: null,
    });
  },

  undoLastChange: async (): Promise<boolean> => {
    const { serverUndoStack, tripId, onDayRestored } = get();
    if (serverUndoStack.length === 0) return false;

    const lastEntry = serverUndoStack[serverUndoStack.length - 1];
    try {
      const res = await undoContextualActivity({
        tripId: lastEntry.tripId || tripId,
        dayNumber: lastEntry.dayNumber,
        undoSnapshotId: lastEntry.undoSnapshotId,
      });

      if (res && res.success) {
        set((state) => ({
          serverUndoStack: state.serverUndoStack.slice(0, -1),
          lastUpdateNotice: null,
          undoSuccessNotice: 'Changes undone',
        }));

        if (onDayRestored && res.restoredDayActivities) {
          onDayRestored(res.restoredDayActivities, res.dayNumber, res.restoredTargetDayActivities, res.targetDayNumber);
        }

        setTimeout(() => {
          if (get().undoSuccessNotice === 'Changes undone') {
            set({ undoSuccessNotice: null });
          }
        }, 3500);

        return true;
      } else {
        set({ errorMessage: res?.message || 'Could not undo changes.' });
        return false;
      }
    } catch (err: any) {
      console.warn('[contextualAiStore] undoLastChange error:', err);
      return false;
    }
  },

  dismissUpdateNotice: () => {
    set({ lastUpdateNotice: null });
  },

  submitAction: (actionName: string, promptText?: string) => {
    const query = promptText || actionName;
    const { activeContext } = get();
    if (activeContext) {
      const submitted: SubmittedContextualAction = {
        actionType: promptText ? 'chip' : 'prompt',
        actionName,
        promptText: query,
        activity: activeContext,
        timestamp: Date.now(),
      };
      set({ lastSubmittedAction: submitted });
    }
    get().sendRequest(query);
  },

  clearStatusMessage: () => {
    set({ statusMessage: null, errorMessage: null });
  },

  reset: () => {
    set({
      isOpen: false,
      activeContext: null,
      customPrompt: '',
      lastSubmittedAction: null,
      lastSubmittedPrompt: null,
      statusMessage: null,
      isLoading: false,
      isReplacing: false,
      aiResponse: null,
      targetCategory: null,
      suggestions: [],
      selectedSuggestionId: null,
      errorMessage: null,
      tripId: undefined,
      dayActivities: undefined,
      onActivityReplaced: undefined,
      onDayRestored: undefined,
      selectedCardId: null,
      isPlaceDetailsOpen: false,
      selectedPlaceDetails: null,
      sessionShownPlaceIds: [],
      lastRequestCategory: null,
      isImpactConfirmationVisible: false,
      pendingImpact: null,
      pendingReplacementResponse: null,
      lastUpdateNotice: null,
      undoSuccessNotice: null,
      proposedAction: null,
      primaryActionLabel: null,
      secondaryActionLabel: null,
      pendingActionType: null,
    });
  },
}));


