// src/components/ui/ClockTimePicker.tsx
// Interactive Analog Clock Time Picker with Hour/Minute Circular Dials & AM/PM (Zero Typing!)

import React, { useState, useMemo } from 'react';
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

interface ClockTimePickerProps {
  value: string; // e.g. "10:00 AM" or "12:30 PM"
  onChange: (timeString: string) => void;
  label?: string;
  durationMinutes?: number;
}

const DIAL_SIZE = 220;
const CENTER = DIAL_SIZE / 2;

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const QUICK_PRESETS = [
  { label: 'Morning', time: '09:00 AM' },
  { label: 'Noon', time: '12:30 PM' },
  { label: 'Afternoon', time: '03:00 PM' },
  { label: 'Sunset', time: '05:30 PM' },
  { label: 'Night', time: '08:00 PM' },
];

export function ClockTimePicker({
  value,
  onChange,
  label = 'SELECT VISIT TIME',
  durationMinutes,
}: ClockTimePickerProps) {
  const isDark = useThemeStore((s) => s.isDark);

  // Active view: 'hours' | 'minutes'
  const [activeView, setActiveView] = useState<'hours' | 'minutes'>('hours');

  // Parse current value
  const { hour12, minute, isPM, totalMinutes } = useMemo(() => {
    const total = parseTimeToMinutes(value || '10:00 AM');
    const wrapped = ((total % 1440) + 1440) % 1440;
    let h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    const pm = h >= 12;
    if (h === 0) h = 12;
    if (h > 12) h -= 12;

    return {
      hour12: h,
      minute: m,
      isPM: pm,
      totalMinutes: wrapped,
    };
  }, [value]);

  // Color tokens
  const accent = '#1d4c7d';
  const dialBg = isDark ? '#0D1527' : '#F1F5F9';
  const dialBorder = isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0';
  const textPrimary = isDark ? '#FFFFFF' : '#0F172A';
  const textSec = isDark ? '#94A3B8' : '#64748B';

  // Helper to commit new hour
  const handleSelectHour = (newHour: number) => {
    let h24 = newHour % 12;
    if (isPM) h24 += 12;
    const newTotal = h24 * 60 + minute;
    onChange(minutesToTimeString(newTotal));
    // Auto-switch to minutes mode for smooth 2-step clock picking
    setTimeout(() => {
      setActiveView('minutes');
    }, 200);
  };

  // Helper to commit new minute
  const handleSelectMinute = (newMinute: number) => {
    let h24 = hour12 % 12;
    if (isPM) h24 += 12;
    const newTotal = h24 * 60 + newMinute;
    onChange(minutesToTimeString(newTotal));
  };

  // Toggle AM / PM
  const handleToggleAMPM = (targetPM: boolean) => {
    if (targetPM === isPM) return;
    let h24 = hour12 % 12;
    if (targetPM) h24 += 12;
    const newTotal = h24 * 60 + minute;
    onChange(minutesToTimeString(newTotal));
  };

  // Shift minutes by delta (-15 / +15)
  const handleShiftMinutes = (delta: number) => {
    const shifted = snapTo15Minutes(totalMinutes + delta);
    onChange(minutesToTimeString(shifted));
  };

  // Calculate hand angle and pointer coordinate
  const { handAngle, targetX, targetY } = useMemo(() => {
    let angleDeg = 0;
    if (activeView === 'hours') {
      const h = hour12 % 12;
      angleDeg = h * 30 - 90;
    } else {
      angleDeg = minute * 6 - 90;
    }

    const rad = (angleDeg * Math.PI) / 180;
    const r = 78;
    const x = CENTER + r * Math.cos(rad);
    const y = CENTER + r * Math.sin(rad);

    return { handAngle: angleDeg + 90, targetX: x, targetY: y };
  }, [activeView, hour12, minute]);

  // Live finish time calculation
  const finishFormula = useMemo(() => {
    if (!durationMinutes || durationMinutes <= 0) return null;
    const endMinutes = totalMinutes + durationMinutes;
    const endTimeStr = minutesToTimeString(endMinutes);
    const durLabel =
      durationMinutes >= 60
        ? `${(durationMinutes / 60).toFixed(1).replace('.0', '')} hrs`
        : `${durationMinutes} mins`;
    return {
      endTimeStr,
      durLabel,
    };
  }, [totalMinutes, durationMinutes]);

  return (
    <View style={[styles.container, { backgroundColor: isDark ? 'rgba(22, 31, 56, 0.45)' : '#FFFFFF', borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0' }]}>
      {/* Label */}
      <View style={styles.headerRow}>
        <Ionicons name="time-outline" size={15} color={accent} />
        <Text style={[styles.headerLabel, { color: textSec }]}>{label}</Text>
      </View>

      {/* DIGITAL READOUT & AM/PM SWITCHER */}
      <View style={styles.digitalRow}>
        <View style={styles.timeBoxesContainer}>
          {/* Hour Box */}
          <TouchableOpacity
            style={[
              styles.digitalBox,
              activeView === 'hours'
                ? { backgroundColor: accent, borderColor: accent }
                : { backgroundColor: isDark ? '#141E33' : '#F8FAFC', borderColor: dialBorder },
            ]}
            onPress={() => setActiveView('hours')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.digitalDigit,
                { color: activeView === 'hours' ? '#FFFFFF' : textPrimary },
              ]}
            >
              {hour12.toString().padStart(2, '0')}
            </Text>
            <Text
              style={[
                styles.digitalSubLabel,
                { color: activeView === 'hours' ? 'rgba(255,255,255,0.8)' : textSec },
              ]}
            >
              HOUR
            </Text>
          </TouchableOpacity>

          <Text style={[styles.colonText, { color: textPrimary }]}>:</Text>

          {/* Minute Box */}
          <TouchableOpacity
            style={[
              styles.digitalBox,
              activeView === 'minutes'
                ? { backgroundColor: accent, borderColor: accent }
                : { backgroundColor: isDark ? '#141E33' : '#F8FAFC', borderColor: dialBorder },
            ]}
            onPress={() => setActiveView('minutes')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.digitalDigit,
                { color: activeView === 'minutes' ? '#FFFFFF' : textPrimary },
              ]}
            >
              {minute.toString().padStart(2, '0')}
            </Text>
            <Text
              style={[
                styles.digitalSubLabel,
                { color: activeView === 'minutes' ? 'rgba(255,255,255,0.8)' : textSec },
              ]}
            >
              MIN
            </Text>
          </TouchableOpacity>
        </View>

        {/* AM / PM Toggle Pills */}
        <View style={[styles.ampmWrapper, { backgroundColor: isDark ? '#141E33' : '#F1F5F9', borderColor: dialBorder }]}>
          <TouchableOpacity
            style={[
              styles.ampmBtn,
              !isPM && { backgroundColor: accent },
            ]}
            onPress={() => handleToggleAMPM(false)}
            activeOpacity={0.8}
          >
            <Text style={[styles.ampmText, !isPM ? { color: '#FFFFFF', fontWeight: '800' } : { color: textSec }]}>
              AM
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.ampmBtn,
              isPM && { backgroundColor: accent },
            ]}
            onPress={() => handleToggleAMPM(true)}
            activeOpacity={0.8}
          >
            <Text style={[styles.ampmText, isPM ? { color: '#FFFFFF', fontWeight: '800' } : { color: textSec }]}>
              PM
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* CLOCK DIAL & STEPPERS ROW */}
      <View style={styles.clockSection}>
        {/* Step -15m Button */}
        <TouchableOpacity
          style={[styles.stepBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9', borderColor: dialBorder }]}
          onPress={() => handleShiftMinutes(-15)}
          activeOpacity={0.7}
        >
          <Ionicons name="remove" size={16} color={textPrimary} />
          <Text style={[styles.stepBtnText, { color: textPrimary }]}>-15m</Text>
        </TouchableOpacity>

        {/* CIRCULAR CLOCK FACE */}
        <View
          style={[
            styles.clockDial,
            {
              backgroundColor: dialBg,
              borderColor: dialBorder,
            },
          ]}
        >
          {/* Inner Decorative Ring */}
          <View
            style={[
              styles.innerRing,
              {
                borderColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
              },
            ]}
          />

          {/* Clock Needle / Hand Line */}
          <View
            style={[
              styles.clockHand,
              {
                backgroundColor: accent,
                transform: [
                  { translateX: 0 },
                  { translateY: -39 }, // half of length
                  { rotate: `${handAngle}deg` },
                ],
              },
            ]}
          />

          {/* Center Pivot Dot */}
          <View style={[styles.centerPivot, { backgroundColor: accent }]} />

          {/* Halo on the selected number */}
          <View
            style={[
              styles.selectedHalo,
              {
                left: targetX - 16,
                top: targetY - 16,
                backgroundColor: accent,
              },
            ]}
          />

          {/* NUMBERS RENDERING */}
          {activeView === 'hours'
            ? HOURS.map((h) => {
                const angleDeg = (h % 12) * 30 - 90;
                const rad = (angleDeg * Math.PI) / 180;
                const r = 78;
                const x = CENTER + r * Math.cos(rad) - 16;
                const y = CENTER + r * Math.sin(rad) - 16;
                const isSelected = hour12 === h;

                return (
                  <TouchableOpacity
                    key={`hour-${h}`}
                    style={[
                      styles.numberTouch,
                      {
                        left: x,
                        top: y,
                      },
                    ]}
                    onPress={() => handleSelectHour(h)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.numberText,
                        {
                          color: isSelected ? '#FFFFFF' : textPrimary,
                          fontWeight: isSelected ? '900' : '600',
                        },
                      ]}
                    >
                      {h}
                    </Text>
                  </TouchableOpacity>
                );
              })
            : MINUTES.map((m) => {
                const angleDeg = m * 6 - 90;
                const rad = (angleDeg * Math.PI) / 180;
                const r = 78;
                const x = CENTER + r * Math.cos(rad) - 16;
                const y = CENTER + r * Math.sin(rad) - 16;
                const isSelected = minute === m;
                const isMajor = m % 15 === 0;

                return (
                  <TouchableOpacity
                    key={`min-${m}`}
                    style={[
                      styles.numberTouch,
                      {
                        left: x,
                        top: y,
                      },
                    ]}
                    onPress={() => handleSelectMinute(m)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.numberText,
                        {
                          color: isSelected ? '#FFFFFF' : isMajor ? textPrimary : textSec,
                          fontSize: isMajor ? 12 : 10,
                          fontWeight: isSelected ? '900' : isMajor ? '700' : '500',
                        },
                      ]}
                    >
                      {m.toString().padStart(2, '0')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
        </View>

        {/* Step +15m Button */}
        <TouchableOpacity
          style={[styles.stepBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9', borderColor: dialBorder }]}
          onPress={() => handleShiftMinutes(15)}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={16} color={textPrimary} />
          <Text style={[styles.stepBtnText, { color: textPrimary }]}>+15m</Text>
        </TouchableOpacity>
      </View>

      {/* Mode Switcher Indicator below Dial */}
      <View style={styles.modeSwitchRow}>
        <TouchableOpacity
          style={[
            styles.modePill,
            activeView === 'hours' && { backgroundColor: accent },
          ]}
          onPress={() => setActiveView('hours')}
        >
          <Text
            style={[
              styles.modePillText,
              { color: activeView === 'hours' ? '#FFFFFF' : textSec },
            ]}
          >
            Pick Hours (1–12)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.modePill,
            activeView === 'minutes' && { backgroundColor: accent },
          ]}
          onPress={() => setActiveView('minutes')}
        >
          <Text
            style={[
              styles.modePillText,
              { color: activeView === 'minutes' ? '#FFFFFF' : textSec },
            ]}
          >
            Pick Minutes (:00–:55)
          </Text>
        </TouchableOpacity>
      </View>

      {/* QUICK PRESET TIME CHIPS */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetsRow}
      >
        {QUICK_PRESETS.map((p) => {
          const isSelected = value === p.time;
          return (
            <TouchableOpacity
              key={p.label}
              style={[
                styles.presetChip,
                {
                  backgroundColor: isSelected
                    ? accent
                    : isDark
                    ? 'rgba(255,255,255,0.06)'
                    : '#F1F5F9',
                  borderColor: isSelected
                    ? accent
                    : isDark
                    ? 'rgba(255,255,255,0.1)'
                    : '#E2E8F0',
                },
              ]}
              onPress={() => onChange(p.time)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.presetChipText,
                  {
                    color: isSelected ? '#FFFFFF' : textPrimary,
                    fontWeight: isSelected ? '800' : '600',
                  },
                ]}
              >
                {p.label} ({p.time})
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* LIVE FORMULA END-TIME CALCULATION PREVIEW */}
      {finishFormula && (
        <View style={[styles.finishBanner, { backgroundColor: isDark ? 'rgba(29, 76, 125, 0.15)' : '#EFF6FF', borderColor: isDark ? 'rgba(29, 76, 125, 0.3)' : '#BFDBFE' }]}>
          <Ionicons name="sparkles" size={13} color={accent} style={{ marginTop: 1 }} />
          <Text style={[styles.finishFormulaText, { color: isDark ? '#93C5FD' : '#1E40AF' }]}>
            Starts at <Text style={{ fontWeight: '800' }}>{value}</Text> • Finishes at{' '}
            <Text style={{ fontWeight: '800' }}>{finishFormula.endTimeStr}</Text> ({finishFormula.durLabel})
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginVertical: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  headerLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  digitalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  timeBoxesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  digitalBox: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    minWidth: 64,
  },
  digitalDigit: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  digitalSubLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  colonText: {
    fontSize: 24,
    fontWeight: '900',
  },
  ampmWrapper: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  ampmBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ampmText: {
    fontSize: 12,
    fontWeight: '700',
  },
  clockSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 4,
  },
  stepBtn: {
    width: 44,
    height: 60,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  stepBtnText: {
    fontSize: 10,
    fontWeight: '800',
  },
  clockDial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    borderWidth: 1.5,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  innerRing: {
    width: DIAL_SIZE - 40,
    height: DIAL_SIZE - 40,
    borderRadius: (DIAL_SIZE - 40) / 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    position: 'absolute',
  },
  clockHand: {
    position: 'absolute',
    width: 2.5,
    height: 78,
    borderRadius: 2,
    top: CENTER,
    left: CENTER - 1.25,
  },
  centerPivot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    top: CENTER - 5,
    left: CENTER - 5,
    zIndex: 10,
  },
  selectedHalo: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    zIndex: 5,
    opacity: 0.95,
  },
  numberTouch: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 15,
  },
  numberText: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  presetsRow: {
    gap: 7,
    paddingVertical: 6,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11,
  },
  finishBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 8,
  },
  finishFormulaText: {
    fontSize: 11,
    flex: 1,
  },
});
