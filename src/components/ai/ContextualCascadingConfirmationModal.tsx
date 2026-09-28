import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { useThemeStore } from '@/stores/themeStore';
import { useContextualAiStore } from '@/stores/contextualAiStore';
import type { ActivityImpactDetailDto } from '@/services/tripApi';

export const ContextualCascadingConfirmationModal: React.FC = () => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  const isVisible = useContextualAiStore((s) => s.isImpactConfirmationVisible);
  const impact = useContextualAiStore((s) => s.pendingImpact);
  const activeContext = useContextualAiStore((s) => s.activeContext);
  const isReplacing = useContextualAiStore((s) => s.isReplacing);
  const pendingActionType = useContextualAiStore((s) => s.pendingActionType);
  const confirmPendingReplacement = useContextualAiStore((s) => s.confirmPendingReplacement);
  const cancelPendingReplacement = useContextualAiStore((s) => s.cancelPendingReplacement);
  const chooseAnotherPlace = useContextualAiStore((s) => s.chooseAnotherPlace);

  if (!isVisible || !impact) return null;

  const affectedCount = impact.affectedActivities?.length || 0;
  const isValid = impact.isResultingDayValid;
  const warnings = !isValid && impact.reason ? [impact.reason] : [];

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="fade"
      onRequestClose={cancelPendingReplacement}
    >
      <View style={[styles.backdrop, { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.75)' : 'rgba(15, 23, 42, 0.5)' }]}>
        <View style={[styles.container, { backgroundColor: theme.dialogBg, borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : theme.border }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={[styles.iconWrap, !isValid && styles.iconWrapWarning]}>
              <Ionicons
                name={isValid ? 'calendar-outline' : 'warning-outline'}
                size={22}
                color={isValid ? Colors.secondary : Colors.gold}
              />
            </View>
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Timeline Adjustment</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {affectedCount} {affectedCount === 1 ? 'activity' : 'activities'} will be updated
              </Text>
            </View>
            <TouchableOpacity
              onPress={cancelPendingReplacement}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Impact Summary Note */}
          {!!impact.userImpactMessage && (
            <View style={[styles.summaryBox, !isValid && styles.summaryBoxWarning]}>
              <Ionicons
                name={isValid ? 'information-circle' : 'alert-circle'}
                size={18}
                color={isValid ? Colors.secondary : Colors.gold}
                style={styles.summaryIcon}
              />
              <Text style={[styles.summaryText, { color: theme.textPrimary }]}>{impact.userImpactMessage}</Text>
            </View>
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <View style={styles.warningList}>
              {warnings.map((w: string, idx: number) => (
                <View key={idx} style={styles.warningItem}>
                  <Ionicons name="alert" size={14} color={Colors.error} />
                  <Text style={styles.warningText}>{w}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Affected Activities Scroll */}
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>Adjustments to your day</Text>
          <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
            {impact.affectedActivities.map((act: ActivityImpactDetailDto) => {
              const isDirect = act.activityId === activeContext?.id;
              const hasTimeShift = act.oldStartTime !== act.newStartTime;
              const hasTravelShift =
                act.oldTravelMinutes !== undefined &&
                act.newTravelMinutes !== undefined &&
                act.oldTravelMinutes !== act.newTravelMinutes;
              const relocationNote = act.note || (act.relocatedVenueName ? `Relocating to ${act.relocatedVenueName}` : null);

              let badgeText = 'Rescheduled';
              let badgeStyle: ViewStyle = styles.adjustedBadge;
              let badgeTextStyle: TextStyle = styles.adjustedBadgeText;

              if (act.isDependentRelocation) {
                badgeText = 'Relocated';
                badgeStyle = styles.relocatedBadge;
                badgeTextStyle = styles.relocatedBadgeText;
              } else if (isDirect) {
                if (pendingActionType === 'remove' || act.note?.toLowerCase().includes('remove')) {
                  badgeText = 'Removed';
                  badgeStyle = styles.removedBadge;
                  badgeTextStyle = styles.removedBadgeText;
                } else if (pendingActionType === 'free_time' || act.note?.toLowerCase().includes('free time')) {
                  badgeText = 'Free Time';
                  badgeStyle = styles.freeTimeBadge;
                  badgeTextStyle = styles.freeTimeBadgeText;
                } else {
                  badgeText = 'Replaced';
                  badgeStyle = styles.replacedBadge;
                  badgeTextStyle = styles.replacedBadgeText;
                }
              }

              return (
                <View
                  key={act.activityId}
                  style={[
                    styles.activityCard,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : '#F8FAFC',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.06)' : theme.border,
                    },
                  ]}
                >
                  <View style={styles.activityHeader}>
                    <Text style={[styles.activityTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                      {act.title}
                    </Text>
                    <View style={badgeStyle}>
                      <Text style={badgeTextStyle}>{badgeText}</Text>
                    </View>
                  </View>

                  <View style={styles.detailRow}>
                    <Ionicons name="time-outline" size={14} color={theme.textSecondary} />
                    <Text style={[styles.detailText, { color: theme.textSecondary }]}>
                      {hasTimeShift ? (
                        <>
                          <Text style={[styles.strikethrough, { color: theme.textMuted }]}>{act.oldStartTime}</Text>
                          {' → '}
                          <Text style={[styles.boldTime, { color: theme.textPrimary }]}>{act.newStartTime}</Text>
                        </>
                      ) : (
                        act.newStartTime
                      )}
                    </Text>

                    {hasTravelShift && (
                      <View style={styles.travelPill}>
                        <Ionicons name="car-outline" size={12} color={Colors.secondary} />
                        <Text style={styles.travelPillText}>
                          {act.oldTravelMinutes}m → {act.newTravelMinutes}m
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Dependent Relocation Note */}
                  {act.isDependentRelocation && !!relocationNote && (
                    <View style={styles.dependentNoteBox}>
                      <Ionicons name="restaurant-outline" size={13} color={Colors.gold} />
                      <Text style={styles.dependentNoteText}>{relocationNote}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={[styles.applyButton, !isValid && styles.applyButtonDisabled]}
              onPress={confirmPendingReplacement}
              disabled={isReplacing || !isValid}
            >
              {isReplacing ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-sharp" size={18} color="#fff" />
                  <Text style={styles.applyButtonText}>Apply Changes</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.secondaryActions}>
              {pendingActionType !== 'remove' && pendingActionType !== 'free_time' && (
                <TouchableOpacity
                  style={[styles.chooseAnotherButton, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9' }]}
                  onPress={chooseAnotherPlace}
                  disabled={isReplacing}
                >
                  <Ionicons name="swap-horizontal" size={15} color={theme.textPrimary} />
                  <Text style={[styles.chooseAnotherButtonText, { color: theme.textPrimary }]}>Choose Another Place</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={cancelPendingReplacement}
                disabled={isReplacing}
              >
                <Text style={[styles.cancelButtonText, { color: theme.textMuted }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 180, 216, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconWrapWarning: {
    backgroundColor: 'rgba(255, 209, 102, 0.15)',
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 13,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  summaryBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(0, 180, 216, 0.1)',
    borderColor: 'rgba(0, 180, 216, 0.3)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  summaryBoxWarning: {
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    borderColor: 'rgba(255, 209, 102, 0.3)',
  },
  summaryIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  summaryText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.dark.textPrimary,
  },
  warningList: {
    marginBottom: 12,
  },
  warningItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  warningText: {
    fontSize: 12,
    color: Colors.error,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.dark.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  scrollArea: {
    maxHeight: 220,
    marginBottom: 16,
  },
  activityCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    padding: 12,
    marginBottom: 8,
  },
  activityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
    marginRight: 8,
  },
  replacedBadge: {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  replacedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  removedBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  removedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.error,
  },
  freeTimeBadge: {
    backgroundColor: 'rgba(6, 214, 160, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  freeTimeBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.success,
  },
  relocatedBadge: {
    backgroundColor: 'rgba(255, 209, 102, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  relocatedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.gold,
  },
  adjustedBadge: {
    backgroundColor: 'rgba(0, 180, 216, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adjustedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.secondary,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 13,
    color: Colors.dark.textSecondary,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
    color: Colors.dark.textMuted,
  },
  boldTime: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  travelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 180, 216, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 8,
  },
  travelPillText: {
    fontSize: 11,
    color: Colors.secondary,
    fontWeight: '500',
  },
  dependentNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: 'rgba(255, 209, 102, 0.1)',
    padding: 6,
    borderRadius: 6,
  },
  dependentNoteText: {
    fontSize: 12,
    color: Colors.gold,
    flex: 1,
  },
  actionsContainer: {
    gap: 10,
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },
  applyButtonDisabled: {
    opacity: 0.5,
  },
  applyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  secondaryActions: {
    flexDirection: 'row',
    gap: 8,
  },
  chooseAnotherButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 11,
    borderRadius: 10,
    gap: 6,
  },
  chooseAnotherButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.dark.textPrimary,
  },
  cancelButton: {
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.dark.textMuted,
  },
});
