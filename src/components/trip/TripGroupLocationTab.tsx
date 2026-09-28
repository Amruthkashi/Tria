import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import {
  TripResponse,
  TripMemberDto,
  TripMemberLocationDto,
  getTripLocations,
  updateTripLocation,
  stopSharingTripLocation,
} from '../../services/tripApi';
import { OpenStreetMapViewer } from './OpenStreetMapViewer';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore } from '../../stores/themeStore';

interface TripGroupLocationTabProps {
  trip: TripResponse | null;
  members: TripMemberDto[];
}

/**
 * Calculates Haversine distance in kilometers between two GPS coordinates.
 */
function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistance(distKm: number): string {
  if (distKm < 0.1) return 'Within 100m';
  if (distKm < 1.0) {
    const meters = Math.round(distKm * 1000);
    return `${meters}m away`;
  }
  return `${distKm.toFixed(1)} km away`;
}

function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Updated just now';
    if (diffMins === 1) return 'Updated 1 min ago';
    if (diffMins < 60) return `Updated ${diffMins} min ago`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours === 1) return 'Updated 1 hr ago';
    if (diffHours < 24) return `Updated ${diffHours} hrs ago`;

    return `Updated ${date.toLocaleDateString()}`;
  } catch {
    return 'Updated recently';
  }
}

