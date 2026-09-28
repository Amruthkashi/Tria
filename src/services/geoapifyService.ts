// src/services/geoapifyService.ts
// Geoapify Geocoding, Places & Hotel Search Autocomplete with Bounded Timeouts
import type { PlaceCategory, PlaceSuggestion } from './placesService';
import { getGenreFallbackImage } from './presetPlaces';

export const GEOAPIFY_API_KEY = process.env.EXPO_PUBLIC_GEOAPIFY_API_KEY || '';

export interface CityGeocodeResult {
  lat: number;
  lon: number;
  city: string;
  country: string;
  formatted: string;
}

export interface HotelAutocompleteItem {
  id: string;
  name: string;
  address: string;
  city?: string;
  country?: string;
  lat?: number;
  lon?: number;
}

export interface CityAutocompleteItem {
  id: string;
  city: string;
  country: string;
  formatted: string;
  lat?: number;
  lon?: number;
}

/**
 * Converts city or destination name to exact latitude & longitude coordinates.
 */
export async function geocodeCity(cityName: string): Promise<CityGeocodeResult | null> {
  const query = cityName?.trim();
  if (!query || !GEOAPIFY_API_KEY) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(
      query
    )}&limit=1&apiKey=${GEOAPIFY_API_KEY}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;

    const data = await res.json();
    const first = data?.features?.[0];
    const props = first?.properties;

    if (props && typeof props.lat === 'number' && typeof props.lon === 'number') {
      return {
        lat: props.lat,
        lon: props.lon,
        city: props.city || props.name || cityName,
        country: props.country || '',
        formatted: props.formatted || cityName,
      };
    }
  } catch (error) {
    // Timeout or network error handled gracefully
  } finally {
    clearTimeout(timeoutId);
  }

  return null;
}

/**
 * Fetches nearby attractions, beaches, and dining venues within a 20km radius.
 */
export async function searchGeoapifyPlaces(
  lat: number,
  lon: number,
  cityName: string
): Promise<PlaceSuggestion[]> {
  if (!GEOAPIFY_API_KEY) return [];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const categories = [
      'tourism.attraction',
      'tourism.sights',
      'tourism',
      'leisure.park',
      'entertainment',
      'catering.restaurant',
      'catering.cafe',
      'commercial.shopping_mall',
      'religion',
      'beach',
    ].join(',');

    const url = `https://api.geoapify.com/v2/places?categories=${categories}&filter=circle:${lon},${lat},20000&bias=proximity:${lon},${lat}&limit=50&apiKey=${GEOAPIFY_API_KEY}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];

    const data = await res.json();
    const features = data?.features;
    if (!Array.isArray(features) || features.length === 0) {
      return [];
    }

    const places: PlaceSuggestion[] = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const props = f?.properties;
      const name = props?.name?.trim();
      if (!name) continue;

      // Avoid duplicates with localized script variants
      if (places.some((p) => p.name.toLowerCase() === name.toLowerCase())) continue;

      const placeCategories = props?.categories || [];
      const category = mapGeoapifyCategory(placeCategories);

      const address = props?.formatted || props?.suburb || props?.city || cityName;
      const neighborhood = props?.suburb || props?.district || address.split(',')[0] || cityName;

      // Rating: deterministic 4.2 to 4.8
      const rating = Math.round((4.2 + (Math.abs(hashString(name)) % 7) * 0.1) * 10) / 10;
      const imageUrl = getGenreFallbackImage(category);

      const duration = getDurationForCategory(category);
      const timings = getTimingsForCategory(category);
      const suggestions = `Popular highlight in ${cityName}. Great spot for travelers interested in local culture and sightseeing.`;

      places.push({
        id: `geo-${props?.place_id || i}`,
        name,
        category,
        location: neighborhood,
        rating,
        imageUrl,
        description:
          props?.description ||
          `A highly regarded ${category.toLowerCase()} destination in ${cityName}. Known as "${name}", it offers a memorable local experience.`,
        duration,
        suggestedTime: getSuggestedTimeForIndex(i),
        timings,
        suggestions,
      });
    }

    return places;
  } catch (error) {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Autocomplete for hotel search in the booking upload wizard.
 */
export async function searchHotelsAutocomplete(query: string): Promise<HotelAutocompleteItem[]> {
  const trimmed = query?.trim();
  if (!trimmed || trimmed.length < 2 || !GEOAPIFY_API_KEY) return [];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
      trimmed
    )}&limit=8&format=geojson&apiKey=${GEOAPIFY_API_KEY}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];

    const data = await res.json();
    const features = data?.features;
    if (!Array.isArray(features)) return [];

    return features.map((f: any, idx: number) => {
      const p = f?.properties || {};
      return {
        id: p.place_id || `hotel-${idx}`,
        name: p.name || p.formatted || trimmed,
        address: p.formatted || `${p.city || ''}, ${p.country || ''}`,
        city: p.city || p.county,
        country: p.country,
        lat: p.lat,
        lon: p.lon,
      };
    });
  } catch (error) {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Autocomplete for destination city search as the user types (e.g. "che" -> "Chennai, TN, India").
 */
export async function searchCitiesAutocomplete(query: string): Promise<CityAutocompleteItem[]> {
  const trimmed = query?.trim();
  if (!trimmed || trimmed.length < 2 || !GEOAPIFY_API_KEY) return [];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
      trimmed
    )}&type=city&limit=8&format=geojson&apiKey=${GEOAPIFY_API_KEY}`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];

    const data = await res.json();
    const features = data?.features;
    if (!Array.isArray(features)) return [];

    return features
      .map((f: any, idx: number) => {
        const p = f?.properties || {};
        const cityName = p.city || p.name || p.suburb || p.county || '';
        if (!cityName) return null;
        return {
          id: p.place_id || `city-${idx}`,
          city: cityName,
          country: p.country || '',
          formatted: p.formatted || `${cityName}, ${p.country || ''}`,
          lat: p.lat,
          lon: p.lon,
        };
      })
      .filter(Boolean) as CityAutocompleteItem[];
  } catch (error) {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

function mapGeoapifyCategory(categories: any[]): PlaceCategory {
  const catSet = new Set((categories || []).map((c) => String(c).toLowerCase()));

  for (const c of catSet) {
    if (c.startsWith('catering') || c.includes('restaurant') || c.includes('cafe')) {
      return 'Food';
    }
    if (c.includes('beach') || c.includes('lake') || c.includes('sea') || c.includes('water')) {
      return 'Beaches';
    }
  }

  return 'Attractions';
}

function getDurationForCategory(category: PlaceCategory): string {
  switch (category) {
    case 'Beaches':
      return '2.5 hours';
    case 'Food':
      return '1.5 hours';
    case 'Attractions':
    default:
      return '2 hours';
  }
}

function getTimingsForCategory(category: PlaceCategory): string {
  switch (category) {
    case 'Beaches':
      return 'Open 24 Hours';
    case 'Food':
      return '11:00 AM – 10:30 PM';
    case 'Attractions':
    default:
      return '09:00 AM – 06:00 PM';
  }
}

function getSuggestedTimeForIndex(idx: number): string {
  const times = ['10:00 AM', '12:00 PM', '02:30 PM', '04:30 PM', '06:30 PM', '08:00 PM'];
  return times[idx % times.length];
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
