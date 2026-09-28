import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Image,
  StatusBar,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useThemeStore } from '@/stores/themeStore';
import { useTripStore } from '@/stores/tripStore';
import { useAuthStore } from '@/stores/authStore';
import {
  getTrip,
  getTripMembers,
  getTripMessages,
  sendTripMessage,
  restoreItineraryFromData,
  TripResponse,
  TripMemberDto,
  GroupMessageDto,
} from '@/services/tripApi';
import { calculateCurrentTripDay } from '@/services/dateUtils';
import { TripGroupLocationTab } from '@/components/trip/TripGroupLocationTab';

const AVATAR_BG_COLORS = [
  '#0284C7', // Sky Blue
  '#7C3AED', // Royal Violet
  '#059669', // Emerald Green
  '#D97706', // Warm Amber
  '#DC2626', // Red
  '#DB2777', // Pink
  '#4F46E5', // Indigo
];

function getInitials(name?: string | null, username?: string | null): string {
  const target = (name || username || '').trim();
  if (!target) return 'M';
  const parts = target.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return target.substring(0, 2).toUpperCase();
}

function getAvatarBgColor(userId?: string): string {
  if (!userId) return AVATAR_BG_COLORS[0];
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = userId.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_BG_COLORS.length;
  return AVATAR_BG_COLORS[index];
}

function formatMemberJoinedDate(isoDate?: string): string {
  if (!isoDate) return 'Joined';
  try {
    const d = new Date(isoDate);
    if (!isNaN(d.getTime())) {
      const day = d.getDate();
      const month = d.toLocaleString('default', { month: 'short' });
      const year = d.getFullYear();
      return `Joined ${day} ${month} ${year}`;
    }
  } catch {
    // fallback
  }
  return 'Joined';
}

function formatMessageTime(isoDate?: string): string {
  if (!isoDate) return '';
  try {
    const d = new Date(isoDate);
    if (!isNaN(d.getTime())) {
      const now = new Date();
      const isToday =
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear();

      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (isToday) {
        return timeStr;
      }
      const day = d.getDate();
      const month = d.toLocaleString('default', { month: 'short' });
      return `${day} ${month}, ${timeStr}`;
    }
  } catch {
    // fallback
  }
  return '';
}

function getDestinationEmoji(destination?: string, title?: string): string {
  const text = `${destination || ''} ${title || ''}`.toLowerCase();
  if (text.includes('goa') || text.includes('beach') || text.includes('bali') || text.includes('hawaii') || text.includes('maldives') || text.includes('escape')) return '🌴';
  if (text.includes('mountain') || text.includes('manali') || text.includes('swiss') || text.includes('alps') || text.includes('himalaya')) return '🏔️';
  if (text.includes('tokyo') || text.includes('japan')) return '🗼';
  if (text.includes('paris') || text.includes('france')) return '🗼';
  if (text.includes('desert') || text.includes('dubai') || text.includes('egypt')) return '🐪';
  if (text.includes('safari') || text.includes('africa') || text.includes('kenya')) return '🦁';
  if (text.includes('london') || text.includes('uk')) return '🏰';
  if (text.includes('bangalore') || text.includes('bengaluru') || text.includes('city') || text.includes('tech')) return '🌆';
  return '🌴';
}

/**
 * Formats start and end dates nicely into a human-readable range (e.g., "12 Dec 2026 – 18 Dec 2026").
 */
function formatTripDates(startDate?: string | null, endDate?: string | null, totalDays: number = 1): string {
  if (!startDate || !endDate) {
    return `${totalDays} Day${totalDays > 1 ? 's' : ''}`;
  }
  try {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
      const sMonth = s.toLocaleString('default', { month: 'short' });
      const eMonth = e.toLocaleString('default', { month: 'short' });
      const sDay = s.getDate();
      const eDay = e.getDate();
      const sYear = s.getFullYear();
      const eYear = e.getFullYear();

      if (sYear === eYear) {
        return `${sDay} ${sMonth} ${sYear} – ${eDay} ${eMonth} ${sYear}`;
      }
      return `${sDay} ${sMonth} ${sYear} – ${eDay} ${eMonth} ${eYear}`;
    }
  } catch {
    // fallback
  }
  return `${startDate} – ${endDate}`;
}

type ActiveTab = 'itinerary' | 'chat' | 'bookings' | 'location';

