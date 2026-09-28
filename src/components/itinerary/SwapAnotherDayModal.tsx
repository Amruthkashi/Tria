import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '../../stores/themeStore';
import { Colors } from '../../constants/theme';
import { SemiAiDayDto } from '@/services/tripApi';
import { isTransportActivity } from '@/services/timelineValidator';

/**
 * Checks whether an activity is an actual attraction/sightseeing place
 * (strictly excluding meals, hotels, transport, free time, and transit).
 */
export function isActualAttraction(act: any): boolean {
  if (!act) return false;
  if (isTransportActivity(act)) return false;

  const title = (act.title || act.name || '').toLowerCase();
  const cat = (act.category || act.genre || '').toLowerCase();
  const type = (act.type || act.activityType || '').toLowerCase();

  // Exclude Meals
  const mealKeywords = [
    'breakfast', 'lunch', 'dinner', 'cafe', 'café', 'restaurant',
    'dining', 'food', 'snack', 'brunch', 'supper', 'meal', 'bistro', 'buffet'
  ];
  if (mealKeywords.some((k) => title.includes(k) || cat.includes(k) || type.includes(k))) {
    return false;
  }

  // Exclude Hotels & Accommodations
  const hotelKeywords = [
    'hotel', 'resort', 'stay', 'check-in', 'check in', 'check-out',
    'check out', 'lodge', 'villa', 'hostel', 'accommodation', 'suites', 'inn'
  ];
  if (hotelKeywords.some((k) => title.includes(k) || cat.includes(k) || type.includes(k))) {
    return false;
  }

  // Exclude Free Time & Leisure
  const freeKeywords = [
    'free time', 'freetime', 'leisure', 'relax', 'open slot', 'free slot', 'unwind'
  ];
  if (freeKeywords.some((k) => title.includes(k) || cat.includes(k) || type.includes(k))) {
    return false;
  }

  // Exclude Flights & Transit
  const transitKeywords = [
    'flight', 'airport', 'terminal', 'boarding', 'transit', 'train',
    'station', 'arrival', 'departure', 'ferry', 'cruise'
  ];
  if (transitKeywords.some((k) => title.includes(k) || cat.includes(k) || type.includes(k))) {
    return false;
  }

  return true;
}

interface SwapAnotherDayModalProps {
  visible: boolean;
  activityTitle: string;
  currentDayNumber: number;
  allDays: SemiAiDayDto[];
  isSwapping?: boolean;
  onClose: () => void;
  onConfirmSwap: (targetDayNumber: number, targetSwapActivityId: string) => void;
}

