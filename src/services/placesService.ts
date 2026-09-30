// src/services/placesService.ts
// Multi-Tier Place Discovery Orchestrator:
// 1. Google Places API (New) Text Search (Primary Source)
//    ↓ (with Wikimedia Commons photo enrichment when Google lacks photo)
// 2. Geoapify Places Search (Commercial fallback)
//    ↓
// 3. Wikipedia Geosearch (Free live fallback)
//    ↓
// 4. Curated City Presets (TRIA instant curated presets)
//    ↓
// 5. Curated Category Fallback (Offline fallback, guarantees non-empty UI)

import { fetchWikipediaSummary } from './wikipediaService';
import { searchGooglePlaces } from './googlePlacesService';
import { fetchWikimediaPlacePhoto } from './wikimediaCommonsService';
import { geocodeCity, searchGeoapifyPlaces } from './geoapifyService';
import { fetchWikipediaGeosearchPlaces } from './wikipediaGeosearch';
import {
  findCityPreset,
  normalizeDestination,
  getFallbackPlacesForDestination,
  getGenreFallbackImage,
} from './presetPlaces';
import { discoverPlacesFromBackend } from './tripApi';
import { API_BASE_URL } from '@/lib/api';

export type PlaceCategory =
  | 'All'
  | 'Beaches'
  | 'Attractions'
  | 'Food'
  | 'Culture'
  | 'Religious'
  | 'Nature'
  | 'Shopping'
  | 'Nightlife'
  | 'Activities';

/**
 * Normalized Place Model shared across all discovery tiers and modes (Manual & Semi-AI)
 */
export interface NormalizedPlace {
  id: string;
  name: string;
  address?: string;
  location: string;
  latitude?: number;
  longitude?: number;
  category: PlaceCategory;
  types?: string[];
  primaryType?: string;
  rating?: number | null;
  userRatingCount?: number;
  businessStatus?: string;
  description?: string;
  websiteUrl?: string;
  mapsUrl?: string;
  imageUrl: string;
  photoUrls?: string[];
  imageSource?: 'google' | 'wikimedia' | 'fallback' | 'curated' | 'geoapify';
  imageAttribution?: string;
  source?: 'google' | 'geoapify' | 'wikimedia' | 'curated';
  duration: string;
  suggestedTime?: string;
  timings?: string;
  suggestions?: string;
  // Extensible for future Semi-AI Mode
  openingHours?: string[];
  estimatedDurationMinutes?: number;
  priceLevel?: string;
}

// Backward-compatible alias for existing consumers
export type PlaceSuggestion = NormalizedPlace;

// ── In-Memory Session Cache ──────────────────────────────────────────────────
// Prevents unnecessary repeated API calls during an Add Place planning session
const DESTINATION_CACHE = new Map<string, NormalizedPlace[]>();

/**
 * Clear the in-memory places cache (useful when resetting or testing)
 */
export function clearPlacesCache() {
  DESTINATION_CACHE.clear();
}

/**
 * Filters places list by category and search query in memory
 */
export function filterPlaces(
  places: NormalizedPlace[],
  category: PlaceCategory | string = 'All',
  searchQuery: string = ''
): NormalizedPlace[] {
  let list = places;

  if (category && category !== 'All') {
    const catLower = category.toLowerCase().trim();
    list = list.filter((p) => {
      const pCat = (p.category || '').toLowerCase();
      if (pCat === catLower) return true;

      if (catLower === 'beaches' || catLower === 'beach') {
        return pCat.includes('beach') || pCat.includes('summer');
      }
      if (catLower === 'food' || catLower === 'dining') {
        return pCat.includes('food') || pCat.includes('culinary') || pCat.includes('restaurant');
      }
      if (catLower === 'activities' || catLower === 'adventure') {
        return pCat.includes('nature') || pCat.includes('adventure') || pCat.includes('activity') || pCat.includes('beach');
      }
      if (catLower === 'attractions') {
        return (
          pCat.includes('attract') ||
          pCat.includes('culture') ||
          pCat.includes('religio') ||
          pCat.includes('nature') ||
          pCat.includes('shop') ||
          pCat.includes('night')
        );
      }
      return pCat.includes(catLower);
    });
  }

  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    );
  }

  return list;
}

/**
 * Enriches places lacking a Google photo with Wikimedia Commons photos in parallel with a short timeout.
 * Does not block rendering because each place already has a fallback image.
 */