export default function ManageTripScreen() {
  const insets = useSafeAreaInsets();
  const isDark = useThemeStore((s) => s.isDark);
  const params = useLocalSearchParams<{
    id?: string;
    tab?: string;
    selectedDay?: string;
    initialDay?: string;
    day?: string;
  }>();
  const tripId = params.id;

  // Local state
  const [trip, setTrip] = useState<TripResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    params.tab === 'chat'
      ? 'chat'
      : params.tab === 'bookings'
      ? 'bookings'
      : params.tab === 'location'
      ? 'location'
      : 'itinerary'
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const currentUserId = useAuthStore((s) => s.user?.id);
  const isTripOwner = Boolean(trip?.ownerId && currentUserId && trip.ownerId === currentUserId);

  // Members state
  const [members, setMembers] = useState<TripMemberDto[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersSheetVisible, setMembersSheetVisible] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<GroupMessageDto[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  // Theme colors
  const theme = useMemo(() => {
    return {
      bg: isDark ? '#080D1A' : '#FFFFFF',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#475569',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      pillBg: isDark ? 'rgba(30, 41, 59, 0.65)' : '#F1F5F9',
      pillBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      codeBadgeBg: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F8FAFC',
      codeBadgeBorder: isDark ? 'rgba(56, 189, 248, 0.3)' : '#E2E8F0',
      copyBtnBg: isDark ? 'rgba(2, 132, 199, 0.25)' : '#BAE6FD',
      copyBtnText: isDark ? '#38BDF8' : '#0369A1',
      tabActiveBg: isDark ? '#0F172A' : '#1E293B',
      tabActiveText: '#FFFFFF',
      tabInactiveText: isDark ? '#94A3B8' : '#475569',
      pinnedCardBg: isDark ? 'rgba(245, 158, 11, 0.08)' : '#FFFDF0',
      pinnedCardBorder: isDark ? 'rgba(245, 158, 11, 0.3)' : '#FDE68A',
      pinnedLabelColor: isDark ? '#FBBF24' : '#B45309',
      pinnedTimeColor: isDark ? '#D97706' : '#92400E',
      travelerBubbleBg: isDark ? '#1E293B' : '#FFFFFF',
      travelerBubbleBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      travelerBubbleText: isDark ? '#F1F5F9' : '#1E293B',
      agentBubbleBg: isDark ? '#0369A1' : '#BAE6FD',
      agentBubbleText: isDark ? '#FFFFFF' : '#0F172A',
      agentNameColor: isDark ? '#E0F2FE' : '#1E40AF',
      agentTimeColor: isDark ? '#BAE6FD' : '#3B82F6',
      inputContainerBg: isDark ? '#0F172A' : '#FFFFFF',
      inputBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0',
      sendBtnBg: isDark ? 'rgba(2, 132, 199, 0.3)' : '#E0F2FE',
      sendBtnIcon: isDark ? '#38BDF8' : '#0284C7',
    };
  }, [isDark]);

  // Load trip data
  const loadTripData = async () => {
    if (!tripId) {
      setError('Trip ID is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    // 1. Seed immediately from tripStore cache for zero-flicker experience
    const cachedTrip = useTripStore.getState().upcomingTrips.find((t) => t.id === tripId);
    if (cachedTrip && !trip) {
      setTrip({
        id: cachedTrip.id,
        ownerId: '',
        title: cachedTrip.title,
        destination: cachedTrip.destination,
        category: cachedTrip.category,
        status: cachedTrip.status,
        startDate: cachedTrip.startDate || null,
        endDate: cachedTrip.endDate || null,
        totalDays: cachedTrip.totalDays,
        price: cachedTrip.price,
        clientGroup: cachedTrip.group,
        coverImageUrl: cachedTrip.image,
        primaryHotel: cachedTrip.hotel,
        primaryFlight: cachedTrip.flight || null,
        itineraryData: cachedTrip.itineraryData || null,
        createdAt: cachedTrip.createdAt,
        updatedAt: cachedTrip.createdAt,
        joinCode: cachedTrip.joinCode || null,
      });
    }

    // 2. Fetch fresh real data from backend via authenticated apiClient
    try {
      const freshTrip = await getTrip(tripId);
      setTrip(freshTrip);
    } catch (err: any) {
      console.error('[ManageTrip] Failed to fetch trip by ID:', err?.message || err);
      if (!cachedTrip) {
        setError('Unable to load this package trip. Please check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Load members data
  const loadMembers = async () => {
    if (!tripId) return;
    setMembersLoading(true);
    setMembersError(null);
    try {
      const data = await getTripMembers(tripId);
      setMembers(data);
    } catch (err: any) {
      console.error('[ManageTrip] Failed to fetch trip members:', err?.message || err);
      setMembersError('Unable to load members.');
    } finally {
      setMembersLoading(false);
    }
  };

  // Load chat messages
  const loadMessages = async () => {
    if (!tripId) return;
    setMessagesLoading(true);
    setMessagesError(null);
    try {
      const data = await getTripMessages(tripId);
      setMessages(data);
    } catch (err: any) {
      console.error('[ManageTrip] Failed to fetch trip messages:', err?.message || err);
      setMessagesError('Unable to load chat messages.');
    } finally {
      setMessagesLoading(false);
    }
  };

  useEffect(() => {
    loadTripData();
    loadMembers();
  }, [tripId]);

  useEffect(() => {
    if (activeTab === 'chat' && tripId) {
      loadMessages();
    }
  }, [activeTab, tripId]);

  // Send chat message
  const handleSendMessage = async () => {
    const textToSend = chatInput.trim();
    if (!textToSend || !tripId || sendingMessage) return;

    setSendingMessage(true);
    try {
      const newMsg = await sendTripMessage(tripId, textToSend);
      setMessages((prev) => [...prev, newMsg]);
      setChatInput('');
    } catch (err: any) {
      console.error('[ManageTrip] Failed to send message:', err?.message || err);
      Alert.alert('Send Error', 'Unable to send your message. Please check your connection and try again.');
    } finally {
      setSendingMessage(false);
    }
  };

  // Copy JoinCode handler
  const handleCopyCode = async () => {
    const code = trip?.joinCode || 'DPNM5Q';
    try {
      await Clipboard.setStringAsync(code);
      setCopiedCode(true);
      setTimeout(() => {
        setCopiedCode(false);
      }, 2000);
    } catch {
      Alert.alert('Copy Failed', `Join Code: ${code}`);
    }
  };

  // Parse structured itinerary data
  const parsedItinerary = useMemo(() => {
    if (!trip?.itineraryData) return null;
    let data = trip.itineraryData;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        return null;
      }
    }

    if (data.days && Array.isArray(data.days) && data.days.length > 0) {
      return data.days.map((d: any, idx: number) => {
        const dNum = d.dayNumber ?? d.day ?? idx + 1;
        const dTitle = d.title || d.theme || `Day ${dNum}`;
        const dDate = d.date || '';
        const activities = (d.activities || d.items || []).map((a: any, aIdx: number) => {
          const act = a.activity && typeof a.activity === 'object' ? a.activity : a;
          return {
            id: act.id ?? aIdx,
            time: act.time || a.time || a.startTime || '10:00 AM',
            endTime: act.endTime || a.endTime || '',
            title: act.title || act.name || a.title || 'Activity',
            duration: act.duration || (act.durationMinutes ? `${act.durationMinutes} mins` : '1 hr'),
            location: act.location || a.location || trip?.destination || '',
            genre: act.genre || a.category || 'Sightseeing',
            imageUrl: act.imageUrl || a.imageUrl || '',
            description: act.description || a.description || '',
          };
        });
        return {
          dayNumber: dNum,
          title: dTitle,
          date: dDate,
          activities,
        };
      });
    }

    const restoredMap = restoreItineraryFromData(data);
    const dayKeys = Object.keys(restoredMap)
      .map(Number)
      .filter((k) => !isNaN(k))
      .sort((a, b) => a - b);

    if (dayKeys.length > 0) {
      return dayKeys.map((dayNum) => {
        const acts = restoredMap[dayNum] || [];
        return {
          dayNumber: dayNum,
          title: `Day ${dayNum}`,
          date: '',
          activities: acts.map((act, idx) => ({
            id: act.id ?? idx,
            time: act.time || '10:00 AM',
            endTime: act.endTime || '',
            title: act.title || 'Activity',
            duration: act.duration || `${act.durationMinutes || 60} mins`,
            location: act.location || trip?.destination || '',
            genre: act.genre || 'Sightseeing',
            imageUrl: act.imageUrl || '',
            description: act.description || '',
          })),
        };
      });
    }

    return null;
  }, [trip]);

  // Extract real booking items
  const bookingItems = useMemo(() => {
    if (!trip) return [];
    const items: Array<{
      type: 'hotel' | 'flight' | 'activity';
      title: string;
      subtitle: string;
      details: string;
      dates?: string;
      status?: string;
    }> = [];

    if (trip.primaryHotel && trip.primaryHotel.trim().length > 0 && trip.primaryHotel !== 'Boutique Hotel') {
      const datesStr = trip.startDate && trip.endDate ? `${trip.startDate} → ${trip.endDate}` : undefined;
      items.push({
        type: 'hotel',
        title: trip.primaryHotel,
        subtitle: 'Primary Accommodation',
        details: `${trip.destination} • Confirmed`,
        dates: datesStr,
        status: 'Confirmed',
      });
    }

    if (trip.primaryFlight && trip.primaryFlight.trim().length > 0) {
      items.push({
        type: 'flight',
        title: trip.primaryFlight,
        subtitle: 'Flight Reservation',
        details: `Destination: ${trip.destination}`,
        dates: trip.startDate || undefined,
        status: 'Confirmed',
      });
    }

    let data = trip.itineraryData;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        data = null;
      }
    }

    if (data?.hotel?.name && data.hotel.name !== trip.primaryHotel) {
      items.push({
        type: 'hotel',
        title: data.hotel.name,
        subtitle: 'Accommodation',
        details: data.hotel.location || trip.destination,
        dates: data.hotel.checkInDate && data.hotel.checkOutDate ? `${data.hotel.checkInDate} → ${data.hotel.checkOutDate}` : undefined,
        status: 'Reserved',
      });
    }

    if (Array.isArray(data?.flights)) {
      data.flights.forEach((fl: any) => {
        const flightNum = fl.flightNumber || fl.airline;
        if (flightNum && flightNum !== trip.primaryFlight) {
          items.push({
            type: 'flight',
            title: `${fl.airline || ''} ${fl.flightNumber || ''}`.trim(),
            subtitle: fl.type === 'departure' ? 'Outbound Flight' : 'Inbound Flight',
            details: `${fl.departureAirport || 'Origin'} → ${fl.arrivalAirport || trip.destination}`,
            dates: fl.departureDate || undefined,
            status: 'Scheduled',
          });
        }
      });
    }

    if (Array.isArray(data?.bookings)) {
      data.bookings.forEach((b: any) => {
        items.push({
          type: 'activity',
          title: b.title || b.name || 'Tour / Experience',
          subtitle: b.type || 'Activity Booking',
          details: b.location || trip.destination,
          dates: b.date ? `${b.date} ${b.startTime ? `at ${b.startTime}` : ''}` : undefined,
          status: 'Confirmed',
        });
      });
    }

    return items;
  }, [trip]);

  // ── TARGET DAY CALCULATION (Current day based on calendar dates or passed parameter) ──
  const targetDay = useMemo(() => {
    const passedDay = Number(params.selectedDay || params.initialDay || params.day);
    if (!isNaN(passedDay) && passedDay >= 1) {
      return passedDay;
    }
    const totalDays = trip?.totalDays || (parsedItinerary && parsedItinerary.length) || 1;
    return calculateCurrentTripDay(trip?.startDate, trip?.endDate, totalDays);
  }, [params.selectedDay, params.initialDay, params.day, trip?.startDate, trip?.endDate, trip?.totalDays, parsedItinerary]);

  // Scrolling references for automatic navigation to current trip day
  const scrollViewRef = useRef<ScrollView>(null);
  const tabContainerY = useRef<number>(0);
  const dayPositions = useRef<Record<number, number>>({});
  const hasAutoScrolled = useRef(false);

  const scrollToCurrentDay = (animated = true) => {
    const yPos = dayPositions.current[targetDay];
    if (typeof yPos === 'number') {
      const targetScrollY = Math.max(0, tabContainerY.current + yPos - 12);
      scrollViewRef.current?.scrollTo({ y: targetScrollY, animated });
    } else if (tabContainerY.current > 0) {
      scrollViewRef.current?.scrollTo({ y: tabContainerY.current, animated });
    }
  };

  const handleTabPress = (tabKey: ActiveTab) => {
    setActiveTab(tabKey);
    if (tabKey === 'itinerary') {
      setTimeout(() => {
        scrollToCurrentDay(true);
      }, 100);
    }
  };

  // Auto-scroll on initial load when itinerary tab is active and days are laid out
  useEffect(() => {
    if (activeTab === 'itinerary' && parsedItinerary && parsedItinerary.length > 0 && !hasAutoScrolled.current) {
      const timer = setTimeout(() => {
        scrollToCurrentDay(false);
        hasAutoScrolled.current = true;
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [activeTab, parsedItinerary, targetDay]);

  // Loading state
  if (loading && !trip) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <ActivityIndicator size="large" color="#0284C7" />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading package trip details...</Text>
      </View>
    );
  }

  // Error state
  if (error && !trip) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
        <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
        <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>Unable to load this trip</Text>
        <Text style={[styles.errorSubtitle, { color: theme.textSecondary }]}>{error}</Text>
        <View style={styles.errorButtonRow}>
          <TouchableOpacity style={[styles.retryBtn, { backgroundColor: '#0284C7' }]} onPress={loadTripData}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.backBtnAlt, { borderColor: theme.cardBorder }]} onPress={() => router.back()}>
            <Text style={[styles.backBtnAltText, { color: theme.textSecondary }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const formattedDates = formatTripDates(trip?.startDate, trip?.endDate, trip?.totalDays || 1);
  const memberCount = members.length > 0 ? members.length : membersLoading ? '...' : 1;
  const tripTitle = trip?.title || 'Package Trip';
  const tripEmoji = getDestinationEmoji(trip?.destination, tripTitle);
  const joinCode = trip?.joinCode || '------';

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ── 1. MINIMAL TOP HEADER (Back on Left, 6 Members on Right) ─────── */}
      <View style={[styles.topHeader, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
          accessibilityLabel="Go Back"
        >
          <Ionicons name="chevron-back" size={18} color="#64748B" />
          <Text style={[styles.backBtnText, { color: '#64748B' }]}>Back</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.membersPill,
            { backgroundColor: theme.pillBg, borderColor: theme.pillBorder },
          ]}
          onPress={() => {
            setMembersSheetVisible(true);
            if (members.length === 0 && !membersLoading) {
              loadMembers();
            }
          }}
          activeOpacity={0.7}
          accessibilityLabel="View Trip Members"
        >
          <Ionicons name="people-outline" size={15} color="#475569" style={{ marginRight: 6 }} />
          <Text style={[styles.membersPillText, { color: theme.textPrimary }]}>
            {memberCount} Members
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── 2. SCROLLABLE BODY CONTENT ─────────────────────────────────── */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
          showsVerticalScrollIndicator={false}
        >
          {/* ── TRIP TITLE & DATES (Ultra-clean, with emoji on right) ─────── */}
          <View style={styles.titleSection}>
            <View style={styles.titleRow}>
              <Text style={[styles.tripTitle, { color: theme.textPrimary }]} numberOfLines={2}>
                {tripTitle}
              </Text>
              <Text style={styles.tripEmoji}>{tripEmoji}</Text>
            </View>

            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color="#EF4444" style={{ marginRight: 3 }} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                {trip?.destination || 'Goa'}
              </Text>

              <Text style={[styles.metaDot, { color: theme.textMuted }]}>•</Text>

              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                {formattedDates}
              </Text>
            </View>
          </View>

          {/* ── 3. SINGLE-ROW COMPACT INVITE CODE SECTION ──────────────────── */}
          <View style={styles.inviteRowSection}>
            <View style={styles.inviteLeftWrap}>
              <Text style={[styles.inviteLabel, { color: theme.textMuted }]}>
                INVITE CODE:
              </Text>
              <View
                style={[
                  styles.codeBadge,
                  { backgroundColor: theme.codeBadgeBg, borderColor: theme.codeBadgeBorder },
                ]}
              >
                <Text style={[styles.codeBadgeText, { color: theme.textPrimary }]}>
                  {joinCode}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.copyButton,
                {
                  backgroundColor: copiedCode ? '#10B981' : theme.copyBtnBg,
                },
              ]}
              onPress={handleCopyCode}
              activeOpacity={0.7}
              accessibilityLabel="Copy Invite Code"
            >
              <Ionicons
                name={copiedCode ? 'checkmark' : 'copy-outline'}
                size={14}
                color={copiedCode ? '#FFFFFF' : theme.copyBtnText}
                style={{ marginRight: 5 }}
              />
              <Text
                style={[
                  styles.copyButtonText,
                  { color: copiedCode ? '#FFFFFF' : theme.copyBtnText },
                ]}
              >
                {copiedCode ? 'Copied' : 'Copy Invite Code'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ── 4. PILL TABS BAR ───────────────────────────────────────────── */}
          <View style={styles.tabsRow}>
            {[
              { key: 'itinerary', label: 'Itinerary', icon: 'map' as const, color: '#0EA5E9' },
              { key: 'chat', label: 'Chat', icon: 'chatbubble' as const, color: '#0284C7' },
              { key: 'bookings', label: 'Bookings', icon: 'ticket' as const, color: '#EF4444' },
              { key: 'location', label: 'Location', icon: 'location' as const, color: '#10B981' },
            ].map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.tabPill,
                    isActive
                      ? [styles.tabPillActive, { backgroundColor: theme.tabActiveBg }]
                      : styles.tabPillInactive,
                  ]}
                  onPress={() => handleTabPress(tab.key as ActiveTab)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={tab.icon}
                    size={13}
                    color={isActive ? '#FFFFFF' : tab.color}
                    style={{ marginRight: 5 }}
                  />
                  <Text
                    style={[
                      styles.tabPillText,
                      {
                        color: isActive ? theme.tabActiveText : theme.tabInactiveText,
                        fontWeight: isActive ? '700' : '600',
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── 5. TAB CONTENT ─────────────────────────────────────────────── */}
          <View style={styles.tabContentContainer}>
            {/* ═════════ TAB 1: ITINERARY ═════════ */}
            {activeTab === 'itinerary' && (
              <View
                style={styles.itineraryTabContainer}
                onLayout={(e) => {
                  tabContainerY.current = e.nativeEvent.layout.y;
                }}
              >
                {/* Header Row: Planner Access if trip owner */}
                {isTripOwner && (
                  <TouchableOpacity
                    style={styles.openPlannerBtn}
                    onPress={() => {
                      router.push({
                        pathname: '/day-by-day' as any,
                        params: {
                          tripId: trip?.id,
                          tripName: trip?.title,
                          destination: trip?.destination,
                          startDate: trip?.startDate,
                          endDate: trip?.endDate,
                          numberOfDays: String(trip?.totalDays || parsedItinerary?.length || 1),
                          selectedDay: String(targetDay),
                          initialDay: String(targetDay),
                        },
                      });
                    }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="create-outline" size={13} color="#0284C7" style={{ marginRight: 5 }} />
                    <Text style={styles.openPlannerBtnText}>Open in Day Planner (Day {targetDay})</Text>
                  </TouchableOpacity>
                )}

                {parsedItinerary && parsedItinerary.length > 0 ? (
                  parsedItinerary.map((day: any) => {
                    const isToday = day.dayNumber === targetDay;
                    return (
                      <View
                        key={`day-${day.dayNumber}`}
                        onLayout={(e) => {
                          dayPositions.current[day.dayNumber] = e.nativeEvent.layout.y;
                        }}
                        style={[
                          styles.itineraryDayCard,
                          {
                            backgroundColor: theme.bg,
                            borderColor: isToday ? '#0284C7' : theme.cardBorder,
                            borderWidth: isToday ? 1.5 : 1,
                          },
                        ]}
                      >
                        <View style={[styles.dayHeaderRow, { borderBottomColor: theme.cardBorder }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <View style={[styles.dayNumberBadge, isToday && { backgroundColor: '#0284C7' }]}>
                              <Text style={[styles.dayNumberBadgeText, isToday && { color: '#FFFFFF' }]}>Day {day.dayNumber}</Text>
                            </View>
                            {isToday && (
                              <View style={styles.todayIndicatorBadge}>
                                <Text style={styles.todayIndicatorText}>TODAY</Text>
                              </View>
                            )}
                          </View>
                          <View style={styles.dayTitleWrap}>
                            <Text style={[styles.dayTitleText, { color: theme.textPrimary }]} numberOfLines={1}>
                              {day.title}
                            </Text>
                            {day.date ? (
                              <Text style={[styles.dayDateText, { color: theme.textSecondary }]}>{day.date}</Text>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.activityList}>
                          {day.activities && day.activities.length > 0 ? (
                            day.activities.map((act: any, actIdx: number) => (
                              <View key={`act-${act.id ?? actIdx}`} style={styles.activityItemRow}>
                                <View style={styles.timelineCol}>
                                  <View style={styles.timelineDot} />
                                  {actIdx < day.activities.length - 1 && <View style={[styles.timelineLine, { backgroundColor: theme.cardBorder }]} />}
                                </View>

                                <View style={styles.activityContentBox}>
                                  <View style={styles.activityTimeHeader}>
                                    <Text style={styles.activityTimeText}>
                                      {act.time}
                                      {act.endTime ? ` – ${act.endTime}` : ''}
                                    </Text>
                                    {act.duration ? (
                                      <Text style={[styles.activityDurationText, { color: theme.textSecondary }]}>
                                        • {act.duration}
                                      </Text>
                                    ) : null}
                                  </View>

                                  <Text style={[styles.activityTitleText, { color: theme.textPrimary }]}>
                                    {act.title}
                                  </Text>

                                  {act.location ? (
                                    <View style={styles.activityLocationRow}>
                                      <Ionicons name="location-outline" size={12} color={theme.textSecondary} style={{ marginRight: 3 }} />
                                      <Text style={[styles.activityLocationText, { color: theme.textSecondary }]}>{act.location}</Text>
                                    </View>
                                  ) : null}
                                </View>
                              </View>
                            ))
                          ) : (
                            <Text style={[styles.emptyDayText, { color: theme.textMuted }]}>
                              No scheduled activities for Day {day.dayNumber}.
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <View style={[styles.emptyPlaceholderCard, { borderColor: theme.cardBorder }]}>
                    <Ionicons name="map-outline" size={36} color={theme.textMuted} />
                    <Text style={[styles.emptyPlaceholderTitle, { color: theme.textPrimary }]}>
                      No itinerary available yet
                    </Text>
                    <Text style={[styles.emptyPlaceholderSubtitle, { color: theme.textSecondary }]}>
                      This package does not have an active schedule attached.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* ═════════ TAB 2: CHAT ═════════ */}
            {activeTab === 'chat' && (
              <View style={styles.chatSection}>
                {/* Pinned Announcement (ONLY IF REAL PINNED MESSAGE FROM BACKEND) */}
                {(() => {
                  const pinnedMsg = messages.find((m) => m.isPinned);
                  if (!pinnedMsg) return null;
                  return (
                    <View
                      style={[
                        styles.pinnedCard,
                        {
                          backgroundColor: theme.pinnedCardBg,
                          borderColor: theme.pinnedCardBorder,
                        },
                      ]}
                    >
                      <View style={styles.pinnedHeader}>
                        <View style={styles.pinnedLabelRow}>
                          <Text style={{ marginRight: 4, fontSize: 12 }}>📌</Text>
                          <Text style={[styles.pinnedLabelText, { color: theme.pinnedLabelColor }]}>
                            Pinned Announcement
                          </Text>
                        </View>
                        <Text style={[styles.pinnedTimeText, { color: theme.pinnedTimeColor }]}>
                          {formatMessageTime(pinnedMsg.createdAt)}
                        </Text>
                      </View>
                      <Text style={[styles.pinnedDescText, { color: theme.textPrimary }]}>
                        {pinnedMsg.text}
                      </Text>
                    </View>
                  );
                })()}

                {/* Conversation Messages */}
                {messagesLoading && messages.length === 0 ? (
                  <View style={styles.chatStatusBox}>
                    <ActivityIndicator size="small" color="#0284C7" />
                    <Text style={[styles.chatStatusText, { color: theme.textSecondary }]}>
                      Loading group conversation...
                    </Text>
                  </View>
                ) : messagesError && messages.length === 0 ? (
                  <View style={styles.chatStatusBox}>
                    <Ionicons name="alert-circle-outline" size={32} color="#EF4444" />
                    <Text style={[styles.chatStatusText, { color: theme.textPrimary }]}>
                      {messagesError}
                    </Text>
                    <TouchableOpacity
                      style={[styles.chatRetryBtn, { backgroundColor: '#0284C7' }]}
                      onPress={loadMessages}
                    >
                      <Text style={styles.chatRetryBtnText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : messages.length === 0 ? (
                  <View style={styles.chatEmptyState}>
                    <View style={[styles.chatEmptyIconCircle, { backgroundColor: theme.pillBg }]}>
                      <Ionicons name="chatbubbles-outline" size={32} color={theme.textMuted} />
                    </View>
                    <Text style={[styles.chatEmptyTitle, { color: theme.textPrimary }]}>
                      No messages yet
                    </Text>
                    <Text style={[styles.chatEmptySubtitle, { color: theme.textSecondary }]}>
                      Start the conversation with your group members.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.messagesList}>
                    {messages.map((m) => {
                      const isMe = Boolean(currentUserId && m.senderId === currentUserId);
                      const isTripOwner = Boolean(trip?.ownerId && m.senderId === trip.ownerId);
                      const senderName = isTripOwner
                        ? isMe
                          ? 'You (Travel Agent • Admin)'
                          : 'Travel Agent • Admin'
                        : isMe
                        ? 'You'
                        : m.senderFullName || m.senderUsername || 'Traveler';
                      const initials = isTripOwner
                        ? 'AG'
                        : getInitials(m.senderFullName || m.senderUsername || 'Traveler');
                      const avatarBg = isTripOwner ? '#0284C7' : getAvatarBgColor(m.senderId);
                      const time = formatMessageTime(m.createdAt);

                      return (
                        <View
                          key={m.id}
                          style={[
                            styles.chatRow,
                            isMe ? styles.chatRowAgent : styles.chatRowTraveler,
                          ]}
                        >
                          {/* Other User Avatar on Left */}
                          {!isMe && (
                            m.senderAvatarUrl ? (
                              <Image source={{ uri: m.senderAvatarUrl }} style={styles.chatAvatar} />
                            ) : (
                              <View style={[styles.chatAvatarCircle, { backgroundColor: avatarBg }]}>
                                <Text style={styles.chatAvatarInitials}>{initials}</Text>
                              </View>
                            )
                          )}

                          {/* Bubble */}
                          <View
                            style={[
                              styles.chatBubble,
                              isMe
                                ? [styles.chatBubbleAgent, { backgroundColor: theme.agentBubbleBg }]
                                : [
                                    styles.chatBubbleTraveler,
                                    {
                                      backgroundColor: theme.travelerBubbleBg,
                                      borderColor: theme.travelerBubbleBorder,
                                    },
                                  ],
                            ]}
                          >
                            <View style={styles.bubbleTopRow}>
                              <Text
                                style={[
                                  styles.bubbleSenderName,
                                  { color: isMe ? theme.agentNameColor : theme.textPrimary },
                                ]}
                              >
                                {senderName}
                              </Text>
                              <Text
                                style={[
                                  styles.bubbleTimestamp,
                                  { color: isMe ? theme.agentTimeColor : theme.textMuted },
                                ]}
                              >
                                {time}
                              </Text>
                            </View>

                            <Text
                              style={[
                                styles.bubbleMessageBody,
                                { color: isMe ? theme.agentBubbleText : theme.travelerBubbleText },
                              ]}
                            >
                              {m.text}
                            </Text>
                          </View>

                          {/* My Avatar on Right */}
                          {isMe && (
                            m.senderAvatarUrl ? (
                              <Image source={{ uri: m.senderAvatarUrl }} style={styles.chatAvatar} />
                            ) : (
                              <View style={[styles.chatAvatarCircle, { backgroundColor: isTripOwner ? '#0284C7' : '#2563EB' }]}>
                                <Text style={styles.chatAvatarInitials}>{initials}</Text>
                              </View>
                            )
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}


            {/* ═════════ TAB 3: BOOKINGS ═════════ */}
            {activeTab === 'bookings' && (
              <View style={styles.bookingsTabContainer}>
                {bookingItems.length > 0 ? (
                  bookingItems.map((item, index) => (
                    <View
                      key={`booking-${index}`}
                      style={[
                        styles.bookingCard,
                        {
                          backgroundColor: theme.bg,
                          borderColor: theme.cardBorder,
                        },
                      ]}
                    >
                      <View style={styles.bookingIconCircle}>
                        <Text style={{ fontSize: 18 }}>
                          {item.type === 'hotel' ? '🏨' : item.type === 'flight' ? '✈️' : '🎟️'}
                        </Text>
                      </View>

                      <View style={styles.bookingInfoWrap}>
                        <View style={styles.bookingTitleRow}>
                          <Text style={[styles.bookingTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {item.title}
                          </Text>
                          {item.status && (
                            <View style={styles.bookingStatusBadge}>
                              <Text style={styles.bookingStatusBadgeText}>{item.status}</Text>
                            </View>
                          )}
                        </View>

                        <Text style={[styles.bookingSubtitle, { color: theme.textSecondary }]}>
                          {item.subtitle}
                        </Text>

                        <Text style={[styles.bookingDetails, { color: theme.textPrimary }]}>
                          {item.details}
                        </Text>

                        {item.dates ? (
                          <View style={styles.bookingDateRow}>
                            <Ionicons name="time-outline" size={12} color={theme.textSecondary} style={{ marginRight: 4 }} />
                            <Text style={[styles.bookingDateText, { color: theme.textSecondary }]}>{item.dates}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={[styles.emptyPlaceholderCard, { borderColor: theme.cardBorder }]}>
                    <Ionicons name="ticket-outline" size={36} color={theme.textMuted} />
                    <Text style={[styles.emptyPlaceholderTitle, { color: theme.textPrimary }]}>
                      No bookings added yet
                    </Text>
                    <Text style={[styles.emptyPlaceholderSubtitle, { color: theme.textSecondary }]}>
                      Hotel reservations, flights, and activity vouchers will appear here.
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* ═════════ TAB 4: LOCATION ═════════ */}
            {activeTab === 'location' && (
              <TripGroupLocationTab trip={trip} members={members} />
            )}
          </View>
        </ScrollView>

        {/* ── 6. PINNED BOTTOM CHAT INPUT BAR ──────────────────────────── */}
        {activeTab === 'chat' && (
          <View
            style={[
              styles.bottomInputBar,
              {
                backgroundColor: theme.bg,
                borderTopColor: theme.cardBorder,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <View
              style={[
                styles.inputCapsule,
                {
                  backgroundColor: theme.inputContainerBg,
                  borderColor: theme.inputBorder,
                },
              ]}
            >
              <TextInput
                style={[styles.textInput, { color: theme.textPrimary }]}
                placeholder={isTripOwner ? "Type an update or reply as Travel Agent..." : "Message your group..."}
                placeholderTextColor={theme.textMuted}
                value={chatInput}
                onChangeText={setChatInput}
                multiline={false}
                maxLength={2000}
                returnKeyType="send"
                onSubmitEditing={handleSendMessage}
              />
              <TouchableOpacity
                style={[
                  styles.sendButtonCircle,
                  {
                    backgroundColor:
                      chatInput.trim().length > 0 && !sendingMessage
                        ? '#0284C7'
                        : theme.sendBtnBg,
                  },
                ]}
                onPress={handleSendMessage}
                disabled={chatInput.trim().length === 0 || sendingMessage}
                activeOpacity={0.8}
              >
                {sendingMessage ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name="paper-plane"
                    size={15}
                    color={chatInput.trim().length > 0 ? '#FFFFFF' : theme.sendBtnIcon}
                  />
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* ── MEMBERS BOTTOM SHEET MODAL ─────────────────────────────────── */}
      <Modal
        visible={membersSheetVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setMembersSheetVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setMembersSheetVisible(false)} />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: isDark ? '#0D1527' : '#FFFFFF',
                paddingBottom: insets.bottom + 16,
              },
            ]}
          >
            <View style={styles.modalHandleContainer}>
              <View style={[styles.modalHandle, { backgroundColor: isDark ? '#334155' : '#CBD5E1' }]} />
            </View>

            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderTitleRow}>
                <Ionicons name="people" size={20} color="#0284C7" style={{ marginRight: 8 }} />
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Trip Members</Text>
                {members.length > 0 && (
                  <View style={styles.memberCountBadge}>
                    <Text style={styles.memberCountBadgeText}>{members.length}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}
                onPress={() => setMembersSheetVisible(false)}
              >
                <Ionicons name="close" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            {membersLoading && members.length === 0 ? (
              <View style={styles.sheetCenterBox}>
                <ActivityIndicator size="small" color="#0284C7" />
                <Text style={[styles.sheetLoadingText, { color: theme.textSecondary }]}>Loading members...</Text>
              </View>
            ) : membersError && members.length === 0 ? (
              <View style={styles.sheetCenterBox}>
                <Ionicons name="alert-circle-outline" size={36} color="#EF4444" />
                <Text style={[styles.sheetErrorText, { color: theme.textPrimary }]}>{membersError}</Text>
                <TouchableOpacity
                  style={[styles.sheetRetryBtn, { backgroundColor: '#0284C7' }]}
                  onPress={loadMembers}
                >
                  <Text style={styles.sheetRetryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : members.length === 0 ? (
              <View style={styles.sheetCenterBox}>
                <Text style={[styles.sheetEmptyText, { color: theme.textSecondary }]}>No members found.</Text>
              </View>
            ) : (
              <ScrollView
                style={styles.membersListScroll}
                contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8 }}
                showsVerticalScrollIndicator={false}
              >
                {members.map((member) => {
                  const initials = getInitials(member.fullName, member.username);
                  const avatarBg = getAvatarBgColor(member.userId);
                  const joinedText = formatMemberJoinedDate(member.joinedAt);
                  const isAdmin = member.role?.toLowerCase() === 'admin';

                  return (
                    <View
                      key={member.id}
                      style={[
                        styles.memberItemCard,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.5)' : '#F8FAFC',
                          borderColor: theme.cardBorder,
                        },
                      ]}
                    >
                      {member.avatarUrl ? (
                        <Image source={{ uri: member.avatarUrl }} style={styles.memberAvatarImg} />
                      ) : (
                        <View style={[styles.memberAvatarCircle, { backgroundColor: avatarBg }]}>
                          <Text style={styles.memberAvatarInitials}>{initials}</Text>
                        </View>
                      )}

                      <View style={styles.memberInfoCol}>
                        <View style={styles.memberNameRow}>
                          <Text style={[styles.memberNameText, { color: theme.textPrimary }]} numberOfLines={1}>
                            {member.fullName || member.username || 'Traveler'}
                          </Text>
                          {isAdmin ? (
                            <View style={styles.adminBadge}>
                              <Ionicons name="shield-checkmark" size={11} color="#0284C7" style={{ marginRight: 3 }} />
                              <Text style={styles.adminBadgeText}>Admin</Text>
                            </View>
                          ) : (
                            <View style={styles.travelerBadge}>
                              <Text style={styles.travelerBadgeText}>Member</Text>
                            </View>
                          )}
                        </View>

                        {member.email ? (
                          <Text style={[styles.memberEmailText, { color: theme.textSecondary }]} numberOfLines={1}>
                            {member.email}
                          </Text>
                        ) : null}

                        <Text style={[styles.memberJoinedText, { color: theme.textMuted }]}>
                          {joinedText}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
  },
  errorSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  errorButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  backBtnAlt: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  backBtnAltText: {
    fontWeight: '600',
  },
  // ── 1. Top Header ───────────────────────────────────────────
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingRight: 10,
  },
  backBtnText: {
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 2,
  },
  membersPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  membersPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  // ── 2. Trip Title & Dates Section ───────────────────────────
  titleSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  tripTitle: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.3,
    flex: 1,
  },
  tripEmoji: {
    fontSize: 22,
    marginLeft: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaDot: {
    marginHorizontal: 8,
    fontSize: 12,
  },
  // ── 3. Single-Row Invite Code ───────────────────────────────
  inviteRowSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  inviteLeftWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inviteLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  codeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  codeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 1,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  copyButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  // ── 4. Pill Tabs Row ────────────────────────────────────────
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  tabPillActive: {},
  tabPillInactive: {
    backgroundColor: 'transparent',
  },
  tabPillText: {
    fontSize: 13,
  },
  // ── 5. Tab Content ──────────────────────────────────────────
  tabContentContainer: {
    paddingHorizontal: 16,
    marginTop: 4,
  },
  // Chat Section
  chatSection: {
    gap: 12,
  },
  pinnedCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  pinnedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  pinnedLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pinnedLabelText: {
    fontSize: 12,
    fontWeight: '800',
  },
  pinnedTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  pinnedTitleText: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  pinnedDescText: {
    fontSize: 12,
    lineHeight: 17,
  },
  chatStatusBox: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatStatusText: {
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
  },
  chatRetryBtn: {
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  chatRetryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  chatEmptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  chatEmptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  chatEmptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  chatEmptySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  messagesList: {
    gap: 14,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  chatRowTraveler: {
    justifyContent: 'flex-start',
    paddingRight: 32,
  },
  chatRowAgent: {
    justifyContent: 'flex-end',
    paddingLeft: 32,
  },
  chatAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginTop: 2,
  },
  chatAvatarCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  chatAvatarInitials: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  chatBubble: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chatBubbleTraveler: {
    borderTopLeftRadius: 4,
    borderWidth: 1,
  },
  chatBubbleAgent: {
    borderTopRightRadius: 4,
  },
  bubbleTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  bubbleSenderName: {
    fontSize: 12,
    fontWeight: '700',
  },
  bubbleTimestamp: {
    fontSize: 10,
  },
  bubbleMessageBody: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  // Bottom input
  bottomInputBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inputCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    height: 38,
    fontSize: 12.5,
  },
  sendButtonCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  // Itinerary tab
  itineraryTabContainer: {
    gap: 10,
  },
  itineraryDayCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
  },
  todayIndicatorBadge: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 8,
  },
  todayIndicatorText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  openPlannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(2, 132, 199, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 6,
  },
  openPlannerBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
  },
  dayNumberBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 10,
  },
  dayNumberBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0284C7',
  },
  dayTitleWrap: {
    flex: 1,
  },
  dayTitleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dayDateText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  activityList: {
    padding: 12,
  },
  activityItemRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  timelineCol: {
    width: 20,
    alignItems: 'center',
    marginRight: 8,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0284C7',
    marginTop: 6,
  },
  timelineLine: {
    width: 1.5,
    flex: 1,
    marginTop: 2,
  },
  activityContentBox: {
    flex: 1,
  },
  activityTimeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  activityTimeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0284C7',
  },
  activityDurationText: {
    fontSize: 11,
    marginLeft: 4,
  },
  activityTitleText: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  activityLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  activityLocationText: {
    fontSize: 11,
  },
  emptyDayText: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  emptyPlaceholderCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  emptyPlaceholderTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptyPlaceholderSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  comingSoonPill: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginTop: 16,
  },
  comingSoonPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
  },
  // Bookings tab
  bookingsTabContainer: {
    gap: 8,
  },
  bookingCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  bookingIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  bookingInfoWrap: {
    flex: 1,
  },
  bookingTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bookingTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  bookingStatusBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  bookingStatusBadgeText: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '700',
  },
  bookingSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  bookingDetails: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  bookingDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  bookingDateText: {
    fontSize: 11,
  },
  // Modal Sheet
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    width: '100%',
  },
  modalHandleContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  modalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  memberCountBadge: {
    backgroundColor: '#E0F2FE',
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  memberCountBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetCenterBox: {
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetLoadingText: {
    marginTop: 10,
    fontSize: 13,
  },
  sheetErrorText: {
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
  },
  sheetRetryBtn: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
  },
  sheetRetryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  sheetEmptyText: {
    fontSize: 13,
  },
  membersListScroll: {
    maxHeight: 420,
  },
  memberItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  memberAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  memberAvatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  memberAvatarInitials: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  memberInfoCol: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  memberNameText: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adminBadgeText: {
    color: '#0284C7',
    fontSize: 11,
    fontWeight: '700',
  },
  travelerBadge: {
    backgroundColor: 'rgba(100, 116, 139, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  travelerBadgeText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  memberEmailText: {
    fontSize: 12,
    marginBottom: 2,
  },
  memberJoinedText: {
    fontSize: 11,
  },
});
