// src/components/ai/ContextualUndoBanner.tsx
// Phase 4+ UX: Contextual AI Undo Banner & Toast Notification
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { useThemeStore } from '@/stores/themeStore';
import { useContextualAiStore } from '@/stores/contextualAiStore';

export const ContextualUndoBanner: React.FC = () => {
  const isDark = useThemeStore((s) => s.isDark);
  const theme = isDark ? Colors.dark : Colors.light;

  const lastUpdateNotice = useContextualAiStore((s) => s.lastUpdateNotice);
  const undoSuccessNotice = useContextualAiStore((s) => s.undoSuccessNotice);
  const undoLastChange = useContextualAiStore((s) => s.undoLastChange);
  const dismissUpdateNotice = useContextualAiStore((s) => s.dismissUpdateNotice);
  const [isUndoing, setIsUndoing] = React.useState(false);

  const handleUndo = async () => {
    setIsUndoing(true);
    try {
      await undoLastChange();
    } finally {
      setIsUndoing(false);
    }
  };

  // 1. Success Toast: "Changes undone"
  if (undoSuccessNotice) {
    return (
      <View style={styles.toastContainer}>
        <View style={[styles.toastContent, { backgroundColor: isDark ? '#1E293B' : '#0F172A' }]}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
          <Text style={styles.toastText}>{undoSuccessNotice}</Text>
        </View>
      </View>
    );
  }

  // 2. Update Notice Banner: "✓ Itinerary updated • {count} activities adjusted [Undo]"
  if (!lastUpdateNotice || !lastUpdateNotice.visible) {
    return null;
  }

  return (
    <View style={styles.bannerContainer}>
      <View
        style={[
          styles.bannerContent,
          {
            backgroundColor: theme.surface,
            borderColor: isDark ? 'rgba(255, 107, 53, 0.4)' : '#FFD5C2',
            shadowOpacity: isDark ? 0.4 : 0.12,
          },
        ]}
      >
        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
            <Text style={[styles.bannerTitle, { color: theme.textPrimary }]}>{lastUpdateNotice.message}</Text>
          </View>
          <Text style={[styles.bannerDetail, { color: theme.textSecondary }]}>{lastUpdateNotice.detail}</Text>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.undoButton}
            onPress={handleUndo}
            disabled={isUndoing}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {isUndoing ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons name="arrow-undo-outline" size={14} color={Colors.primary} />
                <Text style={styles.undoText}>Undo</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dismissButton}
            onPress={dismissUpdateNotice}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bannerContainer: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  bannerContent: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.4)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  infoCol: {
    flex: 1,
    marginRight: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  bannerDetail: {
    fontSize: 12,
    color: Colors.dark.textSecondary,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  undoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.3)',
    gap: 5,
  },
  undoText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  dismissButton: {
    padding: 4,
  },
  toastContainer: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    zIndex: 9999,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  toastText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
