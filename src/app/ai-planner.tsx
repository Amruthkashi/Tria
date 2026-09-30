// src/app/ai-planner.tsx
// Conversational AI Travel Planner for Tria
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ScrollView,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import { useThemeStore } from '@/stores/themeStore';
import { getThemeColors, Colors, Gradients } from '@/constants/theme';
import { useSemiAiStore } from '@/stores/semiAiStore';
import { ensureUniqueActivityIds } from './semi-ai-itinerary';
import {
  createTrip,
  updateTrip,
  getTrip,
  generateAiModeItinerary,
  mapTripResponseToSavedTrip,
  AiModeGenerationRequest,
  AiChatSuggestionDto,
} from '@/services/tripApi';
import { useTripStore } from '@/stores/tripStore';
import {
  getDestinationCoverImage,
  getGenreFallbackImage,
  DEFAULT_TRAVEL_COVER_IMAGE,
} from '@/services/presetPlaces';
import { CalendarPickerModal } from '@/components/ui/CalendarPickerModal';
import { parseLocalDate, toLocalDateString } from '@/services/dateUtils';
import { API_BASE_URL } from '@/lib/api';

import {
  useAiModeStore,
  AiModeMessage,
  AiTripContext,
  isTripReadyForGeneration,
  validateTripContext,
} from '@/stores/aiModeStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Format dates / duration helper for UI display.
 */

// ── Clean Human-Friendly Title Helper ────────────────────────────────────────
const cleanCardTitle = (label?: string | null, value?: string | null): string => {
  const text = (label || value || '').trim();
  return text.replace(/^[📍🗺️🏛️✨🏝️🏖️]\s*/u, '').trim() || text || 'Explore';
};

// ── Destination & Place Image Fallback Components ───────────────────────────
const DestinationCardImage = React.memo(function DestinationCardImage({
  uri,
  destinationName,
}: {
  uri?: string | null;
  destinationName?: string | null;
}) {
  const [hasError, setHasError] = useState(false);
  const safeName = cleanCardTitle(destinationName);
  const fallbackUri = getDestinationCoverImage(safeName);
  const validRemoteUri =
    !hasError && uri && typeof uri === 'string' && uri.trim().startsWith('http')
      ? uri.trim()
      : null;
  const resolvedUri = validRemoteUri || fallbackUri || DEFAULT_TRAVEL_COVER_IMAGE;

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={styles.suggestionCardImage}
      resizeMode="cover"
      onError={() => {
        if (!hasError) setHasError(true);
      }}
    />
  );
});

const PlaceCardImage = React.memo(function PlaceCardImage({
  uri,
  placeName,
  category,
  destinationName,
}: {
  uri?: string | null;
  placeName?: string | null;
  category?: string | null;
  destinationName?: string | null;
}) {
  const [hasError, setHasError] = useState(false);
  const cleanPlace = cleanCardTitle(placeName);
  const fallbackUri =
    getGenreFallbackImage(category || 'Attractions') ||
    getDestinationCoverImage(destinationName || cleanPlace) ||
    DEFAULT_TRAVEL_COVER_IMAGE;

  const validRemoteUri =
    !hasError && uri && typeof uri === 'string' && uri.trim().startsWith('http')
      ? uri.trim()
      : null;
  const resolvedUri = validRemoteUri || fallbackUri || DEFAULT_TRAVEL_COVER_IMAGE;

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={styles.suggestionCardImage}
      resizeMode="cover"
      onError={() => {
        if (!hasError) setHasError(true);
      }}
    />
  );
});

const SuggestionCardImage = React.memo(function SuggestionCardImage({
  item,
}: {
  item: AiChatSuggestionDto;
}) {
  const [hasError, setHasError] = useState(false);
  const isDest = item.category === 'destination';
  const cleanName = cleanCardTitle(item.value, item.label);
  const fallbackUri = isDest
    ? getDestinationCoverImage(cleanName)
    : getGenreFallbackImage(item.badge || item.category || 'Attractions');

  let rawUri = !hasError && item.imageUrl && typeof item.imageUrl === 'string' ? item.imageUrl.trim() : null;
  if (rawUri && rawUri.startsWith('/')) {
    rawUri = `${API_BASE_URL}${rawUri}`;
  }
  const validRemoteUri = rawUri && (rawUri.startsWith('http://') || rawUri.startsWith('https://')) ? rawUri : null;

  const resolvedUri = validRemoteUri || fallbackUri || DEFAULT_TRAVEL_COVER_IMAGE;

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={styles.suggestionCardImage}
      resizeMode="cover"
      onError={() => {
        if (!hasError) setHasError(true);
      }}
    />
  );
});

// ── Clean Human-Friendly Option Icon and Label Helpers ─────────────────────
const TRAVELLER_EMOJIS: Record<string, string> = {
  solo: '🧍',
  couple: '❤️',
  family: '👨‍👩‍👧‍👦',
  friends: '🧑‍🤝‍🧑',
  other: '✨',
};

const DURATION_EMOJIS: Record<string, string> = {
  'select dates': '📅',
  '3 days': '🗓️',
  '5 days': '🗓️',
  '7 days': '🗓️',
  '10 days': '🗓️',
};

