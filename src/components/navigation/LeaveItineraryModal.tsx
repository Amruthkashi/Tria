import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeStore } from '../../stores/themeStore';
import { Colors } from '../../constants/theme';

interface LeaveItineraryModalProps {
  visible: boolean;
  isSaving?: boolean;
  onKeepEditing: () => void;
  onSaveAndExit: () => void;
  onDiscardAndExit: () => void;
}

export const LeaveItineraryModal: React.FC<LeaveItineraryModalProps> = ({
  visible,
  isSaving = false,
  onKeepEditing,
  onSaveAndExit,
  onDiscardAndExit,
}) => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onKeepEditing}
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
          {/* Warning Icon Badge */}
          <View
            style={[
              styles.iconBadge,
              {
                backgroundColor: isDark
                  ? 'rgba(239, 68, 68, 0.15)'
                  : 'rgba(239, 68, 68, 0.1)',
              },
            ]}
          >
            <Ionicons name="warning-outline" size={28} color="#EF4444" />
          </View>

          {/* Title & Message */}
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            Leave Itinerary?
          </Text>
          <Text style={[styles.message, { color: theme.textSecondary }]}>
            Your itinerary changes may be lost.
          </Text>

          {/* Action Buttons */}
          <View style={styles.buttonStack}>
            {/* 1. Keep Editing */}
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { backgroundColor: Colors.primary },
              ]}
              onPress={onKeepEditing}
              activeOpacity={0.8}
              disabled={isSaving}
            >
              <Ionicons
                name="create-outline"
                size={18}
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.primaryBtnText}>Keep Editing</Text>
            </TouchableOpacity>

            {/* 2. Save & Exit */}
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: isDark ? 'rgba(0, 180, 216, 0.15)' : '#E0F2FE',
                  borderColor: isDark ? 'rgba(0, 180, 216, 0.3)' : '#BAE6FD',
                },
              ]}
              onPress={onSaveAndExit}
              activeOpacity={0.8}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={Colors.secondary} style={{ marginRight: 6 }} />
              ) : (
                <Ionicons
                  name="save-outline"
                  size={18}
                  color={Colors.secondary}
                  style={{ marginRight: 6 }}
                />
              )}
              <Text
                style={[
                  styles.secondaryBtnText,
                  { color: isDark ? '#38BDF8' : '#0284C7' },
                ]}
              >
                {isSaving ? 'Saving...' : 'Save & Exit'}
              </Text>
            </TouchableOpacity>

            {/* 3. Discard & Exit */}
            <TouchableOpacity
              style={[
                styles.discardBtn,
                {
                  backgroundColor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEE2E2',
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.25)' : '#FECACA',
                },
              ]}
              onPress={onDiscardAndExit}
              activeOpacity={0.8}
              disabled={isSaving}
            >
              <Ionicons
                name="exit-outline"
                size={18}
                color="#EF4444"
                style={{ marginRight: 6 }}
              />
              <Text style={styles.discardBtnText}>Discard & Exit</Text>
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
    padding: 24,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  buttonStack: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  discardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  discardBtnText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600',
  },
});
