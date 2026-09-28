// src/stores/aiModeStore.ts
// Dedicated Zustand Store for Conversational AI Mode Travel Planner
import { create } from 'zustand';
import {
  sendAiModeChatMessage,
  AiChatSuggestionDto,
  AiChatMessageDto,
  AiChatTripProfilePatchDto,
  AiModeTripProfileDto,
  AiPlannerCurrentQuestionDto,
  AiPlannerQuestionOptionDto,
} from '@/services/tripApi';

export type AiModeMessageRole = 'ai' | 'user';

export interface AiModeMessage {
  id: string;
  role: AiModeMessageRole;
  text: string;
  timestamp: string;
  suggestions?: AiChatSuggestionDto[];
  extractedPatch?: AiChatTripProfilePatchDto;
  isReadyToBuild?: boolean;
  readinessScore?: number;
  blueprintSummary?: string;
  currentQuestion?: AiPlannerCurrentQuestionDto | null;
  planningStage?: 'DESTINATION' | 'ESSENTIALS' | 'READY' | 'PERSONALIZING';
  remainingOptionalTopics?: string[];
}

export type ConversationState = 'intro' | 'chatting' | 'ready' | 'summary' | 'asking';

export type AiQuestionKey =
  | 'destination'
  | 'dates'
  | 'travellers'
  | 'tripVibe'
  | 'interests'
  | 'foodPreferences'
  | 'mustVisit'
  | 'thingsToAvoid'
  | 'pace'
  | 'budget'
  | 'complete'
  | 'vibeAndInterests'
  | 'placesAndExclusions'
  | 'travellerType'
  | 'travelStyle';

export interface AiTripContext {
  destination?: string;
  startDate?: string;
  endDate?: string;
  numberOfDays?: number;
  rawDateText?: string;
  travellerCount?: number;
  travellerType?: string;
  adultsCount?: number;
  childrenCount?: number;
  travelStyle?: string[];
  interests?: string[];
  preferences?: string[];
  mustVisitPlaces?: string[];
  thingsToAvoid?: string[];
  dietaryPreferences?: string[];
  diningStyles?: string[];
  pace?: string;
  budget?: string;
  preferredStartTime?: string;
  preferredEndTime?: string;
  freeTimePreference?: string;
  flightDetails?: any;
  hotelDetails?: any;
  otherBookings?: any[];
  specialRequirements?: string;
  targetPlacesPerDay?: number;
  backendTripId?: string;
}

export function isTripReadyForGeneration(ctx: AiTripContext): boolean {
  const hasDestination = !!ctx.destination && ctx.destination.trim().length > 0;
  const hasDays =
    (!!ctx.numberOfDays && ctx.numberOfDays > 0) ||
    (!!ctx.startDate && !!ctx.endDate) ||
    (!!ctx.rawDateText && ctx.rawDateText.trim().length > 0);
  const hasTravellerType = !!ctx.travellerType && ctx.travellerType.trim().length > 0;
  const hasTravellers = (!!ctx.travellerCount && ctx.travellerCount > 0) || hasTravellerType;
  return hasDestination && hasDays && hasTravellers;
}

export function validateTripContext(ctx: AiTripContext): { isValid: boolean; missingFields: string[] } {
  const missing: string[] = [];
  if (!ctx.destination || !ctx.destination.trim()) missing.push('Destination');
  const hasDays =
    (!!ctx.numberOfDays && ctx.numberOfDays > 0) ||
    (!!ctx.startDate && !!ctx.endDate) ||
    (!!ctx.rawDateText && ctx.rawDateText.trim().length > 0);
  if (!hasDays) missing.push('Dates or Duration');
  const hasTravellerType = !!ctx.travellerType && ctx.travellerType.trim().length > 0;
  const hasTravellers = (!!ctx.travellerCount && ctx.travellerCount > 0) || hasTravellerType;
  if (!hasTravellers) missing.push('Traveller Type');

  return {
    isValid: missing.length === 0,
    missingFields: missing,
  };
}

interface AiModeState {
  // Conversation & Intelligence State
  messages: AiModeMessage[];
  tripContext: AiTripContext;
  suggestions: AiChatSuggestionDto[];
  isReadyToBuild: boolean;
  readinessScore: number;
  missingFields: string[];
  blueprintSummary: string;
  isAiThinking: boolean;
  error: string | null;
  previouslySuggestedDestinations: string[];

