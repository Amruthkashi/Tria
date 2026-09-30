// src/components/ai/ContextualActivityAiPanel.tsx
// Phase 2: Contextual AI Editing Popover/Sheet for Itinerary Activity Cards
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '@/stores/themeStore';
import { useContextualAiStore } from '@/stores/contextualAiStore';
import type { DiscoveredPlaceDto } from '@/services/tripApi';
import { API_BASE_URL } from '@/lib/api';
import { ContextualCascadingConfirmationModal } from './ContextualCascadingConfirmationModal';

function resolveImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/')) return `${API_BASE_URL}${url}`;
  return url;
}

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const SUGGESTED_ACTION_CHIPS = [
  { label: 'Suggest alternatives', icon: 'shuffle-outline' as const },
  { label: 'Find something similar', icon: 'duplicate-outline' as const },
  { label: 'Replace with a museum', icon: 'color-palette-outline' as const },
  { label: 'Find something closer', icon: 'compass-outline' as const },
  { label: 'More relaxing spot', icon: 'leaf-outline' as const },
];

export function ContextualActivityAiPanel() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();

  const isOpen = useContextualAiStore((s) => s.isOpen);
  const activeContext = useContextualAiStore((s) => s.activeContext);
  const customPrompt = useContextualAiStore((s) => s.customPrompt);
  const setCustomPrompt = useContextualAiStore((s) => s.setCustomPrompt);
  const sendRequest = useContextualAiStore((s) => s.sendRequest);
  const closeContextualAi = useContextualAiStore((s) => s.closeContextualAi);

  const isLoading = useContextualAiStore((s) => s.isLoading);
  const isReplacing = useContextualAiStore((s) => s.isReplacing);
  const aiResponse = useContextualAiStore((s) => s.aiResponse);
  const suggestions = useContextualAiStore((s) => s.suggestions);
  const selectedSuggestionId = useContextualAiStore((s) => s.selectedSuggestionId);
  const selectSuggestion = useContextualAiStore((s) => s.selectSuggestion);
  const replaceSelectedActivity = useContextualAiStore((s) => s.replaceSelectedActivity);
  const executeAction = useContextualAiStore((s) => s.executeAction);
  const proposedAction = useContextualAiStore((s) => s.proposedAction);
  const primaryActionLabel = useContextualAiStore((s) => s.primaryActionLabel);
  const secondaryActionLabel = useContextualAiStore((s) => s.secondaryActionLabel);
  const errorMessage = useContextualAiStore((s) => s.errorMessage);

  const selectedPlace = suggestions.find((s) => s.id === selectedSuggestionId);

  if (!isOpen || !activeContext) {
    return null;
  }

  // TRIA Blue Design System Theming
  const colors = {
    overlay: isDark ? 'rgba(5, 8, 18, 0.75)' : 'rgba(15, 23, 42, 0.52)',
    card: isDark ? '#111827' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
    headerBg: isDark ? '#1F2937' : '#F8FAFC',
    textPrimary: isDark ? '#F9FAFB' : '#0F172A',
    textSecondary: isDark ? '#9CA3AF' : '#64748B',
    textMuted: isDark ? '#6B7280' : '#94A3B8',
    inputBg: isDark ? '#1F2937' : '#F1F5F9',
    inputBorder: isDark ? '#374151' : '#E2E8F0',
    primaryBlue: '#2563EB',
    accentIndigo: isDark ? '#818CF8' : '#4F46E5',
    accentBg: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
    accentBorder: isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
    chipBg: isDark ? 'rgba(31, 41, 55, 0.75)' : '#F8FAFC',
    chipBorder: isDark ? 'rgba(75, 85, 99, 0.6)' : '#E2E8F0',
    chipText: isDark ? '#E5E7EB' : '#334155',
    contextBg: isDark ? 'rgba(17, 24, 39, 0.85)' : '#F8FAFC',
    contextBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    badgeBg: isDark ? 'rgba(37, 99, 235, 0.18)' : '#EFF6FF',
    badgeText: isDark ? '#93C5FD' : '#2563EB',
    aiBubbleBg: isDark ? 'rgba(37, 99, 235, 0.12)' : '#EFF6FF',
    aiBubbleBorder: isDark ? 'rgba(37, 99, 235, 0.3)' : '#BFDBFE',
    selectedCardBg: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
    selectedCardBorder: '#2563EB',
    placeCardBg: isDark ? '#1A2234' : '#F8FAFC',
    placeCardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    ratingStar: '#F59E0B',
    errorBg: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
    errorBorder: isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA',
    errorText: '#EF4444',
  };

  const handleChipPress = (chipLabel: string) => {
    if (isLoading) return;
    sendRequest(chipLabel);
  };

  const handleSendPrompt = () => {
    const trimmed = customPrompt.trim();
    if (!trimmed || isLoading) return;
    sendRequest(trimmed);
  };

  const handleConfirmReplacement = async () => {
    if (!selectedPlace || isReplacing) return;
    await replaceSelectedActivity(false);
  };

  return (
    <>
      <Modal
        visible={isOpen}
        transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeContextualAi}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        {/* Tap outside backdrop to close */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={closeContextualAi}
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}
        >
          <View
            style={[
              styles.panelContainer,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
                paddingBottom: Math.max(insets.bottom, 16),
                maxHeight: SCREEN_HEIGHT * 0.85,
              },
            ]}
          >
            {/* Drag Handle Indicator */}
            <View style={styles.handleRow}>
              <View style={[styles.handleBar, { backgroundColor: colors.cardBorder }]} />
            </View>

            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleWrap}>
                <View
                  style={[
                    styles.sparkleIconWrap,
                    { backgroundColor: colors.accentBg, borderColor: colors.accentBorder },
                  ]}
                >
                  <Ionicons name="sparkles" size={15} color={colors.accentIndigo} />
                </View>
                <View>
                  <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                    Ask AI
                  </Text>
                  <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
                    Contextual Activity Assistant {activeContext.destination ? `• ${activeContext.destination}` : ''}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: colors.inputBg }]}
                onPress={closeContextualAi}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Close contextual AI panel"
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Scrollable Content Area */}
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              {/* Selected Activity Context Banner */}
              <View
                style={[
                  styles.contextBanner,
                  { backgroundColor: colors.contextBg, borderColor: colors.contextBorder },
                ]}
              >
                {activeContext.imageUrl ? (
                  <ExpoImage
                    source={{ uri: resolveImageUrl(activeContext.imageUrl)! }}
                    style={styles.contextThumb}
                    contentFit="cover"
                    transition={200}
                  />
                ) : (
                  <View
                    style={[
                      styles.contextThumbFallback,
                      { backgroundColor: colors.badgeBg },
                    ]}
                  >
                    <Ionicons name="location" size={18} color={colors.badgeText} />
                  </View>
                )}

                <View style={styles.contextInfoCol}>
                  <View style={styles.contextLabelRow}>
                    <Text style={[styles.contextLabel, { color: colors.accentIndigo }]}>
                      TARGET ACTIVITY
                    </Text>
                    {activeContext.dayNumber ? (
                      <Text style={[styles.contextDayText, { color: colors.textMuted }]}>
                        Day {activeContext.dayNumber}
                      </Text>
                    ) : null}
                  </View>

                  <Text
                    style={[styles.contextTitle, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {activeContext.title}
                  </Text>

                  <View style={styles.contextMetaRow}>
                    {activeContext.time ? (
                      <Text style={[styles.contextMetaText, { color: colors.textSecondary }]}>
                        ⏰ {activeContext.time}
                        {activeContext.endTime ? ` - ${activeContext.endTime}` : ''}
                      </Text>
                    ) : null}

                    {activeContext.category ? (
                      <View style={[styles.categoryBadge, { backgroundColor: colors.badgeBg }]}>
                        <Text style={[styles.categoryBadgeText, { color: colors.badgeText }]}>
                          {activeContext.category}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Error Message Banner if any */}
              {errorMessage && (
                <View
                  style={[
                    styles.errorBanner,
                    { backgroundColor: colors.errorBg, borderColor: colors.errorBorder },
                  ]}
                >
                  <Ionicons name="alert-circle" size={16} color={colors.errorText} style={{ marginRight: 6 }} />
                  <Text style={[styles.errorText, { color: colors.errorText }]}>
                    {errorMessage}
                  </Text>
                </View>
              )}

              {/* AI Reasoning Response Bubble (Gemini) */}
              {aiResponse && (
                <View
                  style={[
                    styles.aiResponseCard,
                    { backgroundColor: colors.aiBubbleBg, borderColor: colors.aiBubbleBorder },
                  ]}
                >
                  <View style={styles.aiHeader}>
                    <Ionicons name="sparkles" size={14} color={colors.primaryBlue} style={{ marginRight: 6 }} />
                    <Text style={[styles.aiLabel, { color: colors.primaryBlue }]}>
                      AI SUGGESTION
                    </Text>
                  </View>
                  <Text style={[styles.aiResponseText, { color: colors.textPrimary }]}>
                    {aiResponse}
                  </Text>
                </View>
              )}

              {/* Loading Indicator */}
              {isLoading && (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color={colors.primaryBlue} />
                  <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
                    Consulting AI & finding verified places in {activeContext.destination || 'destination'}...
                  </Text>
                </View>
              )}

              {/* Conversational Action: Free Time */}
              {proposedAction === 'free_time' && (
                <View style={styles.conversationalActionContainer}>
                  <TouchableOpacity
                    style={[
                      styles.primaryActionBtn,
                      { backgroundColor: isReplacing ? colors.cardBorder : '#06D6A0' },
                    ]}
                    onPress={() => executeAction('free_time', false)}
                    disabled={isReplacing}
                    activeOpacity={0.85}
                  >
                    {isReplacing ? (
                      <View style={styles.replaceBtnRow}>
                        <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                        <Text style={styles.replaceButtonText}>Updating timeline...</Text>
                      </View>
                    ) : (
                      <View style={styles.replaceBtnRow}>
                        <Ionicons name="sunny-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryActionBtnText}>
                          {primaryActionLabel || 'Make It Free Time'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={() => executeAction('remove', false)}
                    disabled={isReplacing}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={14} color={colors.textSecondary} style={{ marginRight: 5 }} />
                    <Text style={[styles.secondaryActionBtnText, { color: colors.textSecondary }]}>
                      {secondaryActionLabel || 'Remove Activity Instead'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Conversational Action: Remove */}
              {proposedAction === 'remove' && (
                <View style={styles.conversationalActionContainer}>
                  <TouchableOpacity
                    style={[
                      styles.primaryActionBtn,
                      { backgroundColor: isReplacing ? colors.cardBorder : '#EF4444' },
                    ]}
                    onPress={() => executeAction('remove', false)}
                    disabled={isReplacing}
                    activeOpacity={0.85}
                  >
                    {isReplacing ? (
                      <View style={styles.replaceBtnRow}>
                        <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                        <Text style={styles.replaceButtonText}>Removing activity & routing...</Text>
                      </View>
                    ) : (
                      <View style={styles.replaceBtnRow}>
                        <Ionicons name="trash-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryActionBtnText}>
                          {primaryActionLabel || 'Remove Activity'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={() => executeAction('free_time', false)}
                    disabled={isReplacing}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="sunny-outline" size={14} color={colors.textSecondary} style={{ marginRight: 5 }} />
                    <Text style={[styles.secondaryActionBtnText, { color: colors.textSecondary }]}>
                      {secondaryActionLabel || 'Keep as Free Time Instead'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Verified Place Suggestions List (Only for replace/alternatives intent) */}
              {proposedAction !== 'free_time' && proposedAction !== 'remove' && proposedAction !== 'query' && suggestions.length > 0 && (
                <View style={styles.suggestionsContainer}>
                  <View style={styles.suggestionsHeaderRow}>
                    <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
                      VERIFIED ALTERNATIVES ({suggestions.length})
                    </Text>
                    <Text style={[styles.selectionHintText, { color: colors.textMuted }]}>
                      Tap to select
                    </Text>
                  </View>

                  {suggestions.map((place: DiscoveredPlaceDto) => {
                    const isSelected = selectedSuggestionId === place.id;

                    return (
                      <TouchableOpacity
                        key={place.id}
                        activeOpacity={0.85}
                        onPress={() => selectSuggestion(place.id)}
                        style={[
                          styles.placeCard,
                          {
                            backgroundColor: isSelected ? colors.selectedCardBg : colors.placeCardBg,
                            borderColor: isSelected ? colors.selectedCardBorder : colors.placeCardBorder,
                            borderWidth: isSelected ? 2 : 1,
                          },
                        ]}
                      >
                        {/* Place Photo */}
                        {place.imageUrl ? (
                          <ExpoImage
                            source={{ uri: resolveImageUrl(place.imageUrl)! }}
                            style={styles.placeImage}
                            contentFit="cover"
                            transition={200}
                          />
                        ) : (
                          <View style={[styles.placeImageFallback, { backgroundColor: colors.badgeBg }]}>
                            <Ionicons name="compass" size={24} color={colors.badgeText} />
                          </View>
                        )}

                        {/* Place Info */}
                        <View style={styles.placeInfo}>
                          <View style={styles.placeTopRow}>
                            <View style={[styles.categoryBadge, { backgroundColor: colors.badgeBg }]}>
                              <Text style={[styles.categoryBadgeText, { color: colors.badgeText }]}>
                                {place.category}
                              </Text>
                            </View>

                            {/* Authentic Rating (only rendered when rating != null) */}
                            {place.rating != null ? (
                              <View style={styles.ratingBadge}>
                                <Ionicons name="star" size={11} color={colors.ratingStar} />
                                <Text style={[styles.ratingText, { color: colors.textPrimary }]}>
                                  {place.rating.toFixed(1)}
                                  {place.userRatingCount ? ` (${place.userRatingCount.toLocaleString()})` : ''}
                                </Text>
                              </View>
                            ) : null}

                            {/* Selection Checkmark */}
                            {isSelected && (
                              <View style={[styles.selectedCheckWrap, { backgroundColor: colors.primaryBlue }]}>
                                <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                              </View>
                            )}
                          </View>

                          <Text
                            style={[styles.placeName, { color: colors.textPrimary }]}
                            numberOfLines={1}
                          >
                            {place.name}
                          </Text>

                          {/* SubLocation or Distance */}
                          {(place.subLocation || place.distanceKm != null) ? (
                            <View style={styles.locationRow}>
                              <Ionicons name="location-outline" size={11} color={colors.textMuted} />
                              <Text style={[styles.locationText, { color: colors.textMuted }]} numberOfLines={1}>
                                {place.subLocation ?? `${place.distanceKm?.toFixed(1)} km away`}
                              </Text>
                            </View>
                          ) : null}

                          {/* Short Description */}
                          {place.description ? (
                            <Text
                              style={[styles.placeDescription, { color: colors.textSecondary }]}
                              numberOfLines={2}
                            >
                              {place.description}
                            </Text>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  {/* Replace Activity Action Button (Phase 3) */}
                  {selectedPlace && (
                    <View style={styles.replaceContainer}>
                      <TouchableOpacity
                        style={[
                          styles.replaceButton,
                          {
                            backgroundColor: isReplacing ? colors.cardBorder : colors.primaryBlue,
                          },
                        ]}
                        onPress={handleConfirmReplacement}
                        disabled={isReplacing}
                        activeOpacity={0.85}
                      >
                        {isReplacing ? (
                          <View style={styles.replaceBtnRow}>
                            <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 8 }} />
                            <Text style={styles.replaceButtonText}>Recalculating timeline & travel...</Text>
                          </View>
                        ) : (
                          <View style={styles.replaceBtnRow}>
                            <Ionicons name="swap-horizontal" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
                            <Text style={styles.replaceButtonText} numberOfLines={1}>
                              Replace Activity with {selectedPlace.name}
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* Suggested Action Chips */}
              <View style={styles.chipsSection}>
                <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
                  QUICK ACTIONS
                </Text>
                <View style={styles.chipsRow}>
                  {SUGGESTED_ACTION_CHIPS.map((chip) => (
                    <TouchableOpacity
                      key={chip.label}
                      style={[
                        styles.actionChip,
                        {
                          backgroundColor: colors.chipBg,
                          borderColor: colors.chipBorder,
                        },
                      ]}
                      onPress={() => handleChipPress(chip.label)}
                      disabled={isLoading}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={chip.icon}
                        size={13}
                        color={colors.accentIndigo}
                        style={{ marginRight: 5 }}
                      />
                      <Text style={[styles.actionChipText, { color: colors.chipText }]}>
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Custom Prompt Input Row */}
              <View style={styles.inputSection}>
                <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
                  CUSTOM REQUEST
                </Text>
                <View
                  style={[
                    styles.inputRow,
                    { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                  ]}
                >
                  <TextInput
                    style={[styles.textInput, { color: colors.textPrimary }]}
                    placeholder="How would you like to change this?"
                    placeholderTextColor={colors.textMuted}
                    value={customPrompt}
                    onChangeText={setCustomPrompt}
                    multiline={false}
                    returnKeyType="send"
                    editable={!isLoading}
                    onSubmitEditing={handleSendPrompt}
                  />

                  <TouchableOpacity
                    style={[
                      styles.sendBtn,
                      {
                        backgroundColor: customPrompt.trim() && !isLoading ? colors.primaryBlue : colors.cardBorder,
                      },
                    ]}
                    onPress={handleSendPrompt}
                    disabled={!customPrompt.trim() || isLoading}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="arrow-up"
                      size={16}
                      color={customPrompt.trim() && !isLoading ? '#FFFFFF' : colors.textMuted}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
    <ContextualCascadingConfirmationModal />
  </>
  );
}


const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  keyboardAvoid: {
    width: '100%',
  },
  panelContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 20,
  },
  scrollArea: {
    maxHeight: SCREEN_HEIGHT * 0.62,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sparkleIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  contextThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 10,
  },
  contextThumbFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  contextInfoCol: {
    flex: 1,
    justifyContent: 'center',
  },
  contextLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  contextLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  contextDayText: {
    fontSize: 10,
    fontWeight: '600',
  },
  contextTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  contextMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contextMetaText: {
    fontSize: 11,
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  aiResponseCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  aiLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  aiResponseText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '500',
  },
  suggestionsContainer: {
    marginBottom: 14,
  },
  suggestionsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  selectionHintText: {
    fontSize: 10,
    fontWeight: '600',
  },
  placeCard: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    gap: 10,
  },
  placeImage: {
    width: 68,
    height: 68,
    borderRadius: 10,
  },
  placeImageFallback: {
    width: 68,
    height: 68,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  placeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  selectedCheckWrap: {
    marginLeft: 'auto',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 3,
  },
  locationText: {
    fontSize: 11,
  },
  placeDescription: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  phaseNoticeText: {
    fontSize: 10,
    fontStyle: 'italic',
    marginTop: 4,
    marginBottom: 8,
  },
  chipsSection: {
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  inputSection: {
    marginBottom: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  replaceContainer: {
    marginTop: 8,
    marginBottom: 6,
  },
  replaceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  replaceBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  replaceButtonText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  conversationalActionContainer: {
    marginTop: 14,
    marginBottom: 8,
    gap: 10,
  },
  primaryActionBtn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  secondaryActionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
