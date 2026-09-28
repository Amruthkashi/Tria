import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '../../stores/themeStore';
import { Colors } from '../../constants/theme';

interface ActivityActionMenuModalProps {
  visible: boolean;
  activityTitle: string;
  onClose: () => void;
  onMoveSameDay: () => void;
  onSwapAnotherDay: () => void;
  onDeleteActivity: () => void;
}

export const ActivityActionMenuModal: React.FC<ActivityActionMenuModalProps> = ({
  visible,
  activityTitle,
  onClose,
  onMoveSameDay,
  onSwapAnotherDay,
  onDeleteActivity,
}) => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.menuContainer,
                {
                  backgroundColor: theme.dialogBg,
                  borderColor: theme.border,
                },
              ]}
            >
              {/* Header / Title */}
              <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
                <Text
                  style={[styles.activityTitle, { color: theme.textPrimary }]}
                  numberOfLines={1}
                >
                  {activityTitle}
                </Text>
                <TouchableOpacity
                  onPress={onClose}
                  hitSlop={8}
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={20} color={theme.textMuted} />
                </TouchableOpacity>
              </View>

              {/* EXACTLY 3 Vertical Actions */}
              <View style={styles.actionList}>
                {/* 1. Move / Swap on Same Day */}
                <TouchableOpacity
                  style={[styles.actionRow, { borderBottomColor: theme.borderSubtle }]}
                  onPress={() => {
                    onClose();
                    onMoveSameDay();
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: isDark ? 'rgba(0, 180, 216, 0.15)' : '#E0F2FE' },
                    ]}
                  >
                    <Ionicons name="swap-vertical" size={18} color={Colors.secondary} />
                  </View>
                  <View style={styles.actionTextWrap}>
                    <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                      Move / Swap on Same Day
                    </Text>
                    <Text style={[styles.actionSubtitle, { color: theme.textMuted }]}>
                      Reorder timing or swap position on this day
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                </TouchableOpacity>

                {/* 2. Swap to Another Day */}
                <TouchableOpacity
                  style={[styles.actionRow, { borderBottomColor: theme.borderSubtle }]}
                  onPress={() => {
                    onClose();
                    onSwapAnotherDay();
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF' },
                    ]}
                  >
                    <Ionicons name="calendar-outline" size={18} color={Colors.indigo} />
                  </View>
                  <View style={styles.actionTextWrap}>
                    <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                      Swap to Another Day
                    </Text>
                    <Text style={[styles.actionSubtitle, { color: theme.textMuted }]}>
                      Move this activity to a different day of your trip
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                </TouchableOpacity>

                {/* 3. Delete Activity */}
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => {
                    onClose();
                    onDeleteActivity();
                  }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.iconWrap,
                      { backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEE2E2' },
                    ]}
                  >
                    <Ionicons name="trash-outline" size={18} color={Colors.error} />
                  </View>
                  <View style={styles.actionTextWrap}>
                    <Text style={[styles.actionTitle, { color: Colors.error }]}>
                      Delete Activity
                    </Text>
                    <Text style={[styles.actionSubtitle, { color: theme.textMuted }]}>
                      Converts to open free time & recalculates travel
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              </View>

              {/* Cancel Button */}
              <TouchableOpacity
                style={[
                  styles.cancelBtn,
                  {
                    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
                    borderColor: theme.borderSubtle,
                  },
                ]}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <Text style={[styles.cancelBtnText, { color: theme.textSecondary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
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
  menuContainer: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 4,
    borderBottomWidth: 1,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  closeBtn: {
    padding: 4,
  },
  actionList: {
    marginVertical: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  actionTextWrap: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  actionSubtitle: {
    fontSize: 11,
    lineHeight: 15,
  },
  cancelBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
