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
import { SemiAiActivityDto } from '@/services/tripApi';

interface MoveSameDayModalProps {
  visible: boolean;
  targetActivityId: string;
  activities: SemiAiActivityDto[];
  dayNumber: number;
  isMoving?: boolean;
  onClose: () => void;
  onConfirmMove: (newPosition: number) => void;
}

export const MoveSameDayModal: React.FC<MoveSameDayModalProps> = ({
  visible,
  targetActivityId,
  activities,
  dayNumber,
  isMoving = false,
  onClose,
  onConfirmMove,
}) => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  const currentIdx = activities.findIndex(
    (a) => a.id === targetActivityId || a.title === targetActivityId
  );
  const [selectedPosition, setSelectedPosition] = useState<number>(
    currentIdx >= 0 ? currentIdx : 0
  );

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
                Move on Day {dayNumber}
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Choose a new slot for this activity
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Slots List */}
          <ScrollView style={styles.slotList} contentContainerStyle={{ paddingVertical: 8 }}>
            {activities.map((act, idx) => {
              const isCurrent = idx === currentIdx;
              const isSelected = idx === selectedPosition;

              return (
                <TouchableOpacity
                  key={act.id || idx}
                  style={[
                    styles.slotItem,
                    {
                      backgroundColor: isSelected
                        ? isDark
                          ? 'rgba(0, 180, 216, 0.15)'
                          : '#E0F2FE'
                        : isDark
                        ? 'rgba(255, 255, 255, 0.04)'
                        : '#F8FAFC',
                      borderColor: isSelected
                        ? Colors.secondary
                        : theme.borderSubtle,
                    },
                  ]}
                  onPress={() => setSelectedPosition(idx)}
                  activeOpacity={0.7}
                >
                  <View style={styles.slotNumberBadge}>
                    <Text
                      style={[
                        styles.slotNumberText,
                        { color: isSelected ? Colors.secondary : theme.textMuted },
                      ]}
                    >
                      Slot {idx + 1}
                    </Text>
                  </View>

                  <View style={styles.slotDetails}>
                    <Text
                      style={[
                        styles.slotTitle,
                        {
                          color: isSelected ? theme.textPrimary : theme.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {act.title}
                    </Text>
                    <Text style={[styles.slotTime, { color: theme.textMuted }]}>
                      {act.startTime || 'Morning'}
                      {isCurrent ? ' • Current position' : ''}
                    </Text>
                  </View>

                  <Ionicons
                    name={
                      isSelected
                        ? 'radio-button-on'
                        : 'radio-button-off'
                    }
                    size={20}
                    color={isSelected ? Colors.secondary : theme.textMuted}
                  />
                </TouchableOpacity>
              );
            })}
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
              disabled={isMoving}
            >
              <Text style={[styles.cancelBtnText, { color: theme.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: Colors.primary }]}
              onPress={() => onConfirmMove(selectedPosition)}
              activeOpacity={0.8}
              disabled={isMoving}
            >
              {isMoving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmBtnText}>Move & Recalculate</Text>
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
  slotList: {
    maxHeight: 280,
    marginVertical: 10,
  },
  slotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  slotNumberBadge: {
    marginRight: 10,
  },
  slotNumberText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slotDetails: {
    flex: 1,
    marginRight: 8,
  },
  slotTitle: {
    fontSize: 14,
    marginBottom: 2,
  },
  slotTime: {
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
    flex: 1.5,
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
});
