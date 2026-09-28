// src/components/ai/AiRefinementSheet.tsx
// TRIA AI Mode "Ask AI" Conversational Itinerary Refinement Bottom Sheet Modal
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '@/stores/themeStore';
import { useAiRefinementStore } from '@/stores/aiRefinementStore';
import { useAiModeStore } from '@/stores/aiModeStore';
import { useSemiAiStore } from '@/stores/semiAiStore';
import type { SemiAiGenerationResponse } from '@/services/tripApi';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface AiRefinementSheetProps {
  tripId: string;
  totalDays: number;
  currentDayNumber: number;
  onItineraryUpdated: (updatedItinerary: SemiAiGenerationResponse) => void;
}

export function AiRefinementSheet({
  tripId,
  totalDays,
  currentDayNumber,
  onItineraryUpdated,
}: AiRefinementSheetProps) {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();

  const isSheetOpen = useAiRefinementStore((s) => s.isSheetOpen);
  const closeSheet = useAiRefinementStore((s) => s.closeSheet);
  const isLoading = useAiRefinementStore((s) => s.isLoading);
  const error = useAiRefinementStore((s) => s.error);
  const clearError = useAiRefinementStore((s) => s.clearError);
  const userPrompt = useAiRefinementStore((s) => s.userPrompt);
  const setUserPrompt = useAiRefinementStore((s) => s.setUserPrompt);
  const targetDayNumber = useAiRefinementStore((s) => s.targetDayNumber);
  const setTargetDayNumber = useAiRefinementStore((s) => s.setTargetDayNumber);
  const lastExplanation = useAiRefinementStore((s) => s.lastExplanation);
  const lastChangesSummary = useAiRefinementStore((s) => s.lastChangesSummary);
  const previousItinerary = useAiRefinementStore((s) => s.previousItinerary);
  const executeRefinement = useAiRefinementStore((s) => s.executeRefinement);
  const undoLastRefinement = useAiRefinementStore((s) => s.undoLastRefinement);

  const tripContext = useAiModeStore((s) => s.tripContext);
  const currentItinerary = useSemiAiStore((s) => s.generatedItinerary);

  // Default target day to current day if null
  const activeTargetDay = targetDayNumber || currentDayNumber;

  // Theming
  const colors = {
    overlay: isDark ? 'rgba(5, 8, 18, 0.78)' : 'rgba(15, 23, 42, 0.55)',
    card: isDark ? '#111827' : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0',
    headerBg: isDark ? '#1F2937' : '#F8FAFC',
    textPrimary: isDark ? '#F9FAFB' : '#0F172A',
    textSecondary: isDark ? '#9CA3AF' : '#64748B',
    textMuted: isDark ? '#6B7280' : '#94A3B8',
    inputBg: isDark ? '#1F2937' : '#F1F5F9',
    inputBorder: isDark ? '#374151' : '#E2E8F0',
    primaryIndigo: isDark ? '#6366F1' : '#4F46E5',
    accentPastel: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
    chipBg: isDark ? '#1F2937' : '#F1F5F9',
    chipBorder: isDark ? '#374151' : '#E2E8F0',
    chipSelectedBg: isDark ? 'rgba(99, 102, 241, 0.25)' : '#EEF2FF',
    chipSelectedBorder: isDark ? '#818CF8' : '#6366F1',
    chipSelectedText: isDark ? '#C7D2FE' : '#4338CA',
    successBg: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
    successBorder: isDark ? 'rgba(16, 185, 129, 0.3)' : '#A7F3D0',
    successText: '#10B981',
    errorBg: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
    errorBorder: isDark ? 'rgba(239, 68, 68, 0.3)' : '#FECACA',
    errorText: '#EF4444',
  };

  // Contextual suggested prompt chips
  const suggestions = [
    `Make Day ${activeTargetDay} more relaxed`,
    'Remove shopping',
    'Add a sunset experience',
    'Give me more free time',
    'Add more beaches',
    `Move an activity to Day ${activeTargetDay === totalDays ? 1 : activeTargetDay + 1}`,
  ];

  const handleSend = async (promptToSend?: string) => {
    const text = (promptToSend || userPrompt).trim();
    if (!text || isLoading || !currentItinerary) return;

    if (promptToSend) {
      setUserPrompt(promptToSend);
    }

    const updated = await executeRefinement(tripId, currentItinerary, tripContext);
    if (updated) {
      onItineraryUpdated(updated);
      useSemiAiStore.getState().setGeneratedItinerary(updated);
    }
  };

  const handleUndo = async () => {
    if (!previousItinerary || isLoading) return;

    const reverted = await undoLastRefinement(tripId);
    if (reverted) {
      onItineraryUpdated(reverted);
      useSemiAiStore.getState().setGeneratedItinerary(reverted);
    }
  };

  return (
    <Modal
      visible={isSheetOpen}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!isLoading) closeSheet();
      }}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}
        >
          <View
            style={[
              styles.sheetContainer,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorder,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
          >
            {/* Grab Bar */}
            <View style={styles.grabBarWrapper}>
              <View style={[styles.grabBar, { backgroundColor: colors.textMuted }]} />
            </View>

            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <View style={[styles.sparkleIconBox, { backgroundColor: colors.accentPastel }]}>
                  <Ionicons name="sparkles" size={18} color={colors.primaryIndigo} />
                </View>
                <View>
                  <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Ask AI</Text>
                  <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
                    Tell me what you'd like to change.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: colors.inputBg }]}
                onPress={closeSheet}
                disabled={isLoading}
                activeOpacity={0.7}
                hitSlop={12}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scrollArea}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Day Scope Selector */}
              <View style={styles.scopeSection}>
                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>FOCUS SCOPE</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scopePillsRow}>
                  <TouchableOpacity
                    style={[
                      styles.scopePill,
                      {
                        backgroundColor: targetDayNumber === null ? colors.chipSelectedBg : colors.chipBg,
                        borderColor: targetDayNumber === null ? colors.chipSelectedBorder : colors.chipBorder,
                      },
                    ]}
                    onPress={() => setTargetDayNumber(null)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="globe-outline"
                      size={13}
                      color={targetDayNumber === null ? colors.chipSelectedText : colors.textSecondary}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[
                        styles.scopePillText,
                        {
                          color: targetDayNumber === null ? colors.chipSelectedText : colors.textSecondary,
                          fontWeight: targetDayNumber === null ? '700' : '500',
                        },
                      ]}
                    >
                      Whole Trip
                    </Text>
                  </TouchableOpacity>

                  {Array.from({ length: totalDays }, (_, i) => i + 1).map((dNum) => {
                    const isSelected = targetDayNumber === dNum;
                    return (
                      <TouchableOpacity
                        key={`scope-day-${dNum}`}
                        style={[
                          styles.scopePill,
                          {
                            backgroundColor: isSelected ? colors.chipSelectedBg : colors.chipBg,
                            borderColor: isSelected ? colors.chipSelectedBorder : colors.chipBorder,
                          },
                        ]}
                        onPress={() => setTargetDayNumber(dNum)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.scopePillText,
                            {
                              color: isSelected ? colors.chipSelectedText : colors.textSecondary,
                              fontWeight: isSelected ? '700' : '500',
                            },
                          ]}
                        >
                          Day {dNum}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Suggestions */}
              <View style={styles.suggestionsSection}>
                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>SUGGESTED REQUESTS</Text>
                <View style={styles.suggestionsGrid}>
                  {suggestions.map((suggestion, idx) => (
                    <TouchableOpacity
                      key={`sug-${idx}`}
                      style={[
                        styles.suggestionChip,
                        { backgroundColor: colors.chipBg, borderColor: colors.chipBorder },
                      ]}
                      onPress={() => handleSend(suggestion)}
                      disabled={isLoading}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.suggestionChipText, { color: colors.textPrimary }]}>
                        {suggestion}
                      </Text>
                      <Ionicons name="arrow-forward-outline" size={13} color={colors.primaryIndigo} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Error Banner */}
              {error && (
                <View style={[styles.alertBanner, { backgroundColor: colors.errorBg, borderColor: colors.errorBorder }]}>
                  <Ionicons name="alert-circle" size={18} color={colors.errorText} style={{ marginRight: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.alertText, { color: colors.errorText }]}>{error}</Text>
                  </View>
                  <TouchableOpacity onPress={clearError} hitSlop={10}>
                    <Ionicons name="close" size={16} color={colors.errorText} />
                  </TouchableOpacity>
                </View>
              )}

              {/* Feedback / Explanation Box */}
              {lastExplanation && !isLoading && (
                <View style={[styles.explanationCard, { backgroundColor: colors.accentPastel, borderColor: colors.chipSelectedBorder }]}>
                  <View style={styles.explanationHeader}>
                    <Ionicons name="sparkles" size={15} color={colors.primaryIndigo} style={{ marginRight: 6 }} />
                    <Text style={[styles.explanationTitle, { color: colors.primaryIndigo }]}>AI Update</Text>
                  </View>
                  <Text style={[styles.explanationBody, { color: colors.textPrimary }]}>
                    {lastExplanation}
                  </Text>

                  {lastChangesSummary.length > 0 && (
                    <View style={styles.summaryList}>
                      {lastChangesSummary.map((item, sIdx) => (
                        <View key={`sum-${sIdx}`} style={styles.summaryItem}>
                          <Text style={[styles.summaryBullet, { color: colors.primaryIndigo }]}>•</Text>
                          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>{item}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Single-Step Undo Action */}
                  {previousItinerary && (
                    <TouchableOpacity
                      style={[styles.undoBtn, { borderColor: colors.primaryIndigo }]}
                      onPress={handleUndo}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="arrow-undo-outline" size={14} color={colors.primaryIndigo} style={{ marginRight: 4 }} />
                      <Text style={[styles.undoBtnText, { color: colors.primaryIndigo }]}>Undo this change</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </ScrollView>

            {/* Input & Send Action Bar */}
            <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.cardBorder }]}>
              <View style={[styles.inputWrapper, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                <TextInput
                  style={[styles.textInput, { color: colors.textPrimary }]}
                  placeholder={
                    targetDayNumber
                      ? `Ask AI to adjust Day ${targetDayNumber}...`
                      : 'Type your request (e.g. Move Fort Aguada to Day 5)...'
                  }
                  placeholderTextColor={colors.textMuted}
                  value={userPrompt}
                  onChangeText={setUserPrompt}
                  multiline
                  maxLength={300}
                  editable={!isLoading}
                />
                {userPrompt.length > 0 && !isLoading && (
                  <TouchableOpacity
                    style={styles.clearInputBtn}
                    onPress={() => setUserPrompt('')}
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor:
                      userPrompt.trim().length === 0 || isLoading ? colors.inputBorder : colors.primaryIndigo,
                  },
                ]}
                onPress={() => handleSend()}
                disabled={userPrompt.trim().length === 0 || isLoading}
                activeOpacity={0.8}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="send" size={16} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>

            {isLoading && (
              <View style={styles.loadingFooter}>
                <ActivityIndicator size="small" color={colors.primaryIndigo} style={{ marginRight: 8 }} />
                <Text style={[styles.loadingFooterText, { color: colors.textSecondary }]}>
                  AI is updating your itinerary...
                </Text>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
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
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: Dimensions.get('window').height * 0.88,
  },
  grabBarWrapper: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  grabBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    opacity: 0.4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sparkleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    maxHeight: 380,
    paddingHorizontal: 20,
  },
  scopeSection: {
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  scopePillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 2,
  },
  scopePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  scopePillText: {
    fontSize: 12,
  },
  suggestionsSection: {
    marginBottom: 14,
  },
  suggestionsGrid: {
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  suggestionChipText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  explanationCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  explanationTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  explanationBody: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  summaryList: {
    gap: 4,
    marginBottom: 10,
  },
  summaryItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  summaryBullet: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: -1,
  },
  summaryText: {
    fontSize: 12,
    lineHeight: 16,
    flex: 1,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 4,
  },
  undoBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
    borderTopWidth: 1,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 44,
    maxHeight: 100,
  },
  textInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 8,
  },
  clearInputBtn: {
    padding: 4,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
  },
  loadingFooterText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