async function enrichPlacesWithWikimediaPhotos(
  places: NormalizedPlace[],
  maxEnrich = 10
): Promise<NormalizedPlace[]> {
  const needsPhoto = places
    .map((p, idx) => ({ place: p, index: idx }))
    .filter(
      ({ place }) =>
        place.imageSource !== 'google' &&
        place.source !== 'google' &&
        !place.imageUrl.includes('/api/trips/places/photo') &&
        !place.imageUrl.includes('upload.wikimedia.org')
    )
    .slice(0, maxEnrich);

  if (needsPhoto.length === 0) return places;

  const results = [...places];
  const promises = needsPhoto.map(async ({ place, index }) => {
    try {
      const wikiPhoto = await fetchWikimediaPlacePhoto(
        place.name,
        place.latitude,
        place.longitude,
        2500
      );
      if (wikiPhoto?.imageUrl) {
        results[index] = {
          ...results[index],
          imageUrl: wikiPhoto.imageUrl,
          imageSource: 'wikimedia',
          imageAttribution: wikiPhoto.imageAttribution,
        };
      }
    } catch {
      // Keep existing genre fallback image
    }
  });

  await Promise.allSettled(promises);
  return results;
}

/**
 * Fetch suggested places for a destination with multi-tier fallback architecture:
 * 1. Session Cache
 * 2. Backend Multi-Source Discovery (/api/trips/places/discover)
 *    (Concurrently merges Curated Seeds + Wikipedia Geosearch + Commercial Providers with strict Haversine geo-bounding)
 * 3. TRIA Curated City Presets (Local offline fallback)
 * 4. TRIA Category/Genre Fallback (offline guarantee)
 */