function renderOptionIcon(opt: { label: string; value?: string; category?: string; icon?: string }, isDark: boolean) {
  const val = (opt.value || '').toLowerCase();
  const lab = (opt.label || '').toLowerCase();

  // 1. Check traveller emojis
  if (opt.category === 'traveller_type' || TRAVELLER_EMOJIS[val] || TRAVELLER_EMOJIS[lab]) {
    const emoji = TRAVELLER_EMOJIS[val] || TRAVELLER_EMOJIS[lab];
    if (emoji) {
      return <Text style={styles.optionEmoji}>{emoji} </Text>;
    }
  }

  // 2. Check duration / date emojis
  if (opt.category === 'dates' || opt.category === 'duration' || DURATION_EMOJIS[val] || DURATION_EMOJIS[lab]) {
    if (val.includes('calendar') || lab.includes('select dates') || lab.includes('pick dates')) {
      return <Text style={styles.optionEmoji}>📅 </Text>;
    }
    const emoji = DURATION_EMOJIS[val] || DURATION_EMOJIS[lab] || '🗓️';
    return <Text style={styles.optionEmoji}>{emoji} </Text>;
  }

  // 3. If explicit emoji is in opt.icon
  if (opt.icon && /\p{Extended_Pictographic}/u.test(opt.icon)) {
    return <Text style={styles.optionEmoji}>{opt.icon} </Text>;
  }

  // 4. Map known icon names to Ionicons (do NOT render internal icon name as raw text)
  const iconMap: Record<string, keyof typeof Ionicons.glyphMap> = {
    'user': 'person-outline',
    'person': 'person-outline',
    'person-outline': 'person-outline',
    'heart': 'heart-outline',
    'heart-outline': 'heart-outline',
    'home': 'home-outline',
    'home-outline': 'home-outline',
    'users': 'people-outline',
    'people': 'people-outline',
    'people-outline': 'people-outline',
    'user-plus': 'sparkles-outline',
    'sparkles': 'sparkles-outline',
    'sparkles-outline': 'sparkles-outline',
    'calendar': 'calendar-outline',
    'calendar-outline': 'calendar-outline',
    'time': 'time-outline',
    'time-outline': 'time-outline',
    'map-pin': 'location-outline',
    'location': 'location-outline',
  };

  const iconName = opt.icon ? iconMap[opt.icon.toLowerCase()] : null;
  if (iconName) {
    return (
      <Ionicons
        name={iconName}
        size={14}
        color={isDark ? '#60A5FA' : Colors.blue}
        style={{ marginRight: 5 }}
      />
    );
  }

  return null;
}

function cleanOptionLabel(label: string): string {
  if (!label) return '';
  // Strip leading internal icon keywords like "user ", "heart ", "home ", "users ", "user-plus "
  return label
    .replace(/^(user-plus|users|user|heart|home|calendar|time)\s+/i, '')
    .trim();
}

export function formatTripDates(ctx: AiTripContext): string {
  if (ctx.startDate && ctx.endDate) {
    try {
      const s = new Date(ctx.startDate);
      const e = new Date(ctx.endDate);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
        const sStr = s.toLocaleDateString('en-US', options);
        const eStr = e.toLocaleDateString('en-US', { ...options, year: 'numeric' });
        const days = ctx.numberOfDays ? ` (${ctx.numberOfDays} Days)` : '';
        return `${sStr} – ${eStr}${days}`;
      }
    } catch {
      // Fallback
    }
    return `${ctx.startDate} – ${ctx.endDate}`;
  }

  if (ctx.numberOfDays) {
    return `${ctx.numberOfDays} Days (Flexible Dates)`;
  }

  if (ctx.rawDateText) {
    return `${ctx.rawDateText} (Flexible Dates)`;
  }

  return 'Flexible duration';
}

const OPTIONAL_TOPIC_CONFIG: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  food: { label: 'Food & Dining', icon: 'restaurant-outline' },
  vibe: { label: 'Travel Vibe', icon: 'color-wand-outline' },
  pace: { label: 'Trip Pace', icon: 'speedometer-outline' },
  budget: { label: 'Budget', icon: 'wallet-outline' },
  must_visit: { label: 'Must-Visit Places', icon: 'location-outline' },
  avoid: { label: 'Things to Avoid', icon: 'ban-outline' },
  traveller_count: { label: 'Exact Group Size', icon: 'people-outline' },
};