  // Interactive Question Contract State
  activeQuestion: AiPlannerCurrentQuestionDto | null;
  planningStage: 'DESTINATION' | 'ESSENTIALS' | 'READY' | 'PERSONALIZING';
  remainingOptionalTopics: string[];

  // Compatibility fields
  conversationState: ConversationState;
  currentQuestion: AiQuestionKey;
  editingField: AiQuestionKey | null;

  // Actions
  sendMessage: (userText: string) => Promise<void>;
  selectOptionalTopic: (topicKey: string, label: string) => Promise<void>;
  setActiveQuestion: (q: AiPlannerCurrentQuestionDto | null) => void;
  addMessage: (message: Omit<AiModeMessage, 'id' | 'timestamp'> & { id?: string; timestamp?: string }) => void;
  setContext: (context: AiTripContext) => void;
  updateContext: (patch: Partial<AiTripContext>) => void;
  setSuggestions: (suggestions: AiChatSuggestionDto[]) => void;
  setReadiness: (ready: boolean, score: number, missing: string[], summary: string) => void;
  setIsAiThinking: (thinking: boolean) => void;
  setBackendTripId: (id: string) => void;
  initialize: () => void;
  reset: () => void;

  // Backward-compat helpers
  setCurrentQuestion: (question: AiQuestionKey) => void;
  setConversationState: (state: ConversationState) => void;
  startEditing: (field: AiQuestionKey) => void;
  cancelEditing: () => void;
  setSummaryState: () => void;
  confirmTrip: () => void;
}

const getInitialSuggestions = (): AiChatSuggestionDto[] => [
  {
    id: 'sug-beach',
    label: '🏖️ Beach vacation',
    value: 'Plan a relaxing beach vacation',
    type: 'chip',
    category: 'destination',
  },
  {
    id: 'sug-mountain',
    label: '🏔️ Mountain getaway',
    value: 'Plan a scenic mountain escape',
    type: 'chip',
    category: 'destination',
  },
  {
    id: 'sug-culture',
    label: '🏛️ Cultural tour',
    value: 'Plan a cultural and heritage trip',
    type: 'chip',
    category: 'destination',
  },
  {
    id: 'sug-recommend',
    label: '✨ Suggest top destinations',
    value: 'Can you recommend some top travel destinations?',
    type: 'chip',
    category: 'destination',
  },
];

const getInitialMessages = (): AiModeMessage[] => [
  {
    id: 'msg-welcome',
    role: 'ai',
    text: "Hi! 👋 I'm your AI travel planner. Tell me where you'd like to go or what kind of trip you envision, and I'll craft the perfect journey for you.",
    timestamp: new Date().toISOString(),
    suggestions: getInitialSuggestions(),
  },
];