export const SwapAnotherDayModal: React.FC<SwapAnotherDayModalProps> = ({
  visible,
  activityTitle,
  currentDayNumber,
  allDays,
  isSwapping = false,
  onClose,
  onConfirmSwap,
}) => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  const candidateDays = allDays.filter((d) => d.dayNumber !== currentDayNumber);
  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(
    candidateDays.length > 0 ? candidateDays[0].dayNumber : 1
  );
  const [selectedSwapActivityId, setSelectedSwapActivityId] = useState<string | null>(null);

  const targetDay = allDays.find((d) => d.dayNumber === selectedDayNumber);
  // Show ONLY actual attraction / place activities from target day
  const targetAttractions = (targetDay?.activities || []).filter(isActualAttraction);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.dialogContainer,
            {
              backgroundColor: theme.dialogBg,
              borderColor: theme.border,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
            <View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Swap to Another Day
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Exchange &quot;{activityTitle}&quot; with an attraction on another day
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Days List */}
          <ScrollView style={styles.dayList} contentContainerStyle={{ paddingVertical: 8 }}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              Step 1: Choose Target Day
            </Text>
            {candidateDays.map((day) => {
              const isSelected = day.dayNumber === selectedDayNumber;
              const attractionsCount = (day.activities || []).filter(isActualAttraction).length;

              return (
                <TouchableOpacity
                  key={day.dayNumber}
                  style={[
                    styles.dayItem,
                    {
                      backgroundColor: isSelected
                        ? isDark
                          ? 'rgba(99, 102, 241, 0.15)'
                          : '#EEF2FF'
                        : isDark
                        ? 'rgba(255, 255, 255, 0.04)'
                        : '#F8FAFC',
                      borderColor: isSelected
                        ? Colors.indigo
                        : theme.borderSubtle,
                    },
                  ]}
                  onPress={() => {
                    setSelectedDayNumber(day.dayNumber);
                    setSelectedSwapActivityId(null);
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.dayBadge,
                      {
                        backgroundColor: isSelected
                          ? Colors.indigo
                          : isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : '#E2E8F0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayBadgeText,
                        { color: isSelected ? '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      D{day.dayNumber}
                    </Text>
                  </View>

                  <View style={styles.dayDetails}>
                    <Text
                      style={[
                        styles.dayTitle,
                        {
                          color: isSelected ? theme.textPrimary : theme.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      Day {day.dayNumber}
                    </Text>
                    <Text style={[styles.daySubtitle, { color: theme.textMuted }]}>
                      {day.date ? `${day.date} • ` : ''}{attractionsCount} {attractionsCount === 1 ? 'attraction' : 'attractions'} available
                    </Text>
                  </View>

                  <Ionicons
                    name={
                      isSelected
                        ? 'radio-button-on'
                        : 'radio-button-off'
                    }
                    size={20}
                    color={isSelected ? Colors.indigo : theme.textMuted}
                  />
                </TouchableOpacity>
              );
            })}

            {/* Step 2: Choose Target Attraction */}
            <View style={styles.swapOptionContainer}>
              <Text style={[styles.sectionLabel, { color: theme.textSecondary, marginTop: 12 }]}>
                Step 2: Choose Attraction on Day {selectedDayNumber} to Swap
              </Text>

              {targetAttractions.length === 0 ? (
                <View style={[styles.emptyAttractionsBox, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC', borderColor: theme.borderSubtle }]}>
                  <Ionicons name="information-circle-outline" size={20} color={theme.textMuted} style={{ marginBottom: 6 }} />
                  <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', fontWeight: '500' }}>
                    No exchangeable attractions found on Day {selectedDayNumber}.
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11, textAlign: 'center', marginTop: 4 }}>
                    Meals, hotels, free time, and transit activities cannot be swapped.
                  </Text>
                </View>
              ) : (
                targetAttractions.map((act) => {
                  const isActSelected = selectedSwapActivityId === act.id;
                  const schedTime = act.startTime || (act as any).time || '';
                  const schedEnd = act.endTime || '';
                  const timeLabel = schedTime && schedEnd ? `${schedTime}–${schedEnd}` : schedTime || schedEnd || 'Scheduled';

                  return (
                    <TouchableOpacity
                      key={act.id}
                      style={[
                        styles.swapActItem,
                        {
                          backgroundColor: isActSelected
                            ? (isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF')
                            : (isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF'),
                          borderColor: isActSelected ? Colors.indigo : theme.borderSubtle,
                        },
                      ]}
                      onPress={() => setSelectedSwapActivityId(act.id)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={isActSelected ? 'radio-button-on' : 'radio-button-off'}
                        size={18}
                        color={isActSelected ? Colors.indigo : theme.textMuted}
                        style={{ marginRight: 10 }}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.swapActTime, { color: Colors.indigo, fontWeight: '700', marginBottom: 2 }]}>
                          {timeLabel}
                        </Text>
                        <Text style={[styles.swapActTitle, { color: theme.textPrimary, fontSize: 14, fontWeight: '600' }]} numberOfLines={2}>
                          {act.title}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
                  borderColor: theme.borderSubtle,
                },
              ]}
              onPress={onClose}
              activeOpacity={0.8}
              disabled={isSwapping}
            >
              <Text style={[styles.cancelBtnText, { color: theme.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: Colors.indigo,
                  opacity: (!selectedSwapActivityId || isSwapping) ? 0.5 : 1,
                },
              ]}
              onPress={() => {
                if (selectedSwapActivityId) {
                  onConfirmSwap(selectedDayNumber, selectedSwapActivityId);
                }
              }}
              activeOpacity={0.8}
              disabled={isSwapping || !selectedSwapActivityId}
            >
              {isSwapping ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmBtnText}>
                  Swap Attractions & Recalculate
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 13,
  },
  closeBtn: {
    padding: 4,
  },
  dayList: {
    maxHeight: 280,
    marginVertical: 10,
  },
  dayItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  dayBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  dayBadgeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dayDetails: {
    flex: 1,
    marginRight: 8,
  },
  dayTitle: {
    fontSize: 14,
    marginBottom: 2,
  },
  daySubtitle: {
    fontSize: 11,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1.6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  swapOptionContainer: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  swapActItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  swapActTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  swapActTime: {
    fontSize: 11,
    marginTop: 2,
  },
  emptyAttractionsBox: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
});
