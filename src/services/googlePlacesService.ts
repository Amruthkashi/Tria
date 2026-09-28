// src/services/googlePlacesService.ts
// Primary Travel Place Discovery via Google Places API (New) Text Search
import type { PlaceCategory, NormalizedPlace } from './placesService';
import { getGenreFallbackImage } from './presetPlaces';

// Environment variable for Google Maps API Key (never logged or hardcoded)
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';

// ── In-Memory Request & Session Cache ────────────────────────────────────────
const GOOGLE_PLACES_CACHE = new Map<string, NormalizedPlace[]>();
const PENDING_REQUESTS = new Map<string, Promise<NormalizedPlace[]>>();

// Irrelevant business & utility types to filter out from travel search results
const IRRELEVANT_TYPES = new Set([
  'accounting',
  'atm',
  'bank',
  'beauty_salon',
  'car_dealer',
  'car_rental',
  'car_repair',
  'car_wash',
  'cemetery',
  'city_hall',
  'courthouse',
  'dentist',
  'doctor',
  'drugstore',
  'dry_cleaner',
  'electrician',
  'embassy',
  'fire_station',
  'funeral_home',
  'gas_station',
  'general_contractor',
  'grocery_store',
  'hair_care',
  'hardware_store',
  'hospital',
  'insurance_agency',
  'laundry',
  'lawyer',
  'local_government_office',
  'locksmith',
  'moving_company',
  'painter',
  'parking',
  'pharmacy',
  'physiotherapist',
  'plumber',
  'police',
  'post_office',
  'primary_school',
  'real_estate_agency',
  'roofing_contractor',
  'school',
  'secondary_school',
  'storage',
  'supermarket',
  'university',
  'veterinary_care',
]);

// Types that strongly indicate genuine tourist attractions & travel experiences
const TRAVEL_TYPES = new Set([
  'tourist_attraction',
  'historical_landmark',
  'monument',
  'museum',
  'art_gallery',
  'park',
  'national_park',
  'state_park',
  'amusement_park',
  'theme_park',
  'water_park',
  'zoo',
  'aquarium',
  'botanical_garden',
  'viewpoint',
  'scenic_point',
  'beach',
  'hiking_area',
  'campground',
  'place_of_worship',
  'hindu_temple',
  'church',
  'mosque',
  'synagogue',
  'buddhist_temple',
  'cultural_center',
  'performing_arts_theater',
  'opera_house',
  'concert_hall',
  'stadium',
  'restaurant',
  'cafe',
  'bakery',
  'bar',
  'shopping_mall',
  'market',
  'night_market',
]);

interface GoogleRawPlace {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  primaryType?: string;
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  googleMapsUri?: string;
  websiteUri?: string;
  editorialSummary?: { text?: string; languageCode?: string };
  photos?: Array<{
    name?: string;
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: Array<{
      displayName?: string;
      uri?: string;
      photoUri?: string;
    }>;
  }>;
}

/**
 * Normalizes string for deduplication keys
 */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Maps Google primaryType and types array to TRIA PlaceCategory
 */
function mapGoogleCategory(primaryType?: string, types?: string[], name?: string): PlaceCategory {
  const combined = [primaryType || '', ...(types || [])].map((t) => t.toLowerCase());
  const lowerName = (name || '').toLowerCase();

  // Beaches
  if (
    combined.some((t) => t.includes('beach') || t.includes('coastal')) ||
    lowerName.includes('beach') ||
    lowerName.includes('cove') ||
    lowerName.includes('bay')
  ) {
    return 'Beaches';
  }

  // Food & Dining
  if (
    combined.some(
      (t) =>
        t.includes('restaurant') ||
        t.includes('cafe') ||
        t.includes('food') ||
        t.includes('bakery') ||
        t.includes('bar') ||
        t.includes('bistro')
    )
  ) {
    return 'Food';
  }

  // Default to Attractions (sightseeing, monuments, museums, temples, parks)
  return 'Attractions';
}

/**
 * Cleans destination string of noise suffixes (Vacation, Trip, etc.)
 */
