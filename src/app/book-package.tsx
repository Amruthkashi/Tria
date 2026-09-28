// src/app/book-package.tsx
// Customer-Facing Package Booking Flow Screen — Phase 5D-4
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore } from '@/stores/tripStore';
import {
  getPublishedPackageById,
  joinTrip,
  type PublishedPackageResponse,
} from '@/services/tripApi';
import { getDestinationCoverImage } from '@/services/presetPlaces';

export default function BookPackageScreen() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();

  // Current authenticated user & profile
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);

  // Package state
  const [packageData, setPackageData] = useState<PublishedPackageResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Traveler form state (prefilled from profile / user metadata)
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [travelerCount, setTravelerCount] = useState<number>(1);
  const [specialRequests, setSpecialRequests] = useState<string>('');

  // Validation errors
  const [formErrors, setFormErrors] = useState<{
    fullName?: string;
    email?: string;
    phone?: string;
  }>({});

  // Booking Modals state
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [isBooking, setIsBooking] = useState<boolean>(false);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [bookingResult, setBookingResult] = useState<{
    joined: boolean;
    alreadyMember: boolean;
  } | null>(null);

  // Prefill user details once on mount or when user/profile changes
  useEffect(() => {
    const prefilledName =
      profile?.full_name ||
      profile?.fullName ||
      user?.user_metadata?.full_name ||
      profile?.username ||
      user?.user_metadata?.username ||
      '';
    const prefilledEmail = user?.email || profile?.email || '';
    const prefilledPhone =
      profile?.phone ||
      user?.user_metadata?.phone ||
      user?.phone ||
      '';

    if (prefilledName && !fullName) setFullName(prefilledName);
    if (prefilledEmail && !email) setEmail(prefilledEmail);
    if (prefilledPhone && !phone) setPhone(prefilledPhone);
  }, [user, profile]);

  const upcomingTrips = useTripStore((s) => s.upcomingTrips);

  // Fetch package details
  useEffect(() => {
    let active = true;
    if (!params.id) {
      setErrorMsg('No package ID specified.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    getPublishedPackageById(params.id, user?.id)
      .then((res) => {
        if (active) {
          setPackageData(res);
        }
      })
      .catch((err) => {
        console.warn('[BookPackage] Failed to load package:', err);
        if (active) {
          setErrorMsg('Failed to load package details. Please try again.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [params.id, user?.id]);

  // Determine membership state
  const isAlreadyMember = useMemo(() => {
    if (!packageData) return false;
    if (packageData.isAlreadyMember) return true;
    if (packageData.id && upcomingTrips.some((t) => t.id === packageData.id)) return true;
    return false;
  }, [packageData, upcomingTrips]);

  // Determine expiration state using Asia/Kolkata date
  const isExpired = useMemo(() => {
    if (!packageData) return false;
    if (packageData.isExpired) return true;
    if (packageData.endDate) {
      const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      return packageData.endDate < todayStr;
    }
    return false;
  }, [packageData]);

  const theme = useMemo(
    () => ({
      bg: isDark ? '#080D1A' : '#F8FAFC',
      cardBg: isDark ? '#131A2D' : '#FFFFFF',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#64748B',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      accent: '#2563EB',
      accentLight: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
      inputBg: isDark ? 'rgba(15, 23, 42, 0.7)' : '#F1F5F9',
      inputBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : '#CBD5E1',
      badgeBg: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
      badgeBorder: isDark ? 'rgba(37, 99, 235, 0.3)' : '#BFDBFE',
      badgeText: isDark ? '#93C5FD' : '#1D4ED8',
      errorRed: '#EF4444',
      bottomBarBg: isDark ? '#0D1527' : '#FFFFFF',
    }),
    [isDark]
  );

  // Price Calculation
  const priceInfo = useMemo(() => {
    if (!packageData?.price) {
      return {
        unitPriceStr: 'Flexible',
        totalPriceStr: 'Flexible',
        hasNumericPrice: false,
        unitNumeric: 0,
        totalNumeric: 0,
      };
    }

    const rawStr = packageData.price.trim();
    const currencyMatch = rawStr.match(/^([^\d\s]+)/);
    const currency = currencyMatch ? currencyMatch[1] : '$';

    const digitsOnly = rawStr.replace(/[^\d]/g, '');
    const unitNumeric = Number(digitsOnly);

    if (isNaN(unitNumeric) || unitNumeric <= 0) {
      return {
        unitPriceStr: rawStr,
        totalPriceStr: rawStr,
        hasNumericPrice: false,
        unitNumeric: 0,
        totalNumeric: 0,
      };
    }

    const totalNumeric = unitNumeric * travelerCount;
    return {
      unitPriceStr: `${currency}${unitNumeric.toLocaleString()}`,
      totalPriceStr: `${currency}${totalNumeric.toLocaleString()}`,
      hasNumericPrice: true,
      unitNumeric,
      totalNumeric,
      currency,
    };
  }, [packageData?.price, travelerCount]);

  // Date formatter
  const formattedDates = useMemo(() => {
    if (!packageData?.startDate || !packageData?.endDate) {
      return packageData?.totalDays ? `${packageData.totalDays} Days Adventure` : 'Flexible Dates';
    }
    try {
      const s = new Date(packageData.startDate);
      const e = new Date(packageData.endDate);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const sMonth = s.toLocaleString('default', { month: 'short' });
        const eMonth = e.toLocaleString('default', { month: 'short' });
        const sYear = s.getFullYear();
        const eYear = e.getFullYear();
        if (sYear === eYear) {
          return `${s.getDate()} ${sMonth} – ${e.getDate()} ${eMonth}, ${sYear}`;
        }
        return `${s.getDate()} ${sMonth} ${sYear} – ${e.getDate()} ${eMonth} ${eYear}`;
      }
    } catch {
      return `${packageData.startDate} – ${packageData.endDate}`;
    }
    return 'Flexible Dates';
  }, [packageData?.startDate, packageData?.endDate, packageData?.totalDays]);

  // Handle party size counter
  const handleDecrement = () => {
    if (travelerCount > 1) {
      setTravelerCount((prev) => prev - 1);
    }
  };

  const handleIncrement = () => {
    if (travelerCount < 10) {
      setTravelerCount((prev) => prev + 1);
    }
  };

  // Validation
  const validateForm = () => {
    const errors: { fullName?: string; email?: string; phone?: string } = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      errors.fullName = 'Please enter primary traveler full name.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    const cleanedPhone = phone.replace(/[^\d+]/g, '');
    if (!phone.trim() || cleanedPhone.length < 6) {
      errors.phone = 'Please enter a valid contact phone number.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 1. User presses "Book This Trip" -> open "Confirm Your Booking" modal
  const handleBookThisTripPress = () => {
    if (!validateForm()) {
      Alert.alert(
        'Missing Information',
        'Please review the highlighted traveler details before proceeding.'
      );
      return;
    }
    setShowConfirmModal(true);
  };
  const handleProceedPress = handleBookThisTripPress;

  // 2. User confirms in modal -> call protected POST /api/trips/{id}/join
  const handleConfirmBooking = async () => {
    if (!packageData?.id) return;

    setIsBooking(true);
    try {
      const res = await joinTrip(packageData.id);

      // Refresh store trips so the newly joined trip appears immediately in Trips tab & Home
      try {
        await useTripStore.getState().loadTrips(user?.id);
      } catch (loadErr) {
        console.warn('[BookPackage] loadTrips store refresh error:', loadErr);
      }

      setShowConfirmModal(false);
      setBookingResult({
        joined: res.joined,
        alreadyMember: res.alreadyMember,
      });
      setShowSuccessModal(true);
    } catch (err: any) {
      console.warn('[BookPackage] Join trip failed:', err);
      const msg = err.response?.data?.error || err.message || 'Could not complete booking. Please try again.';
      Alert.alert('Booking Error', msg);
    } finally {
      setIsBooking(false);
    }
  };

  // 3. User navigates to Normal User Trips tab
  const handleViewMyTrips = () => {
    setShowSuccessModal(false);
    router.replace('/(tabs)/wallet' as any);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
          Loading booking details...
        </Text>
      </SafeAreaView>
    );
  }

  if (errorMsg || !packageData) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.bg }]}>
        <Ionicons name="alert-circle-outline" size={54} color="#EF4444" />
        <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>Booking Error</Text>
        <Text style={[styles.errorSubtitle, { color: theme.textSecondary }]}>
          {errorMsg || 'Could not load package details.'}
        </Text>
        <TouchableOpacity
          style={[styles.backActionBtn, { backgroundColor: theme.accent }]}
          onPress={() => router.back()}
        >
          <Text style={styles.backActionBtnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (isAlreadyMember) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.bg }]}>
        <Ionicons name="checkmark-circle-outline" size={54} color="#10B981" />
        <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>Already Joined</Text>
        <Text style={[styles.errorSubtitle, { color: theme.textSecondary }]}>
          You are already a member of "{packageData.title}". You can view its full itinerary and group updates in My Trips.
        </Text>
        <TouchableOpacity
          style={[styles.backActionBtn, { backgroundColor: '#10B981' }]}
          onPress={() => router.replace('/(tabs)/wallet' as any)}
        >
          <Text style={styles.backActionBtnText}>View in My Trips</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (isExpired) {
    return (
      <SafeAreaView style={[styles.centerScreen, { backgroundColor: theme.bg }]}>
        <Ionicons name="alert-circle-outline" size={54} color="#EF4444" />
        <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>Package Expired</Text>
        <Text style={[styles.errorSubtitle, { color: theme.textSecondary }]}>
          This travel package has expired and can no longer be booked or joined.
        </Text>
        <TouchableOpacity
          style={[styles.backActionBtn, { backgroundColor: theme.accent }]}
          onPress={() => router.replace('/(tabs)/explore' as any)}
        >
          <Text style={styles.backActionBtnText}>Explore Active Packages</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const coverUri = getDestinationCoverImage(packageData.destination, packageData.coverImageUrl);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* ── Top Navigation Bar ────────────────────────────────────────────── */}
      <SafeAreaView edges={['top']} style={[styles.navHeader, { borderBottomColor: theme.cardBorder }]}>
        <TouchableOpacity
          style={[styles.backNavBtn, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.navTitleCol}>
          <Text style={[styles.navHeaderTitle, { color: theme.textPrimary }]}>Book Package</Text>
          <Text style={[styles.navHeaderSub, { color: theme.textMuted }]}>
            Review Details & Join Group
          </Text>
        </View>
        <View style={{ width: 38 }} />
      </SafeAreaView>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: insets.bottom + 90,
          }}
        >
          {/* ── Package Summary Card ────────────────────────────────────────── */}
          <View
            style={[
              styles.packageSummaryCard,
              { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <Image source={{ uri: coverUri }} style={styles.packageThumb} resizeMode="cover" />
            <View style={styles.packageMetaCol}>
              <View style={styles.destinationPillRow}>
                <Ionicons name="location" size={12} color={theme.accent} style={{ marginRight: 3 }} />
                <Text style={[styles.packageDestinationText, { color: theme.accent }]} numberOfLines={1}>
                  {packageData.destination}
                </Text>
                <View style={[styles.durationBadge, { backgroundColor: theme.badgeBg, borderColor: theme.badgeBorder }]}>
                  <Text style={[styles.durationBadgeText, { color: theme.badgeText }]}>
                    {packageData.totalDays} {packageData.totalDays === 1 ? 'Day' : 'Days'}
                  </Text>
                </View>
              </View>

              <Text style={[styles.packageTitleText, { color: theme.textPrimary }]} numberOfLines={2}>
                {packageData.title}
              </Text>

              <View style={styles.packageDatesRow}>
                <Ionicons name="calendar-outline" size={13} color={theme.textMuted} style={{ marginRight: 4 }} />
                <Text style={[styles.packageDatesText, { color: theme.textSecondary }]} numberOfLines={1}>
                  {formattedDates}
                </Text>
              </View>

              <View style={styles.packagePriceRow}>
                <Text style={[styles.packageBasePriceLabel, { color: theme.textMuted }]}>
                  From <Text style={[styles.packageBasePriceValue, { color: theme.textPrimary }]}>{packageData.price || 'Flexible'}</Text> / person
                </Text>
              </View>
            </View>
          </View>

          {/* ── Traveler Details Form Card ──────────────────────────────────── */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: theme.accentLight }]}>
                <Ionicons name="person" size={16} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Primary Traveler Details
                </Text>
                <Text style={[styles.sectionSub, { color: theme.textMuted }]}>
                  Prefilled from your profile. Update as needed for this booking.
                </Text>
              </View>
            </View>

            {/* Full Name */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                Full Name <Text style={{ color: theme.errorRed }}>*</Text>
              </Text>
              <View
                style={[
                  styles.textInputWrap,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: formErrors.fullName ? theme.errorRed : theme.inputBorder,
                  },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={16}
                  color={formErrors.fullName ? theme.errorRed : theme.textMuted}
                  style={styles.inputLeadingIcon}
                />
                <TextInput
                  style={[styles.textInputField, { color: theme.textPrimary }]}
                  placeholder="e.g. Sarah Jenkins"
                  placeholderTextColor={theme.textMuted}
                  value={fullName}
                  onChangeText={(val) => {
                    setFullName(val);
                    if (formErrors.fullName) {
                      setFormErrors((prev) => ({ ...prev, fullName: undefined }));
                    }
                  }}
                  autoCapitalize="words"
                />
              </View>
              {formErrors.fullName ? (
                <Text style={[styles.errorHelperText, { color: theme.errorRed }]}>
                  {formErrors.fullName}
                </Text>
              ) : null}
            </View>

            {/* Email */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                Email Address <Text style={{ color: theme.errorRed }}>*</Text>
              </Text>
              <View
                style={[
                  styles.textInputWrap,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: formErrors.email ? theme.errorRed : theme.inputBorder,
                  },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={16}
                  color={formErrors.email ? theme.errorRed : theme.textMuted}
                  style={styles.inputLeadingIcon}
                />
                <TextInput
                  style={[styles.textInputField, { color: theme.textPrimary }]}
                  placeholder="traveler@example.com"
                  placeholderTextColor={theme.textMuted}
                  value={email}
                  onChangeText={(val) => {
                    setEmail(val);
                    if (formErrors.email) {
                      setFormErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
              {formErrors.email ? (
                <Text style={[styles.errorHelperText, { color: theme.errorRed }]}>
                  {formErrors.email}
                </Text>
              ) : null}
            </View>

            {/* Phone */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                Phone Number <Text style={{ color: theme.errorRed }}>*</Text>
              </Text>
              <View
                style={[
                  styles.textInputWrap,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: formErrors.phone ? theme.errorRed : theme.inputBorder,
                  },
                ]}
              >
                <Ionicons
                  name="call-outline"
                  size={16}
                  color={formErrors.phone ? theme.errorRed : theme.textMuted}
                  style={styles.inputLeadingIcon}
                />
                <TextInput
                  style={[styles.textInputField, { color: theme.textPrimary }]}
                  placeholder="+1 (555) 019-2834"
                  placeholderTextColor={theme.textMuted}
                  value={phone}
                  onChangeText={(val) => {
                    setPhone(val);
                    if (formErrors.phone) {
                      setFormErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  keyboardType="phone-pad"
                />
              </View>
              {formErrors.phone ? (
                <Text style={[styles.errorHelperText, { color: theme.errorRed }]}>
                  {formErrors.phone}
                </Text>
              ) : null}
            </View>
          </View>

          {/* ── Party Size / Number of Travelers Card ───────────────────────── */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: theme.accentLight }]}>
                <Ionicons name="people" size={16} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Number of Travelers
                </Text>
                <Text style={[styles.sectionSub, { color: theme.textMuted }]}>
                  Select how many guests are joining this itinerary
                </Text>
              </View>
            </View>

            <View style={styles.counterRow}>
              <View style={styles.counterInfoCol}>
                <Text style={[styles.counterMainCount, { color: theme.textPrimary }]}>
                  {travelerCount} {travelerCount === 1 ? 'Guest' : 'Guests'}
                </Text>
                <Text style={[styles.counterHintText, { color: theme.textSecondary }]}>
                  {travelerCount === 1
                    ? 'Primary traveler only'
                    : `1 primary traveler + ${travelerCount - 1} companion${travelerCount > 2 ? 's' : ''}`}
                </Text>
              </View>

              <View style={styles.counterControlsBox}>
                <TouchableOpacity
                  style={[
                    styles.counterBtn,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.inputBorder,
                      opacity: travelerCount <= 1 ? 0.4 : 1,
                    },
                  ]}
                  onPress={handleDecrement}
                  disabled={travelerCount <= 1}
                  activeOpacity={0.7}
                >
                  <Ionicons name="remove" size={18} color={theme.textPrimary} />
                </TouchableOpacity>

                <View style={styles.counterValueDisplay}>
                  <Text style={[styles.counterValueNumber, { color: theme.textPrimary }]}>
                    {travelerCount}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.counterBtn,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.inputBorder,
                      opacity: travelerCount >= 10 ? 0.4 : 1,
                    },
                  ]}
                  onPress={handleIncrement}
                  disabled={travelerCount >= 10}
                  activeOpacity={0.7}
                >
                  <Ionicons name="add" size={18} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* ── Special Requests Card ───────────────────────────────────────── */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: theme.accentLight }]}>
                <Ionicons name="chatbox-ellipses" size={16} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Special Requirements (Optional)
                </Text>
                <Text style={[styles.sectionSub, { color: theme.textMuted }]}>
                  Dietary needs, room preferences, or arrival notes
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.textAreaWrap,
                { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
              ]}
            >
              <TextInput
                style={[styles.textAreaField, { color: theme.textPrimary }]}
                placeholder="e.g. Vegetarian meals requested, preference for high floor room, airport transfer required..."
                placeholderTextColor={theme.textMuted}
                value={specialRequests}
                onChangeText={setSpecialRequests}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                maxLength={500}
              />
            </View>
            <Text style={[styles.characterCountText, { color: theme.textMuted }]}>
              {specialRequests.length}/500 characters
            </Text>
          </View>

          {/* ── Estimated Pricing Review Card ──────────────────────────────── */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.cardBg, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIconBadge, { backgroundColor: theme.accentLight }]}>
                <Ionicons name="receipt-outline" size={16} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Pricing Review
                </Text>
                <Text style={[styles.sectionSub, { color: theme.textMuted }]}>
                  Estimated transparent cost breakdown
                </Text>
              </View>
            </View>

            <View style={styles.priceBreakdownBox}>
              <View style={styles.priceRow}>
                <Text style={[styles.priceRowLabel, { color: theme.textSecondary }]}>
                  Base Package Price
                </Text>
                <Text style={[styles.priceRowVal, { color: theme.textPrimary }]}>
                  {priceInfo.unitPriceStr} / person
                </Text>
              </View>

              <View style={styles.priceRow}>
                <Text style={[styles.priceRowLabel, { color: theme.textSecondary }]}>
                  Number of Guests
                </Text>
                <Text style={[styles.priceRowVal, { color: theme.textPrimary }]}>
                  × {travelerCount}
                </Text>
              </View>

              <View style={[styles.priceDivider, { backgroundColor: theme.cardBorder }]} />

              <View style={styles.totalPriceRow}>
                <View>
                  <Text style={[styles.totalPriceLabel, { color: theme.textPrimary }]}>
                    Estimated Total
                  </Text>
                  <Text style={[styles.totalPriceSub, { color: theme.textMuted }]}>
                    Package itinerary cost
                  </Text>
                </View>
                <Text style={[styles.totalPriceValue, { color: theme.accent }]}>
                  {priceInfo.totalPriceStr}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Sticky Bottom Bar ─────────────────────────────────────────────── */}
      <View
        style={[
          styles.bottomStickyBar,
          {
            backgroundColor: theme.bottomBarBg,
            borderColor: theme.cardBorder,
            paddingBottom: insets.bottom > 0 ? insets.bottom + 6 : 14,
          },
        ]}
      >
        <View style={styles.bottomBarPriceCol}>
          <Text style={[styles.bottomBarLabel, { color: theme.textMuted }]}>
            Estimated ({travelerCount} {travelerCount === 1 ? 'Guest' : 'Guests'})
          </Text>
          <Text style={[styles.bottomBarValue, { color: theme.textPrimary }]}>
            {priceInfo.totalPriceStr}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.bookTripBtn, { backgroundColor: theme.accent }]}
          onPress={handleBookThisTripPress}
          activeOpacity={0.85}
        >
          <Ionicons name="ticket-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.bookTripBtnText}>Book This Trip</Text>
        </TouchableOpacity>
      </View>

      {/* ── 1. Confirm Your Booking Modal ─────────────────────────────────── */}
      <Modal
        visible={showConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isBooking) setShowConfirmModal(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <View style={[styles.modalIconBadge, { backgroundColor: theme.accentLight }]}>
                <Ionicons name="bookmark-outline" size={20} color={theme.accent} />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                  Confirm Your Booking
                </Text>
                <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
                  Join the travel package squad
                </Text>
              </View>
              {!isBooking && (
                <TouchableOpacity
                  onPress={() => setShowConfirmModal(false)}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={20} color={theme.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            {/* Modal Summary Items */}
            <View style={[styles.modalSummaryBox, { backgroundColor: theme.inputBg, borderColor: theme.cardBorder }]}>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Package:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]} numberOfLines={1}>
                  {packageData.title}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Destination:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]}>
                  {packageData.destination}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Dates:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]}>
                  {formattedDates}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Travelers:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]}>
                  {travelerCount} {travelerCount === 1 ? 'Traveler' : 'Travelers'}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Estimated Total:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.accent, fontWeight: '700' }]}>
                  {priceInfo.totalPriceStr}
                </Text>
              </View>
            </View>

            {/* Modal Actions */}
            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor: theme.cardBorder }]}
                onPress={() => setShowConfirmModal(false)}
                disabled={isBooking}
                activeOpacity={0.7}
              >
                <Text style={[styles.modalCancelBtnText, { color: theme.textSecondary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: theme.accent, opacity: isBooking ? 0.7 : 1 }]}
                onPress={handleConfirmBooking}
                disabled={isBooking}
                activeOpacity={0.85}
              >
                {isBooking ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmBtnText}>Confirm Booking</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── 2. Booking Success / Already Joined Modal ─────────────────────── */}
      <Modal
        visible={showSuccessModal}
        transparent
        animationType="fade"
        onRequestClose={handleViewMyTrips}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <View style={styles.modalHeaderRow}>
              <View
                style={[
                  styles.modalIconBadge,
                  {
                    backgroundColor: bookingResult?.alreadyMember
                      ? (isDark ? 'rgba(37, 99, 235, 0.2)' : '#EFF6FF')
                      : (isDark ? 'rgba(16, 185, 129, 0.2)' : '#ECFDF5'),
                  },
                ]}
              >
                <Ionicons
                  name={bookingResult?.alreadyMember ? 'information-circle' : 'checkmark'}
                  size={22}
                  color={bookingResult?.alreadyMember ? '#2563EB' : '#10B981'}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                  {bookingResult?.alreadyMember
                    ? "You're Already Joined"
                    : 'Trip Booked Successfully!'}
                </Text>
                <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
                  {bookingResult?.alreadyMember
                    ? 'You are already a member of this trip group.'
                    : "You're now part of this trip group."}
                </Text>
              </View>
            </View>

            {/* Brief Trip Info */}
            <View style={[styles.modalSummaryBox, { backgroundColor: theme.inputBg, borderColor: theme.cardBorder }]}>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Package:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]} numberOfLines={1}>
                  {packageData.title}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Destination:</Text>
                <Text style={[styles.summaryItemVal, { color: theme.textPrimary }]}>
                  {packageData.destination}
                </Text>
              </View>
              <View style={styles.summaryItemRow}>
                <Text style={[styles.summaryItemLabel, { color: theme.textMuted }]}>Status:</Text>
                <Text style={[styles.summaryItemVal, { color: '#10B981', fontWeight: '700' }]}>
                  Member Confirmed
                </Text>
              </View>
            </View>

            {/* View My Trips Button */}
            <TouchableOpacity
              style={[styles.modalPrimaryBtn, { backgroundColor: theme.accent }]}
              onPress={handleViewMyTrips}
              activeOpacity={0.85}
            >
              <Ionicons name="map-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.modalPrimaryBtnText}>View My Trips</Text>
            </TouchableOpacity>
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
  centerScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 6,
  },
  errorSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  backActionBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backActionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  // ── Nav Header ────────────────────────────────────────────────────────────
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navTitleCol: {
    alignItems: 'center',
  },
  navHeaderTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  navHeaderSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // ── Package Summary Card ──────────────────────────────────────────────────
  packageSummaryCard: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  packageThumb: {
    width: 84,
    height: 94,
    borderRadius: 12,
    marginRight: 12,
  },
  packageMetaCol: {
    flex: 1,
    justifyContent: 'space-between',
  },
  destinationPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  packageDestinationText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
    marginRight: 6,
  },
  durationBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  durationBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  packageTitleText: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    marginVertical: 2,
  },
  packageDatesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  packageDatesText: {
    fontSize: 12,
  },
  packagePriceRow: {
    marginTop: 2,
  },
  packageBasePriceLabel: {
    fontSize: 11,
  },
  packageBasePriceValue: {
    fontWeight: '700',
    fontSize: 13,
  },

  // ── Section Cards ─────────────────────────────────────────────────────────
  sectionCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sectionIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 2,
  },

  // ── Input Fields ──────────────────────────────────────────────────────────
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  textInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 46,
  },
  inputLeadingIcon: {
    marginRight: 8,
  },
  textInputField: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  errorHelperText: {
    fontSize: 11,
    marginTop: 4,
    marginLeft: 2,
  },

  // ── Counter Row ───────────────────────────────────────────────────────────
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  counterInfoCol: {
    flex: 1,
  },
  counterMainCount: {
    fontSize: 16,
    fontWeight: '700',
  },
  counterHintText: {
    fontSize: 12,
    marginTop: 2,
  },
  counterControlsBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  counterBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterValueDisplay: {
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValueNumber: {
    fontSize: 17,
    fontWeight: '700',
  },

  // ── Text Area ─────────────────────────────────────────────────────────────
  textAreaWrap: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 80,
  },
  textAreaField: {
    fontSize: 14,
    lineHeight: 20,
    minHeight: 60,
  },
  characterCountText: {
    fontSize: 11,
    textAlign: 'right',
    marginTop: 4,
  },

  // ── Pricing Breakdown Box ─────────────────────────────────────────────────
  priceBreakdownBox: {
    marginBottom: 4,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  priceRowLabel: {
    fontSize: 13,
  },
  priceRowVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  priceDivider: {
    height: 1,
    marginVertical: 8,
  },
  totalPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  totalPriceLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  totalPriceSub: {
    fontSize: 11,
    marginTop: 1,
  },
  totalPriceValue: {
    fontSize: 18,
    fontWeight: '800',
  },

  // ── Sticky Bottom Bar ─────────────────────────────────────────────────────
  bottomStickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  bottomBarPriceCol: {
    flex: 1,
    marginRight: 12,
  },
  bottomBarLabel: {
    fontSize: 11,
  },
  bottomBarValue: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 1,
  },
  bookTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  bookTripBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // ── Modal ─────────────────────────────────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSummaryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
  },
  summaryItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  summaryItemLabel: {
    fontSize: 13,
    width: 110,
  },
  summaryItemVal: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  modalPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