export const useAiModeStore = create<AiModeState>((set, get) => ({
  messages: getInitialMessages(),
  tripContext: {},
  suggestions: getInitialSuggestions(),
  isReadyToBuild: false,
  readinessScore: 0,
  missingFields: ['Destination', 'Dates or Duration', 'Traveller Type'],
  blueprintSummary: '',
  isAiThinking: false,
  error: null,
  previouslySuggestedDestinations: [],

  // Interactive Question Contract State
  activeQuestion: null,
  planningStage: 'DESTINATION',
  remainingOptionalTopics: [],

  // Legacy compat
  conversationState: 'chatting',
  currentQuestion: 'destination',
  editingField: null,

  sendMessage: async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || get().isAiThinking) return;

    const userMessage: AiModeMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    // Optimistically update conversation and start thinking indicator
    const currentMessages = get().messages;
    set({
      messages: [...currentMessages, userMessage],
      isAiThinking: true,
      error: null,
      previouslySuggestedDestinations: [],
    });

    try {
      // Build conversation history for multi-turn Gemini reasoning
      const conversationHistory: AiChatMessageDto[] = [...currentMessages, userMessage].map((m) => ({
        role: m.role === 'ai' ? 'assistant' : 'user',
        text: m.text,
      }));

      // Map local tripContext to AiModeTripProfileDto
      const ctx = get().tripContext;
      const currentProfile: AiModeTripProfileDto = {
        destination: ctx.destination || '',
        startDate: ctx.startDate,
        endDate: ctx.endDate,
        numberOfDays: ctx.numberOfDays || 0,
        travellerCount: ctx.travellerCount || 0,
        travellerType: ctx.travellerType,
        adultsCount: ctx.adultsCount,
        childrenCount: ctx.childrenCount,
        travelStyle: ctx.travelStyle || [],
        interests: ctx.interests || [],
        pace: ctx.pace,
        budget: ctx.budget,
        thingsToAvoid: ctx.thingsToAvoid || [],
        mustVisitPlaces: ctx.mustVisitPlaces || [],
        dietaryPreferences: ctx.dietaryPreferences || [],
        diningStyles: ctx.diningStyles || [],
        specialRequirements: ctx.specialRequirements,
        preferredStartTime: ctx.preferredStartTime,
        preferredEndTime: ctx.preferredEndTime,
        freeTimePreference: ctx.freeTimePreference,
        targetPlacesPerDay: ctx.targetPlacesPerDay,
      };

      const response = await sendAiModeChatMessage({
        message: trimmed,
        conversationHistory,
        currentProfile,
        tripId: ctx.backendTripId,
        suggestedDestinations: get().previouslySuggestedDestinations,
      });

      // Synchronize updated profile back to local tripContext
      const updatedProfile = response.updatedProfile;
      const isDestChangedOrCleared =
        updatedProfile.destination !== undefined && updatedProfile.destination !== ctx.destination;
      const mergedContext: AiTripContext = {
        ...ctx,
        destination:
          updatedProfile.destination !== undefined
            ? updatedProfile.destination || undefined
            : ctx.destination,
        startDate:
          updatedProfile.startDate !== undefined
            ? updatedProfile.startDate || undefined
            : ctx.startDate,
        endDate:
          updatedProfile.endDate !== undefined
            ? updatedProfile.endDate || undefined
            : ctx.endDate,
        numberOfDays: updatedProfile.numberOfDays || ctx.numberOfDays,
        travellerCount: updatedProfile.travellerCount || ctx.travellerCount,
        travellerType: updatedProfile.travellerType || ctx.travellerType,
        adultsCount: updatedProfile.adultsCount ?? ctx.adultsCount,
        childrenCount: updatedProfile.childrenCount ?? ctx.childrenCount,
        travelStyle: updatedProfile.travelStyle || ctx.travelStyle,
        interests: updatedProfile.interests || ctx.interests,
        pace: updatedProfile.pace || ctx.pace,
        budget: updatedProfile.budget || ctx.budget,
        thingsToAvoid: updatedProfile.thingsToAvoid || ctx.thingsToAvoid,
        mustVisitPlaces:
          updatedProfile.mustVisitPlaces !== undefined
            ? updatedProfile.mustVisitPlaces
            : isDestChangedOrCleared
            ? []
            : ctx.mustVisitPlaces,
        dietaryPreferences: updatedProfile.dietaryPreferences || ctx.dietaryPreferences,
        diningStyles: updatedProfile.diningStyles || ctx.diningStyles,
        specialRequirements: updatedProfile.specialRequirements || ctx.specialRequirements,
      };

      const planningStage = (
        response.planningStage === 'ESSENTIAL'
          ? 'ESSENTIALS'
          : response.planningStage === 'PERSONALIZATION'
          ? 'PERSONALIZING'
          : response.planningStage
      ) as 'DESTINATION' | 'ESSENTIALS' | 'READY' | 'PERSONALIZING';
      const currentQ = response.currentQuestion ?? null;
      const remainingTopics = response.remainingOptionalTopics || [];

      const aiReplyMessage: AiModeMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        role: 'ai',
        text: response.reply,
        timestamp: new Date().toISOString(),
        suggestions: response.suggestions,
        extractedPatch: response.extractedPatch,
        isReadyToBuild: response.isReadyToBuild,
        readinessScore: response.readinessScore,
        blueprintSummary: response.blueprintSummary,
        currentQuestion: currentQ,
        planningStage,
        remainingOptionalTopics: remainingTopics,
      };

      set((state) => ({
        messages: [...state.messages, aiReplyMessage],
        tripContext: mergedContext,
        suggestions: response.suggestions || [],
        isReadyToBuild: response.isReadyToBuild,
        readinessScore: response.readinessScore,
        missingFields: response.missingFields || [],
        blueprintSummary: response.blueprintSummary || '',
        conversationState: response.isReadyToBuild ? 'ready' : 'chatting',
        activeQuestion: currentQ,
        planningStage,
        remainingOptionalTopics: remainingTopics,
        isAiThinking: false,
      }));
    } catch (err: any) {
      console.error('[aiModeStore] Failed to send chat message:', err);
      const fallbackErrorMsg: AiModeMessage = {
        id: `msg-${Date.now()}-err`,
        role: 'ai',
        text: 'Sorry, I ran into an issue connecting to the planning service. Please try again or rephrase your request.',
        timestamp: new Date().toISOString(),
      };
      set((state) => ({
        messages: [...state.messages, fallbackErrorMsg],
        isAiThinking: false,
        error: err?.message || 'Chat service error',
      }));
    }
  },

  selectOptionalTopic: async (topicKey: string, label: string) => {
    await get().sendMessage(`I'd like to set my ${label.toLowerCase()} preferences`);
  },

  setActiveQuestion: (q: AiPlannerCurrentQuestionDto | null) => {
    set({ activeQuestion: q });
  },

  addMessage: (msg) => {
    const newMessage: AiModeMessage = {
      id: msg.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      role: msg.role,
      text: msg.text,
      timestamp: msg.timestamp || new Date().toISOString(),
      suggestions: msg.suggestions,
      extractedPatch: msg.extractedPatch,
      isReadyToBuild: msg.isReadyToBuild,
      readinessScore: msg.readinessScore,
      blueprintSummary: msg.blueprintSummary,
    };
    set((state) => ({
      messages: [...state.messages, newMessage],
    }));
  },

  setContext: (context) => {
    set({ tripContext: context });
  },

  updateContext: (patch) => {
    set((state) => ({
      tripContext: { ...state.tripContext, ...patch },
    }));
  },

  setSuggestions: (suggestions) => {
    set({ suggestions });
  },

  setReadiness: (ready, score, missing, summary) => {
    set({
      isReadyToBuild: ready,
      readinessScore: score,
      missingFields: missing,
      blueprintSummary: summary,
      conversationState: ready ? 'ready' : 'chatting',
    });
  },

  setIsAiThinking: (thinking) => {
    set({ isAiThinking: thinking });
  },

  setBackendTripId: (id: string) => {
    set((state) => ({
      tripContext: { ...state.tripContext, backendTripId: id },
    }));
  },

  initialize: () => {
    if (get().messages.length === 0) {
      set({
        messages: getInitialMessages(),
        tripContext: {},
        suggestions: getInitialSuggestions(),
        isReadyToBuild: false,
        readinessScore: 0,
        missingFields: ['Destination', 'Dates or Duration', 'Traveller Type'],
        blueprintSummary: '',
        conversationState: 'chatting',
        currentQuestion: 'destination',
        editingField: null,
        activeQuestion: null,
        planningStage: 'DESTINATION',
        remainingOptionalTopics: [],
        isAiThinking: false,
        error: null,
      });
    }
  },

  reset: () => {
    set({
      messages: getInitialMessages(),
      tripContext: {},
      suggestions: getInitialSuggestions(),
      isReadyToBuild: false,
      readinessScore: 0,
      missingFields: ['Destination', 'Dates or Duration', 'Traveller Type'],
      blueprintSummary: '',
      conversationState: 'chatting',
      currentQuestion: 'destination',
      editingField: null,
      activeQuestion: null,
      planningStage: 'DESTINATION',
      remainingOptionalTopics: [],
      isAiThinking: false,
      error: null,
    });
  },

  // Backward compatibility methods
  setCurrentQuestion: (question) => set({ currentQuestion: question }),
  setConversationState: (convState) => set({ conversationState: convState }),
  startEditing: (field) => set({ editingField: field, currentQuestion: field }),
  cancelEditing: () => set({ editingField: null, currentQuestion: 'complete' }),
  setSummaryState: () => set({ conversationState: 'summary' }),
  confirmTrip: () => set({ conversationState: 'ready' }),
}));