function cleanDestinationForSearch(destination: string): string {
  return destination
    .replace(/[^\w\s]/g, ' ')
    .replace(/\b(vacation|trip|holiday|holidays|tour|tours|itinerary|travel)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Constructs a travel-oriented search query for Google Places
 */
function buildTravelQuery(destination: string, category: PlaceCategory = 'All'): string {
  const cleanDest = cleanDestinationForSearch(destination);

  if (category === 'Beaches') {
    return `best beaches, coastal viewpoints, and seaside spots in ${cleanDest}`;
  }
  if (category === 'Food') {
    return `famous local food, iconic restaurants, and cafes in ${cleanDest}`;
  }
  if (category === 'Attractions') {
    return `top tourist attractions, historic landmarks, museums, and viewpoints in ${cleanDest}`;
  }

  // Comprehensive travel query
  return `top tourist attractions, landmarks, beaches, and sights in ${cleanDest}`;
}

/**
 * Estimates sensible visit duration based on place category and types
 */
function estimateDuration(category: PlaceCategory, types: string[] = []): string {
  if (category === 'Food') return '1.5 hours';
  if (category === 'Beaches') return '2.5 hours';
  if (types.some((t) => t.includes('museum') || t.includes('gallery') || t.includes('park'))) {
    return '2 hours';
  }
  return '1.5 hours';
}

/**
 * Builds Google photo thumbnail/media URL from photo resource name
 */
function buildGooglePhotoUrl(photoName?: string): string | null {
  if (!photoName || !GOOGLE_MAPS_API_KEY) return null;
  // Google Places API (New) Photo Media endpoint: redirects to actual image
  return `https://places.googleapis.com/v1/${photoName}/media?maxHeightPx=600&maxWidthPx=800&key=${GOOGLE_MAPS_API_KEY}`;
}

/**
 * Executes Google Places (New) Text Search with full deduplication, travel filtering,
 * cost protection, and in-flight mutex.
 */
export async function searchGooglePlaces(
  destination: string,
  category: PlaceCategory = 'All',
  customQuery?: string
): Promise<NormalizedPlace[]> {
  if (!GOOGLE_MAPS_API_KEY) {
    return [];
  }

  const cleanDest = cleanDestinationForSearch(destination);
  if (!cleanDest) return [];

  const textQuery = customQuery?.trim()
    ? `${customQuery.trim()} in ${cleanDest}`
    : buildTravelQuery(cleanDest, category);

  const cacheKey = `${cleanDest.toLowerCase()}__${category}__${textQuery.toLowerCase()}`;

  // 1. Check in-memory query cache
  if (GOOGLE_PLACES_CACHE.has(cacheKey)) {
    return GOOGLE_PLACES_CACHE.get(cacheKey)!;
  }

  // 2. Prevent duplicate in-flight requests (Mutex)
  if (PENDING_REQUESTS.has(cacheKey)) {
    return await PENDING_REQUESTS.get(cacheKey)!;
  }

  const fetchPromise = (async (): Promise<NormalizedPlace[]> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    try {
      // Specific field mask: strictly avoids X-Goog-FieldMask: *
      const fieldMask = [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.primaryType',
        'places.types',
        'places.rating',
        'places.userRatingCount',
        'places.businessStatus',
        'places.googleMapsUri',
        'places.websiteUri',
        'places.editorialSummary',
        'places.photos',
      ].join(',');

      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify({
          textQuery,
          languageCode: 'en',
          maxResultCount: 20,
        }),
      });

      if (!res.ok) {
        // Handle 400, 403, 429 quota exhaustion gracefully
        return [];
      }

      const data = await res.json();
      const rawPlaces: GoogleRawPlace[] = Array.isArray(data?.places) ? data.places : [];
      if (rawPlaces.length === 0) return [];

      const normalizedList: NormalizedPlace[] = [];
      const seenIds = new Set<string>();
      const seenNameCoordKeys = new Set<string>();

      for (let i = 0; i < rawPlaces.length; i++) {
        const p = rawPlaces[i];
        const placeId = p.id || `google-${i}`;
        const name = p.displayName?.text?.trim();
        if (!name) continue;

        // Filter permanently closed or inactive businesses
        if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') {
          continue;
        }

        const types = Array.isArray(p.types) ? p.types : [];
        const primaryType = p.primaryType || types[0] || '';

        // ── Filter obvious irrelevant business types ──────────────────────────
        const isIrrelevant = types.some((t) => IRRELEVANT_TYPES.has(t.toLowerCase()));
        if (isIrrelevant) {
          // If it's flagged as irrelevant, only allow if explicitly marked as a tourist attraction
          const isAttraction = types.some((t) => t === 'tourist_attraction' || t === 'historical_landmark');
          if (!isAttraction) continue;
        }

        // ── Deduplication by ID and Name + Coordinates ────────────────────────
        if (seenIds.has(placeId)) continue;

        const lat = p.location?.latitude;
        const lon = p.location?.longitude;
        const nameKey = `${normalizeName(name)}_${lat ? lat.toFixed(3) : '0'}_${lon ? lon.toFixed(3) : '0'}`;

        if (seenNameCoordKeys.has(nameKey)) continue;

        seenIds.add(placeId);
        seenNameCoordKeys.add(nameKey);

        const placeCat = mapGoogleCategory(primaryType, types, name);
        const address = p.formattedAddress || cleanDest;

        // Format a friendly neighborhood/location string from address
        const locationParts = address.split(',').map((s) => s.trim());
        const shortLocation = locationParts.length > 2 ? `${locationParts[0]}, ${locationParts[1]}` : address;

        // Rating & user count
        const rating = typeof p.rating === 'number' ? Math.round(p.rating * 10) / 10 : 4.4;
        const userRatingCount = p.userRatingCount || 0;

        // Photo URL
        const firstPhoto = p.photos?.[0];
        const googlePhotoUrl = buildGooglePhotoUrl(firstPhoto?.name);
        const authorName = firstPhoto?.authorAttributions?.[0]?.displayName;
        const photoAttribution = authorName ? `${authorName} (Google)` : 'Google Maps';

        const description =
          p.editorialSummary?.text ||
          `Renowned ${placeCat.toLowerCase()} destination in ${cleanDest}. A popular highlight featuring unique local charm and sights.`;

        const duration = estimateDuration(placeCat, types);
        const defaultTime = i === 0 ? '10:00 AM' : i === 1 ? '01:30 PM' : i === 2 ? '04:30 PM' : '07:00 PM';

        normalizedList.push({
          id: placeId,
          name,
          address,
          location: shortLocation,
          latitude: lat,
          longitude: lon,
          category: placeCat,
          types,
          primaryType,
          rating,
          userRatingCount,
          businessStatus: p.businessStatus || 'OPERATIONAL',
          description,
          websiteUrl: p.websiteUri,
          mapsUrl: p.googleMapsUri,
          imageUrl: googlePhotoUrl || getGenreFallbackImage(placeCat),
          imageSource: googlePhotoUrl ? 'google' : 'fallback',
          imageAttribution: googlePhotoUrl ? photoAttribution : undefined,
          source: 'google',
          duration,
          suggestedTime: defaultTime,
          timings: placeCat === 'Food' ? '11:30 AM – 11:00 PM' : '09:00 AM – 06:30 PM',
          suggestions: `Top travel highlight in ${cleanDest}. Excellent spot for photography, local culture, and sightseeing.`,
        });
      }

      // ── Prioritize Genuine Travel Attractions ─────────────────────────────
      normalizedList.sort((a, b) => {
        const aIsTravel = (a.types || []).some((t) => TRAVEL_TYPES.has(t));
        const bIsTravel = (b.types || []).some((t) => TRAVEL_TYPES.has(t));

        if (aIsTravel && !bIsTravel) return -1;
        if (!aIsTravel && bIsTravel) return 1;

        // Rank by user rating count & rating
        const scoreA = (a.rating || 4) * Math.log10(Math.max(a.userRatingCount || 10, 10));
        const scoreB = (b.rating || 4) * Math.log10(Math.max(b.userRatingCount || 10, 10));
        return scoreB - scoreA;
      });

      GOOGLE_PLACES_CACHE.set(cacheKey, normalizedList);
      return normalizedList;
    } catch {
      // Network error, abort, or offline
      return [];
    } finally {
      clearTimeout(timeoutId);
      PENDING_REQUESTS.delete(cacheKey);
    }
  })();

  PENDING_REQUESTS.set(cacheKey, fetchPromise);
  return await fetchPromise;
}

/**
 * Clear the in-memory Google Places cache (for tests/resets)
 */
export function clearGooglePlacesCache() {
  GOOGLE_PLACES_CACHE.clear();
  PENDING_REQUESTS.clear();
}