export async function getPlacesForDestination(
  destination: string,
  category: PlaceCategory = 'All',
  searchQuery: string = ''
): Promise<NormalizedPlace[]> {
  const normDest = normalizeDestination(destination) || (destination || '').trim().toLowerCase();

  // 1. Check in-memory session cache (instant, zero network)
  if (normDest && DESTINATION_CACHE.has(normDest)) {
    const cached = DESTINATION_CACHE.get(normDest)!;
    return filterPlaces(cached, category, searchQuery);
  }

  // 2. Primary: Backend Multi-Source Discovery
  try {
    const backendPlaces = await discoverPlacesFromBackend(destination, 3);
    if (Array.isArray(backendPlaces) && backendPlaces.length > 0) {
      const normalized: NormalizedPlace[] = backendPlaces.map((bp) => {
        let mappedCategory: PlaceCategory = 'Attractions';
        const rawCat = bp.category || '';
        const cat = rawCat.toLowerCase();
        if (cat.includes('beach') || cat.includes('summer')) mappedCategory = 'Beaches';
        else if (cat.includes('food') || cat.includes('dining') || cat.includes('culinary') || cat.includes('restaurant') || cat.includes('cafe')) mappedCategory = 'Food';
        else if (cat.includes('culture') || cat.includes('heritage') || cat.includes('history')) mappedCategory = 'Culture';
        else if (cat.includes('religio') || cat.includes('temple') || cat.includes('church') || cat.includes('mosque')) mappedCategory = 'Religious';
        else if (cat.includes('nature') || cat.includes('park') || cat.includes('waterfall') || cat.includes('wildlife')) mappedCategory = 'Nature';
        else if (cat.includes('shop') || cat.includes('bazaar') || cat.includes('market')) mappedCategory = 'Shopping';
        else if (cat.includes('night') || cat.includes('club') || cat.includes('bar') || cat.includes('pub')) mappedCategory = 'Nightlife';
        else if (cat.includes('activit') || cat.includes('adventure') || cat.includes('sport') || cat.includes('tour')) mappedCategory = 'Activities';
        else mappedCategory = 'Attractions';

        let timings = bp.openingTime && bp.closingTime ? `${bp.openingTime} - ${bp.closingTime}` : undefined;
        if (!timings && bp.weekdayDescriptions && bp.weekdayDescriptions.length > 0) {
          timings = bp.weekdayDescriptions[0];
        }
        const locationDisplay = bp.subLocation ? `${bp.location} • ${bp.subLocation}` : bp.location;

        let resolvedImageUrl = bp.imageUrl || '';
        if (resolvedImageUrl.startsWith('/')) {
          resolvedImageUrl = `${API_BASE_URL}${resolvedImageUrl}`;
        }
        if (!resolvedImageUrl) {
          resolvedImageUrl = getGenreFallbackImage(bp.category);
        }

        const resolvedPhotoUrls = (bp.photoUrls || []).map((url) =>
          url.startsWith('/') ? `${API_BASE_URL}${url}` : url
        );

        let resolvedSource: 'google' | 'geoapify' | 'wikimedia' | 'curated' = 'curated';
        if (bp.source === 'GooglePlaces' || bp.source === 'google') resolvedSource = 'google';
        else if (bp.source === 'Geoapify' || bp.source === 'geoapify') resolvedSource = 'geoapify';
        else if (bp.source === 'Wikipedia' || bp.source === 'wikimedia') resolvedSource = 'wikimedia';

        let resolvedImageSource: 'google' | 'wikimedia' | 'fallback' | 'curated' | 'geoapify' = 'fallback';
        if (bp.imageSource === 'google') resolvedImageSource = 'google';
        else if (bp.imageSource === 'wikimedia') resolvedImageSource = 'wikimedia';
        else if (bp.imageSource === 'curated') resolvedImageSource = 'curated';
        else if (bp.imageSource === 'geoapify') resolvedImageSource = 'geoapify';
        else if (resolvedSource === 'google' && resolvedImageUrl && !resolvedImageUrl.includes('unsplash') && !resolvedImageUrl.includes('genre_')) resolvedImageSource = 'google';

        return {
          id: bp.id,
          name: bp.name,
          address: bp.address || undefined,
          location: locationDisplay,
          latitude: typeof bp.latitude === 'number' ? bp.latitude : undefined,
          longitude: typeof bp.longitude === 'number' ? bp.longitude : undefined,
          category: mappedCategory,
          primaryType: bp.primaryType || undefined,
          types: bp.types || undefined,
          rating: typeof bp.rating === 'number' ? bp.rating : null,
          userRatingCount: bp.userRatingCount || undefined,
          description: bp.description || undefined,
          imageUrl: resolvedImageUrl,
          photoUrls: resolvedPhotoUrls.length > 0 ? resolvedPhotoUrls : undefined,
          imageSource: resolvedImageSource,
          source: resolvedSource,
          mapsUrl: bp.googleMapsUri || undefined,
          websiteUrl: bp.websiteUri || undefined,
          priceLevel: bp.priceLevel || undefined,
          openingHours: bp.weekdayDescriptions && bp.weekdayDescriptions.length > 0 ? bp.weekdayDescriptions : undefined,
          duration: `${bp.estimatedVisitDurationMinutes || 90} mins`,
          estimatedDurationMinutes: bp.estimatedVisitDurationMinutes || 90,
          timings,
        };
      });

      if (normDest) DESTINATION_CACHE.set(normDest, normalized);

      // Non-blocking background photo enrichment
      enrichPlacesWithWikimediaPhotos(normalized, 10).then((enriched) => {
        if (normDest) DESTINATION_CACHE.set(normDest, enriched);
      }).catch(() => {});

      return filterPlaces(normalized, category, searchQuery);
    }
  } catch (err) {
    console.warn('[placesService] Backend discovery fallback:', err);
  }

  // 3. Fallback: Curated City Presets (Local, instant curated places)
  const presetPlaces = findCityPreset(destination);
  if (presetPlaces && presetPlaces.length > 0) {
    const normalizedPresets: NormalizedPlace[] = presetPlaces.map((p) => ({
      ...p,
      source: 'curated' as const,
      imageSource: (p.imageUrl ? 'fallback' : 'fallback') as any,
    }));
    if (normDest) DESTINATION_CACHE.set(normDest, normalizedPresets);
    return filterPlaces(normalizedPresets, category, searchQuery);
  }

  // 4. Tier 4: Category / Genre Fallback (Guarantees user is never left with a blank screen)
  const fallbackPlaces = getFallbackPlacesForDestination(destination).map((p) => ({
    ...p,
    source: 'curated' as const,
    imageSource: 'fallback' as const,
  }));
  return filterPlaces(fallbackPlaces, category, searchQuery);
}

/**
 * Get initial default activities for Day 1 when building an itinerary for this destination
 */
export function getDefaultActivitiesForDestination(destination: string, count?: number) {
  const preset = findCityPreset(destination);
  const places = preset && preset.length > 0 ? preset : getFallbackPlacesForDestination(destination);
  const selectedPlaces = count && count > 0 ? places.slice(0, count) : places;

  return selectedPlaces.map((p, idx) => ({
    id: Date.now() + idx,
    time: p.suggestedTime || (idx === 0 ? '10:00 AM' : idx === 1 ? '02:30 PM' : '06:00 PM'),
    title: p.name,
    duration: p.duration || '2 hours',
    icon: (p.category === 'Beaches'
      ? 'umbrella-outline'
      : p.category === 'Food'
      ? 'restaurant-outline'
      : 'compass-outline') as any,
    location: p.location,
    imageUrl: p.imageUrl,
    description: p.description,
  }));
}

/**
 * Fetch live place details enriched from Wikipedia for modal card detail view
 */
export async function getPlaceWikipediaDetails(placeName: string, cityName?: string) {
  return await fetchWikipediaSummary(placeName, cityName);
}
