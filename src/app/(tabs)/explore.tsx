// src/app/(tabs)/explore.tsx
// Normal User Package Discovery Screen — Phase 5D-2
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useThemeStore } from '@/stores/themeStore';
import { useAuthStore } from '@/stores/authStore';
import { useTripStore } from '@/stores/tripStore';
import { Colors } from '@/constants/theme';
import {
  getCategories,
  getPublishedPackages,
  type CategoryDto,
  type PublishedPackageResponse,
} from '@/services/tripApi';
import { getDestinationCoverImage } from '@/services/presetPlaces';
import { AgentItinerariesView } from '@/components/agent/AgentItinerariesView';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function ExploreScreen() {
  const activeRole = useAuthStore((s) => s.activeRole);

  // When logged in as Travel Agent, render the dedicated Agent Itineraries view
  if (activeRole === 'agent') {
    return <AgentItinerariesView />;
  }

  return <NormalUserExploreView />;
}

function NormalUserExploreView() {
  const isDark = useThemeStore((s) => s.isDark);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ search?: string; category?: string }>();

  // State
  const [searchQuery, setSearchQuery] = useState(params.search ? String(params.search) : '');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(
    params.category ? String(params.category).toLowerCase() : 'all'
  );
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [packages, setPackages] = useState<PublishedPackageResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const user = useAuthStore((s) => s.user);
  const upcomingTrips = useTripStore((s) => s.upcomingTrips);

  // Sync params when navigated from Home
  useEffect(() => {
    if (params.search !== undefined) {
      setSearchQuery(String(params.search));
    }
    if (params.category !== undefined) {
      setSelectedCategorySlug(String(params.category).toLowerCase());
    }
  }, [params.search, params.category]);

  // Fetch canonical categories
  useEffect(() => {
    let active = true;
    getCategories()
      .then((data) => {
        if (active && Array.isArray(data)) {
          setCategories(data);
        }
      })
      .catch((err) => {
        console.warn('[Explore] Failed to load categories:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch published packages
  const loadPackages = useCallback(
    async (showLoading = true) => {
      if (showLoading) setIsLoading(true);
      setErrorMsg(null);
      try {
        const catFilter =
          selectedCategorySlug && selectedCategorySlug !== 'all'
            ? selectedCategorySlug
            : undefined;
        const q = searchQuery.trim().length > 0 ? searchQuery.trim() : undefined;
        const result = await getPublishedPackages(q, catFilter, user?.id);

        // Filter out expired packages (Asia/Kolkata business date) and packages already joined by the user
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const filtered = (result || []).filter((p) => {
          if (p.endDate && p.endDate < todayStr) return false;
          if (upcomingTrips.some((t) => t.id === p.id)) return false;
          return true;
        });

        setPackages(filtered);
      } catch (err: any) {
        console.warn('[Explore] Failed to load published packages:', err);
        setErrorMsg('Unable to load packages. Please check your connection.');
        setPackages([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [searchQuery, selectedCategorySlug, user?.id, upcomingTrips]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPackages(true);
    }, 200);
    return () => clearTimeout(timer);
  }, [loadPackages]);

  // Re-fetch packages when navigating back to Explore to immediately reflect newly joined trips
  useFocusEffect(
    useCallback(() => {
      loadPackages(false);
    }, [loadPackages])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadPackages(false);
  };

  // Color theme helpers
  const theme = useMemo(
    () => ({
      bg: isDark ? '#080D1A' : '#F8FAFC',
      cardBg: isDark ? '#131A2D' : '#FFFFFF',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
      textPrimary: isDark ? '#FFFFFF' : '#0F172A',
      textSecondary: isDark ? '#94A3B8' : '#64748B',
      textMuted: isDark ? '#64748B' : '#94A3B8',
      inputBg: isDark ? '#131A2D' : '#F1F5F9',
      accent: '#2563EB',
      pillActiveBg: '#2563EB',
      pillActiveText: '#FFFFFF',
      pillInactiveBg: isDark ? 'rgba(255, 255, 255, 0.06)' : '#E2E8F0',
      pillInactiveText: isDark ? '#94A3B8' : '#475569',
    }),
    [isDark]
  );

  const formatDateRange = (start?: string | null, end?: string | null, totalDays?: number) => {
    if (start && end) {
      try {
        const s = new Date(start);
        const e = new Date(end);
        if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
          const sMonth = s.toLocaleString('default', { month: 'short' });
          const eMonth = e.toLocaleString('default', { month: 'short' });
          return `${s.getDate()} ${sMonth} – ${e.getDate()} ${eMonth}`;
        }
      } catch {
        return `${start} – ${end}`;
      }
    }
    return totalDays ? `${totalDays} Days` : 'Flexible Dates';
  };

  const renderCategoryPill = (label: string, slug: string) => {
    const isSelected = selectedCategorySlug === slug.toLowerCase();
    return (
      <TouchableOpacity
        key={slug}
        onPress={() => setSelectedCategorySlug(slug.toLowerCase())}
        style={[
          styles.pill,
          {
            backgroundColor: isSelected ? theme.pillActiveBg : theme.pillInactiveBg,
            borderColor: isSelected ? theme.pillActiveBg : 'transparent',
          },
        ]}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.pillText,
            { color: isSelected ? theme.pillActiveText : theme.pillInactiveText },
            isSelected && styles.pillTextActive,
          ]}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderPackageCard = ({ item }: { item: PublishedPackageResponse }) => {
    const coverUri = getDestinationCoverImage(item.destination, item.coverImageUrl);
    const dateRange = formatDateRange(item.startDate, item.endDate, item.totalDays);
    const packageCategories = item.categories || [];

    return (
      <TouchableOpacity
        style={[
          styles.card,
          {
            backgroundColor: theme.cardBg,
            borderColor: theme.cardBorder,
          },
        ]}
        activeOpacity={0.85}
        onPress={() => {
          router.push({
            pathname: '/package-details' as any,
            params: { id: item.id },
          });
        }}
      >
        {/* Card Cover Image */}
        <View style={styles.imageContainer}>
          <Image source={{ uri: coverUri }} style={styles.cardImage} resizeMode="cover" />
          {/* Duration Badge */}
          <View style={styles.durationBadge}>
            <Ionicons name="time-outline" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.durationBadgeText}>
              {item.totalDays} {item.totalDays === 1 ? 'Day' : 'Days'}
            </Text>
          </View>
          {/* Price Badge */}
          {item.price && (
            <View style={styles.priceBadge}>
              <Text style={styles.priceBadgeText}>{item.price}</Text>
            </View>
          )}
        </View>

        {/* Card Body */}
        <View style={styles.cardBody}>
          <View style={styles.destinationRow}>
            <Ionicons name="location" size={14} color={theme.accent} style={{ marginRight: 4 }} />
            <Text style={[styles.destinationText, { color: theme.accent }]}>
              {item.destination}
            </Text>
            <View style={{ flex: 1 }} />
            <View style={styles.dateRow}>
              <Ionicons
                name="calendar-outline"
                size={12}
                color={theme.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.dateText, { color: theme.textMuted }]}>{dateRange}</Text>
            </View>
          </View>

          <Text style={[styles.packageTitle, { color: theme.textPrimary }]} numberOfLines={2}>
            {item.title}
          </Text>

          {/* Creator attribution — below title, compact */}
          <View style={styles.creatorRow}>
            <Ionicons name="person-circle-outline" size={13} color={theme.textMuted} style={{ marginRight: 4 }} />
            <Text style={[styles.creatorText, { color: theme.textMuted }]} numberOfLines={1}>
              {item.creatorName ? `Created by ${item.creatorName}` : 'Travel Agent Package'}
            </Text>
          </View>

          {/* Category Chips */}
          {packageCategories.length > 0 && (
            <View style={styles.tagsContainer}>
              {packageCategories.slice(0, 3).map((cat) => (
                <View
                  key={cat.id}
                  style={[
                    styles.tagBadge,
                    {
                      backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#EFF6FF',
                      borderColor: isDark ? 'rgba(37, 99, 235, 0.3)' : '#BFDBFE',
                    },
                  ]}
                >
                  <Text style={[styles.tagBadgeText, { color: isDark ? '#93C5FD' : '#1D4ED8' }]}>
                    {cat.name}
                  </Text>
                </View>
              ))}
              {packageCategories.length > 3 && (
                <Text style={[styles.moreTagsText, { color: theme.textMuted }]}>
                  +{packageCategories.length - 3}
                </Text>
              )}
            </View>
          )}

          {/* Bottom Card Footer */}
          <View
            style={[
              styles.cardFooter,
              { borderTopColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9' },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons
                name="briefcase-outline"
                size={14}
                color={theme.textMuted}
                style={{ marginRight: 4 }}
              />
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Travel Agent
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.viewDetailsText, { color: theme.accent }]}>View Details</Text>
              <Ionicons name="chevron-forward" size={14} color={theme.accent} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    if (isLoading) return null;
    return (
      <View style={styles.emptyContainer}>
        <View
          style={[
            styles.emptyIconCircle,
            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9' },
          ]}
        >
          <Ionicons name="compass-outline" size={44} color={theme.textMuted} />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No Packages Found</Text>
        <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
          {searchQuery
            ? `No available travel packages match "${searchQuery}".`
            : 'No packages currently available in this category.'}
        </Text>
        {(searchQuery.length > 0 || selectedCategorySlug !== 'all') && (
          <TouchableOpacity
            style={[styles.resetBtn, { backgroundColor: theme.accent }]}
            onPress={() => {
              setSearchQuery('');
              setSelectedCategorySlug('all');
            }}
          >
            <Text style={styles.resetBtnText}>Clear All Filters</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]} edges={['top']}>
      {/* ── Screen Header ─────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Explore Packages</Text>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
            Handcrafted travel packages by certified travel agents
          </Text>
        </View>
      </View>

      {/* ── Search Bar ────────────────────────────────────────────────────── */}
      <View style={styles.searchContainer}>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.inputBg,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={18}
            color={theme.textMuted}
            style={{ marginRight: 8 }}
          />
          <TextInput
            style={[styles.searchInput, { color: theme.textPrimary }]}
            placeholder="Search by destination, package name, or tag..."
            placeholderTextColor={theme.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Horizontal Category Filter Pills ──────────────────────────────── */}
      <View style={styles.pillsWrapper}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsList}
          data={[{ id: 'all', name: 'All', slug: 'all', isActive: true }, ...categories]}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => renderCategoryPill(item.name, item.slug)}
        />
      </View>

      {/* ── Package List ──────────────────────────────────────────────────── */}
      {isLoading && !isRefreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
            Discovering published packages...
          </Text>
        </View>
      ) : (
        <FlatList
          data={packages}
          keyExtractor={(item) => item.id}
          renderItem={renderPackageCard}
          contentContainerStyle={[styles.cardsList, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmptyState}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.accent}
              colors={[theme.accent]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 2,
    fontWeight: '500',
  },
  searchContainer: {
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    height: '100%',
  },
  pillsWrapper: {
    marginBottom: 10,
  },
  pillsList: {
    paddingHorizontal: 18,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  pillTextActive: {
    fontWeight: '700',
  },
  cardsList: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 16,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 180,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  durationBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  durationBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  priceBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  priceBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  cardBody: {
    padding: 14,
  },
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  destinationText: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  packageTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 6,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  creatorText: {
    fontSize: 12,
    flex: 1,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    marginBottom: 12,
  },
  tagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  tagBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  moreTagsText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  viewDetailsText: {
    fontSize: 12.5,
    fontWeight: '700',
    marginRight: 2,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13.5,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 30,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  resetBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  resetBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
