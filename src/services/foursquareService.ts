// src/services/foursquareService.ts
// Foursquare Places API v3 Integration with Bounded Timeout and Secure Env
import type { PlaceCategory, PlaceSuggestion } from './placesService';
import { getGenreFallbackImage } from './presetPlaces';

export const FOURSQUARE_API_KEY = process.env.EXPO_PUBLIC_FOURSQUARE_API_KEY || '';

export async function fetchFoursquarePlaces(
  lat: number,
  lon: number,
  cityName: string
): Promise<PlaceSuggestion[]> {
  if (!FOURSQUARE_API_KEY) {
    // Gracefully skip when no API key is configured
    return [];
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const fields = 'fsq_id,name,location,categories,rating,description,photos';
    const url = `https://api.foursquare.com/v3/places/search?ll=${lat},${lon}&radius=15000&limit=50&fields=${fields}`;

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Authorization: FOURSQUARE_API_KEY,
        accept: 'application/json',
      },
    });

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    const results = data?.results;
    if (!Array.isArray(results) || results.length === 0) {
      return [];
    }

    const places: PlaceSuggestion[] = [];

    for (let i = 0; i < results.length; i++) {
      const p = results[i];
      const name = p?.name?.trim();
      if (!name) continue;

      const categories = p?.categories || [];
      const category = mapFoursquareCategory(categories);

      const location = p?.location || {};
      const neighborhood =
        location.neighborhood?.[0] ||
        location.locality ||
        location.cross_street ||
        cityName;

      // Rating (Foursquare is 0-10 -> scale to 5.0)
      let rating = 4.5;
      if (typeof p.rating === 'number') {
        rating = Math.round((p.rating / 2.0) * 10) / 10;
      } else {
        rating = Math.round((4.2 + (Math.abs(hashString(name)) % 7) * 0.1) * 10) / 10;
      }

      // Photos: Construct explicit 500x300 thumbnail URL per Foursquare specifications
      let imageUrl = '';
      if (Array.isArray(p.photos) && p.photos.length > 0) {
        const photo = p.photos[0];
        if (photo.prefix && photo.suffix) {
          imageUrl = `${photo.prefix}500x300${photo.suffix}`;
        }
      }
      if (!imageUrl) {
        imageUrl = getGenreFallbackImage(category);
      }

      const duration = getDurationForCategory(category);
      const timings = getTimingsForCategory(category);
      const suggestions = getSuggestionForCategory(category, name, cityName);

      places.push({
        id: `fsq-${p.fsq_id || i}`,
        name,
        category,
        location: neighborhood,
        rating,
        imageUrl,
        description:
          p.description ||
          `Popular ${category.toLowerCase()} spot in ${cityName}. Known as "${name}", it is highly rated by travelers and locals.`,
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

function mapFoursquareCategory(categories: any[]): PlaceCategory {
  if (!Array.isArray(categories) || categories.length === 0) return 'Attractions';

  for (const cat of categories) {
    const name = (cat.name || '').toLowerCase();
    const id = Number(cat.id) || 0;

    // Food & Dining
    if (
      (id >= 13000 && id <= 13347) ||
      name.includes('restaurant') ||
      name.includes('cafe') ||
      name.includes('bakery') ||
      name.includes('food') ||
      name.includes('coffee') ||
      name.includes('bistro')
    ) {
      return 'Food';
    }

    // Beaches & Waterfront
    if (
      id === 16003 ||
      id === 16028 ||
      id === 16043 ||
      id === 16049 ||
      name.includes('beach') ||
      name.includes('waterfront') ||
      name.includes('lake') ||
      name.includes('ocean') ||
      name.includes('bay') ||
      name.includes('shore')
    ) {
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
      return 'Open 24 Hours (Best sunrise to sunset)';
    case 'Food':
      return '11:30 AM – 10:30 PM (Daily)';
    case 'Attractions':
    default:
      return '9:00 AM – 6:00 PM (Daily)';
  }
}

function getSuggestionForCategory(category: PlaceCategory, name: string, cityName: string): string {
  switch (category) {
    case 'Beaches':
      return `Stroll along ${name} during golden hour for refreshing sea breezes and scenic sunset views.`;
    case 'Food':
      return `Sample the house specialties and authentic regional flavours. Reservations recommended during peak evening hours.`;
    case 'Attractions':
    default:
      return `Visit early in the morning to beat the rush and capture clean photos. Wear comfortable walking shoes.`;
  }
}

function getSuggestedTimeForIndex(idx: number): string {
  const times = ['9:30 AM', '11:30 AM', '2:00 PM', '4:30 PM', '6:30 PM', '8:00 PM'];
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