export function TripGroupLocationTab({ trip, members }: TripGroupLocationTabProps) {
  const isDark = useThemeStore((s) => s.isDark);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const activeRole = useAuthStore((s) => s.activeRole);

  const isTripOwner = Boolean(trip?.ownerId && currentUserId && trip.ownerId === currentUserId);
  const isAgent = activeRole === 'agent' || isTripOwner;

  const [locations, setLocations] = useState<TripMemberLocationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch all shared locations for this trip
  const fetchLocations = useCallback(async () => {
    if (!trip?.id) return;
    try {
      setError(null);
      const data = await getTripLocations(trip.id);
      setLocations(data);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Failed to load locations.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [trip?.id]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  // Find current user's shared location if present
  const myLocation = locations.find(
    (loc) => loc.userId === currentUserId || loc.isCurrentUser
  );
  const isSharing = Boolean(myLocation);

  // Acquire current GPS coordinates and upload to backend
  const handleShareOrUpdateLocation = async () => {
    if (!trip?.id) return;
    setActionLoading(true);
    setError(null);

    try {
      // 1. Request foreground permission if not already granted
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'Please allow location access to share your location with your trip group.'
        );
        setActionLoading(false);
        return;
      }

      // 2. Obtain current GPS position (balanced accuracy for battery efficiency)
      const currentPos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      // 3. Send coordinates to backend
      const updated = await updateTripLocation(
        trip.id,
        currentPos.coords.latitude,
        currentPos.coords.longitude
      );

      // 4. Update local state immediately
      setLocations((prev) => {
        const filtered = prev.filter(
          (loc) => loc.userId !== currentUserId && !loc.isCurrentUser
        );
        return [{ ...updated, isCurrentUser: true }, ...filtered];
      });

      Alert.alert(
        'Location Shared',
        'Your current location has been shared with your trip group members.'
      );
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.message || 'Failed to update location.';
      setError(msg);
      Alert.alert('Error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  // Stop sharing location
  const handleStopSharing = async () => {
    if (!trip?.id) return;
    Alert.alert(
      'Stop Sharing Location',
      'Are you sure you want to stop sharing your location? Other members will no longer see your position on the map.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop Sharing',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(true);
            try {
              await stopSharingTripLocation(trip.id);
              // Immediately remove user's location from local state
              setLocations((prev) =>
                prev.filter((loc) => loc.userId !== currentUserId && !loc.isCurrentUser)
              );
            } catch (err: any) {
              const msg = err?.response?.data?.error || err?.message || 'Failed to stop sharing.';
              Alert.alert('Error', msg);
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const theme = {
    bg: isDark ? '#080D1A' : '#F8FAFC',
    cardBg: isDark ? '#131A2D' : '#FFFFFF',
    cardBorder: isDark ? '#1E2D4A' : '#E2E8F0',
    textPrimary: isDark ? '#FFFFFF' : '#0A1628',
    textSecondary: isDark ? '#94A3B8' : '#64748B',
    textMuted: isDark ? '#64748B' : '#94A3B8',
    accent: '#0EA5E9',
    success: '#10B981',
    danger: '#EF4444',
  };

  return (
    <View style={styles.container}>
      {/* ── 1. HEADER ROW: TITLE & REFRESH ───────────────────────────── */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            {isAgent ? 'Group Member Last Shared Locations' : 'Trip Group Location'}
          </Text>
          <Text style={[styles.sectionSubtitle, { color: theme.textSecondary }]}>
            {locations.length === 1
              ? '1 member shared location'
              : `${locations.length} members shared location`}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.refreshButton, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
          onPress={fetchLocations}
          disabled={loading || actionLoading}
          activeOpacity={0.7}
        >
          {loading ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <>
              <Ionicons name="refresh" size={16} color={theme.accent} />
              <Text style={[styles.refreshText, { color: theme.accent }]}>Refresh</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ── 2. SHARING STATUS & CONTROLS BANNER ──────────────────────── */}
      <View
        style={[
          styles.statusCard,
          {
            backgroundColor: theme.cardBg,
            borderColor: isSharing ? 'rgba(16, 185, 129, 0.4)' : theme.cardBorder,
          },
        ]}
      >
        <View style={styles.statusHeader}>
          <View style={styles.statusIconWrap}>
            <Ionicons
              name={isSharing ? 'location' : 'location-outline'}
              size={22}
              color={isSharing ? theme.success : theme.textSecondary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusTitle, { color: theme.textPrimary }]}>
              {isSharing ? 'Sharing Active' : 'Location not shared'}
            </Text>
            <Text style={[styles.statusSubtitle, { color: theme.textSecondary }]}>
              {isSharing
                ? myLocation?.updatedAt
                  ? formatRelativeTime(myLocation.updatedAt)
                  : 'Location shared'
                : isAgent
                ? 'Optionally share your location so group members can see where you last checked in.'
                : 'Share your location so trip members can see where you last checked in.'}
            </Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsRow}>
          {isSharing ? (
            <>
              <TouchableOpacity
                style={[styles.actionBtn, styles.updateBtn, { backgroundColor: theme.accent }]}
                onPress={handleShareOrUpdateLocation}
                disabled={actionLoading}
                activeOpacity={0.8}
              >
                {actionLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="sync" size={16} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>Update Location</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.stopBtn, { borderColor: theme.danger }]}
                onPress={handleStopSharing}
                disabled={actionLoading}
                activeOpacity={0.8}
              >
                <Ionicons name="close-circle-outline" size={16} color={theme.danger} />
                <Text style={[styles.stopBtnText, { color: theme.danger }]}>Stop Sharing</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={[styles.actionBtn, styles.shareBtn, { backgroundColor: theme.accent }]}
              onPress={handleShareOrUpdateLocation}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              {actionLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="paper-plane" size={16} color="#FFFFFF" />
                  <Text style={styles.actionBtnText}>Share My Location</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── 3. OPENSTREETMAP MAP VIEWER ──────────────────────────────── */}
      <View style={styles.mapSection}>
        <OpenStreetMapViewer
          locations={locations}
          currentUserId={currentUserId}
          height={260}
          isDark={isDark}
        />
      </View>

      {/* ── 4. MEMBERS LAST SHARED LOCATIONS LIST ────────────────────── */}
      <View style={styles.membersSection}>
        <Text style={[styles.listHeader, { color: theme.textSecondary }]}>
          {isAgent ? 'GROUP MEMBER LAST SHARED LOCATIONS' : 'SHARED MEMBER LOCATIONS'}
        </Text>

        {locations.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <Ionicons name="navigate-outline" size={32} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              No Locations Shared Yet
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              Be the first to share your location with your trip group.
            </Text>
          </View>
        ) : (
          locations.map((loc) => {
            const isMe = loc.userId === currentUserId || loc.isCurrentUser;
            const distanceText =
              isMe
                ? 'Your location'
                : myLocation
                ? formatDistance(
                    calculateDistanceKm(
                      myLocation.latitude,
                      myLocation.longitude,
                      loc.latitude,
                      loc.longitude
                    )
                  )
                : null;

            const name = loc.fullName || loc.userName || 'Member';
            const initial = name.charAt(0).toUpperCase();

            return (
              <View
                key={loc.id}
                style={[
                  styles.memberRow,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: isMe ? 'rgba(14, 165, 233, 0.4)' : theme.cardBorder,
                  },
                ]}
              >
                {/* Avatar */}
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: isMe ? '#0284C7' : '#10B981' },
                  ]}
                >
                  {loc.avatarUrl ? (
                    <Image source={{ uri: loc.avatarUrl }} style={styles.avatarImg} />
                  ) : (
                    <Text style={styles.avatarInitial}>{initial}</Text>
                  )}
                </View>

                {/* Name & Freshness Info */}
                <View style={styles.memberInfo}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.memberName, { color: theme.textPrimary }]}>
                      {name}
                    </Text>
                    {isMe && (
                      <View style={styles.youBadge}>
                        <Text style={styles.youBadgeText}>YOU</Text>
                      </View>
                    )}
                  </View>

                  <Text style={[styles.updatedText, { color: theme.textSecondary }]}>
                    🕒 {formatRelativeTime(loc.updatedAt)}
                  </Text>
                </View>

                {/* Distance calculation */}
                {distanceText && (
                  <View style={[styles.distancePill, { backgroundColor: isMe ? 'rgba(14, 165, 233, 0.15)' : 'rgba(16, 185, 129, 0.15)' }]}>
                    <Ionicons
                      name={isMe ? 'person' : 'navigate'}
                      size={12}
                      color={isMe ? theme.accent : theme.success}
                    />
                    <Text
                      style={[
                        styles.distanceText,
                        { color: isMe ? theme.accent : theme.success },
                      ]}
                    >
                      {distanceText}
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* ── 5. DISCLAIMER & LEVEL 1 NOTICE ───────────────────────────── */}
      <View style={styles.disclaimerBox}>
        <Ionicons name="information-circle-outline" size={15} color={theme.textMuted} />
        <Text style={[styles.disclaimerText, { color: theme.textMuted }]}>
          Locations show each member’s last shared checkpoint, not continuous live tracking. Tap Refresh to check for newer coordinates.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  refreshText: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  statusIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusSubtitle: {
    fontSize: 13,
    marginTop: 3,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
  },
  shareBtn: {
    backgroundColor: '#0EA5E9',
  },
  updateBtn: {
    backgroundColor: '#0EA5E9',
  },
  stopBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  stopBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  mapSection: {
    marginBottom: 18,
  },
  membersSection: {
    marginBottom: 16,
  },
  listHeader: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  emptyCard: {
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  memberInfo: {
    flex: 1,
    marginLeft: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '600',
  },
  youBadge: {
    backgroundColor: 'rgba(14, 165, 233, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  youBadgeText: {
    color: '#0EA5E9',
    fontSize: 10,
    fontWeight: '700',
  },
  updatedText: {
    fontSize: 12,
    marginTop: 2,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  distanceText: {
    fontSize: 12,
    fontWeight: '600',
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    marginTop: 4,
  },
  disclaimerText: {
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
});
