// src/components/ui/TimelineTimeSelector.tsx
// Interactive Timeline Time Selector with AM/PM, Hour/Minute steppers & Timeline Ribbon (No Typing!)

import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '@/stores/themeStore';
import {
  parseTimeToMinutes,
  minutesToTimeString,
  snapTo15Minutes,
} from '@/services/timelineValidator';

interface TimelineTimeSelectorProps {
  value: string; // e.g. "10:00 AM"
  onChange: (timeString: string) => void;
  label?: string;
  durationMinutes?: number;
}

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES = [0, 15, 30, 45];

const TIMELINE_PRESETS = [
  '08:00 AM',
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '01:00 PM',
  '01:30 PM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM',
  '05:30 PM',
  '06:00 PM',
  '06:30 PM',
  '07:00 PM',
  '07:30 PM',
  '08:00 PM',
  '08:30 PM',
  '09:00 PM',
  '09:30 PM',
  '10:00 PM',
  '10:30 PM',
  '11:00 PM',
];

export function TimelineTimeSelector({
  value,
  onChange,
  label = 'SELECT VISIT TIME',
  durationMinutes,
}: TimelineTimeSelectorProps) {
  const isDark = useThemeStore((s) => s.isDark);

  // Parse current value
  const parsed = useMemo(() => {
    const totalMin = parseTimeToMinutes(value || '10:00 AM');
    const wrapped = ((totalMin % 1440) + 1440) % 1440;
    let h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    const isPM = h >= 12;
    if (h === 0) h = 12;
    if (h > 12) h -= 12;

    // Snap minute to nearest in [0, 15, 30, 45]
    const snappedM = Math.round(m / 15) * 15;
    const cleanM = snappedM === 60 ? 45 : snappedM;

    return {
      hour: h,
      minute: cleanM,
      isPM,
      totalMinutes: totalMin,
    };
  }, [value]);

  const updateTime = (hour: number, minute: number, isPM: boolean) => {
    let militaryHour = hour;
    if (isPM && militaryHour !== 12) militaryHour += 12;
    if (!isPM && militaryHour === 12) militaryHour = 0;
    const total = militaryHour * 60 + minute;
    onChange(minutesToTimeString(total));
  };

  const handleShiftMinutes = (delta: number) => {
    const currentMin = parseTimeToMinutes(value);
    const shifted = snapTo15Minutes(currentMin + delta);
    onChange(minutesToTimeString(shifted));
  };

  const colors = {
    cardBg: isDark ? '#141E33' : '#F8FAFC',
    border: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
    textPrimary: isDark ? '#E2E8F0' : '#1E293B',
    textSecondary: isDark ? '#8A99AD' : '#64748B',
    accent: '#1d4c7d',
    activeBg: isDark ? '#1d4c7d' : '#1d4c7d',
    activeText: '#FFFFFF',
    inactiveBg: isDark ? 'rgba(255, 255, 255, 0.05)' : '#FFFFFF',
    ribbonActiveBg: isDark ? 'rgba(29, 76, 125, 0.35)' : '#E0EDF8',
  };

  const endTimeString = useMemo(() => {
    if (!durationMinutes) return null;
    const start = parseTimeToMinutes(value);
    return minutesToTimeString(start + durationMinutes);
  }, [value, durationMinutes]);

  return (
    <View style={[styles.container, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
      {/* HEADER WITH ACTIVE TIME BADGE */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
          {endTimeString ? (
            <Text style={[styles.subFormula, { color: isDark ? '#93C5FD' : colors.accent }]}>
              {value} ➔ {endTimeString} ({durationMinutes}m)
            </Text>
          ) : (
            <Text style={[styles.activeTimeLarge, { color: colors.textPrimary }]}>{value}</Text>
          )}
        </View>

        {/* QUICK -15m / +15m STEPPERS */}
        <View style={styles.stepperWrap}>
          <TouchableOpacity
            style={[styles.stepperBtn, { backgroundColor: colors.inactiveBg, borderColor: colors.border }]}
            onPress={() => handleShiftMinutes(-15)}
            activeOpacity={0.7}
          >
            <Ionicons name="remove" size={14} color={colors.textPrimary} />
            <Text style={[styles.stepperText, { color: colors.textPrimary }]}>15m</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.stepperBtn, { backgroundColor: colors.inactiveBg, borderColor: colors.border }]}
            onPress={() => handleShiftMinutes(15)}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={14} color={colors.textPrimary} />
            <Text style={[styles.stepperText, { color: colors.textPrimary }]}>15m</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 1. HORIZONTAL TIMELINE RIBBON */}
      <View style={{ marginTop: 8, marginBottom: 12 }}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>TIMELINE SLOTS</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.ribbonScroll}
        >
          {TIMELINE_PRESETS.map((preset) => {
            const isSelected = value === preset;
            return (
              <TouchableOpacity
                key={preset}
                style={[
                  styles.ribbonPill,
                  { backgroundColor: colors.inactiveBg, borderColor: colors.border },
                  isSelected && {
                    backgroundColor: colors.activeBg,
                    borderColor: colors.accent,
                  },
                ]}
                onPress={() => onChange(preset)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.ribbonPillText,
                    { color: colors.textPrimary },
                    isSelected && { color: colors.activeText, fontWeight: '800' },
                  ]}
                >
                  {preset}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 2. AM / PM TOGGLE & MINUTE SELECTOR */}
      <View style={styles.midRow}>
        {/* AM / PM Segment */}
        <View style={styles.amPmSegment}>
          <TouchableOpacity
            style={[
              styles.periodBtn,
              !parsed.isPM
                ? { backgroundColor: colors.activeBg }
                : { backgroundColor: colors.inactiveBg, borderColor: colors.border },
            ]}
            onPress={() => updateTime(parsed.hour, parsed.minute, false)}
          >
            <Text style={[styles.periodText, { color: !parsed.isPM ? '#FFFFFF' : colors.textSecondary }]}>
              AM
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.periodBtn,
              parsed.isPM
                ? { backgroundColor: colors.activeBg }
                : { backgroundColor: colors.inactiveBg, borderColor: colors.border },
            ]}
            onPress={() => updateTime(parsed.hour, parsed.minute, true)}
          >
            <Text style={[styles.periodText, { color: parsed.isPM ? '#FFFFFF' : colors.textSecondary }]}>
              PM
            </Text>
          </TouchableOpacity>
        </View>

        {/* Minute Selectors (00, 15, 30, 45) */}
        <View style={styles.minutesRow}>
          {MINUTES.map((m) => {
            const isSelected = parsed.minute === m;
            return (
              <TouchableOpacity
                key={m}
                style={[
                  styles.minutePill,
                  { backgroundColor: colors.inactiveBg, borderColor: colors.border },
                  isSelected && { backgroundColor: colors.activeBg, borderColor: colors.accent },
                ]}
                onPress={() => updateTime(parsed.hour, m, parsed.isPM)}
              >
                <Text
                  style={[
                    styles.minuteText,
                    { color: isSelected ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  :{String(m).padStart(2, '0')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 3. HOUR SELECTOR (1 to 12) */}
      <View style={{ marginTop: 10 }}>
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>HOUR</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hoursScroll}>
          {HOURS.map((h) => {
            const isSelected = parsed.hour === h;
            return (
              <TouchableOpacity
                key={h}
                style={[
                  styles.hourPill,
                  { backgroundColor: colors.inactiveBg, borderColor: colors.border },
                  isSelected && { backgroundColor: colors.activeBg, borderColor: colors.accent },
                ]}
                onPress={() => updateTime(h, parsed.minute, parsed.isPM)}
              >
                <Text
                  style={[
                    styles.hourText,
                    { color: isSelected ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  {h}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  activeTimeLarge: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  subFormula: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  stepperWrap: {
    flexDirection: 'row',
    gap: 6,
  },
  stepperBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    gap: 2,
  },
  stepperText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 5,
  },
  ribbonScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  ribbonPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  ribbonPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  midRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  amPmSegment: {
    flexDirection: 'row',
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  periodBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  periodText: {
    fontSize: 11,
    fontWeight: '800',
  },
  minutesRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  minutePill: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  minuteText: {
    fontSize: 12,
    fontWeight: '700',
  },
  hoursScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  hourPill: {
    width: 38,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
