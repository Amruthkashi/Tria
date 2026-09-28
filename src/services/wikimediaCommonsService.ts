// src/services/wikimediaCommonsService.ts
// Free, Attribution-Compliant Photo Service via Wikimedia Commons API

export interface WikimediaPhotoResult {
  imageUrl: string;
  imageSource: 'wikimedia';
  imageAttribution?: string;
  sourceUrl?: string;
}

// In-memory cache to avoid duplicate network queries
const WIKIMEDIA_CACHE = new Map<string, WikimediaPhotoResult | null>();

/**
 * Strips HTML tags and excessive whitespace from attribution text
 */
function cleanHtml(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks if a filename represents a photographic image rather than a diagram/icon/pdf
 */
function isPhotographicFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  const validExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
  const hasValidExt = validExtensions.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) return false;

  const skipTerms = ['icon', 'logo', 'flag', 'coat_of_arms', 'map', 'diagram', 'plan', 'chart', 'symbol'];
  return !skipTerms.some((term) => lower.includes(term));
}

/**
 * Searches Wikimedia Commons for a photo of a place.
 * Strategy 1: Place name search in File: namespace (gsrnamespace=6)
 * Strategy 2: If lat/lon provided, geosearch in File: namespace (ggsnamespace=6)
 */
export async function fetchWikimediaPlacePhoto(
  placeName: string,
  lat?: number,
  lon?: number,
  timeoutMs = 3500
): Promise<WikimediaPhotoResult | null> {
  const cleanName = placeName
    .split('(')[0]
    .split(',')[0]
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanName) return null;

  const cacheKey = `${cleanName.toLowerCase()}_${lat ? lat.toFixed(3) : '0'}_${lon ? lon.toFixed(3) : '0'}`;
  if (WIKIMEDIA_CACHE.has(cacheKey)) {
    return WIKIMEDIA_CACHE.get(cacheKey) || null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // ── Strategy 1: Place Name Search on Commons ────────────────────────────
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      cleanName
    )}&gsrlimit=6&gsrnamespace=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&format=json&origin=*`;

    const res = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TriaTravelApp/1.0 (travel companion; contact@tria.travel)',
      },
    });

    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];

      for (const page of pages) {
        const title = (page.title || '') as string;
        if (!isPhotographicFile(title)) continue;

        const info = page.imageinfo?.[0];
        const thumbUrl = info?.thumburl || info?.url;
        if (thumbUrl && typeof thumbUrl === 'string') {
          const meta = info.extmetadata || {};
          const artist = cleanHtml(meta.Artist?.value);
          const license = cleanHtml(meta.LicenseShortName?.value) || 'CC';
          const attribution = artist ? `${artist} (${license})` : `Wikimedia Commons (${license})`;

          const result: WikimediaPhotoResult = {
            imageUrl: thumbUrl,
            imageSource: 'wikimedia',
            imageAttribution: attribution,
            sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
          };

          WIKIMEDIA_CACHE.set(cacheKey, result);
          return result;
        }
      }
    }

    // ── Strategy 2: Coordinate Geosearch on Commons (if available) ──────────
    if (lat && lon && typeof lat === 'number' && typeof lon === 'number') {
      const geoUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=2500&ggsmaxresults=6&ggsnamespace=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&format=json&origin=*`;

      const geoRes = await fetch(geoUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TriaTravelApp/1.0 (travel companion; contact@tria.travel)',
        },
      });

      if (geoRes.ok) {
        const geoData = await geoRes.json();
        const geoPages = Object.values(geoData?.query?.pages || {}) as any[];

        for (const page of geoPages) {
          const title = (page.title || '') as string;
          if (!isPhotographicFile(title)) continue;

          const info = page.imageinfo?.[0];
          const thumbUrl = info?.thumburl || info?.url;
          if (thumbUrl && typeof thumbUrl === 'string') {
            const meta = info.extmetadata || {};
            const artist = cleanHtml(meta.Artist?.value);
            const license = cleanHtml(meta.LicenseShortName?.value) || 'CC';
            const attribution = artist ? `${artist} (${license})` : `Wikimedia Commons (${license})`;

            const result: WikimediaPhotoResult = {
              imageUrl: thumbUrl,
              imageSource: 'wikimedia',
              imageAttribution: attribution,
              sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
            };

            WIKIMEDIA_CACHE.set(cacheKey, result);
            return result;
          }
        }
      }
    }

    WIKIMEDIA_CACHE.set(cacheKey, null);
    return null;
  } catch {
    // Return null on timeout or network error without crashing
    WIKIMEDIA_CACHE.set(cacheKey, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
