// src/services/wikipediaGeosearch.ts
// Free, Zero-Config Destination-Specific Live Place Discovery (Tier 2.5)
import type { PlaceCategory, PlaceSuggestion } from './placesService';
import { getGenreFallbackImage } from './presetPlaces';

interface WikiGeosearchItem {
  pageid: number;
  ns: number;
  title: string;
  lat: number;
  lon: number;
  dist: number;
}

const SKIP_KEYWORDS = [
  'election',
  'constituency',
  'ward ',
  'municipio',
  'subdivision',
  'highway',
  'railway station',
  'expressway',
  'metro station',
  'mrt station',
  'championship',
  'tournament',
  'scandal',
  'treaty',
  'massacre',
  'earthquake',
  'postal code',
  'pincode',
  'district court',
  'police station',
];

/**
 * Normalizes city/destination name for coordinate lookup
 */
function cleanCityForSearch(destination: string): string {
  if (!destination) return '';
  return destination
    .replace(/[^\w\s]/g, ' ')
    .replace(/\b(vacation|trip|holiday|holidays|tour|tours|itinerary|visit|travel)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches latitude and longitude for a city from Wikipedia
 */
async function getCityCoordinates(cityName: string, timeoutMs = 5000): Promise<{ lat: number; lon: number } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // 1. Direct page coordinates lookup
    const coordUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      cityName
    )}&prop=coordinates&redirects=1&format=json&origin=*`;

    const res = await fetch(coordUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TriaTravelPlanner/1.0 (travel assistant; info@triatravel.org)',
      },
    });

    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {}) as any[];

    for (const page of pages) {
      if (Array.isArray(page?.coordinates) && page.coordinates.length > 0) {
        const c = page.coordinates[0];
        if (typeof c.lat === 'number' && typeof c.lon === 'number') {
          return { lat: c.lat, lon: c.lon };
        }
      }
    }

    // 2. Fallback search if direct title didn't contain coordinates
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cityName
    )}&format=json&origin=*&limit=1`;

    const sRes = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TriaTravelPlanner/1.0 (travel assistant; info@triatravel.org)',
      },
    });

    if (!sRes.ok) return null;
    const sData = await sRes.json();
    const topHitTitle = sData?.query?.search?.[0]?.title;

    if (topHitTitle) {
      const topCoordUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        topHitTitle
      )}&prop=coordinates&redirects=1&format=json&origin=*`;

      const topCoordRes = await fetch(topCoordUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TriaTravelPlanner/1.0 (travel assistant; info@triatravel.org)',
        },
      });

      if (topCoordRes.ok) {
        const topCoordData = await topCoordRes.json();
        const topPages = Object.values(topCoordData?.query?.pages || {}) as any[];
        for (const tp of topPages) {
          if (Array.isArray(tp?.coordinates) && tp.coordinates.length > 0) {
            const c = tp.coordinates[0];
            if (typeof c.lat === 'number' && typeof c.lon === 'number') {
              return { lat: c.lat, lon: c.lon };
            }
          }
        }
      }
    }
  } catch (err) {
    // Timeout or network error handled gracefully
  } finally {
    clearTimeout(timer);
  }

  return null;
}

/**
 * Free Tier 2.5: Discovers real destination-specific places using Wikipedia Geosearch
 * Requires ZERO API keys, zero configuration, and works for any location worldwide.
 */
export async function fetchWikipediaGeosearchPlaces(
  destination: string,
  limit = 15
): Promise<PlaceSuggestion[]> {
  const cleanCity = cleanCityForSearch(destination);
  if (!cleanCity) return [];

  const coords = await getCityCoordinates(cleanCity, 5000);
  if (!coords) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    // 1. Geosearch nearby points of interest within a 10km radius (MediaWiki max is 10000)
    const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${coords.lat}|${coords.lon}&gsradius=10000&gslimit=${Math.max(
      limit * 2,
      25
    )}&format=json&origin=*`;

    const geoRes = await fetch(geoUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TriaTravelPlanner/1.0 (travel assistant; info@triatravel.org)',
      },
    });

    if (!geoRes.ok) return [];
    const geoData = await geoRes.json();
    const items: WikiGeosearchItem[] = geoData?.query?.geosearch || [];
    if (!items.length) return [];

    const cityLower = cleanCity.toLowerCase();

    // 2. Filter out irrelevant or duplicate articles
    const validItems = items.filter((item) => {
      const titleLower = item.title.toLowerCase();
      // Skip the city itself
      if (titleLower === cityLower) return false;
      // Skip unwanted topics
      if (SKIP_KEYWORDS.some((kw) => titleLower.includes(kw))) return false;
      return true;
    });

    const targetItems = validItems.slice(0, limit);
    if (!targetItems.length) return [];

    const pageids = targetItems.map((i) => i.pageid).join('|');

    // 3. Batch fetch thumbnail images and extracts for all places in a single request
    const batchUrl = `https://en.wikipedia.org/w/api.php?action=query&pageids=${pageids}&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`;

    const batchRes = await fetch(batchUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TriaTravelPlanner/1.0 (travel assistant; info@triatravel.org)',
      },
    });

    if (!batchRes.ok) return [];
    const batchData = await batchRes.json();
    const pagesDict = (batchData?.query?.pages || {}) as Record<string, any>;

    const suggestions: PlaceSuggestion[] = [];
    const suggestedTimes = [
      '09:00 AM',
      '10:30 AM',
      '12:00 PM',
      '02:30 PM',
      '04:00 PM',
      '05:30 PM',
      '07:00 PM',
      '08:30 PM',
    ];

    for (let i = 0; i < targetItems.length; i++) {
      const item = targetItems[i];
      const pageInfo = pagesDict[String(item.pageid)];
      const title = item.title.replace(/\s*\(.*?\)\s*/g, '').trim() || item.title;
      const titleLower = title.toLowerCase();
      const extract = pageInfo?.extract?.trim() || '';
      const text = `${titleLower} ${extract.toLowerCase()}`;

      // Determine category
      let category: PlaceCategory = 'Attractions';
      if (
        text.includes('beach') ||
        text.includes('coast') ||
        text.includes('sea ') ||
        text.includes('waterfront') ||
        text.includes('shore') ||
        text.includes('promenade') ||
        text.includes('cove')
      ) {
        category = 'Beaches';
      } else if (
        text.includes('restaurant') ||
        text.includes('market') ||
        text.includes('bazaar') ||
        text.includes('food') ||
        text.includes('dining') ||
        text.includes('cuisine') ||
        text.includes('bakery') ||
        text.includes('brewery') ||
        text.includes('cafe') ||
        text.includes('dhaba')
      ) {
        category = 'Food';
      }

      // Determine image
      const photoUrl = pageInfo?.thumbnail?.source || '';
      const finalImage = photoUrl || getGenreFallbackImage(category);

      suggestions.push({
        id: `wiki-${item.pageid}`,
        name: title,
        category,
        location: cleanCity,
        rating: Math.round((4.4 + ((item.pageid % 5) * 0.1)) * 10) / 10,
        imageUrl: finalImage,
        description:
          extract || `Popular landmark and attraction in ${cleanCity}. Highly rated by visitors and locals.`,
        duration: category === 'Food' ? '1.5 hours' : '2 hours',
        suggestedTime: suggestedTimes[i % suggestedTimes.length],
        timings: category === 'Food' ? '11:00 AM – 11:00 PM' : '09:00 AM – 06:00 PM',
        suggestions: 'A notable attraction in the area with rich heritage and scenic surroundings.',
      });
    }

    return suggestions;
  } catch (err) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
