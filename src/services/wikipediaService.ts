export interface WikipediaSummary {
  title: string;
  description: string;
  extract: string;
  thumbnailUrl: string | null;
  source: string;
}

/**
 * Service to fetch live Wikipedia article summaries and high-resolution images.
 * Ported from Flutter WikipediaService with CORS-safe endpoints and fallback search.
 */
export async function fetchWikipediaSummary(
  placeName: string,
  cityName?: string
): Promise<WikipediaSummary | null> {
  try {
    const cleanedName = placeName.split('(')[0].split(',')[0].trim();
    if (!cleanedName) return null;

    // Helper to query page summary by article title
    const getSummaryByTitle = async (title: string): Promise<WikipediaSummary | null> => {
      const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        title.replace(/ /g, '_')
      )}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TriaApp/1.0 (travel companion app)',
        },
      });

      if (!res.ok) return null;
      const data = await res.json();

      if (data && data.type !== 'disambiguation') {
        const thumb = data.thumbnail?.source || data.originalimage?.source || null;
        return {
          title: data.title || cleanedName,
          description: data.description || '',
          extract: data.extract || data.description || '',
          thumbnailUrl: thumb,
          source: 'Wikipedia',
        };
      }
      return null;
    };

    // Helper to query Wikipedia search API (CORS-safe with origin=*)
    const searchArticle = async (query: string): Promise<string | null> => {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&utf8=1&format=json&origin=*&limit=1`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TriaApp/1.0 (travel companion app; contact@tria.travel)',
        },
      });

      if (!res.ok) return null;
      const data = await res.json();
      const firstHit = data?.query?.search?.[0];
      return firstHit?.title || null;
    };

    // 1. Direct lookup by name
    let summary = await getSummaryByTitle(cleanedName);
    if (summary && summary.extract) return summary;

    // 2. Search fallback by name
    const searchHit = await searchArticle(cleanedName);
    if (searchHit) {
      summary = await getSummaryByTitle(searchHit);
      if (summary && summary.extract) return summary;
    }

    // 3. Search with city name context (e.g. "Baga Beach Goa")
    if (cityName && cityName.trim()) {
      const searchWithCity = await searchArticle(`${cleanedName} ${cityName.trim()}`);
      if (searchWithCity) {
        summary = await getSummaryByTitle(searchWithCity);
        if (summary && summary.extract) return summary;
      }
    }

    return null;
  } catch (error) {
    console.warn(`Wikipedia lookup failed for "${placeName}":`, error);
    return null;
  }
}

/**
 * In-memory cache for Wikipedia real place images
 */
export const WIKI_IMAGE_CACHE: Record<string, string> = {
  'baga beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg/400px-Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg',
  'fort aguada':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Fort_aguada.jpg/400px-Fort_aguada.jpg',
  'palolem beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9c/Palolem_Beach%2C_South_Goa.jpg/400px-Palolem_Beach%2C_South_Goa.jpg',
  'chapora fort':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Fort_Chapora_26012016.jpg/400px-Fort_Chapora_26012016.jpg',
  'basilica of bom jesus':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Front_Elevation_of_Basilica_of_Bom_Jesus.jpg/400px-Front_Elevation_of_Basilica_of_Bom_Jesus.jpg',
  'dudhsagar falls':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Doodhsagar_Fall.jpg/400px-Doodhsagar_Fall.jpg',
  'anjuna beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/Anjuna_Beach%2C_Goa%2C_India%2C_Legendary_Curlies_beach_shack.jpg/400px-Anjuna_Beach%2C_Goa%2C_India%2C_Legendary_Curlies_beach_shack.jpg',
  'calangute beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/81/Sunset_at_Calangute.jpg/400px-Sunset_at_Calangute.jpg',
  'se cathedral':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Se_Cathedral_from_Rua_Direita.jpg/400px-Se_Cathedral_from_Rua_Direita.jpg',
  'fontainhas':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Panaji_City.JPG/400px-Panaji_City.JPG',
  'mangeshi temple':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7d/Shri-Mangesh-Temple%2CGoa.JPG/400px-Shri-Mangesh-Temple%2CGoa.JPG',
  'reis magos fort':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/40/Reis_Magos_Fort_-_View_from_Mandovi_River.JPG/400px-Reis_Magos_Fort_-_View_from_Mandovi_River.JPG',
  'cabo de rama fort':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Cabo_de_Rama_Entrance.jpg/400px-Cabo_de_Rama_Entrance.jpg',
  'arambol beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Arambol_2022-01-04-2.jpg/400px-Arambol_2022-01-04-2.jpg',
  'church of our lady of the immaculate conception':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c9/Panaji%2C_nostra_signora_dell%27immacolata_concezione%2C_esterno_04.jpg/400px-Panaji%2C_nostra_signora_dell%27immacolata_concezione%2C_esterno_04.jpg',
  'panjim market':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Panaji_City.JPG/400px-Panaji_City.JPG',
  "britto's beach shack & bakery":
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg/400px-Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg',
  'gateway of india':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Mumbai_03-2016_30_Gateway_of_India.jpg/400px-Mumbai_03-2016_30_Gateway_of_India.jpg',
  'marine drive':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg/400px-Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg',
  "marine drive & queen's necklace":
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg/400px-Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg',
  'elephanta caves':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Elephanta_Caves_Trimurti.jpg/400px-Elephanta_Caves_Trimurti.jpg',
  'juhu beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Juhu_beach_%28Arial%29.jpg/400px-Juhu_beach_%28Arial%29.jpg',
  'bandra bandstand':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/71/Mumbai_Bandstand_Promenade.jpg/400px-Mumbai_Bandstand_Promenade.jpg',
  'bandra bandstand & carter road':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/7/71/Mumbai_Bandstand_Promenade.jpg/400px-Mumbai_Bandstand_Promenade.jpg',
  'chhatrapati shivaji maharaj terminus':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Chhatrapati_Shivaji_Terminus_Mumbai.jpg/400px-Chhatrapati_Shivaji_Terminus_Mumbai.jpg',
  'chhatrapati shivaji maharaj terminus (csmt)':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Chhatrapati_Shivaji_Terminus_Mumbai.jpg/400px-Chhatrapati_Shivaji_Terminus_Mumbai.jpg',
  'siddhivinayak temple':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Siddhivinayak_temple.jpg/400px-Siddhivinayak_temple.jpg',
  'shree siddhivinayak temple':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Siddhivinayak_temple.jpg/400px-Siddhivinayak_temple.jpg',
  'haji ali dargah':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/c/ca/Mumbai_03-2016_62_Haji_Ali_Dargah.jpg/400px-Mumbai_03-2016_62_Haji_Ali_Dargah.jpg',
  'crawford market':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Crawford_Market_Mumbai.jpg/400px-Crawford_Market_Mumbai.jpg',
  'colaba causeway':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Colaba_Causeway_Mumbai.jpg/400px-Colaba_Causeway_Mumbai.jpg',
  'colaba causeway bazaar':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Colaba_Causeway_Mumbai.jpg/400px-Colaba_Causeway_Mumbai.jpg',
  'vagator beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6f/Vagator_beach_sunset.jpg/400px-Vagator_beach_sunset.jpg',
  // Delhi
  'india gate':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/India_Gate_in_the_Evening.jpg/400px-India_Gate_in_the_Evening.jpg',
  'qutub minar':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Qutb_Minar_2022.jpg/400px-Qutb_Minar_2022.jpg',
  'red fort':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Delhi_fort.jpg/400px-Delhi_fort.jpg',
  'red fort (lal qila)':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Delhi_fort.jpg/400px-Delhi_fort.jpg',
  'chandni chowk':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Gurudwara_Sisganj_Sahib_Chandni_Chowk_19.jpg/400px-Gurudwara_Sisganj_Sahib_Chandni_Chowk_19.jpg',
  'chandni chowk & paranthe wali gali':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Gurudwara_Sisganj_Sahib_Chandni_Chowk_19.jpg/400px-Gurudwara_Sisganj_Sahib_Chandni_Chowk_19.jpg',
  // Bengaluru
  'lalbagh botanical garden':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/Glasshouse_and_fountain_at_lalbagh.jpg/400px-Glasshouse_and_fountain_at_lalbagh.jpg',
  'bangalore palace':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Bangalore_Mysore_Maharaja_Palace.jpg/400px-Bangalore_Mysore_Maharaja_Palace.jpg',
  'vidyarthi bhavan':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/VidyarthiBhavanEntrance.jpg/400px-VidyarthiBhavanEntrance.jpg',
  'vidyarthi bhavan & ctr dosa tour':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/VidyarthiBhavanEntrance.jpg/400px-VidyarthiBhavanEntrance.jpg',
  // Jaipur
  'hawa mahal':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/400px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg',
  'hawa mahal (palace of winds)':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg/400px-East_facade_Hawa_Mahal_Jaipur_from_ground_level_%28July_2022%29_-_img_01.jpg',
  'amber fort':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg/400px-20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg',
  'amber fort & palace':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg/400px-20191219_Fort_Amber%2C_Amer%2C_Jaipur_0955_9481.jpg',
  'city palace, jaipur':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/Chandra_Mahal%2C_City_Palace%2C_Jaipur%2C_20191218_0951_9043.jpg/400px-Chandra_Mahal%2C_City_Palace%2C_Jaipur%2C_20191218_0951_9043.jpg',
  // Kerala
  'alleppey backwaters':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/400px-Alappuzha_Boat_Beauty_W.jpg',
  'alleppey backwaters & houseboat cruise':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Alappuzha_Boat_Beauty_W.jpg/400px-Alappuzha_Boat_Beauty_W.jpg',
  'fort kochi':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Kochi%2C_Fishing_nets_at_sunset%2C_Kerala%2C_India.jpg/400px-Kochi%2C_Fishing_nets_at_sunset%2C_Kerala%2C_India.jpg',
  'fort kochi & chinese fishing nets':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6e/Kochi%2C_Fishing_nets_at_sunset%2C_Kerala%2C_India.jpg/400px-Kochi%2C_Fishing_nets_at_sunset%2C_Kerala%2C_India.jpg',
  // Chennai
  'marina beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Chennai_-_bird%27s-eye_view.jpg/400px-Chennai_-_bird%27s-eye_view.jpg',
  'kapaleeshwarar temple':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/99/Kapaleeswarar1.jpg/400px-Kapaleeswarar1.jpg',
  // Bali
  'uluwatu temple':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/Pura_Luhur_Uluwatu_2017-08-17_%2834%29.jpg/400px-Pura_Luhur_Uluwatu_2017-08-17_%2834%29.jpg',
  'seminyak':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/Seminyak%2C_Bali.jpg/400px-Seminyak%2C_Bali.jpg',
  'seminyak beach':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/Seminyak%2C_Bali.jpg/400px-Seminyak%2C_Bali.jpg',
  // International
  'eiffel tower':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Tour_Eiffel_Wikimedia_Commons_%28cropped%29.jpg/400px-Tour_Eiffel_Wikimedia_Commons_%28cropped%29.jpg',
  'louvre museum':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Louvre_Museum_Wikimedia_Commons.jpg/400px-Louvre_Museum_Wikimedia_Commons.jpg',
  'big ben':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster%2C_London.jpg/400px-Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster%2C_London.jpg',
  'tower bridge':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Tower_Bridge_at_Dawn.jpg/400px-Tower_Bridge_at_Dawn.jpg',
  'sensō-ji':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Sensoji_2023.jpg/400px-Sensoji_2023.jpg',
  'shibuya crossing':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/8/88/Shibuya_Crossing%2C_Aerial.jpg/400px-Shibuya_Crossing%2C_Aerial.jpg',
  'burj khalifa':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg/400px-Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg',
  'dubai mall':
    'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/The_Dubai_Mall_%2821831821035%29.jpg/400px-The_Dubai_Mall_%2821831821035%29.jpg',
};

/**
 * Returns authentic Wikipedia image URL for any place by checking the curated cache
 * or live Wikipedia API.
 */
export async function getRealWikipediaImage(
  placeName: string,
  cityName: string = ''
): Promise<string | null> {
  const norm = placeName.trim().toLowerCase();
  for (const [k, url] of Object.entries(WIKI_IMAGE_CACHE)) {
    if (norm === k || norm.includes(k) || k.includes(norm)) {
      return url;
    }
  }

  try {
    const summary = await fetchWikipediaSummary(placeName, cityName);
    if (summary?.thumbnailUrl) {
      WIKI_IMAGE_CACHE[norm] = summary.thumbnailUrl;
      return summary.thumbnailUrl;
    }
  } catch {
    // Ignore error
  }
  return null;
}

export interface SuggestedDurationInfo {
  minutes: number;
  label: string;
  explanation: string;
  source: 'wikipedia' | 'category';
}

/**
 * Extracts and suggests how much time is required to see a place from Wikipedia article text
 * or intelligent place category heuristics.
 */
export function extractSuggestedDuration(
  extract: string = '',
  placeName: string = '',
  category: string = ''
): SuggestedDurationInfo {
  const combined = `${placeName} ${category} ${extract}`.toLowerCase();

  // 1. Direct hour range regex: e.g. "takes about 2 to 3 hours", "allow 1-2 hours"
  const hourRangeMatch = extract.match(
    /(?:takes?|spend|allow|need|require|suggested|visit(?:ing)?(?: lasts?)?|average visit|explore in|duration:?)\s*(?:about|around|at least|approx(?:imately)?|minimum)?\s*(\d+(?:\.\d+)?)\s*(?:to|-)\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b)/i
  );
  if (hourRangeMatch) {
    const h1 = parseFloat(hourRangeMatch[1]);
    const h2 = parseFloat(hourRangeMatch[2]);
    const avgHours = Math.round(((h1 + h2) / 2) * 2) / 2; // snap to nearest 0.5h
    const minutes = Math.round(avgHours * 60);
    const label = avgHours === 1 ? '1 hour' : `${avgHours} hours`;
    return {
      minutes,
      label,
      explanation: `Wikipedia recommends an estimated visit of ${hourRangeMatch[1]}–${hourRangeMatch[2]} hours`,
      source: 'wikipedia',
    };
  }

  // 2. Single hour regex: e.g. "takes 2 hours", "spend about 1.5 hours"
  const singleHourMatch = extract.match(
    /(?:takes?|spend|allow|need|require|suggested|visit(?:ing)?(?: lasts?)?|average visit|explore in|duration:?)\s*(?:about|around|at least|approx(?:imately)?|minimum)?\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b)/i
  );
  if (singleHourMatch) {
    const hours = parseFloat(singleHourMatch[1]);
    if (hours > 0 && hours <= 8) {
      const minutes = Math.round(hours * 60);
      const label = hours === 1 ? '1 hour' : `${hours} hours`;
      return {
        minutes,
        label,
        explanation: `Wikipedia recommends an estimated visit of ${label}`,
        source: 'wikipedia',
      };
    }
  }

  // 3. Minute regex: e.g. "spend about 45 minutes", "takes 90 minutes"
  const minuteMatch = extract.match(
    /(?:takes?|spend|allow|need|require|suggested|visit(?:ing)?(?: lasts?)?|average visit|explore in|duration:?)\s*(?:about|around|at least|approx(?:imately)?|minimum)?\s*(\d+)\s*(?:minutes?|mins?|m\b)/i
  );
  if (minuteMatch) {
    const mins = parseInt(minuteMatch[1], 10);
    if (mins >= 15 && mins <= 360) {
      const label = mins >= 60 ? `${(mins / 60).toFixed(1).replace('.0', '')} hours` : `${mins} mins`;
      return {
        minutes: mins,
        label,
        explanation: `Wikipedia recommends an estimated visit of ${label}`,
        source: 'wikipedia',
      };
    }
  }

  // 4. Half-day / Full-day mentions in Wikipedia
  if (/\bhalf[- ]day\b/i.test(extract)) {
    return {
      minutes: 180,
      label: '3 hours (Half Day)',
      explanation: 'Wikipedia recommends a half-day visit',
      source: 'wikipedia',
    };
  }
  if (/\bfull[- ]day\b/i.test(extract)) {
    return {
      minutes: 240,
      label: '4 hours (Full Day)',
      explanation: 'Wikipedia recommends a full-day visit',
      source: 'wikipedia',
    };
  }

  // 5. Intelligent place scale heuristics from Wikipedia article content & name
  if (
    combined.includes('national park') ||
    combined.includes('wildlife sanctuary') ||
    combined.includes('theme park') ||
    combined.includes('water park') ||
    combined.includes('amusement park') ||
    combined.includes('tiger reserve')
  ) {
    return {
      minutes: 180,
      label: '3 hours',
      explanation: 'Large park/sanctuary spanning extensive grounds',
      source: 'category',
    };
  }

  if (
    combined.includes('beach') ||
    combined.includes('coast') ||
    combined.includes('bay') ||
    combined.includes('fort') ||
    combined.includes('palace') ||
    combined.includes('museum') ||
    combined.includes('art gallery') ||
    combined.includes('aquarium') ||
    combined.includes('botanical garden') ||
    combined.includes('club') ||
    combined.includes('nightlife')
  ) {
    return {
      minutes: 120,
      label: '2 hours',
      explanation: 'Recommended visit duration for beaches, forts and museums',
      source: 'category',
    };
  }

  if (
    combined.includes('adventure') ||
    combined.includes('trek') ||
    combined.includes('rafting') ||
    combined.includes('zipline') ||
    combined.includes('promenade') ||
    combined.includes('waterfall') ||
    combined.includes('lake')
  ) {
    return {
      minutes: 90,
      label: '1.5 hours',
      explanation: 'Recommended visit duration for adventure & outdoor spots',
      source: 'category',
    };
  }

  if (
    combined.includes('temple') ||
    combined.includes('church') ||
    combined.includes('cathedral') ||
    combined.includes('mosque') ||
    combined.includes('shrine') ||
    combined.includes('monastery') ||
    combined.includes('market') ||
    combined.includes('bazaar') ||
    combined.includes('mall') ||
    combined.includes('shopping') ||
    combined.includes('restaurant') ||
    combined.includes('dining') ||
    combined.includes('food') ||
    combined.includes('cafe')
  ) {
    return {
      minutes: 60,
      label: '1 hour',
      explanation: 'Recommended visit duration for temples, dining & shopping',
      source: 'category',
    };
  }

  if (
    combined.includes('statue') ||
    combined.includes('viewpoint') ||
    combined.includes('lookout') ||
    combined.includes('monument') ||
    combined.includes('bridge')
  ) {
    return {
      minutes: 45,
      label: '45 mins',
      explanation: 'Recommended visit duration for monuments and viewpoints',
      source: 'category',
    };
  }

  // Default fallback
  return {
    minutes: 60,
    label: '1 hour',
    explanation: 'Standard recommended visit time',
    source: 'category',
  };
}
