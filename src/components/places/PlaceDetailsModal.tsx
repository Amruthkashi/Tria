// src/components/places/PlaceDetailsModal.tsx
// Phase 4: Place Details Modal/Sheet for Authoritative POI Inspection
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeStore } from '@/stores/themeStore';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface PlaceDetailsData {
  id?: string;
  name: string;
  title?: string;
  category?: string;
  genre?: string;
  imageUrl?: string;
  rating?: number | null;
  description?: string;
  location?: string;
  subLocation?: string;
  durationMinutes?: number;
  openingHours?: string;
  startTime?: string;
  endTime?: string;
  isFixed?: boolean;
  notes?: string;
}

interface PlaceDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  place: PlaceDetailsData | null;
  onAskAi?: () => void;
}

export const PlaceDetailsModal: React.FC<PlaceDetailsModalProps> = ({
  visible,
  onClose,
  place,
  onAskAi,
}) => {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();

  if (!place) return null;

  const displayName = place.name || place.title || 'Activity Details';
  const category = place.category || place.genre || 'Attraction';
  const hasAuthenticRating = typeof place.rating === 'number' && place.rating > 0 && place.rating <= 5.0;

  const colors = {
    overlay: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.55)',
    cardBg: isDark ? '#111827' : '#FFFFFF',
    border: isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0',
    textPrimary: isDark ? '#F9FAFB' : '#0F172A',
    textSecondary: isDark ? '#94A3B8' : '#64748B',
    tagBg: isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
    tagBorder: isDark ? 'rgba(129, 140, 248, 0.3)' : '#C7D2FE',
    tagText: isDark ? '#A5B4FC' : '#4F46E5',
    starBg: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
    starText: '#D97706',
    closeBtnBg: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
    btnPrimary: '#2563EB',
    btnPrimaryText: '#FFFFFF',
    btnSecondaryBg: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
    btnSecondaryText: isDark ? '#E2E8F0' : '#334155',
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: colors.cardBg,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          {/* Top Grab Bar */}
          <View style={styles.grabBarContainer}>
            <View style={[styles.grabBar, { backgroundColor: isDark ? '#374151' : '#CBD5E1' }]} />
          </View>

          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={[styles.categoryBadge, { backgroundColor: colors.tagBg, borderColor: colors.tagBorder }]}>
              <Ionicons name="compass-outline" size={13} color={colors.tagText} style={{ marginRight: 4 }} />
              <Text style={[styles.categoryBadgeText, { color: colors.tagText }]}>{category}</Text>
            </View>

            <TouchableOpacity
              style={[styles.closeButton, { backgroundColor: colors.closeBtnBg }]}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close place details"
            >
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Hero Image */}
            {place.imageUrl ? (
              <View style={styles.imageContainer}>
                <ExpoImage
                  source={{ uri: place.imageUrl }}
                  style={styles.heroImage}
                  contentFit="cover"
                  transition={250}
                />
              </View>
            ) : null}

            {/* Place Title */}
            <Text style={[styles.placeTitle, { color: colors.textPrimary }]}>{displayName}</Text>

            {/* Meta Tags Row */}
            <View style={styles.metaRow}>
              {/* Authentic Rating */}
              {hasAuthenticRating ? (
                <View style={[styles.metaPill, { backgroundColor: colors.starBg }]}>
                  <Ionicons name="star" size={13} color={colors.starText} style={{ marginRight: 3 }} />
                  <Text style={[styles.metaPillText, { color: colors.starText, fontWeight: '700' }]}>
                    {place.rating!.toFixed(1)}
                  </Text>
                </View>
              ) : null}

              {/* Duration */}
              {place.durationMinutes ? (
                <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]}>
                  <Ionicons name="time-outline" size={13} color={colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.metaPillText, { color: colors.textSecondary }]}>
                    {place.durationMinutes >= 60
                      ? `${(place.durationMinutes / 60).toFixed(1).replace('.0', '')} hrs`
                      : `${place.durationMinutes} mins`}
                  </Text>
                </View>
              ) : null}

              {/* Time slot if scheduled */}
              {place.startTime ? (
                <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]}>
                  <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.metaPillText, { color: colors.textSecondary }]}>
                    {place.startTime} {place.endTime ? `– ${place.endTime}` : ''}
                  </Text>
                </View>
              ) : null}

              {/* Operating hours */}
              {place.openingHours ? (
                <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9' }]}>
                  <Ionicons name="business-outline" size={13} color={colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.metaPillText, { color: colors.textSecondary }]}>
                    {place.openingHours}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Location / Address */}
            {place.location || place.subLocation ? (
              <View style={styles.infoRow}>
                <Ionicons name="location-outline" size={16} color={colors.btnPrimary} style={{ marginRight: 8, marginTop: 2 }} />
                <Text style={[styles.locationText, { color: colors.textSecondary }]}>
                  {place.subLocation || place.location}
                </Text>
              </View>
            ) : null}

            {/* Description */}
            {place.description ? (
              <View style={styles.sectionContainer}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>About</Text>
                <Text style={[styles.descriptionText, { color: colors.textSecondary }]}>
                  {place.description}
                </Text>
              </View>
            ) : null}

            {/* Notes if available */}
            {place.notes ? (
              <View style={[styles.notesBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F8FAFC', borderColor: colors.border }]}>
                <Ionicons name="information-circle-outline" size={15} color={colors.textSecondary} style={{ marginRight: 6 }} />
                <Text style={[styles.notesText, { color: colors.textSecondary }]}>
                  {place.notes}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Action Footer */}
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            {onAskAi ? (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.btnPrimary, flex: 1, marginRight: 8 }]}
                onPress={() => {
                  onClose();
                  onAskAi();
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="sparkles" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={[styles.actionBtnText, { color: colors.btnPrimaryText }]}>Ask AI to Edit</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.btnSecondaryBg, flex: onAskAi ? 0.6 : 1 }]}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={[styles.actionBtnText, { color: colors.btnSecondaryText }]}>Close</Text>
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
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: SCREEN_HEIGHT * 0.82,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 20,
  },
  grabBarContainer: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  grabBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    paddingHorizontal: 20,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  imageContainer: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 16,
    backgroundColor: '#1E293B',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  placeTitle: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
    marginBottom: 10,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  metaPillText: {
    fontSize: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  locationText: {
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  sectionContainer: {
    marginTop: 6,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  descriptionText: {
    fontSize: 13,
    lineHeight: 20,
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  notesText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