export default function AiPlannerScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = getThemeColors(isDark);
  const insets = useSafeAreaInsets();

  // Zustand Conversational State
  const messages = useAiModeStore((s) => s.messages);
  const tripContext = useAiModeStore((s) => s.tripContext);
  const suggestions = useAiModeStore((s) => s.suggestions);
  const isReadyToBuild = useAiModeStore((s) => s.isReadyToBuild);
  const readinessScore = useAiModeStore((s) => s.readinessScore);
  const missingFields = useAiModeStore((s) => s.missingFields);
  const blueprintSummary = useAiModeStore((s) => s.blueprintSummary);
  const isAiThinking = useAiModeStore((s) => s.isAiThinking);
  const activeQuestion = useAiModeStore((s) => s.activeQuestion);
  const planningStage = useAiModeStore((s) => s.planningStage);
  const remainingOptionalTopics = useAiModeStore((s) => s.remainingOptionalTopics);
  const selectOptionalTopic = useAiModeStore((s) => s.selectOptionalTopic);
  const sendMessage = useAiModeStore((s) => s.sendMessage);
  const resetChat = useAiModeStore((s) => s.reset);
  const initializeChat = useAiModeStore((s) => s.initialize);
  const setBackendTripId = useAiModeStore((s) => s.setBackendTripId);
  const confirmTrip = useAiModeStore((s) => s.confirmTrip);
  const addMessage = useAiModeStore((s) => s.addMessage);
  const updateTripContext = useAiModeStore((s) => s.updateContext);

  // Local component state
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingStep, setGeneratingStep] = useState('');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [selectedMultiOptions, setSelectedMultiOptions] = useState<string[]>([]);

  // Reset multi selections whenever active question changes
  useEffect(() => {
    setSelectedMultiOptions([]);
  }, [activeQuestion?.key]);

  const handleToggleMultiOption = useCallback((value: string) => {
    setSelectedMultiOptions((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  }, []);

  const handleMultiSelectDone = useCallback(async () => {
    if (selectedMultiOptions.length === 0 || isAiThinking) return;
    const text = selectedMultiOptions.join(', ');
    setSelectedMultiOptions([]);
    await sendMessage(text);
  }, [selectedMultiOptions, isAiThinking, sendMessage]);

  const flatListRef = useRef<FlatList>(null);

  // Initialize chat if empty
  useEffect(() => {
    initializeChat();
  }, [initializeChat]);

  // Scroll to bottom when messages or thinking state changes
  useEffect(() => {
    const timer = setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [messages, isAiThinking]);

  // Handle free-text submission
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || isAiThinking) return;

    // If user says "build it", "build plan", etc. and 3 required fields exist, generate immediately
    const isBuildCommand =
      /^(build\s*(it|my\s*plan|plan|itinerary)?|create\s*(it|my\s*plan|plan|itinerary)?|generate\s*(it|my\s*plan|plan|itinerary)?|let'?s\s*build(\s*it)?)$/i.test(
        text
      );
    if (isBuildCommand && (isReadyToBuild || isTripReadyForGeneration(tripContext))) {
      setInputText('');
      handleGenerateItinerary();
      return;
    }

    setInputText('');
    await sendMessage(text);
  }, [inputText, isAiThinking, isReadyToBuild, tripContext, sendMessage]);

  // Handle tapping a suggestion card or chip
  const handleSuggestionPress = useCallback(
    async (suggestion: AiChatSuggestionDto) => {
      if (isAiThinking) return;

      const valueToSend = suggestion.value || suggestion.label;
      if (suggestion.type === 'action' && suggestion.value === 'action:build_itinerary') {
        handleGenerateItinerary();
        return;
      }

      if (
        suggestion.value === 'action:open_calendar' ||
        suggestion.value === 'action:calendar' ||
        suggestion.label?.toLowerCase().includes('select dates')
      ) {
        setDatePickerVisible(true);
        return;
      }

      await sendMessage(valueToSend);
    },
    [isAiThinking, sendMessage]
  );

  // Restart conversation confirmation
  const handleReset = useCallback(() => {
    Alert.alert(
      'Restart AI Planner?',
      'This will clear your conversation and start over with a fresh session.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restart',
          style: 'destructive',
          onPress: () => {
            resetChat();
          },
        },
      ]
    );
  }, [resetChat]);

  /**
   * Preserved full verified itinerary generation pipeline.
   * Kept available for Phase 2 integration as instructed.
   */
  const handleGenerateItinerary = async () => {
    const validation = validateTripContext(tripContext);
    if (!validation.isValid) {
      const missingList = validation.missingFields.join(', ');
      addMessage({
        role: 'ai',
        text: `Before we build your itinerary, I need a few more details: ${missingList}. Please tell me where you'd like to travel, or how many days we should plan for!`,
      });
      Alert.alert(
        'Trip Details Needed',
        `Please provide: ${missingList} before generating your itinerary.`,
        [{ text: 'Got it' }]
      );
      return;
    }

    setIsGenerating(true);
    setGeneratingStep('Planning your trip...');

    // Progressive user-friendly generation steps
    const timer1 = setTimeout(() => {
      setGeneratingStep('Finding places...');
    }, 2500);

    const timer2 = setTimeout(() => {
      setGeneratingStep('Building your itinerary...');
    }, 6000);

    try {
      let tripId = tripContext.backendTripId;

      if (!tripId) {
        const createPayload = {
          title: `${tripContext.destination || 'Custom'} Trip`,
          destination: tripContext.destination || 'Destination',
          category: 'AI ITINERARY',
          startDate: tripContext.startDate || undefined,
          endDate: tripContext.endDate || undefined,
          totalDays: tripContext.numberOfDays || 3,
        };
        const createdTrip = await createTrip(createPayload);
        tripId = createdTrip.id;
        setBackendTripId(tripId);

        // Sync created trip to trip store
        const mappedTrip = mapTripResponseToSavedTrip(createdTrip);
        useTripStore.setState((state) => ({
          upcomingTrips: [mappedTrip, ...state.upcomingTrips.filter((t) => t.id !== mappedTrip.id)],
        }));
      } else {
        const updatePayload = {
          title: `${tripContext.destination || 'Custom'} Trip`,
          destination: tripContext.destination || 'Destination',
          startDate: tripContext.startDate || undefined,
          endDate: tripContext.endDate || undefined,
          totalDays: tripContext.numberOfDays || 3,
        };
        await updateTrip(tripId, updatePayload);
      }

      // Determine total travellers count with fallback
      const totalTravellers = tripContext.travellerCount && tripContext.travellerCount > 0
        ? tripContext.travellerCount
        : (tripContext.adultsCount ? tripContext.adultsCount + (tripContext.childrenCount || 0) : 1);

      // Preserve all conversational preferences
      const requestPayload: AiModeGenerationRequest = {
        tripProfile: {
          destination: tripContext.destination || '',
          startDate: tripContext.startDate,
          endDate: tripContext.endDate,
          numberOfDays: tripContext.numberOfDays || 3,
          travellerCount: totalTravellers,
          travellerType: tripContext.travellerType || 'General',
          adultsCount: tripContext.adultsCount,
          childrenCount: tripContext.childrenCount,
          travelStyle: tripContext.travelStyle || [],
          interests: tripContext.interests || [],
          pace: tripContext.pace || 'Balanced',
          budget: tripContext.budget || 'Moderate',
          thingsToAvoid: tripContext.thingsToAvoid || [],
          mustVisitPlaces: tripContext.mustVisitPlaces || [],
          dietaryPreferences: tripContext.dietaryPreferences || [],
          diningStyles: tripContext.diningStyles || [],
          specialRequirements: tripContext.specialRequirements,
          targetPlacesPerDay: tripContext.targetPlacesPerDay,
          preferredStartTime: tripContext.preferredStartTime,
          preferredEndTime: tripContext.preferredEndTime,
          freeTimePreference: tripContext.freeTimePreference,
        },
        flights: tripContext.flightDetails ? [tripContext.flightDetails] : [],
        hotel: tripContext.hotelDetails || null,
        bookings: tripContext.otherBookings || [],
        conversationSummary: blueprintSummary || `Trip to ${tripContext.destination}`,
      };

      const response = await generateAiModeItinerary(tripId, requestPayload);

      confirmTrip();
      const normalized = ensureUniqueActivityIds(response) || response;
      useSemiAiStore.getState().setGeneratedItinerary(normalized);
      useSemiAiStore.getState().setBackendTripId(tripId);

      // Navigate to existing Review Itinerary screen
      router.push({
        pathname: '/semi-ai-itinerary',
        params: {
          tripId,
          destination: tripContext.destination,
          tripName: `${tripContext.destination} AI Itinerary`,
          numberOfDays: String(tripContext.numberOfDays || response.days.length || 3),
          startDate: tripContext.startDate,
          endDate: tripContext.endDate,
          mode: 'ai',
        },
      } as any);
    } catch (err: any) {
      console.error('AI Mode Generation failed:', err);

      // Conversational message informing user and keeping TripProfile intact
      addMessage({
        role: 'ai',
        text: "I ran into an issue finalizing your itinerary. All your trip preferences are safely saved! You can tap 'Build Plan' to try again or continue chatting to adjust any details.",
      });

      Alert.alert(
        'Generation Notice',
        "We couldn't build your itinerary right now. All your collected preferences are intact. Would you like to try again?",
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Retry', onPress: handleGenerateItinerary },
        ]
      );
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setIsGenerating(false);
      setGeneratingStep('');
    }
  };

  // Render individual suggestion card for a place or destination
  const renderSuggestionCard = useCallback(
    (item: AiChatSuggestionDto) => {
      return (
        <TouchableOpacity
          key={item.id}
          style={[
            styles.suggestionCard,
            {
              backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
            },
          ]}
          onPress={() => handleSuggestionPress(item)}
          activeOpacity={0.8}
        >
          <SuggestionCardImage item={item} />

          <View style={styles.suggestionCardContent}>
            {item.badge && (
              <View style={[styles.badgePill, { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.25)' : 'rgba(37, 99, 235, 0.12)' }]}>
                <Text style={[styles.badgeText, { color: isDark ? '#93C5FD' : Colors.blue }]}>{item.badge}</Text>
              </View>
            )}
            <Text style={[styles.suggestionCardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {cleanCardTitle(item.label, item.value)}
            </Text>
            {item.subtitle && !['destination', 'place', 'attraction', 'action'].includes(item.subtitle.toLowerCase()) && (
              <Text style={[styles.suggestionCardSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                {item.subtitle}
              </Text>
            )}
            {item.rating != null && (
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={12} color={Colors.gold} />
                <Text style={[styles.ratingText, { color: theme.textSecondary }]}>
                  {item.rating.toFixed(1)}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      );
    },
    [isDark, theme, handleSuggestionPress]
  );

  // Render a chat message bubble
  const renderMessageItem = useCallback(
    ({ item, index }: { item: AiModeMessage; index: number }) => {
      const isUser = item.role === 'user';
      const isLatestAi = !isUser && index === messages.length - 1;

      // Separate suggestions into cards vs chips
      const msgSuggestions = isLatestAi && suggestions.length > 0 ? suggestions : item.suggestions || [];
      const cardSuggestions = msgSuggestions.filter((s) => s.type === 'card');
      const chipSuggestions = msgSuggestions.filter((s) => s.type !== 'card');

      return (
        <View style={[styles.messageRow, isUser ? styles.userMessageRow : styles.aiMessageRow]}>
          {!isUser && (
            <LinearGradient colors={['#2563EB', '#3B82F6']} style={styles.aiAvatar}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
            </LinearGradient>
          )}

          <View style={[styles.messageBubbleContainer, isUser ? styles.userBubbleContainer : styles.aiBubbleContainer]}>
            <View
              style={[
                styles.messageBubble,
                isUser
                  ? styles.userBubble
                  : [
                      styles.aiBubble,
                      {
                        backgroundColor: isDark ? 'rgba(22, 31, 56, 0.75)' : '#FFFFFF',
                        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                      },
                    ],
              ]}
            >
              <Text style={[styles.messageText, { color: isUser ? '#FFFFFF' : theme.textPrimary }]}>
                {item.text}
              </Text>
            </View>

            {/* Interactive Question Contract UI (for latest AI turn) */}
            {isLatestAi && activeQuestion && (
              <View
                style={[
                  styles.questionBox,
                  {
                    backgroundColor: isDark ? 'rgba(30, 41, 68, 0.7)' : '#F8FAFC',
                    borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(37, 99, 235, 0.25)',
                  },
                ]}
              >
                {/* Question Header & Badge */}
                <View style={styles.questionHeaderRow}>
                  <View
                    style={[
                      styles.questionBadge,
                      {
                        backgroundColor: activeQuestion.required
                          ? isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.1)'
                          : isDark ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.1)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.questionBadgeText,
                        {
                          color: activeQuestion.required ? Colors.coral : Colors.success,
                        },
                      ]}
                    >
                      {activeQuestion.required ? 'REQUIRED' : 'OPTIONAL'}
                    </Text>
                  </View>
                  <Text style={[styles.questionBoxTitle, { color: theme.textPrimary }]}>
                    {activeQuestion.question}
                  </Text>
                </View>

                {/* Single Select Options */}
                {activeQuestion.type === 'single_select' && Array.isArray(activeQuestion.options) && activeQuestion.options.length > 0 && (
                  <View style={styles.questionOptionsWrap}>
                    {activeQuestion.options.map((opt, idx) => {
                      if (!opt) return null;
                      const isCalendarAction =
                        opt.value === 'action:open_calendar' ||
                        opt.value === 'action:calendar' ||
                        opt.label?.toLowerCase() === 'select dates';

                      return (
                        <TouchableOpacity
                          key={`single-opt-${opt.value || opt.label || idx}-${idx}`}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: isDark ? 'rgba(22, 31, 56, 0.85)' : '#FFFFFF',
                              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                            },
                          ]}
                          onPress={() => {
                            if (isCalendarAction) {
                              setDatePickerVisible(true);
                            } else {
                              sendMessage(opt.value || opt.label);
                            }
                          }}
                          activeOpacity={0.75}
                          disabled={isAiThinking}
                        >
                          {renderOptionIcon(opt, isDark)}
                          <Text style={[styles.optionChipText, { color: theme.textPrimary }]}>
                            {cleanOptionLabel(opt.label)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                {/* Multi Select Options */}
                {activeQuestion.type === 'multi_select' && Array.isArray(activeQuestion.options) && activeQuestion.options.length > 0 && (
                  <View>
                    <View style={styles.questionOptionsWrap}>
                      {activeQuestion.options.map((opt, idx) => {
                        if (!opt) return null;
                        const val = opt.value || opt.label;
                        const isSelected = selectedMultiOptions.includes(val);
                        return (
                          <TouchableOpacity
                            key={`multi-opt-${val || idx}-${idx}`}
                            style={[
                              styles.optionChip,
                              isSelected
                                ? {
                                    backgroundColor: isDark ? 'rgba(37, 99, 235, 0.35)' : 'rgba(37, 99, 235, 0.15)',
                                    borderColor: Colors.blue,
                                  }
                                : {
                                    backgroundColor: isDark ? 'rgba(22, 31, 56, 0.85)' : '#FFFFFF',
                                    borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                                  },
                            ]}
                            onPress={() => handleToggleMultiOption(val)}
                            activeOpacity={0.75}
                            disabled={isAiThinking}
                          >
                            <Ionicons
                              name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                              size={15}
                              color={isSelected ? (isDark ? '#60A5FA' : Colors.blue) : theme.textMuted}
                              style={{ marginRight: 6 }}
                            />
                            <Text
                              style={[
                                styles.optionChipText,
                                {
                                  color: isSelected ? (isDark ? '#93C5FD' : Colors.blue) : theme.textPrimary,
                                  fontWeight: isSelected ? '700' : '500',
                                },
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Action Row for Multi-Select: Done and Skip */}
                    <View style={styles.multiActionRow}>
                      <TouchableOpacity
                        style={[
                          styles.multiDoneButton,
                          { opacity: selectedMultiOptions.length > 0 && !isAiThinking ? 1 : 0.45 },
                        ]}
                        onPress={handleMultiSelectDone}
                        disabled={selectedMultiOptions.length === 0 || isAiThinking}
                        activeOpacity={0.8}
                      >
                        <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.multiDoneGradient}>
                          <Ionicons name="checkmark" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                          <Text style={styles.multiDoneText}>
                            {selectedMultiOptions.length > 0
                              ? `Done (${selectedMultiOptions.length} selected)`
                              : 'Select options'}
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>

                      {!activeQuestion.required && (
                        <TouchableOpacity
                          style={[
                            styles.skipButton,
                            {
                              borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.12)',
                            },
                          ]}
                          onPress={() => sendMessage('Skip this for now')}
                          activeOpacity={0.7}
                          disabled={isAiThinking}
                        >
                          <Text style={[styles.skipButtonText, { color: theme.textSecondary }]}>
                            Skip
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}

                {/* Destination & Place Cards inside activeQuestion */}
                {(activeQuestion.type === 'destination_cards' || activeQuestion.type === 'place_cards') &&
                  Array.isArray(activeQuestion.options) &&
                  activeQuestion.options.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.cardsScrollContent}
                  >
                    {activeQuestion.options.map((opt, idx) => {
                      if (!opt) return null;
                      const title = cleanCardTitle(opt.label, opt.value);
                      const isPlace = activeQuestion.type === 'place_cards' || opt.category === 'place';
                      const rawFieldsToHide = new Set([
                        'destination',
                        'place',
                        'attraction',
                        'action',
                        'dates',
                        'duration',
                        'traveller_type',
                        'traveller_count',
                      ]);
                      const subtitle =
                        opt.category && !rawFieldsToHide.has(opt.category.toLowerCase())
                          ? opt.category
                          : undefined;

                      return (
                        <TouchableOpacity
                          key={`card-opt-${opt.value || opt.label || idx}-${idx}`}
                          style={[
                            styles.suggestionCard,
                            {
                              backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
                              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                            },
                          ]}
                          onPress={() => sendMessage(opt.value || opt.label)}
                          activeOpacity={0.8}
                          disabled={isAiThinking}
                        >
                          {isPlace ? (
                            <PlaceCardImage
                              uri={opt.imageUrl}
                              placeName={opt.value || opt.label}
                              category={opt.category}
                              destinationName={tripContext.destination}
                            />
                          ) : (
                            <DestinationCardImage
                              uri={opt.imageUrl}
                              destinationName={opt.value || opt.label}
                            />
                          )}
                          <View style={styles.suggestionCardContent}>
                            <Text style={[styles.suggestionCardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                              {title}
                            </Text>
                            {subtitle && (
                              <Text style={[styles.suggestionCardSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                                {subtitle}
                              </Text>
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Cards carousel (Places / Attractions / Destinations from suggestions) */}
            {cardSuggestions.length > 0 &&
              activeQuestion?.type !== 'destination_cards' &&
              activeQuestion?.type !== 'place_cards' && (
              <View style={styles.cardsContainer}>
                <Text style={[styles.suggestionsHeader, { color: theme.textSecondary }]}>
                  {cardSuggestions.some((c) => c.category === 'destination')
                    ? 'Suggested destinations:'
                    : 'Suggested sights & attractions:'}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.cardsScrollContent}
                >
                  {cardSuggestions.map(renderSuggestionCard)}
                </ScrollView>
              </View>
            )}

            {/* Chips & Quick pills (when activeQuestion is null and not ready) */}
            {chipSuggestions.length > 0 && !activeQuestion && !isReadyToBuild && (
              <View style={styles.chipsContainer}>
                {chipSuggestions.map((sug) => {
                  const isAction = sug.type === 'action' || sug.value?.startsWith('action:');
                  return (
                    <TouchableOpacity
                      key={sug.id}
                      style={[
                        styles.chipButton,
                        isAction
                          ? styles.actionChipButton
                          : {
                              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F1F5F9',
                              borderColor: isDark ? 'rgba(37, 99, 235, 0.35)' : 'rgba(37, 99, 235, 0.25)',
                            },
                      ]}
                      onPress={() => handleSuggestionPress(sug)}
                      activeOpacity={0.75}
                    >
                      {isAction && (
                        <Ionicons name="flash-outline" size={14} color={isDark ? '#93C5FD' : Colors.blue} style={{ marginRight: 4 }} />
                      )}
                      <Text
                        style={[
                          styles.chipText,
                          { color: isAction ? (isDark ? '#93C5FD' : Colors.blue) : theme.textPrimary },
                        ]}
                      >
                        {sug.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* READY STATE IN-STREAM CARD */}
            {isLatestAi && (planningStage === 'READY' || isReadyToBuild) && !activeQuestion && (
              <View
                style={[
                  styles.readyCardContainer,
                  {
                    backgroundColor: isDark ? 'rgba(19, 26, 45, 0.92)' : '#F0FDF4',
                    borderColor: isDark ? 'rgba(16, 185, 129, 0.35)' : 'rgba(16, 185, 129, 0.25)',
                  },
                ]}
              >
                <View style={styles.readyCardHeader}>
                  <View style={styles.readyCardBadge}>
                    <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                    <Text style={styles.readyCardBadgeText}>READY TO BUILD</Text>
                  </View>
                  <Text style={[styles.readyCardTitle, { color: theme.textPrimary }]}>
                    All essentials collected!
                  </Text>
                  <Text style={[styles.readyCardSubtitle, { color: theme.textSecondary }]}>
                    We have your destination, dates, and traveller group. Build your complete day-by-day plan now, or customize optional preferences below.
                  </Text>
                </View>

                {/* Big Prominent Build Plan Button */}
                <TouchableOpacity
                  style={styles.inStreamBuildButton}
                  onPress={handleGenerateItinerary}
                  activeOpacity={0.85}
                  disabled={isGenerating}
                >
                  <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.inStreamBuildGradient}>
                    <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.inStreamBuildText}>🚀 Build Plan</Text>
                  </LinearGradient>
                </TouchableOpacity>

                {/* Optional Personalization Topics */}
                {remainingOptionalTopics.length > 0 && (
                  <View style={styles.optionalTopicsSection}>
                    <Text style={[styles.optionalTopicsHeader, { color: theme.textSecondary }]}>
                      Customize Your Trip (Optional)
                    </Text>
                    <View style={styles.optionalTopicsRow}>
                      {remainingOptionalTopics.map((topicKey) => {
                        const config = OPTIONAL_TOPIC_CONFIG[topicKey] || {
                          label: topicKey.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                          icon: 'options-outline' as keyof typeof Ionicons.glyphMap,
                        };
                        return (
                          <TouchableOpacity
                            key={topicKey}
                            style={[
                              styles.optionalTopicChip,
                              {
                                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.8)' : '#FFFFFF',
                                borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.1)',
                              },
                            ]}
                            onPress={() => selectOptionalTopic(topicKey, config.label)}
                            activeOpacity={0.75}
                            disabled={isAiThinking}
                          >
                            <Ionicons name={config.icon} size={13} color={isDark ? '#60A5FA' : Colors.blue} />
                            <Text style={[styles.optionalTopicText, { color: theme.textPrimary }]}>
                              {config.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>
      );
    },
    [
      messages.length,
      suggestions,
      isDark,
      theme,
      renderSuggestionCard,
      handleSuggestionPress,
      activeQuestion,
      planningStage,
      remainingOptionalTopics,
      selectedMultiOptions,
      handleToggleMultiOption,
      handleMultiSelectDone,
      sendMessage,
      selectOptionalTopic,
      isReadyToBuild,
      isGenerating,
      isAiThinking,
      handleGenerateItinerary,
    ]
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.scaffoldBg }]} edges={['top', 'bottom']}>
      {/* ─── HEADER ─── */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            backgroundColor: theme.scaffoldBg,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.headerButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]}
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <View style={styles.headerTitleRow}>
            <LinearGradient colors={['#2563EB', '#3B82F6']} style={styles.headerBadgeIcon}>
              <Ionicons name="sparkles" size={10} color="#FFFFFF" />
            </LinearGradient>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>AI Travel Planner</Text>
          </View>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            Conversational trip builder
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.headerButton, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]}
          onPress={handleReset}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="refresh-outline" size={18} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* ─── BLUEPRINT SUMMARY & READINESS BAR ─── */}
      {(blueprintSummary || readinessScore > 0) && (
        <View
          style={[
            styles.blueprintBanner,
            {
              backgroundColor: isDark ? 'rgba(22, 31, 56, 0.8)' : '#F8FAFC',
              borderColor: isDark ? 'rgba(37, 99, 235, 0.35)' : 'rgba(37, 99, 235, 0.2)',
            },
          ]}
        >
          <View style={styles.blueprintTextCol}>
            <View style={styles.blueprintTitleRow}>
              <Ionicons name="map-outline" size={14} color={isDark ? '#60A5FA' : Colors.blue} style={{ marginRight: 6 }} />
              <Text style={[styles.blueprintTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                {blueprintSummary || `${tripContext.destination || 'Planning Trip'} • ${formatTripDates(tripContext)}`}
              </Text>
            </View>
            {missingFields.length > 0 && !isReadyToBuild ? (
              <Text style={[styles.blueprintMissingText, { color: theme.textMuted }]}>
                Needed: {missingFields.join(', ')}
              </Text>
            ) : isReadyToBuild ? (
              <Text style={[styles.blueprintMissingText, { color: isDark ? '#93C5FD' : Colors.blue }]}>
                Ready to build your trip
              </Text>
            ) : null}
          </View>

          <View style={styles.readinessCol}>
            <LinearGradient
              colors={isReadyToBuild ? ['#2563EB', '#1D4ED8'] : ['#64748B', '#475569']}
              style={styles.readinessPill}
            >
              <Text style={styles.readinessPillText}>
                {isReadyToBuild ? '✨ Ready' : `${readinessScore}%`}
              </Text>
            </LinearGradient>
          </View>
        </View>
      )}

      {/* ─── READY TO BUILD ACTION STRIP ─── */}
      {isReadyToBuild && !isGenerating && (
        <View
          style={[
            styles.readyStrip,
            {
              backgroundColor: isDark ? 'rgba(19, 26, 45, 0.95)' : '#FFFFFF',
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0,0,0,0.06)',
            },
          ]}
        >
          <View style={styles.readyStripLeft}>
            <Text style={[styles.readyStripHeading, { color: theme.textPrimary }]}>
              Ready to construct your plan!
            </Text>
            <Text style={[styles.readyStripSub, { color: theme.textSecondary }]}>
              {blueprintSummary}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.buildItineraryButton}
            onPress={handleGenerateItinerary}
            activeOpacity={0.85}
          >
            <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.buildItineraryGradient}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.buildItineraryButtonText}>Build Plan</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      {/* ─── CHAT MESSAGES STREAM ─── */}
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessageItem}
          contentContainerStyle={[styles.messagesList, { paddingBottom: 16 }]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          ListFooterComponent={
            isAiThinking ? (
              <View style={styles.thinkingRow}>
                <LinearGradient colors={['#2563EB', '#3B82F6']} style={styles.aiAvatar}>
                  <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                </LinearGradient>
                <View
                  style={[
                    styles.thinkingBubble,
                    {
                      backgroundColor: isDark ? 'rgba(22, 31, 56, 0.75)' : '#FFFFFF',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                    },
                  ]}
                >
                  <ActivityIndicator size="small" color={isDark ? '#60A5FA' : Colors.blue} style={{ marginRight: 8 }} />
                  <Text style={[styles.thinkingText, { color: theme.textSecondary }]}>
                    Tria AI is planning...
                  </Text>
                </View>
              </View>
            ) : null
          }
        />

        {/* ─── BOTTOM INPUT BAR ─── */}
        <View
          style={[
            styles.inputBarContainer,
            {
              backgroundColor: theme.scaffoldBg,
              borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            },
          ]}
        >
          <View
            style={[
              styles.inputBox,
              {
                backgroundColor: isDark ? 'rgba(22, 31, 56, 0.85)' : '#F1F5F9',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
              },
            ]}
          >
            <TextInput
              style={[styles.textInput, { color: theme.textPrimary }]}
              placeholder="Type your travel request or question..."
              placeholderTextColor={theme.textMuted}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              editable={!isAiThinking && !isGenerating}
              multiline={false}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                {
                  opacity: inputText.trim().length > 0 && !isAiThinking ? 1 : 0.45,
                },
              ]}
              onPress={handleSend}
              disabled={inputText.trim().length === 0 || isAiThinking}
              activeOpacity={0.8}
            >
              <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.sendButtonGradient}>
                <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* ─── GENERATION OVERLAY (PRESERVED FOR NEXT PHASE) ─── */}
      {isGenerating && (
        <View style={styles.generatingOverlay}>
          <View style={[styles.generatingModal, { backgroundColor: isDark ? '#131A2D' : '#FFFFFF' }]}>
            <ActivityIndicator size="large" color={Colors.blue} />
            <Text style={[styles.generatingTitle, { color: theme.textPrimary }]}>
              Building Your Custom Itinerary
            </Text>
            <Text style={[styles.generatingSubtitle, { color: theme.textSecondary }]}>
              {generatingStep || 'Grounding attractions and structuring days...'}
            </Text>
          </View>
        </View>
      )}
      {/* ── CALENDAR PICKER MODAL FOR EXACT DATES ───────────────────────── */}
      <CalendarPickerModal
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        startDate={tripContext.startDate ? parseLocalDate(tripContext.startDate) : null}
        endDate={tripContext.endDate ? parseLocalDate(tripContext.endDate) : null}
        onSelectDates={async (s, e, startStr, endStr) => {
          setDatePickerVisible(false);
          if (s && e) {
            const formattedStartStr = startStr || toLocalDateString(s);
            const formattedEndStr = endStr || toLocalDateString(e);
            const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
            updateTripContext({
              startDate: formattedStartStr,
              endDate: formattedEndStr,
              numberOfDays: days,
            });
            await sendMessage(`${formattedStartStr} to ${formattedEndStr}`);
          }
        }}
        accentColor="#2563EB"
        title="Select Travel Dates"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBadgeIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  blueprintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  blueprintTextCol: {
    flex: 1,
    marginRight: 10,
  },
  blueprintTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  blueprintTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  blueprintMissingText: {
    fontSize: 11,
    marginTop: 2,
  },
  readinessCol: {
    alignItems: 'flex-end',
  },
  readinessPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  readinessPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  readyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  readyStripLeft: {
    flex: 1,
    marginRight: 12,
  },
  readyStripHeading: {
    fontSize: 13,
    fontWeight: '700',
  },
  readyStripSub: {
    fontSize: 11,
    marginTop: 2,
  },
  buildItineraryButton: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  buildItineraryGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buildItineraryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  chatContainer: {
    flex: 1,
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  userMessageRow: {
    justifyContent: 'flex-end',
  },
  aiMessageRow: {
    justifyContent: 'flex-start',
  },
  aiAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginTop: 2,
  },
  messageBubbleContainer: {
    maxWidth: SCREEN_WIDTH * 0.82,
  },
  userBubbleContainer: {
    alignItems: 'flex-end',
  },
  aiBubbleContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    backgroundColor: Colors.blue,
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardsContainer: {
    marginTop: 10,
    width: SCREEN_WIDTH * 0.82,
  },
  suggestionsHeader: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
    marginLeft: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardsScrollContent: {
    paddingRight: 16,
    gap: 10,
  },
  suggestionCard: {
    width: 190,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  suggestionCardImage: {
    width: '100%',
    height: 95,
  },
  suggestionCardPlaceholder: {
    width: '100%',
    height: 95,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionCardContent: {
    padding: 10,
  },
  badgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.blue,
    textTransform: 'uppercase',
  },
  suggestionCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  suggestionCardSubtitle: {
    fontSize: 11,
    marginBottom: 4,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: '600',
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  chipButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionChipButton: {
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    borderColor: Colors.blue,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  thinkingText: {
    fontSize: 12,
    fontWeight: '500',
  },
  inputBarContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 6,
    maxHeight: 80,
  },
  sendButton: {
    marginLeft: 8,
  },
  sendButtonGradient: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generatingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: 24,
  },
  generatingModal: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generatingTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  generatingSubtitle: {
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 18,
  },
  questionBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    width: SCREEN_WIDTH * 0.82,
  },
  questionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  questionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  questionBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  questionBoxTitle: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  questionOptionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  optionIcon: {
    fontSize: 13,
  },
  optionEmoji: {
    fontSize: 14,
    marginRight: 4,
  },
  optionChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  multiActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  multiDoneButton: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  multiDoneGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  multiDoneText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  skipButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
  },
  skipButtonText: {
    fontSize: 12,
    fontWeight: '500',
  },
  readyCardContainer: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    width: SCREEN_WIDTH * 0.82,
  },
  readyCardHeader: {
    marginBottom: 8,
  },
  readyCardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
    marginBottom: 6,
  },
  readyCardBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  readyCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  readyCardSubtitle: {
    fontSize: 11,
    lineHeight: 16,
  },
  inStreamBuildButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 6,
    marginBottom: 8,
  },
  inStreamBuildGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  inStreamBuildText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  optionalTopicsSection: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 8,
  },
  optionalTopicsHeader: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  optionalTopicsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  optionalTopicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    gap: 5,
  },
  optionalTopicText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
