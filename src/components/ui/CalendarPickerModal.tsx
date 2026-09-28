// src/components/ui/CalendarPickerModal.tsx
// Reusable modern calendar modal for selecting trip start and end dates

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '@/stores/themeStore';
import { toLocalDateString } from '@/services/dateUtils';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface CalendarPickerModalProps {
  visible: boolean;
  onClose: () => void;
  startDate: Date | null;
  endDate: Date | null;
  onSelectDates: (start: Date | null, end: Date | null, startStr?: string, endStr?: string) => void;
  accentColor?: string;
  title?: string;
  fixedDurationDays?: number;
}

export function CalendarPickerModal({
  visible,
  onClose,
  startDate,
  endDate,
  onSelectDates,
  accentColor = '#0284C7',
  title = 'Select travel dates',
  fixedDurationDays,
}: CalendarPickerModalProps) {
  const isDark = useThemeStore((s) => s.isDark);

  const [tempStart, setTempStart] = useState<Date | null>(startDate);
  const [tempEnd, setTempEnd] = useState<Date | null>(() => {
    if (fixedDurationDays && fixedDurationDays >= 1 && startDate) {
      return new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + fixedDurationDays - 1);
    }
    return endDate;
  });
  const [selectionMode, setSelectionMode] = useState<'start' | 'end'>('start');

  // Month starts on the selected start date or the current date (today)
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const base = startDate || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  useEffect(() => {
    if (visible) {
      setTempStart(startDate);
      if (fixedDurationDays && fixedDurationDays >= 1 && startDate) {
        setTempEnd(new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + fixedDurationDays - 1));
      } else {
        setTempEnd(endDate);
      }
      setSelectionMode('start');
      const base = startDate || new Date();
      setCalendarMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    }
  }, [visible, startDate, endDate, fixedDurationDays]);

  const dateOnly = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  const sameDay = (a?: Date | null, b?: Date | null) => {
    if (!a || !b) return false;
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  };

  const formatFullDate = (d: Date) => {
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const numberOfDays = useMemo(() => {
    if (!tempStart || !tempEnd) return null;
    const diff = dateOnly(tempEnd) - dateOnly(tempStart);
    if (diff < 0) return null;
    return Math.round(diff / (1000 * 60 * 60 * 24)) + 1;
  }, [tempStart, tempEnd]);

  const getCalendarDays = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const previousMonthDays = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
    const days = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNumber = i - firstDay + 1;
      let date: Date;
      let currentMonth = true;

      if (dayNumber <= 0) {
        date = new Date(year, month - 1, previousMonthDays + dayNumber);
        currentMonth = false;
      } else if (dayNumber > daysInMonth) {
        date = new Date(year, month + 1, dayNumber - daysInMonth);
        currentMonth = false;
      } else {
        date = new Date(year, month, dayNumber);
      }

      days.push({ date, currentMonth });
    }

    return days;
  };

  const goToPreviousMonth = () => {
    setCalendarMonth(
      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
    );
  };

  const goToNextMonth = () => {
    setCalendarMonth(
      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
    );
  };

  const handleDatePress = (date: Date) => {
    if (fixedDurationDays && fixedDurationDays >= 1) {
      const calculatedEnd = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + fixedDurationDays - 1
      );
      setTempStart(date);
      setTempEnd(calculatedEnd);
      onSelectDates(
        date,
        calculatedEnd,
        toLocalDateString(date),
        toLocalDateString(calculatedEnd)
      );
      setTimeout(() => {
        onClose();
      }, 200);
      return;
    }

    if (selectionMode === 'start') {
      setTempStart(date);
      if (tempEnd && dateOnly(tempEnd) < dateOnly(date)) {
        setTempEnd(null);
      }
      setSelectionMode('end');
      return;
    }

    // End date mode
    if (tempStart && dateOnly(date) < dateOnly(tempStart)) {
      setTempStart(date);
      setTempEnd(null);
      setSelectionMode('end');
      return;
    }

    setTempEnd(date);
    // Auto apply on completing range
    onSelectDates(
      tempStart,
      date,
      tempStart ? toLocalDateString(tempStart) : undefined,
      toLocalDateString(date)
    );
    setTimeout(() => {
      onClose();
    }, 200);
  };

  const handleApply = () => {
    if (fixedDurationDays && fixedDurationDays >= 1 && tempStart) {
      const calculatedEnd = new Date(
        tempStart.getFullYear(),
        tempStart.getMonth(),
        tempStart.getDate() + fixedDurationDays - 1
      );
      onSelectDates(
        tempStart,
        calculatedEnd,
        toLocalDateString(tempStart),
        toLocalDateString(calculatedEnd)
      );
      onClose();
      return;
    }

    onSelectDates(
      tempStart,
      tempEnd,
      tempStart ? toLocalDateString(tempStart) : undefined,
      tempEnd ? toLocalDateString(tempEnd) : undefined
    );
    onClose();
  };

  const calendarDays = getCalendarDays();
  const cardBg = isDark ? '#101726' : '#FFFFFF';
  const textPrimary = isDark ? '#F1F5F9' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const borderColor = isDark ? '#1E293B' : '#E2E8F0';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          <BlurView
            intensity={40}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        </Pressable>

        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: textPrimary }]}>{title}</Text>
              <Text style={[styles.subtitle, { color: textSecondary }]}>
                {fixedDurationDays && fixedDurationDays >= 1
                  ? fixedDurationDays === 1
                    ? 'Tap a date for 1-day package'
                    : `Tap a start date (${fixedDurationDays} days)`
                  : selectionMode === 'start'
                  ? 'Tap a date for trip start'
                  : 'Tap a date for trip end'}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' },
              ]}
              onPress={onClose}
            >
              <Ionicons name="close" size={19} color={textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Selected Date Summary Box */}
          <View
            style={[
              styles.summaryBox,
              {
                backgroundColor: isDark ? 'rgba(2, 132, 199, 0.12)' : '#F0F9FF',
                borderColor: isDark ? 'rgba(2, 132, 199, 0.25)' : '#BAE6FD',
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => setSelectionMode('start')}
              style={[
                styles.dateChip,
                selectionMode === 'start' && styles.dateChipActive,
              ]}
            >
              <Text style={[styles.chipLabel, { color: accentColor }]}>START</Text>
              <Text style={[styles.chipValue, { color: textPrimary }]}>
                {tempStart ? formatFullDate(tempStart) : 'Select date'}
              </Text>
            </TouchableOpacity>

            <Ionicons name="arrow-forward" size={16} color={accentColor} />

            <TouchableOpacity
              onPress={() => setSelectionMode('end')}
              style={[
                styles.dateChip,
                selectionMode === 'end' && styles.dateChipActive,
              ]}
            >
              <Text style={[styles.chipLabel, { color: accentColor }]}>END</Text>
              <Text style={[styles.chipValue, { color: textPrimary }]}>
                {tempEnd ? formatFullDate(tempEnd) : 'Select date'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Month Header */}
          <View style={styles.monthHeader}>
            <TouchableOpacity
              style={[
                styles.monthNavBtn,
                { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
              ]}
              onPress={goToPreviousMonth}
            >
              <Ionicons name="chevron-back" size={17} color={textPrimary} />
            </TouchableOpacity>

            <Text style={[styles.monthText, { color: textPrimary }]}>
              {MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
            </Text>

            <TouchableOpacity
              style={[
                styles.monthNavBtn,
                { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' },
              ]}
              onPress={goToNextMonth}
            >
              <Ionicons name="chevron-forward" size={17} color={textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Weekday Row */}
          <View style={styles.weekRow}>
            {WEEK_DAYS.map((day, idx) => (
              <Text key={`${day}-${idx}`} style={[styles.weekDayText, { color: textSecondary }]}>
                {day}
              </Text>
            ))}
          </View>

          {/* Calendar Grid */}
          <View style={styles.grid}>
            {calendarDays.map(({ date, currentMonth }, index) => {
              const isStart = sameDay(date, tempStart);
              const isEnd = sameDay(date, tempEnd);
              const inRange =
                tempStart &&
                tempEnd &&
                dateOnly(date) >= dateOnly(tempStart) &&
                dateOnly(date) <= dateOnly(tempEnd);

              return (
                <TouchableOpacity
                  key={`${date.toISOString()}-${index}`}
                  activeOpacity={0.75}
                  onPress={() => handleDatePress(date)}
                  style={[
                    styles.dayCell,
                    inRange && {
                      backgroundColor: isDark
                        ? 'rgba(2, 132, 199, 0.22)'
                        : '#E0F2FE',
                    },
                    isStart && {
                      backgroundColor: accentColor,
                      borderTopLeftRadius: 18,
                      borderBottomLeftRadius: 18,
                    },
                    isEnd && {
                      backgroundColor: accentColor,
                      borderTopRightRadius: 18,
                      borderBottomRightRadius: 18,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayCellText,
                      { color: textPrimary },
                      !currentMonth && { opacity: 0.28 },
                      inRange && { color: isDark ? '#38BDF8' : '#0369A1', fontWeight: '700' },
                      (isStart || isEnd) && { color: '#FFFFFF', fontWeight: '800' },
                    ]}
                  >
                    {date.getDate()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Footer actions */}
          <View style={styles.footer}>
            {numberOfDays ? (
              <View
                style={[
                  styles.durationBadge,
                  { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
                ]}
              >
                <Ionicons name="calendar-outline" size={14} color={accentColor} />
                <Text style={[styles.durationText, { color: textPrimary }]}>
                  {numberOfDays} {numberOfDays === 1 ? 'Day' : 'Days'}
                </Text>
              </View>
            ) : (
              <View />
            )}

            <TouchableOpacity
              style={[
                styles.applyBtn,
                {
                  backgroundColor: accentColor,
                  opacity: tempStart && tempEnd ? 1 : 0.6,
                },
              ]}
              disabled={!tempStart || !tempEnd}
              onPress={handleApply}
            >
              <Text style={styles.applyBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 26, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  card: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 25,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  dateChip: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  dateChipActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
  },
  chipLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  chipValue: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: {
    fontSize: 15,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 6,
  },
  weekDayText: {
    width: 38,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  dayCell: {
    width: '14.28%',
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  dayCellText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(150, 150, 150, 0.15)',
  },
  durationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  durationText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  applyBtn: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 12,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
