// src/services/presetPlaces.ts
// Tier 1 Curated City Presets & Tier 3 Genre Fallback System
import type { PlaceCategory, PlaceSuggestion } from './placesService';

// ── Stable Genre & Category Fallback Image CDN Map ────────────────────────────
export const GENRE_FALLBACK_IMAGES: Record<string, string> = {
  'Food & Culinary':
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
  'Food':
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
  'Culture & History':
    'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
  'Attractions':
    'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
  'Religious':
    'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
  'Adventure':
    'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
  'Summer & Beach':
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
  'Beaches':
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
  'Kids & Family':
    'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
  'Shopping':
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
  'Nightlife':
    'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
  'Hotel':
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&auto=format&fit=crop&q=80',
  'General':
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=600&auto=format&fit=crop&q=80',
};

export function getGenreFallbackImage(genreOrCategory: string): string {
  if (!genreOrCategory) return GENRE_FALLBACK_IMAGES['General'];
  const key = Object.keys(GENRE_FALLBACK_IMAGES).find(
    (k) => k.toLowerCase() === genreOrCategory.toLowerCase()
  );
  return key ? GENRE_FALLBACK_IMAGES[key] : GENRE_FALLBACK_IMAGES['General'];
}

// ── Destination Aliases & Canonical Mappings ─────────────────────────────────
export const DESTINATION_CITY_KEYS: Record<string, string[]> = {
  tokyo: ['tokyo', 'shinjuku', 'shibuya', 'asakusa', 'ginza', 'tokyo japan'],
  paris: ['paris', 'ile de france', 'paris france'],
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'south mumbai', 'mumbai india'],
  goa: ['goa', 'panaji', 'panjim', 'north goa', 'south goa', 'calangute', 'baga', 'goa india'],
  delhi: ['delhi', 'new delhi', 'ncr', 'central delhi', 'delhi india'],
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru india', 'bangalore india'],
  jaipur: ['jaipur', 'pink city', 'jaipur rajasthan', 'jaipur india'],
  kerala: ['kerala', 'kochi', 'cochin', 'munnar', 'alleppey', 'alappuzha', 'wayanad', 'kerala india'],
  chennai: ['chennai', 'madras', 'chennai india'],
  hyderabad: ['hyderabad', 'secunderabad', 'hyderabad telangana', 'hyderabad india'],
  kolkata: ['kolkata', 'calcutta', 'kolkata west bengal', 'kolkata india'],
  singapore: ['singapore', 'singapore city', 'sentosa', 'singapore island'],
  rome: ['rome', 'roma', 'rome italy', 'roma italia'],
  bangkok: ['bangkok', 'krung thep', 'bangkok thailand'],
  bali: ['bali', 'denpasar', 'ubud', 'seminyak', 'kuta', 'canggu', 'bali indonesia'],
  dubai: ['dubai', 'dubai uae', 'dubai united arab emirates'],
  london: ['london', 'greater london', 'london uk', 'london united kingdom', 'london england'],
  newyork: ['new york', 'nyc', 'new york city', 'manhattan', 'brooklyn', 'new york usa'],
  switzerland: ['switzerland', 'swiss', 'zurich', 'geneva', 'interlaken', 'lucerne', 'zermatt', 'alps'],
  santorini: ['santorini', 'greece', 'athens', 'mykonos'],
  agra: ['agra', 'taj mahal'],
  udaipur: ['udaipur', 'lake pichola'],
  manali: ['manali', 'himachal', 'shimla', 'dharamshala', 'kullu'],
  ladakh: ['ladakh', 'leh'],
  varanasi: ['varanasi', 'kashi', 'banaras'],
  amritsar: ['amritsar', 'golden temple'],
  maldives: ['maldives', 'male'],
  vietnam: ['vietnam', 'hanoi', 'da nang', 'ho chi minh'],
  phuket: ['phuket', 'krabi', 'koh samui', 'thailand'],
  sydney: ['sydney', 'melbourne', 'australia'],
  japan: ['japan', 'nippon'],
  southkorea: ['south korea', 'korea', 'seoul', 'busan'],
  malaysia: ['malaysia', 'kuala lumpur', 'penang', 'langkawi'],
  srilanka: ['sri lanka', 'colombo', 'kandy', 'galle'],
  philippines: ['philippines', 'manila', 'boracay', 'cebu'],
  taiwan: ['taiwan', 'taipei'],
  hongkong: ['hong kong', 'hongkong'],
  indonesia: ['indonesia', 'bali', 'jakarta'],
  thailand: ['thailand', 'bangkok', 'phuket', 'chiang mai'],
  cambodia: ['cambodia', 'siem reap', 'phnom penh'],
  nepal: ['nepal', 'kathmandu', 'pokhara'],
  bhutan: ['bhutan', 'paro', 'thimphu'],
};

// ── Curated Iconic Destination Cover Images ──────────────────────────────────
export const DESTINATION_COVER_IMAGES: Record<string, string> = {
  tokyo: 'https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800&auto=format&fit=crop&q=80',
  paris: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800&auto=format&fit=crop&q=80',
  mumbai: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=800&auto=format&fit=crop&q=80',
  goa: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800&auto=format&fit=crop&q=80',
  delhi: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=800&auto=format&fit=crop&q=80',
  bengaluru: 'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=800&auto=format&fit=crop&q=80',
  jaipur: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?w=800&auto=format&fit=crop&q=80',
  kerala: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=800&auto=format&fit=crop&q=80',
  chennai: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800&auto=format&fit=crop&q=80',
  hyderabad: 'https://images.unsplash.com/photo-1605007493699-ce65834f8a00?w=800&auto=format&fit=crop&q=80',
  kolkata: 'https://images.unsplash.com/photo-1558431382-27e303142255?w=800&auto=format&fit=crop&q=80',
  singapore: 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=800&auto=format&fit=crop&q=80',
  rome: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=800&auto=format&fit=crop&q=80',
  bangkok: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=800&auto=format&fit=crop&q=80',
  bali: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&auto=format&fit=crop&q=80',
  dubai: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&auto=format&fit=crop&q=80',
  london: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800&auto=format&fit=crop&q=80',
  newyork: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=800&auto=format&fit=crop&q=80',
  switzerland: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&auto=format&fit=crop&q=80',
  santorini: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800&auto=format&fit=crop&q=80',
  agra: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=800&auto=format&fit=crop&q=80',
  udaipur: 'https://images.unsplash.com/photo-1615836245337-f5b9b2303f10?w=800&auto=format&fit=crop&q=80',
  manali: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=800&auto=format&fit=crop&q=80',
  ladakh: 'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?w=800&auto=format&fit=crop&q=80',
  varanasi: 'https://images.unsplash.com/photo-1561359313-0639aad49ca6?w=800&auto=format&fit=crop&q=80',
  amritsar: 'https://images.unsplash.com/photo-1588096344356-9b59b581561f?w=800&auto=format&fit=crop&q=80',
  maldives: 'https://images.unsplash.com/photo-1514282401047-d79a71a590e8?w=800&auto=format&fit=crop&q=80',
  vietnam: 'https://images.unsplash.com/photo-1528127269322-539801943592?w=800&auto=format&fit=crop&q=80',
  phuket: 'https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?w=800&auto=format&fit=crop&q=80',
  sydney: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800&auto=format&fit=crop&q=80',
  japan: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
  southkorea: 'https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800&auto=format&fit=crop&q=80',
  malaysia: 'https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=800&auto=format&fit=crop&q=80',
  srilanka: 'https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?w=800&auto=format&fit=crop&q=80',
  philippines: 'https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?w=800&auto=format&fit=crop&q=80',
  taiwan: 'https://images.unsplash.com/photo-1508248017054-13e798e352dc?w=800&auto=format&fit=crop&q=80',
  hongkong: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?w=800&auto=format&fit=crop&q=80',
  indonesia: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&auto=format&fit=crop&q=80',
  thailand: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=800&auto=format&fit=crop&q=80',
  cambodia: 'https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=800&auto=format&fit=crop&q=80',
  nepal: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800&auto=format&fit=crop&q=80',
  bhutan: 'https://images.unsplash.com/photo-1578637387939-43c525550085?w=800&auto=format&fit=crop&q=80',
};

export const DEFAULT_TRAVEL_COVER_IMAGE =
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&auto=format&fit=crop&q=80';

// ── Curated City Presets (Tier 1) ────────────────────────────────────────────
export const CITY_PRESETS: Record<string, PlaceSuggestion[]> = {
  bengaluru: [
    {
      id: 'blr-1',
      name: 'Lalbagh Botanical Garden & Glass House',
      category: 'Attractions',
      location: 'South Bengaluru',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Sprawling 240-acre botanical garden commissioned by Hyder Ali, featuring centuries-old trees, a serene lotus lake, and the 19th-century Glass House inspired by London’s Crystal Palace.',
      duration: '2 hours',
      suggestedTime: '08:00 AM',
      timings: '06:00 AM – 07:00 PM',
      suggestions:
        'Early morning walkers enjoy peaceful shaded avenues. Don’t miss the Kempegowda watchtower atop the 3,000-million-year-old Lalbagh Rock.',
    },
    {
      id: 'blr-2',
      name: 'Bangalore Palace & Royal Grounds',
      category: 'Attractions',
      location: 'Vasanth Nagar',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Majestic 19th-century royal palace built in Tudor Revival style with fortified towers, battlements, stained glass, and exquisite wood carvings from the Wodeyar dynasty.',
      duration: '2 hours',
      suggestedTime: '11:00 AM',
      timings: '10:00 AM – 05:30 PM',
      suggestions:
        'An audio guide is included with entry, detailing the royal hunting memorabilia and historic ballroom.',
    },
    {
      id: 'blr-3',
      name: 'Vidyarthi Bhavan & CTR Dosa Tour',
      category: 'Food',
      location: 'Gandhi Bazaar / Malleshwaram',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Heritage culinary institutions operating since the 1940s, legendary for thick, crispy butter Masala Dosas roasted to golden perfection and aromatic filter coffee.',
      duration: '1.5 hours',
      suggestedTime: '09:30 AM',
      timings: '06:30 AM – 11:30 AM, 02:00 PM – 08:00 PM (Closed Fridays)',
      suggestions:
        'Expect a short wait during breakfast hours; the crisp Benne Dosa drenched in ghee with coconut chutney is well worth it.',
    },
    {
      id: 'blr-4',
      name: 'Cubbon Park & Vidhana Soudha',
      category: 'Attractions',
      location: 'Central Bengaluru',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'The 300-acre green lung of the city filled with bamboo groves and heritage buildings, situated right across from the colossal Neo-Dravidian state legislature Vidhana Soudha.',
      duration: '2 hours',
      suggestedTime: '04:00 PM',
      timings: 'Open 24 Hours (Vehicles prohibited on Sundays)',
      suggestions:
        'Head across Dr. Ambedkar Veedhi around sunset when Vidhana Soudha is brilliantly illuminated with floodlights.',
    },
    {
      id: 'blr-5',
      name: 'Tipu Sultan’s Summer Palace & KR Market',
      category: 'Attractions',
      location: 'Kalasipalya / Old City',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Exquisite two-story teakwood palace built in Indo-Islamic architecture in 1791, neighboring the bustling labyrinth and flower stalls of City Market.',
      duration: '2 hours',
      suggestedTime: '10:00 AM',
      timings: '08:30 AM – 05:30 PM',
      suggestions:
        'Pair with an early morning walk through the vibrant KR Flower Market for incredible street photography.',
    },
    {
      id: 'blr-6',
      name: 'ISKCON Temple Bangalore',
      category: 'Attractions',
      location: 'Rajajinagar',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the largest ISKCON temple complexes in the world, perched on Hare Krishna Hill featuring modern neoclassical architecture and peaceful prayer halls.',
      duration: '1.5 hours',
      suggestedTime: '05:30 PM',
      timings: '07:15 AM – 01:00 PM, 04:15 PM – 08:30 PM',
      suggestions:
        'Experience the soothing evening bhajans and kirtans, and taste hot prasadam sweets at the temple exit.',
    },
    {
      id: 'blr-7',
      name: 'Commercial Street & Brigade Road Shopping',
      category: 'Food',
      location: 'Shivajinagar / MG Road',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'Bustling commercial hub renowned for retail shopping, street boutiques, silver jewelry, antique bookshops, and cozy heritage bakeries.',
      duration: '2.5 hours',
      suggestedTime: '03:00 PM',
      timings: '10:30 AM – 09:00 PM',
      suggestions:
        'Great for bargaining on ethnic wear and silks. Stop at Albert Bakery or Church Street cafes nearby for artisanal snacks.',
    },
    {
      id: 'blr-8',
      name: 'Ulsoor Lake & Promenade',
      category: 'Attractions',
      location: 'Halasuru / MG Road',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic 120-acre lake built by Kempe Gowda II, dotted with lush wooded islands and a scenic walking track fringed by gulmohar trees.',
      duration: '1.5 hours',
      suggestedTime: '06:00 PM',
      timings: '06:00 AM – 08:00 PM (Closed Wednesdays)',
      suggestions:
        'Popular for sunset views and peaceful breeze after a busy day of city sightseeing.',
    },
    {
      id: 'blr-9',
      name: 'Bannerghatta Biological Park & Safari',
      category: 'Attractions',
      location: 'South Bengaluru',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Extensive wildlife reserve featuring a grand bus safari through natural enclosures for tigers, lions, and bears, plus India’s first Butterfly Park.',
      duration: '3.5 hours',
      suggestedTime: '10:30 AM',
      timings: '09:30 AM – 05:00 PM (Closed Tuesdays)',
      suggestions:
        'Book the AC Grand Safari bus online in advance to avoid long weekend ticket lines.',
    },
    {
      id: 'blr-10',
      name: 'Mavalli Tiffin Room (MTR) Heritage Dining',
      category: 'Food',
      location: 'Lalbagh Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      description:
        'Legendary restaurant established in 1924 that invented the Rava Idli during WWII grain shortages, serving classic South Indian silver-thali meals.',
      duration: '1.5 hours',
      suggestedTime: '12:30 PM',
      timings: '06:30 AM – 11:00 AM, 12:30 PM – 08:30 PM (Closed Mondays)',
      suggestions:
        'Order the iconic multi-course South Indian thali lunch or pair Rava Idli with a cup of pure chicory-infused filter coffee.',
    },
    {
      id: 'blr-11',
      name: 'Bull Temple & Bugle Rock',
      category: 'Attractions',
      location: 'Basavanagudi',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=600&auto=format&fit=crop&q=80',
      description:
        '16th-century temple housing an immense 4.5-meter monolithic Nandi statue carved from a single granite boulder, surrounded by scenic geological rock formations.',
      duration: '1.5 hours',
      suggestedTime: '04:30 PM',
      timings: '06:00 AM – 08:00 PM',
      suggestions:
        'Stroll through adjacent Bugle Rock park and walk over to Gandhi Bazaar for hot street food afterward.',
    },
    {
      id: 'blr-12',
      name: 'National Gallery of Modern Art (NGMA)',
      category: 'Attractions',
      location: 'Palace Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1566552881560-0be862a7c445?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic Manikyavelu Mansion transformed into an art museum exhibiting works by Raja Ravi Varma, Amrita Sher-Gil, and modern Indian artists in serene gardens.',
      duration: '2 hours',
      suggestedTime: '02:00 PM',
      timings: '10:00 AM – 06:00 PM (Closed Mondays)',
      suggestions:
        'Enjoy the sculpture garden courtyard and relax at the breezy outdoor cafe with a cup of tea.',
    },
  ],

  tokyo: [
    {
      id: 'tokyo-1',
      name: 'Sensō-ji Temple & Nakamise-dōri',
      category: 'Attractions',
      location: 'Asakusa, Taito',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Sensoji_2023.jpg/400px-Sensoji_2023.jpg',
      description:
        "Tokyo's oldest and most renowned Buddhist temple founded in 645 AD, approached via vibrant Nakamise street lined with traditional snacks and crafts.",
      duration: '2 hours',
      suggestedTime: '09:00 AM',
      timings: '06:00 AM – 05:00 PM (Main Hall)',
      suggestions:
        'Pass under the giant red Kaminarimon lantern and explore the lively stalls for fresh ningyo-yaki cakes before crowds peak.',
    },
    {
      id: 'tokyo-2',
      name: 'Shibuya Crossing & Hachikō Memorial',
      category: 'Attractions',
      location: 'Shibuya City',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/8/88/Shibuya_Crossing%2C_Aerial.jpg/400px-Shibuya_Crossing%2C_Aerial.jpg',
      description:
        "The world's busiest pedestrian scramble crossing, illuminated by giant neon screens and flanked by the loyal dog Hachikō bronze statue.",
      duration: '1.5 hours',
      suggestedTime: '05:30 PM',
      timings: 'Open 24 Hours (Best afternoon & evening)',
      suggestions:
        'Cross with the crowds, then head up to the Shibuya Sky observatory or 2nd floor Starbucks for an incredible bird’s-eye viewpoint.',
    },
    {
      id: 'tokyo-3',
      name: 'Meiji Jingu Shrine & Forest',
      category: 'Attractions',
      location: 'Shibuya / Harajuku',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=600&auto=format&fit=crop&q=80',
      description:
        'Peaceful Shinto shrine dedicated to Emperor Meiji and Empress Shoken, nestled within a tranquil 170-acre evergreen forest of 120,000 trees.',
      duration: '2 hours',
      suggestedTime: '10:30 AM',
      timings: 'Sunrise to Sunset (06:00 AM – 06:00 PM)',
      suggestions:
        'Walk along the gravel avenues under grand cypress torii gates. You can write a wooden ema wish plaque or view traditional sake barrels.',
    },
    {
      id: 'tokyo-4',
      name: 'Tsukiji Outer Market Tasting Tour',
      category: 'Food',
      location: 'Chuo City',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=600&auto=format&fit=crop&q=80',
      description:
        'Legendary maze of seafood stalls and culinary vendors serving ultra-fresh sashimi bowls, wagyu skewers, tamagoyaki, and matcha desserts.',
      duration: '2 hours',
      suggestedTime: '11:30 AM',
      timings: '08:00 AM – 02:00 PM (Daily)',
      suggestions:
        'Arrive hungry before noon. Sample freshly rolled tamagoyaki (sweet omelette), grilled king crab legs, and seasonal sea urchin.',
    },
    {
      id: 'tokyo-5',
      name: 'Tokyo Skytree & Observation Decks',
      category: 'Attractions',
      location: 'Oshiage, Sumida',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1538669715315-155098f0fa19?w=600&auto=format&fit=crop&q=80',
      description:
        'Futuristic 634-meter broadcasting and observation tower offering 360-degree panoramas of the Kanto plain, Tokyo Bay, and Mount Fuji.',
      duration: '2 hours',
      suggestedTime: '03:30 PM',
      timings: '10:00 AM – 09:00 PM',
      suggestions:
        'Book Tembo Deck & Galleria combo tickets in advance. Time your visit an hour before sunset to see the city lights turn on.',
    },
    {
      id: 'tokyo-6',
      name: 'Shinjuku Gyoen National Garden',
      category: 'Attractions',
      location: 'Shinjuku City',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Sprawling historical imperial garden that blends Japanese traditional landscape gardens, English landscaped lawns, and French formal gardens.',
      duration: '2 hours',
      suggestedTime: '01:30 PM',
      timings: '09:00 AM – 05:30 PM (Closed Mondays)',
      suggestions:
        'A tranquil nature haven in the heart of metropolitan Shinjuku. Alcohol is strictly prohibited; perfect for a quiet afternoon stroll.',
    },
    {
      id: 'tokyo-7',
      name: 'Akihabara Electric Town & Pop Culture',
      category: 'Attractions',
      location: 'Chiyoda City',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1542051841857-5f90071e7989?w=600&auto=format&fit=crop&q=80',
      description:
        'World-famous mecca of Japanese anime, manga, retro video games, electronic components, and themed character cafes.',
      duration: '2.5 hours',
      suggestedTime: '04:00 PM',
      timings: '11:00 AM – 08:30 PM',
      suggestions:
        'Explore multi-story hobby department stores like Mandarake and Radio Kaikan. On Sundays, the main Chuo-dori avenue is pedestrian-only.',
    },
    {
      id: 'tokyo-8',
      name: 'Roppongi Hills & Mori Art Museum',
      category: 'Food',
      location: 'Minato City',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
      description:
        'Premier contemporary cultural complex featuring top-floor modern art exhibitions, the Tokyo City View observation deck, and chic gourmet dining.',
      duration: '2.5 hours',
      suggestedTime: '07:00 PM',
      timings: '10:00 AM – 10:00 PM',
      suggestions:
        'Ideal for evening dining and nightlife with panoramic views of illuminated Tokyo Tower just across the skyline.',
    },
    {
      id: 'tokyo-9',
      name: 'Ueno Park & Tokyo National Museum',
      category: 'Attractions',
      location: 'Ueno, Taito',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Expansive cultural park containing serene Shinobazu Pond, cherry blossom avenues, and Japan’s oldest and largest museum of national treasures.',
      duration: '2.5 hours',
      suggestedTime: '10:00 AM',
      timings: '09:30 AM – 05:00 PM (Museum closed Mondays)',
      suggestions:
        'Explore the Honkan gallery for samurai swords and ancient kimono, then rent a pedal boat on the pond.',
    },
    {
      id: 'tokyo-10',
      name: 'Odaiba Waterfront & Rainbow Bridge',
      category: 'Attractions',
      location: 'Odaiba, Tokyo Bay',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Futuristic high-tech entertainment island in Tokyo Bay offering coastal boardwalks, life-sized Gundam statues, and sunset skyline views.',
      duration: '2.5 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Take the driverless Yurikamome monorail across Rainbow Bridge for cinematic panoramic vistas of the waterfront.',
    },
  ],

  paris: [
    {
      id: 'paris-1',
      name: 'Eiffel Tower & Champ de Mars',
      category: 'Attractions',
      location: '7th Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Tour_Eiffel_Wikimedia_Commons_%28cropped%29.jpg/400px-Tour_Eiffel_Wikimedia_Commons_%28cropped%29.jpg',
      description:
        "The world-famous 330-meter wrought-iron lattice monument erected by Gustave Eiffel for the 1889 Exposition Universelle.",
      duration: '2.5 hours',
      suggestedTime: '10:00 AM',
      timings: '09:00 AM – 11:45 PM',
      suggestions:
        'Reserve summit elevator tickets weeks ahead. Stay for sunset on Champ de Mars to witness the dazzling 5-minute hourly sparkle light show.',
    },
    {
      id: 'paris-2',
      name: 'Louvre Museum & Glass Pyramid',
      category: 'Attractions',
      location: '1st Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/Louvre_Museum_Wikimedia_Commons.jpg/400px-Louvre_Museum_Wikimedia_Commons.jpg',
      description:
        "The world's largest art museum and historic royal palace housing over 35,000 masterworks including Leonardo da Vinci's Mona Lisa and Venus de Milo.",
      duration: '3.5 hours',
      suggestedTime: '01:30 PM',
      timings: '09:00 AM – 06:00 PM (Wed & Fri open until 09:45 PM; Closed Tuesdays)',
      suggestions:
        'Timed-entry tickets are required. Enter via the Carrousel du Louvre shopping entrance to avoid the long outdoor pyramid queue.',
    },
    {
      id: 'paris-3',
      name: 'Cathédrale Notre-Dame & Île de la Cité',
      category: 'Attractions',
      location: '4th Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1549144511-f099e773c147?w=600&auto=format&fit=crop&q=80',
      description:
        'Masterpiece of French Gothic architecture on the historical island in the Seine River, renowned for its rose windows, flying buttresses, and bells.',
      duration: '1.5 hours',
      suggestedTime: '11:30 AM',
      timings: '08:00 AM – 06:45 PM',
      suggestions:
        'Stroll through Île de la Cité, cross Pont Neuf, and pick up artisanal gelato at Berthillon on adjacent Île Saint-Louis.',
    },
    {
      id: 'paris-4',
      name: 'Arc de Triomphe & Avenue des Champs-Élysées',
      category: 'Attractions',
      location: '8th Arrondissement',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=600&auto=format&fit=crop&q=80',
      description:
        'Triumphal arch at the center of Place Charles de Gaulle commemorating French victories, towering over the grand tree-lined Champs-Élysées avenue.',
      duration: '2 hours',
      suggestedTime: '04:30 PM',
      timings: '10:00 AM – 10:30 PM',
      suggestions:
        'Climb the 284 steps to the roof terrace for breathtaking radiating views of the 12 Parisian boulevards and the Eiffel Tower.',
    },
    {
      id: 'paris-5',
      name: 'Basilique du Sacré-Cœur & Montmartre',
      category: 'Attractions',
      location: '18th Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=600&auto=format&fit=crop&q=80',
      description:
        'Romano-Byzantine white travertine basilica perched atop the butte of Montmartre, offering panoramic skyline vistas over all of Paris.',
      duration: '2.5 hours',
      suggestedTime: '09:00 AM',
      timings: '06:30 AM – 10:30 PM',
      suggestions:
        'Wander through Place du Tertre to watch local painters and portrait artists. Stop at a classic French bistro for warm café au lait and croissants.',
    },
    {
      id: 'paris-6',
      name: 'Le Marais Historic District & Bakeries',
      category: 'Food',
      location: '3rd & 4th Arrondissements',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Chic historic neighborhood featuring medieval courtyards, grand aristocratic hôtels particuliers, trendy boutiques, and world-class patisseries.',
      duration: '2 hours',
      suggestedTime: '01:00 PM',
      timings: '10:00 AM – 09:00 PM',
      suggestions:
        'Taste world-famous falafel on Rue des Rosiers, admire Place des Vosges, and indulge in artisan macarons from Pierre Hermé.',
    },
    {
      id: 'paris-7',
      name: 'Musée d’Orsay & Impressionist Masterpieces',
      category: 'Attractions',
      location: '7th Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'Stunning museum housed in the grand Beaux-Arts Gare d’Orsay railway station, showcasing premier works by Monet, Van Gogh, Renoir, and Degas.',
      duration: '2.5 hours',
      suggestedTime: '03:00 PM',
      timings: '09:30 AM – 06:00 PM (Thursdays until 09:45 PM; Closed Mondays)',
      suggestions:
        'Head to the 5th floor to view the giant station clock face overlooking the Seine, flanked by Monet’s water lily masterpieces.',
    },
    {
      id: 'paris-8',
      name: 'Seine River Sunset Cruise',
      category: 'Attractions',
      location: 'Pont de l’Alma / Pont Neuf',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=600&auto=format&fit=crop&q=80',
      description:
        'Relaxing 1-hour cruise gliding along the UNESCO World Heritage banks of the Seine, passing illuminated historic bridges and river monuments.',
      duration: '1.5 hours',
      suggestedTime: '07:30 PM',
      timings: '10:00 AM – 10:30 PM (Departures every 30 mins)',
      suggestions:
        'Depart around golden hour to watch the Parisian twilight reflection on the river. Bateaux Parisiens or Vedettes du Pont Neuf are popular choices.',
    },
    {
      id: 'paris-9',
      name: 'Sainte-Chapelle & Royal Relics',
      category: 'Attractions',
      location: '1st Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        '13th-century Gothic royal chapel famed for its 1,113 magnificent stained-glass windows depicting biblical history reaching 15 meters high.',
      duration: '1.5 hours',
      suggestedTime: '11:00 AM',
      timings: '09:00 AM – 07:00 PM',
      suggestions:
        'Visit on a sunny day when the sun rays illuminate the upper chapel’s stained glass in breathtaking jewel colors.',
    },
    {
      id: 'paris-10',
      name: 'Jardin du Luxembourg & Medici Fountain',
      category: 'Attractions',
      location: '6th Arrondissement',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Serene 25-hectare public park commissioned in 1612 by Marie de’ Medici, featuring formal French gardens, miniature toy sailboats, and shaded chestnut paths.',
      duration: '2 hours',
      suggestedTime: '03:30 PM',
      timings: '07:30 AM – Dusk',
      suggestions:
        'Relax on the famous green metal chairs around the Grand Bassin and admire the tranquil 17th-century Fontaine Médicis.',
    },
  ],

  mumbai: [
    {
      id: 'mumbai-1',
      name: 'Gateway of India',
      category: 'Attractions',
      location: 'South Mumbai',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Mumbai_03-2016_30_Gateway_of_India.jpg/400px-Mumbai_03-2016_30_Gateway_of_India.jpg',
      description:
        'Grand 20th-century basalt arch monument overlooking Mumbai Harbour, built to commemorate the visit of King George V.',
      duration: '1.5 hours',
      suggestedTime: '09:30 AM',
      timings: 'Open 24 Hours (Best 06:00 AM – 08:00 PM)',
      suggestions:
        'Visit early morning for peaceful harbor views and photography. Ferries to Elephanta Caves depart from the jetty behind.',
    },
    {
      id: 'mumbai-2',
      name: "Marine Drive & Queen's Necklace",
      category: 'Beaches',
      location: 'South Mumbai',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg/400px-Mumbai_03-2016_27_skyline_at_Marine_Drive.jpg',
      description:
        'Iconic 3-kilometer curved coastal boulevard offering sweeping sunset vistas, refreshing sea breezes, and illuminated night skylines.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Must-visit at sunset. Sit along the promenade wall, enjoy roasted corn on the cob, and watch the city lights glow like pearls.',
    },
    {
      id: 'mumbai-3',
      name: 'Elephanta Caves',
      category: 'Attractions',
      location: 'Gharapuri Island',
      rating: 4.6,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Elephanta_Caves_Trimurti.jpg/400px-Elephanta_Caves_Trimurti.jpg',
      description:
        'UNESCO World Heritage rock-cut cave temples dedicated to Lord Shiva, featuring the renowned 20-foot high Trimurti sculpture.',
      duration: '3.5 hours',
      suggestedTime: '10:30 AM',
      timings: '09:00 AM – 05:30 PM (Closed Mondays)',
      suggestions:
        'Catch the morning ferry from Gateway of India (~1 hour ride). Wear comfortable walking shoes as there are ~120 steps up.',
    },
    {
      id: 'mumbai-4',
      name: 'Colaba Causeway Bazaar',
      category: 'Food',
      location: 'Colaba',
      rating: 4.5,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Colaba_Causeway_Mumbai.jpg/400px-Colaba_Causeway_Mumbai.jpg',
      description:
        'Bustling commercial and cultural artery famous for eclectic street shopping, antique stalls, bookstalls, and legendary heritage cafes.',
      duration: '2.5 hours',
      suggestedTime: '01:30 PM',
      timings: '10:30 AM – 10:00 PM',
      suggestions:
        'Great for handcrafted jewelry, vintage brassware, and shawls. Stop at iconic Cafe Mondegar or Leopold Cafe for chilled drinks and snacks.',
    },
    {
      id: 'mumbai-5',
      name: 'Chhatrapati Shivaji Maharaj Terminus (CSMT)',
      category: 'Attractions',
      location: 'Fort',
      rating: 4.7,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Chhatrapati_Shivaji_Terminus_Mumbai.jpg/400px-Chhatrapati_Shivaji_Terminus_Mumbai.jpg',
      description:
        'UNESCO World Heritage railway terminus that masterfully blends Victorian Italianate Gothic Revival architecture with Indian traditional craftsmanship.',
      duration: '1 hour',
      suggestedTime: '07:30 PM',
      timings: 'Open 24 Hours (Best exterior view at night)',
      suggestions:
        'Head across the street to the viewing platform for photos when the entire heritage facade is brilliantly lit up at night.',
    },
    {
      id: 'mumbai-6',
      name: 'Shree Siddhivinayak Temple',
      category: 'Attractions',
      location: 'Prabhadevi',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Revered 18th-century temple dedicated to Lord Ganesha, attracting millions of devotees, business icons, and cultural travelers.',
      duration: '1.5 hours',
      suggestedTime: '08:00 AM',
      timings: '05:30 AM – 09:50 PM',
      suggestions:
        'Tuesdays have very long queues; early weekday mornings are the quickest and most peaceful for darshan.',
    },
    {
      id: 'mumbai-7',
      name: 'Bandra Bandstand & Carter Road',
      category: 'Beaches',
      location: 'Bandra West',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Rocky coastline promenade in Mumbai’s Queen of Suburbs, popular for sea views, amphitheater events, and celebrity home sightings.',
      duration: '2 hours',
      suggestedTime: '04:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Stroll past Shah Rukh Khan’s Mannat, take in the sea breeze, and head to the hip artisan cafes nearby on Hill Road.',
    },
    {
      id: 'mumbai-8',
      name: 'Haji Ali Dargah',
      category: 'Attractions',
      location: 'Worli Coast',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Scenic Indo-Islamic shrine and mosque built in 1431 on an offshore islet 500 meters into the Arabian Sea.',
      duration: '1.5 hours',
      suggestedTime: '10:30 AM',
      timings: '06:00 AM – 10:00 PM (Subject to tides)',
      suggestions:
        'The causeway walkway gets submerged during high tides. Always check local tide charts before planning your walk.',
    },
    {
      id: 'mumbai-9',
      name: 'Crawford Market',
      category: 'Food',
      location: 'Fort / Marine Lines',
      rating: 4.4,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic 1869 market hall featuring Norman-Gothic architecture and stone friezes designed by Lockwood Kipling.',
      duration: '2 hours',
      suggestedTime: '12:30 PM',
      timings: '10:00 AM – 08:00 PM (Closed Sundays)',
      suggestions:
        'Great for authentic whole spices, imported treats, dry fruits, and perfumes. Friendly bargaining is widely expected.',
    },
    {
      id: 'mumbai-10',
      name: 'Juhu Beach & Pav Bhaji Stalls',
      category: 'Beaches',
      location: 'Juhu',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=600&auto=format&fit=crop&q=80',
      description:
        'Famous suburban beach packed with a lively carnival atmosphere, family strollers, and classic Mumbai street snacks.',
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Try authentic Mumbai Pav Bhaji, Sev Puri, Bhel Puri, and ice gola from the licensed food stalls along the beachfront.',
    },
  ],

  goa: [
    {
      id: 'goa-1',
      name: 'Baga Beach',
      category: 'Beaches',
      location: 'North Goa',
      rating: 4.6,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg/400px-Baga_Beach%2C_Goa%2C_shot_on_26_August%2C_2026.jpg',
      description:
        'Renowned seaside town in Bardez, Goa, celebrated for active water sports, vibrant beachfront shacks, and scenic Arabian Sea sunsets.',
      duration: '3 hours',
      suggestedTime: '10:00 AM',
      timings: 'Open 24 Hours',
      suggestions:
        'Famous for parasailing, banana rides, beach shacks, and lively evening cafes.',
    },
    {
      id: 'goa-2',
      name: 'Fort Aguada & Lighthouse',
      category: 'Attractions',
      location: 'Sinquerim, North Goa',
      rating: 4.6,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Fort_aguada.jpg/400px-Fort_aguada.jpg',
      description:
        'Well-preserved 17th-century Portuguese fortress and lighthouse standing on Sinquerim Beach overlooking the Mandovi River confluence.',
      duration: '2 hours',
      suggestedTime: '02:30 PM',
      timings: '09:30 AM – 06:00 PM',
      suggestions:
        'Visit around 04:00 PM for the best coastal sea breezes and panoramic photography from the upper ramparts.',
    },
    {
      id: 'goa-3',
      name: 'Palolem Beach',
      category: 'Beaches',
      location: 'Canacona, South Goa',
      rating: 4.7,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9c/Palolem_Beach%2C_South_Goa.jpg/400px-Palolem_Beach%2C_South_Goa.jpg',
      description:
        'Serene crescent-shaped shore fringed by lush coconut palms, quiet wooden beach huts, and crystal-clear gentle waters ideal for dolphin watching.',
      duration: '3 hours',
      suggestedTime: '04:00 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Calm waters ideal for swimming and kayaking. Take a scenic boat trip to Butterfly Beach.',
    },
    {
      id: 'goa-4',
      name: 'Fontainhas & Latin Quarter',
      category: 'Food',
      location: 'Panaji',
      rating: 4.5,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Panaji_City.JPG/400px-Panaji_City.JPG',
      description:
        'Historic Latin Quarter in Panaji characterized by narrow winding streets, pastel-hued Portuguese villas, projecting balconies, and traditional bakeries.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: '09:00 AM – 08:00 PM',
      suggestions:
        'Stroll through the vibrant Latin Quarter of Fontainhas to admire colorful architecture and taste fresh warm bebinca.',
    },
    {
      id: 'goa-5',
      name: 'Basilica of Bom Jesus',
      category: 'Attractions',
      location: 'Old Goa',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Front_Elevation_of_Basilica_of_Bom_Jesus.jpg/400px-Front_Elevation_of_Basilica_of_Bom_Jesus.jpg',
      description:
        'UNESCO World Heritage landmark of baroque architecture holding the sacred mortal remains of St. Francis Xavier.',
      duration: '1.5 hours',
      suggestedTime: '11:00 AM',
      timings: '09:00 AM – 06:30 PM',
      suggestions:
        'Modest attire covering shoulders and knees is strictly requested inside the church sanctuary.',
    },
    {
      id: 'goa-6',
      name: 'Chapora Fort & Vagator Vista',
      category: 'Attractions',
      location: 'Vagator, North Goa',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Dramatic red-laterite fort overlooking Vagator Beach and the Chapora River, famed for stunning sunset panoramas.',
      duration: '1.5 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours (Best 09:00 AM – 06:30 PM)',
      suggestions:
        'Climb up for panoramic views of Vagator Beach and the Ozran coast at sunset.',
    },
    {
      id: 'goa-7',
      name: 'Dudhsagar Waterfalls',
      category: 'Attractions',
      location: 'Goa-Karnataka Border',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Spectacular four-tiered waterfall cascading 310 meters on the Mandovi River through dense Western Ghats rainforest.',
      duration: '4 hours',
      suggestedTime: '09:00 AM',
      timings: '06:00 AM – 05:00 PM',
      suggestions:
        'Jeep safari booking through the forest department required. Carry extra clothes for swimming in the base pool.',
    },
    {
      id: 'goa-8',
      name: 'Anjuna Beach & Flea Market',
      category: 'Beaches',
      location: 'North Goa',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Famous bohemian shore backed by red cliffs, coconut palms, relaxed daytime shacks, and live acoustic music.',
      duration: '2.5 hours',
      suggestedTime: '03:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Visit on Wednesdays for the famous beachfront flea market. Great sunset spot with relaxed music.',
    },
    {
      id: 'goa-9',
      name: 'Calangute Beach Promenade',
      category: 'Beaches',
      location: 'North Goa',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=600&auto=format&fit=crop&q=80',
      description:
        'The largest and most vibrant beach in North Goa, brimming with parasailing, water scooters, and craft stalls.',
      duration: '2.5 hours',
      suggestedTime: '11:00 AM',
      timings: 'Open 24 Hours',
      suggestions:
        'Excellent for water sports, jet skis, and beach shopping. Plenty of licensed lifeguards on duty.',
    },
    {
      id: 'goa-10',
      name: 'Se Cathedral',
      category: 'Attractions',
      location: 'Old Goa',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the largest church edifices in Asia, built in Portuguese-Manueline style, renowned for its Tuscan exterior and Golden Bell.',
      duration: '1.5 hours',
      suggestedTime: '12:30 PM',
      timings: '07:30 AM – 06:00 PM',
      suggestions:
        'Located directly across from Basilica of Bom Jesus. Admire the 14 gilded altars and peaceful vaulted ceilings.',
    },
  ],

  delhi: [
    {
      id: 'delhi-1',
      name: 'India Gate & Kartavya Path',
      category: 'Attractions',
      location: 'Central Delhi',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=600&auto=format&fit=crop&q=80',
      description:
        'A 42-meter high war memorial arch honouring soldiers, surrounded by landscaped lawns, fountains, and evening strolls.',
      duration: '1.5 hours',
      suggestedTime: '05:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Visit in the evening when the monument and Kartavya Path are illuminated. Great for ice creams and evening walks.',
    },
    {
      id: 'delhi-2',
      name: 'Qutub Minar Complex',
      category: 'Attractions',
      location: 'Mehrauli',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'UNESCO World Heritage 73-meter tall red sandstone minaret built in 1192, standing amidst intricate historic ruins.',
      duration: '2 hours',
      suggestedTime: '10:00 AM',
      timings: '07:00 AM – 05:00 PM',
      suggestions:
        'Don’t miss the rust-resistant 4th-century Iron Pillar of Chandragupta II standing in the central courtyard.',
    },
    {
      id: 'delhi-3',
      name: 'Red Fort (Lal Qila)',
      category: 'Attractions',
      location: 'Old Delhi',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic 17th-century fortress of red sandstone that served as the main residence of Mughal Emperors for nearly 200 years.',
      duration: '2.5 hours',
      suggestedTime: '02:00 PM',
      timings: '09:30 AM – 04:30 PM (Closed Mondays)',
      suggestions:
        'Attend the evening sound and light show for an immersive history experience. Pair with a rickshaw ride through Old Delhi.',
    },
    {
      id: 'delhi-4',
      name: 'Chandni Chowk Culinary Trail',
      category: 'Food',
      location: 'Old Delhi',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Centuries-old bazaar alley famous for crispy stuffed paranthas, rich jalebis, authentic lassi, and traditional street delicacies.',
      duration: '2 hours',
      suggestedTime: '12:30 PM',
      timings: '10:00 AM – 09:00 PM',
      suggestions:
        'Take the Delhi Metro to Chandni Chowk station to bypass traffic. Try rabri jalebi and kulfi falooda.',
    },
    {
      id: 'delhi-5',
      name: 'Humayun’s Tomb',
      category: 'Attractions',
      location: 'Nizamuddin East',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent 16th-century Mughal garden tomb that directly inspired the architectural design of the Taj Mahal.',
      duration: '2 hours',
      suggestedTime: '03:30 PM',
      timings: '06:00 AM – 06:00 PM',
      suggestions:
        'Stroll through the Charbagh geometric gardens around golden hour for stunning sandstone reflections in the water channels.',
    },
    {
      id: 'delhi-6',
      name: 'Lotus Temple (Baháʼí House of Worship)',
      category: 'Attractions',
      location: 'Kalkaji',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'Architectural marvel composed of 27 free-standing marble petals forming a lotus flower, welcoming people of all faiths for silent meditation.',
      duration: '1.5 hours',
      suggestedTime: '11:00 AM',
      timings: '08:30 AM – 05:00 PM (Closed Mondays)',
      suggestions:
        'Maintain complete silence inside the auditorium to absorb the peaceful acoustic ambiance.',
    },
    {
      id: 'delhi-7',
      name: 'Lodhi Gardens & Heritage Walk',
      category: 'Attractions',
      location: 'Lodhi Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Serene 90-acre city park containing the 15th-century mausoleums of Mohammed Shah and Sikandar Lodi surrounded by landscaped lawns.',
      duration: '2 hours',
      suggestedTime: '07:30 AM',
      timings: '06:00 AM – 08:00 PM',
      suggestions:
        'Frequented by morning walkers and yoga practitioners. Stop at the nearby Lodhi Art District for colorful street murals.',
    },
    {
      id: 'delhi-8',
      name: 'Hauz Khas Village & Fort Ruins',
      category: 'Food',
      location: 'Hauz Khas',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
      description:
        'Bohemian urban village blending 14th-century madrasa ruins overlooking a reservoir with trendy designer boutiques and rooftop cafes.',
      duration: '2.5 hours',
      suggestedTime: '05:00 PM',
      timings: '11:00 AM – 11:00 PM',
      suggestions:
        'Great for evening coffee or drinks with sunset views over the historic lake and deer park.',
    },
  ],

  jaipur: [
    {
      id: 'jpr-1',
      name: 'Hawa Mahal (Palace of Winds)',
      category: 'Attractions',
      location: 'Old City, Jaipur',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1599661046289-e31897846e41?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic 1799 pink and red sandstone palace featuring 953 intricate honeycomb casements designed for royal women to observe city festivals.',
      duration: '1.5 hours',
      suggestedTime: '09:00 AM',
      timings: '09:00 AM – 05:00 PM',
      suggestions:
        'For the best full-facade photos, visit the rooftop Wind View Cafe across the road in the morning light.',
    },
    {
      id: 'jpr-2',
      name: 'Amber Fort & Palace',
      category: 'Attractions',
      location: 'Amer',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=600&auto=format&fit=crop&q=80',
      description:
        'Hilltop fort overlooking Maota Lake, famous for its artistic Hindu elements, Sheesh Mahal (Mirror Palace), and royal courtyards.',
      duration: '3 hours',
      suggestedTime: '10:30 AM',
      timings: '08:00 AM – 05:30 PM',
      suggestions:
        'Hear the fascinating architectural stories of the Sheesh Mahal. Evening light shows are spectacular.',
    },
    {
      id: 'jpr-3',
      name: 'City Palace Jaipur',
      category: 'Attractions',
      location: 'Old City',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent royal residence complex built by Maharaja Sawai Jai Singh II, featuring the famous Peacock Courtyard and royal museums.',
      duration: '2.5 hours',
      suggestedTime: '02:00 PM',
      timings: '09:30 AM – 05:00 PM',
      suggestions:
        'The Pritam Niwas Chowk features four gates representing the four seasons, each decorated with breathtaking enamel work.',
    },
    {
      id: 'jpr-4',
      name: 'Jantar Mantar Astronomical Observatory',
      category: 'Attractions',
      location: 'City Palace Complex',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'UNESCO World Heritage collection of 19 architectural astronomical instruments built in 1734, including the world’s largest stone sundial.',
      duration: '1.5 hours',
      suggestedTime: '11:30 AM',
      timings: '09:00 AM – 04:30 PM',
      suggestions:
        'Hire an official monument guide or use the audio tour to understand how these ancient stone instruments accurately measure local time.',
    },
    {
      id: 'jpr-5',
      name: 'Nahargarh Fort & Sunset Viewpoint',
      category: 'Attractions',
      location: 'Aravalli Hills',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Strategic fort along the edge of the Aravalli hills offering panoramic bird’s-eye vistas of the entire Pink City.',
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: '10:00 AM – 05:30 PM',
      suggestions:
        'The open-air restaurant on the ramparts is one of the most popular sunset gathering spots in Jaipur.',
    },
    {
      id: 'jpr-6',
      name: 'Jal Mahal (Water Palace)',
      category: 'Attractions',
      location: 'Amer Road, Man Sagar Lake',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Mesmerizing red sandstone palace standing in the middle of Man Sagar Lake, four of its five stories submerged beneath the water.',
      duration: '1 hour',
      suggestedTime: '06:30 PM',
      timings: 'Exterior viewpoint open 24 Hours',
      suggestions:
        'Stroll along the lakeside promenade at dusk to capture the reflection of the illuminated palace on the still waters.',
    },
    {
      id: 'jpr-7',
      name: 'Chokhi Dhani Ethnic Resort & Feast',
      category: 'Food',
      location: 'Tonk Road',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Immersive cultural village offering traditional Rajasthani folk dance, camel rides, puppet shows, and unlimited royal thali feasts.',
      duration: '3 hours',
      suggestedTime: '07:00 PM',
      timings: '05:00 PM – 11:00 PM',
      suggestions:
        'Arrive hungry for the grand Dal Baati Churma feast served on traditional low seating with royal Rajasthani hospitality.',
    },
    {
      id: 'jpr-8',
      name: 'Johari Bazaar & Bapu Bazaar Shopping',
      category: 'Food',
      location: 'Old City',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'Vibrant Pink City markets famous for Kundan jewelry, handcrafted Jaipuri quilts, leather juttis, and block-printed textiles.',
      duration: '2 hours',
      suggestedTime: '03:30 PM',
      timings: '11:00 AM – 09:00 PM',
      suggestions:
        'Great for authentic silver jewelry, blue pottery, and lac bangles. Try the famous lassi at Lassiwala on MI Road nearby.',
    },
  ],

  kerala: [
    {
      id: 'ker-1',
      name: 'Alleppey Backwaters & Houseboat Cruise',
      category: 'Attractions',
      location: 'Alappuzha',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=600&auto=format&fit=crop&q=80',
      description:
        'World-famous network of serene lagoons, palm-fringed canals, and paddy fields traversed in traditional thatched kettuvallam boats.',
      duration: '4 hours',
      suggestedTime: '11:00 AM',
      timings: 'Cruises operate 11:30 AM – 05:30 PM',
      suggestions:
        'Book a day cruise or overnight stay including traditional Kerala karimeen pollichathu and coconut curry.',
    },
    {
      id: 'ker-2',
      name: 'Fort Kochi & Chinese Fishing Nets',
      category: 'Beaches',
      location: 'Kochi',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Colonial coastal town with Portuguese architecture, spice warehouses, art cafes, and iconic cantilevered Chinese fishing nets.',
      duration: '2.5 hours',
      suggestedTime: '04:30 PM',
      timings: 'Open 24 Hours (Best at sunset)',
      suggestions:
        'Watch local fishermen operate the massive counterweighted nets at dusk; pick up fresh catch cooked at nearby beachside stalls.',
    },
    {
      id: 'ker-3',
      name: 'Munnar Tea Gardens & Echo Point',
      category: 'Attractions',
      location: 'Munnar',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Undulating emerald hills blanketed with manicured tea plantations, misty valleys, and the natural acoustic wonder of Echo Point lake.',
      duration: '3 hours',
      suggestedTime: '09:00 AM',
      timings: '08:00 AM – 06:00 PM',
      suggestions:
        'Visit the Tata Tea Museum to learn the art of orthodox black tea processing and sample freshly brewed high-altitude leaves.',
    },
    {
      id: 'ker-4',
      name: 'Athirappilly Waterfalls (Niagara of India)',
      category: 'Attractions',
      location: 'Chalakudy, Thrissur',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent 80-foot waterfall cascading over rocky cliffs on the Chalakudy River, surrounded by the dense Sholayar rainforest.',
      duration: '3 hours',
      suggestedTime: '10:30 AM',
      timings: '08:00 AM – 05:00 PM',
      suggestions:
        'Trek down to the base pool for misty views. Featured prominently in movies like Bahubali and Raavan.',
    },
    {
      id: 'ker-5',
      name: 'Mattancherry Palace & Jew Town',
      category: 'Attractions',
      location: 'Kochi',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic Portuguese palace featuring rare Hindu murals, neighboring Jew Town with the 1568 Paradesi Synagogue and antique spice markets.',
      duration: '2 hours',
      suggestedTime: '01:30 PM',
      timings: '09:45 AM – 01:00 PM, 02:00 PM – 04:45 PM (Closed Fridays)',
      suggestions:
        'The narrow lanes of Jew Town are lined with antique shops, handcrafted rosewood furniture, and aromatic cardamoms.',
    },
    {
      id: 'ker-6',
      name: 'Varkala Cliff & Papanasam Beach',
      category: 'Beaches',
      location: 'Varkala',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=600&auto=format&fit=crop&q=80',
      description:
        'Unique geological coastal formation where dramatic red laterite cliffs overlook pristine Arabian Sea beaches and yoga retreats.',
      duration: '3 hours',
      suggestedTime: '04:00 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Relax at cliffside cafes serving fresh seafood and tropical smoothies while watching the golden sunset.',
    },
    {
      id: 'ker-7',
      name: 'Periyar National Park & Lake Safari',
      category: 'Attractions',
      location: 'Thekkady',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Protected wildlife sanctuary famous for wild elephant herds, tigers, and bamboo rafting on the artificial Periyar lake.',
      duration: '3 hours',
      suggestedTime: '07:30 AM',
      timings: '06:00 AM – 06:00 PM',
      suggestions:
        'Early morning boat safaris offer the greatest opportunity to spot wild elephants drinking along the water’s edge.',
    },
    {
      id: 'ker-8',
      name: 'Kovalam Beach & Lighthouse',
      category: 'Beaches',
      location: 'Thiruvananthapuram',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1566552881560-0be862a7c445?w=600&auto=format&fit=crop&q=80',
      description:
        'Famous crescent beach featuring a 35-meter striped lighthouse on Kurumkal hill offering sweeping views of the southern Arabian coastline.',
      duration: '2.5 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours (Lighthouse open 03:00 PM – 05:00 PM)',
      suggestions:
        'Climb the lighthouse spiral staircase for panoramic views of Lighthouse Beach and Eve’s Beach.',
    },
  ],

  bali: [
    {
      id: 'bali-1',
      name: 'Uluwatu Temple & Sunset Cliff',
      category: 'Attractions',
      location: 'South Bali',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=400&auto=format&fit=crop&q=80',
      description: 'Ancient sea temple perched atop a dramatic 70-meter cliff with daily Kecak fire dance.',
      duration: '2.5 hours',
      suggestedTime: '04:30 PM',
      timings: '07:00 AM – 07:00 PM',
      suggestions: 'Arrive before 05:00 PM to secure seats for the iconic sunset Kecak dance performance.',
    },
    {
      id: 'bali-2',
      name: 'Tegallalang Rice Terraces',
      category: 'Attractions',
      location: 'Ubud',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=400&auto=format&fit=crop&q=80',
      description: 'Lush stepped paddy hills maintained with traditional Balinese subak cooperative irrigation.',
      duration: '2 hours',
      suggestedTime: '09:00 AM',
      timings: '08:00 AM – 06:00 PM',
      suggestions: 'Visit early morning for peaceful shaded walks and morning mist through the palm trees.',
    },
    {
      id: 'bali-3',
      name: 'Seminyak Beach & Beach Clubs',
      category: 'Beaches',
      location: 'Seminyak',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&auto=format&fit=crop&q=80',
      description: 'Wide golden sand beach lined with relaxed day beds, colorful bean bags, and surf breaks.',
      duration: '3 hours',
      suggestedTime: '04:00 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Great for sunset cocktails and chilled live acoustic music at seaside shacks.',
    },
    {
      id: 'bali-4',
      name: 'Sacred Monkey Forest Sanctuary',
      category: 'Attractions',
      location: 'Padangtegal, Ubud',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Lush 12.5-hectare natural jungle sanctuary housing over 1,000 Balinese long-tailed macaques and ancient mossy temple ruins.',
      duration: '2 hours',
      suggestedTime: '10:00 AM',
      timings: '09:00 AM – 06:00 PM',
      suggestions:
        'Secure loose jewelry, sunglasses, and bags before entering. Follow marked stone pathways under the giant banyan trees.',
    },
    {
      id: 'bali-5',
      name: 'Tanah Lot Sea Temple',
      category: 'Attractions',
      location: 'Tabanan',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic Hindu pilgrimage temple built on an offshore rock formation carved by ocean tides over centuries.',
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: '07:00 AM – 07:00 PM',
      suggestions:
        'One of the most photographed sunset spots in Southeast Asia. Walk up to the coastal cliff cafes for prime view seating.',
    },
    {
      id: 'bali-6',
      name: 'Mount Batur Sunrise Trek',
      category: 'Attractions',
      location: 'Kintamani',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Active volcanic peak soaring 1,717 meters above sea level, offering early-morning hikers golden sunrise vistas above the clouds.',
      duration: '4 hours',
      suggestedTime: '04:00 AM',
      timings: 'Guided treks depart 03:30 AM',
      suggestions:
        'Dress in warm layers as temperatures at the summit can be chilly before the sun rises.',
    },
    {
      id: 'bali-7',
      name: 'Tirta Empul Holy Water Temple',
      category: 'Attractions',
      location: 'Tampaksiring',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'Major temple complex founded in 962 AD, famous for its sacred holy mountain spring where devotees and travelers partake in ritual purification.',
      duration: '2 hours',
      suggestedTime: '11:00 AM',
      timings: '08:00 AM – 06:00 PM',
      suggestions:
        'Wear the provided sarong and sash upon entry. Bathing in the holy spring pools requires a special rented green sarong.',
    },
    {
      id: 'bali-8',
      name: 'Bebek Bengil (Dirty Duck Diner)',
      category: 'Food',
      location: 'Ubud',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'World-renowned culinary landmark in Ubud celebrated for crispy fried duck seasoned in Balinese spices, served in open-air garden pavilions overlooking rice fields.',
      duration: '1.5 hours',
      suggestedTime: '01:00 PM',
      timings: '10:00 AM – 10:00 PM',
      suggestions:
        'Request a garden bale gazebo table overlooking the lily ponds for a quintessential tranquil Balinese dining experience.',
    },
  ],

  dubai: [
    {
      id: 'dubai-1',
      name: 'Burj Khalifa & Observation Deck',
      category: 'Attractions',
      location: 'Downtown Dubai',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/9/90/Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg/400px-Burj_Khalifa_%28worlds_tallest_building%29_and_the_Dubai_skyline_%2825781049892%29.jpg',
      description:
        "The world's tallest building soaring 828 meters, featuring high-speed elevators to the 124th and 148th floor At The Top observatories.",
      duration: '2 hours',
      suggestedTime: '04:30 PM',
      timings: '08:30 AM – 11:00 PM',
      suggestions: 'Combine your visit with the Dubai Fountain show that performs every 30 minutes in the evening.',
    },
    {
      id: 'dubai-2',
      name: 'The Dubai Mall & Aquarium',
      category: 'Food',
      location: 'Downtown Dubai',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/The_Dubai_Mall_%2821831821035%29.jpg/400px-The_Dubai_Mall_%2821831821035%29.jpg',
      description:
        'One of the world’s largest lifestyle and retail complexes featuring an Olympic-sized ice rink, indoor giant aquarium, and premier gourmet eateries.',
      duration: '3 hours',
      suggestedTime: '01:00 PM',
      timings: '10:00 AM – Midnight',
      suggestions: 'Explore the Souk Al Bahar area for dining terraces with front-row fountain views.',
    },
    {
      id: 'dubai-3',
      name: 'Dubai Miracle Garden',
      category: 'Attractions',
      location: 'Al Barsha South',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'The world’s largest natural flower garden displaying over 150 million blooming flowers arranged in arches, castles, and a full-size Emirates A380 airplane.',
      duration: '2.5 hours',
      suggestedTime: '10:00 AM',
      timings: '09:00 AM – 09:00 PM (Open winter/spring season)',
      suggestions: 'Open seasonally between November and May. Carry sunglasses and a hat as most areas are in open sun.',
    },
    {
      id: 'dubai-4',
      name: 'Palm Jumeirah & Atlantis The Palm',
      category: 'Attractions',
      location: 'Palm Jumeirah',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic palm-tree-shaped artificial archipelago jutting into the Arabian Gulf, featuring luxury beachfront resorts and Aquaventure waterpark.',
      duration: '3 hours',
      suggestedTime: '02:30 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Take the Palm Monorail from the base to Atlantis for elevated views of the crescent villas and beaches.',
    },
    {
      id: 'dubai-5',
      name: 'Dubai Marina Walk & Yacht Promenade',
      category: 'Attractions',
      location: 'Dubai Marina',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Bustling 7-kilometer waterfront promenade lined with gleaming skyscrapers, luxury yachts, outdoor al fresco cafes, and night illuminations.',
      duration: '2 hours',
      suggestedTime: '06:30 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Take a relaxed evening dhow dinner cruise or rent a private yacht for sunset views from the water.',
    },
    {
      id: 'dubai-6',
      name: 'Al Fahidi Historical District & Gold Souk',
      category: 'Food',
      location: 'Bur Dubai & Deira',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Oldest standing heritage neighborhood in Dubai with traditional wind-tower architecture, connected across Dubai Creek via traditional 1-dirham abra boats to the Gold and Spice Souks.',
      duration: '2.5 hours',
      suggestedTime: '11:00 AM',
      timings: '09:00 AM – 09:00 PM',
      suggestions: 'Take the scenic wooden abra ride across the creek for authentic old-world Dubai charm and spice shopping.',
    },
    {
      id: 'dubai-7',
      name: 'Dubai Desert Conservation Safari',
      category: 'Attractions',
      location: 'Dubai Desert',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Thrilling 4x4 dune bashing adventure across golden red sands, featuring camel rides, sandboarding, falconry displays, and evening Bedouin barbecue dinner.',
      duration: '5 hours',
      suggestedTime: '03:00 PM',
      timings: 'Safaris depart 03:00 PM, return 09:00 PM',
      suggestions: 'Book a sunset desert safari with live Tanoura dance, henna painting, and stargazing in the desert camp.',
    },
    {
      id: 'dubai-8',
      name: 'Global Village Cultural Pavilions',
      category: 'Food',
      location: 'Dubailand',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
      description:
        'Vast international cultural festival park featuring over 90 country pavilions showcasing authentic regional street foods, crafts, and live shows.',
      duration: '3 hours',
      suggestedTime: '06:00 PM',
      timings: '04:00 PM – Midnight (Winter season)',
      suggestions: 'Arrive at dusk to sample street delicacies from around the world and watch the evening fireworks displays.',
    },
  ],

  london: [
    {
      id: 'london-1',
      name: 'Big Ben & Palace of Westminster',
      category: 'Attractions',
      location: 'Westminster',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster%2C_London.jpg/400px-Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster%2C_London.jpg',
      description:
        'Iconic Neo-Gothic clock tower Elizabeth Tower and the seat of the UK Parliament on the north bank of the River Thames.',
      duration: '1.5 hours',
      suggestedTime: '10:00 AM',
      timings: 'Exterior Open 24 Hours',
      suggestions: 'Walk across Westminster Bridge for classic postcard perspectives with London red buses in the frame.',
    },
    {
      id: 'london-2',
      name: 'Tower Bridge & Tower of London',
      category: 'Attractions',
      location: 'Southwark / Tower Hamlets',
      rating: 4.8,
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Tower_Bridge_at_Dawn.jpg/400px-Tower_Bridge_at_Dawn.jpg',
      description:
        'Victorian suspension bridge with glass floor high-level walkways, neighboring the historic fortress holding the Crown Jewels.',
      duration: '2.5 hours',
      suggestedTime: '02:00 PM',
      timings: '09:30 AM – 06:00 PM',
      suggestions: 'Stroll along the Queen’s Walk promenade for picturesque reflections and riverside pubs.',
    },
    {
      id: 'london-3',
      name: 'British Museum & Great Court',
      category: 'Attractions',
      location: 'Bloomsbury',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'World-famous museum of human history, art, and culture housing the Rosetta Stone, Parthenon sculptures, and Egyptian mummies beneath Norman Foster’s glass ceiling.',
      duration: '3 hours',
      suggestedTime: '10:30 AM',
      timings: '10:00 AM – 05:00 PM (Fridays until 08:30 PM)',
      suggestions: 'General admission is completely free; book a timed-entry pass online to bypass main security queues.',
    },
    {
      id: 'london-4',
      name: 'Buckingham Palace & St. James’s Park',
      category: 'Attractions',
      location: 'Westminster',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Administrative headquarters of the British monarch, flanked by the Queen Victoria Memorial and the tranquil pelican lake in St. James’s Park.',
      duration: '1.5 hours',
      suggestedTime: '10:45 AM',
      timings: 'Changing of the Guard at 11:00 AM (Select days)',
      suggestions: 'Arrive 30 minutes early at the forecourt gates to get a clear view of the royal guard marching band.',
    },
    {
      id: 'london-5',
      name: 'Covent Garden Market & West End',
      category: 'Food',
      location: 'West End',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Vibrant pedestrian piazza packed with street performers, artisan craft stalls, boutique tea shops, and world-class theatrical productions.',
      duration: '2.5 hours',
      suggestedTime: '01:30 PM',
      timings: '10:00 AM – 08:00 PM',
      suggestions: 'Watch acrobats and buskers in the central courtyard, then stop for traditional English afternoon tea.',
    },
    {
      id: 'london-6',
      name: 'The London Eye & South Bank Promenade',
      category: 'Attractions',
      location: 'South Bank',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        '135-meter cantilevered observation wheel on the South Bank of the Thames offering 360-degree panoramic views over all of London.',
      duration: '1.5 hours',
      suggestedTime: '05:30 PM',
      timings: '11:00 AM – 06:00 PM',
      suggestions: 'Ride at twilight to see Big Ben and the city skyline light up as dusk sets in.',
    },
    {
      id: 'london-7',
      name: 'Hyde Park & Kensington Gardens',
      category: 'Attractions',
      location: 'Central London',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        '350-acre Royal Park featuring the Serpentine lake, Speaker’s Corner, memorial fountains, and Kensington Palace gardens.',
      duration: '2 hours',
      suggestedTime: '08:30 AM',
      timings: '05:00 AM – Midnight',
      suggestions: 'Rent a rowboat on the Serpentine or visit the Serpentine Pavilion for avant-garde architecture.',
    },
    {
      id: 'london-8',
      name: 'Borough Market Gourmet Food Hall',
      category: 'Food',
      location: 'Southwark',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      description:
        'London’s premier food market dating back to the 12th century, packed with artisan cheese mongers, hot salt beef bagels, truffle pasta, and fresh oysters.',
      duration: '2 hours',
      suggestedTime: '12:30 PM',
      timings: '10:00 AM – 05:00 PM (Closed Mondays)',
      suggestions: 'Arrive hungry! Try melted raclette cheese over new potatoes and freshly baked doughnuts from Bread Ahead.',
    },
  ],

  newyork: [
    {
      id: 'nyc-1',
      name: 'Central Park & Bethesda Terrace',
      category: 'Attractions',
      location: 'Manhattan',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
      description:
        'Sprawling 843-acre urban sanctuary featuring the historic Bethesda Fountain, Bow Bridge, leafy walking trails, and rowboats on the lake.',
      duration: '2.5 hours',
      suggestedTime: '10:00 AM',
      timings: '06:00 AM – 01:00 AM',
      suggestions: 'Rent a bicycle or rowboat at the Loeb Boathouse, or relax on the Great Lawn.',
    },
    {
      id: 'nyc-2',
      name: 'Times Square & Broadway',
      category: 'Attractions',
      location: 'Midtown Manhattan',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=600&auto=format&fit=crop&q=80',
      description:
        'Bustling commercial intersection illuminated by high-voltage digital billboards, street entertainers, and historic Broadway theaters.',
      duration: '1.5 hours',
      suggestedTime: '07:30 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Sit on the red TKTS glass steps for prime people-watching and evening atmosphere.',
    },
    {
      id: 'nyc-3',
      name: 'Statue of Liberty & Ellis Island',
      category: 'Attractions',
      location: 'New York Harbor',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Colossal neoclassical sculpture gifted by France standing on Liberty Island, symbolizing freedom, welcoming immigrants at historic Ellis Island.',
      duration: '3.5 hours',
      suggestedTime: '09:00 AM',
      timings: '09:00 AM – 05:00 PM',
      suggestions: 'Reserve Statue Cruises ferry tickets departing from Battery Park in advance to access the pedestal and museum.',
    },
    {
      id: 'nyc-4',
      name: 'Empire State Building Observatory',
      category: 'Attractions',
      location: 'Midtown Manhattan',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Legendary 102-story Art Deco skyscraper soaring over Manhattan, offering 360-degree open-air observation decks on the 86th and 102nd floors.',
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: '09:00 AM – Midnight',
      suggestions: 'Visit at sunset to watch the afternoon sunlight glint off the skyscrapers and the city lights flicker on.',
    },
    {
      id: 'nyc-5',
      name: 'The Metropolitan Museum of Art (The Met)',
      category: 'Attractions',
      location: 'Museum Mile, Upper East Side',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the world’s greatest museums spanning 5,000 years of global art, from the Temple of Dendur to European master paintings and rooftop garden sculptures.',
      duration: '3.5 hours',
      suggestedTime: '01:30 PM',
      timings: '10:00 AM – 05:00 PM (Fridays & Saturdays until 09:00 PM)',
      suggestions: 'Visit the Cantor Rooftop Garden for contemporary sculpture exhibits paired with stunning skyline views across Central Park.',
    },
    {
      id: 'nyc-6',
      name: 'Brooklyn Bridge & DUMBO Promenade',
      category: 'Attractions',
      location: 'Lower Manhattan / Brooklyn',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic 1883 hybrid cable-stayed suspension bridge spanning the East River, leading to cobblestone streets and waterfront dining in DUMBO.',
      duration: '2 hours',
      suggestedTime: '04:00 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Walk across from the Manhattan side to Brooklyn, grab artisanal pizza at Grimaldi’s or Juliana’s, and take photos at Washington Street.',
    },
    {
      id: 'nyc-7',
      name: 'The High Line & Chelsea Market',
      category: 'Food',
      location: 'Meatpacking District / Chelsea',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Elevated 1.45-mile public park built on a historic freight rail line above the streets of Manhattan, leading directly to the artisan food halls of Chelsea Market.',
      duration: '2.5 hours',
      suggestedTime: '12:00 PM',
      timings: '07:00 AM – 10:00 PM',
      suggestions: 'Sample Maine lobster rolls and hot tacos inside Chelsea Market, then take a leisurely stroll above 10th Avenue.',
    },
    {
      id: 'nyc-8',
      name: 'One World Trade Center & 9/11 Memorial',
      category: 'Attractions',
      location: 'Financial District',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Reflective twin memorial pools set within the footprints of the original Twin Towers, anchored by the tallest skyscraper in the Western Hemisphere.',
      duration: '2.5 hours',
      suggestedTime: '10:30 AM',
      timings: 'Memorial: 09:00 AM – 08:00 PM; Observatory: 09:00 AM – 09:00 PM',
      suggestions: 'Stand beside the tranquil reflecting waterfalls, then ride the SkyPod elevator up to One World Observatory for sweeping harbor views.',
    },
  ],
  chennai: [
    {
      id: 'chn-1',
      name: 'Marina Beach & Lighthouse Promenade',
      category: 'Beaches',
      location: 'Marina Beach Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the world’s longest natural urban beaches stretching along the Coromandel Coast, featuring sunrise views, horse rides, and an active maritime lighthouse.',
      duration: '2 hours',
      suggestedTime: '06:00 AM',
      timings: 'Open 24 Hours (Lighthouse: 10:00 AM – 01:00 PM, 03:00 PM – 05:00 PM)',
      suggestions:
        'Visit during dawn or late afternoon for gentle sea breezes and freshly fried sundal and fish crisps from shoreline stalls.',
    },
    {
      id: 'chn-2',
      name: 'Kapaleeshwarar Temple & Mylapore Heritage',
      category: 'Attractions',
      location: 'Mylapore',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Ancient 7th-century Dravidian architectural marvel dedicated to Lord Shiva, renowned for its towering rainbow-colored gopuram and serene sacred temple tank.',
      duration: '1.5 hours',
      suggestedTime: '09:00 AM',
      timings: '06:00 AM – 12:30 PM, 04:00 PM – 09:00 PM',
      suggestions:
        'Observe traditional morning prayer rituals, then explore the surrounding Mada streets lined with bronze shops and flower vendors.',
    },
    {
      id: 'chn-3',
      name: 'San Thome Cathedral Basilica',
      category: 'Attractions',
      location: 'Santhome High Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic 16th-century Portuguese Neo-Gothic Catholic cathedral built over the tomb of St. Thomas the Apostle, featuring luminous stained-glass windows.',
      duration: '1 hour',
      suggestedTime: '11:00 AM',
      timings: '06:00 AM – 09:00 PM',
      suggestions:
        'Walk through the tranquil crypt chapel and underground museum preserving ancient relics and inscriptions.',
    },
    {
      id: 'chn-4',
      name: 'Fort St. George & Clive Museum',
      category: 'Attractions',
      location: 'Rajaji Salai',
      rating: 4.5,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'First English fortress established in India in 1644, now home to the Tamil Nadu Legislative Assembly, St. Mary’s Church, and a colonial-era military museum.',
      duration: '2 hours',
      suggestedTime: '02:00 PM',
      timings: '09:00 AM – 05:00 PM (Closed Fridays)',
      suggestions:
        'Inspect the extensive collection of vintage British uniforms, coinages, oil paintings, and colonial regalia.',
    },
    {
      id: 'chn-5',
      name: 'Murugan Idli Shop & Filter Coffee Trail',
      category: 'Food',
      location: 'T. Nagar',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic Tamil culinary dining celebrated for steaming feather-soft idlis served with four homemade chutneys, piping hot ghee podi dosas, and frothy degree coffee.',
      duration: '1 hour',
      suggestedTime: '08:00 AM',
      timings: '07:00 AM – 11:00 PM',
      suggestions:
        'Order the Ghee Podi Idli and crispy Medu Vada, followed by authentic South Indian filter coffee served in brass davarah-tumblers.',
    },
    {
      id: 'chn-6',
      name: 'DakshinaChitra Heritage Living Museum',
      category: 'Attractions',
      location: 'Muttukadu, East Coast Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Exquisite open-air living history museum showcasing 18 authentic reconstructed heritage houses representing the architecture, crafts, and folk arts of South India.',
      duration: '3 hours',
      suggestedTime: '03:30 PM',
      timings: '10:00 AM – 06:00 PM (Closed Tuesdays)',
      suggestions:
        'Participate in live pottery sessions, handloom weaving demonstrations, and traditional South Indian puppet shows.',
    },
    {
      id: 'chn-7',
      name: 'Government Museum & National Art Gallery',
      category: 'Attractions',
      location: 'Pantheon Road, Egmore',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&auto=format&fit=crop&q=80',
      description:
        'India’s second-oldest museum, housing the world’s foremost collection of exquisite Chola bronze sculptures, Roman coins, and Buddhist Amaravati stupa panels.',
      duration: '2 hours',
      suggestedTime: '12:30 PM',
      timings: '09:30 AM – 05:00 PM (Closed Fridays)',
      suggestions:
        'Spend dedicated time in the Bronze Gallery to view the iconic 11th-century Nataraja cosmic dance masterpiece.',
    },
    {
      id: 'chn-8',
      name: "Edward Elliot's Beach & Bessy Promenade",
      category: 'Beaches',
      location: 'Besant Nagar',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Serene, relaxed shoreline characterized by the Karl Schmidt Memorial, sea-facing cafes, tranquil sands, and cooler ocean breezes.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'A favorite local gathering spot at sunset; sample roasted corn on the cob while walking along the promenade toward nearby boutique cafes.',
    },
  ],
  hyderabad: [
    {
      id: 'hyd-1',
      name: 'Charminar & Laad Bazaar Heritage',
      category: 'Attractions',
      location: 'Old City, Hyderabad',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Iconic 1591 monument with four soaring minarets commissioned by Muhammad Quli Qutb Shah, bordered by the centuries-old Laad Bazaar lacquer bangle market.',
      duration: '2 hours',
      suggestedTime: '09:30 AM',
      timings: '09:30 AM – 05:30 PM',
      suggestions:
        'Climb to the upper balustrade for panoramic views of the Old City and Makkah Masjid, then explore bustling perfume and lacquer markets below.',
    },
    {
      id: 'hyd-2',
      name: 'Golconda Fort & Acoustic Royal Pavilions',
      category: 'Attractions',
      location: 'Ibrahim Bagh',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Formidable hilltop fortress famed for its acoustic engineering, diamond vaults that once held the Koh-i-Noor, and majestic royal palatial ruins.',
      duration: '3 hours',
      suggestedTime: '03:00 PM',
      timings: '09:00 AM – 05:30 PM (Sound & Light: 06:30 PM – 08:00 PM)',
      suggestions:
        'Clap under the entry portico to test the sound wave echo that travels 1 km up to the Bala Hissar royal pavilion atop the hill.',
    },
    {
      id: 'hyd-3',
      name: 'Paradise & Bawarchi Hyderabadi Dum Biryani',
      category: 'Food',
      location: 'Secunderabad / RTC X Roads',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Legendary Hyderabadi culinary institution preparing slow-cooked aromatic basmati rice layered with tender saffron-marinated meat, mirchi ka salan, and raita.',
      duration: '1.5 hours',
      suggestedTime: '01:00 PM',
      timings: '11:30 AM – 11:00 PM',
      suggestions:
        'Pair your mutton dum biryani with spicy chicken 65 and traditional double ka meetha dessert.',
    },
    {
      id: 'hyd-4',
      name: 'Chowmahalla Palace & Vintage Royal Fleet',
      category: 'Attractions',
      location: 'Khilwat, Motigall',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&auto=format&fit=crop&q=80',
      description:
        'Opulent 18th-century seat of the Asaf Jahi Nizams, boasting the grand Khilwat Mubarak durbar hall adorned with 19 Belgian crystal chandeliers.',
      duration: '2 hours',
      suggestedTime: '11:00 AM',
      timings: '10:00 AM – 05:00 PM (Closed Fridays)',
      suggestions:
        'Do not miss the royal carriage courtyard displaying the famous yellow 1912 Rolls-Royce Silver Ghost.',
    },
    {
      id: 'hyd-5',
      name: 'Hussain Sagar Lake & Buddha Statue Promenade',
      category: 'Beaches',
      location: 'Necklace Road',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic 16th-century heart-shaped artificial lake featuring the towering 18-meter monolithic granite Buddha statue standing in the center of the waters.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: '08:00 AM – 10:00 PM',
      suggestions:
        'Board a sunset motorboat or catamaran cruise to the central rock island, then stroll along the cool breezes of Necklace Road.',
    },
    {
      id: 'hyd-6',
      name: 'Salar Jung Museum & Veiled Rebecca',
      category: 'Attractions',
      location: 'Darulshifa',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the largest one-man art collections in human history, displaying over 40,000 priceless artifacts including the double-statue of Mephistopheles and Margaretta.',
      duration: '2.5 hours',
      suggestedTime: '12:00 PM',
      timings: '10:00 AM – 05:00 PM (Closed Fridays)',
      suggestions:
        'Gather in the central courtyard shortly before the hour to see the 19th-century musical bracket clock chime.',
    },
    {
      id: 'hyd-7',
      name: 'Ramoji Film City Cinematic Tour',
      category: 'Attractions',
      location: 'Anaspur Village',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Guinness-certified world’s largest film studio complex sprawling over 2,000 acres with live stunt shows, movie sets, and thematic adventure parks.',
      duration: '4 hours',
      suggestedTime: '10:00 AM',
      timings: '09:00 AM – 05:30 PM',
      suggestions:
        'Take the red guided vintage bus tour through famous blockbuster movie sets including the Mahishmati royal sets from Baahubali.',
    },
    {
      id: 'hyd-8',
      name: 'Karachi Bakery & Famous Irani Chai Stalls',
      category: 'Food',
      location: 'Mozamjahi Market',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'Beloved Hyderabad culinary heritage spot established in 1953, famous nationwide for its buttery Osmania biscuits, fruit biscuits, and rich Irani chai.',
      duration: '1 hour',
      suggestedTime: '04:30 PM',
      timings: '09:00 AM – 10:30 PM',
      suggestions:
        'Dip freshly baked warm Osmania biscuits into creamy sweetened Irani chai while soaking in the nostalgic bazaar ambiance.',
    },
  ],
  kolkata: [
    {
      id: 'ccu-1',
      name: 'Victoria Memorial Hall & Royal Gardens',
      category: 'Attractions',
      location: 'Queens Way, Maidan',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Luminous white Makrana marble monument constructed between 1906 and 1921, surrounded by 64 acres of landscaped gardens, reflection ponds, and historical galleries.',
      duration: '2.5 hours',
      suggestedTime: '10:00 AM',
      timings: '10:00 AM – 06:00 PM (Gardens: 05:30 AM – 06:00 PM)',
      suggestions:
        'Stroll through the royal portrait gallery, then relax on shaded garden lawns near the central Angel of Victory fountain.',
    },
    {
      id: 'ccu-2',
      name: 'Howrah Bridge & Hooghly Flower Market',
      category: 'Attractions',
      location: 'Howrah / Strand Bank Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Marvel of 20th-century engineering; a cantilever truss bridge with no nuts or bolts spanning the sacred Hooghly River, carrying hundreds of thousands daily.',
      duration: '1.5 hours',
      suggestedTime: '06:30 AM',
      timings: 'Open 24 Hours',
      suggestions:
        'Visit the lively Mallick Ghat flower market underneath the bridge at sunrise for a breathtaking display of marigolds, roses, and river mist.',
    },
    {
      id: 'ccu-3',
      name: 'Dakshineswar Kali Temple & Belur Math',
      category: 'Attractions',
      location: 'Dakshineswar / Belur',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Sacred 19th-century Navaratna temple on the riverbank founded by Rani Rashmoni, associated with mystic Sri Ramakrishna Paramahamsa.',
      duration: '2.5 hours',
      suggestedTime: '08:30 AM',
      timings: '06:00 AM – 12:30 PM, 03:30 PM – 08:30 PM',
      suggestions:
        'Take a peaceful ferry across the Hooghly River to Belur Math, headquarters of the Ramakrishna Mission, noted for its universal architecture.',
    },
    {
      id: 'ccu-4',
      name: 'Park Street Dining, Peter Cat & Flurys',
      category: 'Food',
      location: 'Park Street, Kolkata',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'The historic entertainment spine of Kolkata, home to the legendary tearoom Flurys (est. 1927) and Peter Cat’s world-famous Chelo Kababs.',
      duration: '2 hours',
      suggestedTime: '01:00 PM',
      timings: '08:00 AM – 11:30 PM',
      suggestions:
        'Order English breakfast or rum balls at Flurys, followed by a butter-topped Chelo Kabab platter at Peter Cat.',
    },
    {
      id: 'ccu-5',
      name: 'Indian Museum & Ancient Egyptian Gallery',
      category: 'Attractions',
      location: 'Jawaharlal Nehru Road',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Founded in 1814, it is the ninth-oldest museum in the world, featuring 35 galleries showcasing an Egyptian mummy, dinosaur fossils, and Gandhara art.',
      duration: '2 hours',
      suggestedTime: '03:00 PM',
      timings: '10:00 AM – 06:00 PM (Closed Mondays)',
      suggestions:
        'Check out the 4,000-year-old preserved Egyptian mummy and the Ashoka Lion Capital sculpture.',
    },
    {
      id: 'ccu-6',
      name: 'Princep Ghat & Riverfront Promenade',
      category: 'Beaches',
      location: 'Strand Road, Maidan',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Romantic Palladian porch monument built in 1843 on the bank of the Hooghly, framed by the modern Vidyasagar Setu cable-stayed bridge.',
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Hire a traditional wooden country boat (nouka) for a 30-minute peaceful sunset ride beneath the glowing Vidyasagar Setu bridge.',
    },
    {
      id: 'ccu-7',
      name: 'New Market & Bengali Mishti Trail',
      category: 'Food',
      location: 'Lindsay Street, Dharmatala',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'Historic Victorian bazaar market with over 2,000 stalls, surrounded by storied sweet shops serving authentic Rosogolla, Sandesh, and Mishti Doi.',
      duration: '2 hours',
      suggestedTime: '04:00 PM',
      timings: '10:00 AM – 08:30 PM',
      suggestions:
        'Taste fresh warm Rosogolla from K.C. Das and seasonal Nolen Gur Sandesh while shopping for cotton handloom sarees and teas.',
    },
    {
      id: 'ccu-8',
      name: 'Marble Palace & Heritage Courtyard',
      category: 'Attractions',
      location: 'Muktarambabu Street, Chorbagan',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600&auto=format&fit=crop&q=80',
      description:
        'Palatial 1835 neoclassical mansion built with 126 varieties of marble, housing original master paintings by Rubens, Reynolds, and Titian.',
      duration: '1.5 hours',
      suggestedTime: '11:30 AM',
      timings: '10:00 AM – 04:00 PM (Closed Mondays & Thursdays)',
      suggestions:
        'Free entry permits must be obtained from the West Bengal Tourism office; guided walkthroughs showcase crystal chandeliers and rare Victorian statues.',
    },
  ],
  singapore: [
    {
      id: 'sin-1',
      name: 'Marina Bay Sands SkyPark & Waterfront Promenade',
      category: 'Attractions',
      location: '10 Bayfront Avenue',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=600&auto=format&fit=crop&q=80',
      description:
        'World-famous architectural wonder featuring an observation deck 57 floors above the city, offering 360-degree panoramic vistas of the Singapore Strait and skyline.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: '11:00 AM – 09:00 PM',
      suggestions:
        'Visit at twilight to see the Marina Bay skyline transition into sparkling lights, followed by the Spectra light and water fountain show.',
    },
    {
      id: 'sin-2',
      name: 'Gardens by the Bay & Supertree Grove',
      category: 'Attractions',
      location: '18 Marina Gardens Drive',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Award-winning 101-hectare nature sanctuary featuring 16-story Supertrees, the climate-controlled Flower Dome, and Cloud Forest misty mountain waterfall.',
      duration: '3 hours',
      suggestedTime: '02:30 PM',
      timings: '09:00 AM – 09:00 PM',
      suggestions:
        'Catch the enchanting Garden Rhapsody light and sound show at Supertree Grove at 7:45 PM and 8:45 PM every night.',
    },
    {
      id: 'sin-3',
      name: 'Sentosa Island & Palawan Beach',
      category: 'Beaches',
      location: 'Sentosa Island',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'White sandy beaches lined with swaying palm trees, suspension bridges leading to the southernmost point of Continental Asia, and beach clubs.',
      duration: '3 hours',
      suggestedTime: '10:00 AM',
      timings: 'Open 24 Hours',
      suggestions:
        'Cross the suspension bridge to the small islet viewing towers for sea views of cargo vessels traversing the Singapore Strait.',
    },
    {
      id: 'sin-4',
      name: 'Maxwell Food Centre & Chinatown Hawker Stalls',
      category: 'Food',
      location: '1 Kadayanallur Street',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Michelin-recognized UNESCO hawker food temple, legendary for Tian Tian Hainanese Chicken Rice, crispy popiah, and oyster cakes.',
      duration: '1.5 hours',
      suggestedTime: '12:30 PM',
      timings: '08:00 AM – 10:00 PM',
      suggestions:
        'Arrive before the peak lunch hour for Tian Tian Chicken Rice; finish with fresh sugar cane juice and soya beancurd pudding.',
    },
    {
      id: 'sin-5',
      name: 'Singapore Botanic Gardens & National Orchid Garden',
      category: 'Attractions',
      location: '1 Cluny Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'UNESCO World Heritage tropical garden founded in 1859, home to lush rainforest preserves, swan lakes, and the world’s largest orchid display.',
      duration: '2.5 hours',
      suggestedTime: '08:00 AM',
      timings: '05:00 AM – Midnight (Orchid Garden: 08:30 AM – 07:00 PM)',
      suggestions:
        'Best visited in early morning before tropical heat builds; inspect the VIP orchids named after world leaders and celebrities.',
    },
    {
      id: 'sin-6',
      name: 'Chinatown & Buddha Tooth Relic Temple',
      category: 'Attractions',
      location: '288 South Bridge Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent Tang-dynasty style Buddhist temple complex enshrining a sacred relic inside a massive 3,500-kilogram stupa made of solid gold.',
      duration: '1.5 hours',
      suggestedTime: '03:30 PM',
      timings: '07:00 AM – 05:00 PM',
      suggestions:
        'Visit the tranquil rooftop orchid garden with its giant prayer wheel, then explore heritage shophouses along Pagoda Street.',
    },
    {
      id: 'sin-7',
      name: 'Clarke Quay Riverside Dining & Singapore River Cruise',
      category: 'Food',
      location: '3 River Valley Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
      description:
        'Restored 19th-century commercial godowns transformed into vibrant riverfront dining, famous for Singapore Chilli Crab and evening boat tours.',
      duration: '2.5 hours',
      suggestedTime: '07:00 PM',
      timings: '12:00 PM – Midnight',
      suggestions:
        'Savor Jumbo Seafood’s renowned Chilli Crab with deep-fried mantou buns, then board a traditional electric bumboats river cruise.',
    },
    {
      id: 'sin-8',
      name: 'Universal Studios Singapore & Resorts World',
      category: 'Attractions',
      location: '8 Sentosa Gateway',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
      description:
        'Southeast Asia’s first movie theme park featuring 24 rides, shows, and attractions across 6 themed zones including Sci-Fi City and Ancient Egypt.',
      duration: '4 hours',
      suggestedTime: '10:30 AM',
      timings: '10:00 AM – 07:00 PM',
      suggestions:
        'Head directly to Battlestar Galactica: Human vs Cylon dueling coasters early to avoid lengthy midday queue lines.',
    },
  ],
  rome: [
    {
      id: 'rom-1',
      name: 'Colosseum & Roman Forum Archaeological Park',
      category: 'Attractions',
      location: 'Piazza del Colosseo',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=600&auto=format&fit=crop&q=80',
      description:
        'The largest ancient amphitheater ever built, completed in 80 AD under Emperor Titus, alongside the political, religious, and civic heart of the Roman Empire.',
      duration: '3 hours',
      suggestedTime: '09:00 AM',
      timings: '08:30 AM – 07:00 PM',
      suggestions:
        'Book arena floor and underground hypogeum access in advance to stand where gladiators and animals once prepared for combat.',
    },
    {
      id: 'rom-2',
      name: "Vatican Museums, Sistine Chapel & St. Peter's",
      category: 'Attractions',
      location: 'Viale Vaticano',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600&auto=format&fit=crop&q=80',
      description:
        'Immense papal art treasure troves featuring Michelangelo’s breathtaking Sistine Chapel ceiling and The Last Judgment, leading to St. Peter’s Basilica.',
      duration: '3.5 hours',
      suggestedTime: '01:00 PM',
      timings: '08:00 AM – 07:00 PM (Closed Sundays)',
      suggestions:
        'Dress with covered shoulders and knees to comply with Vatican regulations; take the Bramante spiral staircase on exit.',
    },
    {
      id: 'rom-3',
      name: 'Pantheon & Piazza della Rotonda',
      category: 'Attractions',
      location: 'Piazza della Rotonda',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=600&auto=format&fit=crop&q=80',
      description:
        'Remarkably preserved 2,000-year-old Roman temple engineered with the world’s largest unreinforced concrete dome, featuring a dramatic open central oculus.',
      duration: '1 hour',
      suggestedTime: '11:30 AM',
      timings: '09:00 AM – 07:00 PM',
      suggestions:
        'Stand beneath the 9-meter open oculus to observe the beam of sunlight sweeping across the ancient Roman marble floor.',
    },
    {
      id: 'rom-4',
      name: 'Trevi Fountain & Spanish Steps',
      category: 'Attractions',
      location: 'Piazza di Trevi',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent Baroque fountain designed by Nicola Salvi showing Oceanus on his chariot, connected via cobblestone alleys to the monumental Spanish Steps.',
      duration: '1.5 hours',
      suggestedTime: '04:30 PM',
      timings: 'Open 24 Hours',
      suggestions:
        'Toss a coin over your left shoulder with your right hand into the fountain to ensure your eventual return to Rome.',
    },
    {
      id: 'rom-5',
      name: 'Trastevere Dining & Authentic Roman Pasta',
      category: 'Food',
      location: 'Piazza di Santa Maria in Trastevere',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Charming bohemian district paved with cobblestones and draped in ivy, celebrated for traditional osterias serving authentic Cacio e Pepe and Carbonara.',
      duration: '2 hours',
      suggestedTime: '07:30 PM',
      timings: '12:00 PM – Midnight',
      suggestions:
        'Reserve at Da Enzo al 29 or Tonnarello for freshly pulled tonnarelli pasta followed by artisanal pistachio gelato.',
    },
    {
      id: 'rom-6',
      name: 'Villa Borghese Gardens & Galleria Borghese',
      category: 'Attractions',
      location: 'Piazzale Napoleone I',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'Vast public landscape park with rowboat lakes, shaded stone pine avenues, and the Borghese Gallery housing Bernini’s Apollo and Daphne marble sculptures.',
      duration: '2.5 hours',
      suggestedTime: '02:30 PM',
      timings: 'Gardens: Sunrise – Sunset (Gallery: 09:00 AM – 07:00 PM)',
      suggestions:
        'Rent a tandem bike or row on the lake near the Temple of Asclepius, then take in views from the Pincio terrace.',
    },
    {
      id: 'rom-7',
      name: "Campo de' Fiori Market & Piazza Navona",
      category: 'Food',
      location: 'Piazza Campo de Fiori',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'Bustling daytime open-air farmers market selling cheeses, cured meats, sun-dried tomatoes, and olive oils, steps from Bernini’s Fountain of the Four Rivers.',
      duration: '1.5 hours',
      suggestedTime: '10:30 AM',
      timings: '07:00 AM – 02:00 PM',
      suggestions:
        'Sample freshly baked warm pizza bianca from Forno Campo de’ Fiori stuffed with mortadella or figs.',
    },
    {
      id: 'rom-8',
      name: "Castel Sant'Angelo & Tiber Promenade",
      category: 'Attractions',
      location: 'Lungotevere Castello',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=600&auto=format&fit=crop&q=80',
      description:
        'Cylindrical fortress originally commissioned by Emperor Hadrian as a mausoleum, later converted into a papal fortress and prison connected to the Vatican.',
      duration: '2 hours',
      suggestedTime: '05:30 PM',
      timings: '09:00 AM – 07:30 PM',
      suggestions:
        'Cross the Ponte Sant’Angelo bridge lined with Bernini’s ten marble angels at golden hour for unmatched sunset photography.',
    },
  ],
  bangkok: [
    {
      id: 'bkk-1',
      name: 'The Grand Palace & Temple of the Emerald Buddha',
      category: 'Attractions',
      location: 'Na Phra Lan Road, Phra Nakhon',
      rating: 4.9,
      imageUrl:
        'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=600&auto=format&fit=crop&q=80',
      description:
        'Opulent complex of gilded stupas, intricate mosaic spires, and pavilions established in 1782, sheltering the revered 14th-century Emerald Buddha.',
      duration: '3 hours',
      suggestedTime: '08:30 AM',
      timings: '08:30 AM – 03:30 PM',
      suggestions:
        'Strict royal dress code is enforced (no exposed shoulders, knees, or tight clothing); arrive early to beat midday heat and crowds.',
    },
    {
      id: 'bkk-2',
      name: 'Wat Arun (Temple of Dawn)',
      category: 'Attractions',
      location: '158 Thanon Wang Doem, Wat Arun',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1548013146-72479768bada?w=600&auto=format&fit=crop&q=80',
      description:
        'Magnificent riverside temple tower (prang) rising over 70 meters on the Chao Phraya River, encrusted with colorful porcelain and seashells.',
      duration: '1.5 hours',
      suggestedTime: '04:30 PM',
      timings: '08:00 AM – 06:00 PM',
      suggestions:
        'Climb the steep central staircase for panoramic vistas across the river; view the temple illuminated in gold from a river ferry at dusk.',
    },
    {
      id: 'bkk-3',
      name: 'Chatuchak Weekend Market & Street Eats',
      category: 'Food',
      location: 'Kamphaeng Phet 2 Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&auto=format&fit=crop&q=80',
      description:
        'One of the world’s largest weekend outdoor markets with over 15,000 stalls offering vintage clothing, Thai silks, handicrafts, and sizzling street food.',
      duration: '3 hours',
      suggestedTime: '11:00 AM',
      timings: 'Friday: 06:00 PM – Midnight; Saturday & Sunday: 09:00 AM – 06:00 PM',
      suggestions:
        'Sample coconut ice cream served in a fresh coconut shell, spicy som tam papaya salad, and grilled pork skewers (moo ping).',
    },
    {
      id: 'bkk-4',
      name: 'Chao Phraya River Express & Asiatique The Riverfront',
      category: 'Attractions',
      location: '2194 Charoen Krung Road',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1533105079780-92b9be482077?w=600&auto=format&fit=crop&q=80',
      description:
        'Expansive open-air riverfront mall and night bazaar set within historic East Asiatic maritime docks, centered around a giant Ferris wheel.',
      duration: '2.5 hours',
      suggestedTime: '06:00 PM',
      timings: '11:00 AM – Midnight',
      suggestions:
        'Take the free shuttle boat from Sathorn Pier (BTS Saphan Taksin) to enjoy breezy evening views along the river.',
    },
    {
      id: 'bkk-5',
      name: 'Chinatown (Yaowarat) Street Food Night Trail',
      category: 'Food',
      location: 'Yaowarat Road, Samphanthawong',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
      description:
        'Sensory neon-lit nocturnal dining street packed with wok-tossed seafood, toasted buns, Michelin-starred rolled noodles (Guay Tiew Kway Chap), and mango sticky rice.',
      duration: '2 hours',
      suggestedTime: '07:30 PM',
      timings: '06:00 PM – 01:00 AM (Best Tuesday to Sunday)',
      suggestions:
        'Follow the local queues to Nai Ek Roll Noodle for peppery broth and Yaowarat toasted buns bursting with pandan custard.',
    },
    {
      id: 'bkk-6',
      name: 'Wat Pho & Traditional Thai Massage School',
      category: 'Attractions',
      location: '2 Sanam Chai Road',
      rating: 4.8,
      imageUrl:
        'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600&auto=format&fit=crop&q=80',
      description:
        'One of Bangkok’s oldest temples housing a gold-plated 46-meter Reclining Buddha with mother-of-pearl soles, recognized as the birthplace of traditional Thai massage.',
      duration: '2 hours',
      suggestedTime: '01:30 PM',
      timings: '08:00 AM – 06:30 PM',
      suggestions:
        'Drop coins into the 108 bronze bowls lining the hall for good fortune, then book a 30-minute massage at the on-site massage pavilion.',
    },
    {
      id: 'bkk-7',
      name: 'Lumphini Park & Green Lake Oasis',
      category: 'Attractions',
      location: 'Rama IV Road, Pathum Wan',
      rating: 4.6,
      imageUrl:
        'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
      description:
        'Sprawling 142-acre downtown green lung offering tranquil shaded paths, swan paddleboats on artificial lakes, and resident giant monitor lizards.',
      duration: '1.5 hours',
      suggestedTime: '07:00 AM',
      timings: '04:30 AM – 10:00 PM',
      suggestions:
        'Join morning tai-chi practitioners around the lake and spot harmless water monitor lizards basking on the grassy banks.',
    },
    {
      id: 'bkk-8',
      name: 'Thong Lo Dining, Trendy Cafes & Rooftops',
      category: 'Food',
      location: 'Sukhumvit Soi 55',
      rating: 4.7,
      imageUrl:
        'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
      description:
        'Bangkok’s cosmopolitan culinary and nightlife district, bustling with izakayas, specialty third-wave coffee shops, and panoramic rooftop cocktail bars.',
      duration: '2.5 hours',
      suggestedTime: '08:00 PM',
      timings: '11:00 AM – Midnight',
      suggestions:
        'Enjoy innovative Thai fusion dining followed by open-air cocktails overlooking the illuminated Sukhumvit skyline.',
    },
  ],
};

// ── Destination String Normalizer ───────────────────────────────────────────
/**
 * Strips common suffixes and prefixes like "Vacation", "Trip", "Holiday", etc.,
 * and removes non-alphanumeric punctuation.
 * Example: "Bengaluru Vacation" -> "bengaluru"
 */
export function normalizeDestination(dest: string): string {
  if (!dest || typeof dest !== 'string') return '';
  let cleaned = dest.trim().toLowerCase();
  cleaned = cleaned.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const tripWords = new Set([
    'vacation',
    'vacations',
    'trip',
    'trips',
    'holiday',
    'holidays',
    'tour',
    'tours',
    'itinerary',
    'itineraries',
    'visit',
    'getaway',
    'travel',
    'travels',
    'journey',
  ]);

  const tokens = cleaned.split(' ').filter((t) => t.length > 0 && !tripWords.has(t));
  return tokens.join(' ');
}

// ── Destination Cover Image Resolver ─────────────────────────────────────────
const GENERIC_DEFAULT_PLACEHOLDERS = new Set([
  'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1506905925346-21bda4d32df4',
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828',
]);

/**
 * Returns a high-quality, destination-relevant cover image URL.
 * Priority order:
 * 1. Valid, non-generic custom coverImageUrl if provided.
 * 2. Destination-matched iconic landmark image (Bengaluru, Goa, Kerala, Jaipur, Mumbai, Delhi, Paris, Tokyo, etc.).
 * 3. Default high-quality travel image if destination cannot be matched.
 */
export function getDestinationCoverImage(
  destination?: string | null,
  coverImageUrl?: string | null
): string {
  // 1. If explicit non-placeholder coverImageUrl is provided, use it
  if (coverImageUrl && typeof coverImageUrl === 'string') {
    const trimmed = coverImageUrl.trim();
    if (trimmed.startsWith('http') && !GENERIC_DEFAULT_PLACEHOLDERS.has(trimmed)) {
      // If the destination is explicitly swiss/switzerland/alps, the mountain photo is appropriate
      const isSwiss = destination && /swiss|switzerland|alps/i.test(destination);
      if (!trimmed.includes('1506905925346-21bda4d32df4') || isSwiss) {
        return trimmed;
      }
    }
  }

  // 2. Resolve destination-specific curated cover image
  if (destination && typeof destination === 'string') {
    const normalized = normalizeDestination(destination);
    if (normalized) {
      // Check exact key match
      if (DESTINATION_COVER_IMAGES[normalized]) {
        return DESTINATION_COVER_IMAGES[normalized];
      }

      const tokens = normalized.split(' ');

      // Check alias mapping
      for (const [cityKey, aliases] of Object.entries(DESTINATION_CITY_KEYS)) {
        for (const alias of aliases) {
          if (normalized === alias) {
            if (DESTINATION_COVER_IMAGES[cityKey]) return DESTINATION_COVER_IMAGES[cityKey];
          }
          if (alias.includes(' ') && normalized.includes(alias)) {
            const regex = new RegExp(`(^|\\s)${alias}(\\s|$)`, 'i');
            if (regex.test(normalized)) {
              if (DESTINATION_COVER_IMAGES[cityKey]) return DESTINATION_COVER_IMAGES[cityKey];
            }
          }
          if (!alias.includes(' ') && tokens.includes(alias)) {
            if (DESTINATION_COVER_IMAGES[cityKey]) return DESTINATION_COVER_IMAGES[cityKey];
          }
        }
      }

      // Check substring matches
      const lower = destination.toLowerCase();
      for (const [cityKey, img] of Object.entries(DESTINATION_COVER_IMAGES)) {
        if (lower.includes(cityKey) || tokens.includes(cityKey)) {
          return img;
        }
      }
    }
  }

  // 3. If a valid URL was provided (even if placeholder), return it
  if (coverImageUrl && typeof coverImageUrl === 'string' && coverImageUrl.trim().startsWith('http')) {
    return coverImageUrl.trim();
  }

  // 4. Default high-quality travel hero image
  return DEFAULT_TRAVEL_COVER_IMAGE;
}

// ── Flexible Safe City Matcher (Tier 1) ──────────────────────────────────────
/**
 * Resolves a destination string to its curated city preset.
 * Uses strict token and word-boundary matching to PREVENT false positives
 * (e.g., "USA" will NOT match "Asakusa" in Tokyo; "India" will NOT match Mumbai).
 */
export function findCityPreset(destination: string): PlaceSuggestion[] | null {
  if (!destination || typeof destination !== 'string') return null;
  const normalized = normalizeDestination(destination);
  if (!normalized) return null;

  // 1. Check exact preset key match
  if (CITY_PRESETS[normalized]) {
    return CITY_PRESETS[normalized];
  }

  const tokens = normalized.split(' ');

  // 2. Safe alias match
  for (const [key, aliases] of Object.entries(DESTINATION_CITY_KEYS)) {
    for (const alias of aliases) {
      // Direct equality
      if (normalized === alias) {
        return CITY_PRESETS[key] || null;
      }

      // Multi-word phrase contained as whole words
      if (alias.includes(' ') && normalized.includes(alias)) {
        const regex = new RegExp(`(^|\\s)${alias}(\\s|$)`, 'i');
        if (regex.test(normalized)) {
          return CITY_PRESETS[key] || null;
        }
      }

      // Single-word alias matching a token
      if (!alias.includes(' ') && tokens.includes(alias)) {
        return CITY_PRESETS[key] || null;
      }
    }
  }

  return null;
}

// ── Category / Genre Fallback Places (Tier 3) ────────────────────────────────
/**
 * Generic, category-appropriate fallback items that do NOT claim to be in a specific foreign city.
 * Useful when live APIs time out or return empty results.
 */
export function getFallbackPlacesForDestination(destination: string): PlaceSuggestion[] {
  const city = destination.trim();
  const capCity = city.charAt(0).toUpperCase() + city.slice(1);

  return [
    {
      id: `fb-attr-1`,
      name: `Historic Landmark & Heritage Walk`,
      category: 'Attractions',
      location: `${capCity} Historic District`,
      rating: 4.7,
      imageUrl: GENRE_FALLBACK_IMAGES['Culture & History'],
      description: `Explore the regional architecture, historic monuments, and cultural heritage of ${capCity}.`,
      duration: '2 hours',
      suggestedTime: '09:30 AM',
      timings: '09:00 AM – 06:00 PM',
      suggestions: 'Best to visit in the morning to enjoy relaxed sightseeing and capture clean photos.',
    },
    {
      id: `fb-food-1`,
      name: `Authentic Regional Dining & Culinary Tasting`,
      category: 'Food',
      location: `${capCity} Gourmet Quarter`,
      rating: 4.8,
      imageUrl: GENRE_FALLBACK_IMAGES['Food & Culinary'],
      description: `Sample authentic local specialties, traditional dishes, and celebrated dining highlights of ${capCity}.`,
      duration: '1.5 hours',
      suggestedTime: '12:30 PM',
      timings: '11:30 AM – 10:30 PM',
      suggestions: 'Ask for the chef’s seasonal specialty and regional dessert pairings.',
    },
    {
      id: `fb-beach-1`,
      name: `Scenic Waterfront & Coastal Promenade`,
      category: 'Beaches',
      location: `${capCity} Waterfront`,
      rating: 4.7,
      imageUrl: GENRE_FALLBACK_IMAGES['Summer & Beach'],
      description: `Tranquil waterside promenade and viewpoint in ${capCity}, ideal for walking and viewing the horizon.`,
      duration: '2 hours',
      suggestedTime: '05:00 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Stroll during golden hour to catch refreshing breezes and beautiful evening sunsets.',
    },
    {
      id: `fb-attr-2`,
      name: `Botanical Gardens & Public Parkland`,
      category: 'Attractions',
      location: `${capCity} Green Belt`,
      rating: 4.6,
      imageUrl: GENRE_FALLBACK_IMAGES['Kids & Family'],
      description: `Sprawling landscaped green reserve featuring shaded walking trails, native trees, and peaceful recreation areas.`,
      duration: '2 hours',
      suggestedTime: '08:00 AM',
      timings: '06:00 AM – 07:00 PM',
      suggestions: 'Great for a refreshing morning walk, bird watching, and relaxing in nature.',
    },
    {
      id: `fb-food-2`,
      name: `Artisan Market & Local Food Stalls`,
      category: 'Food',
      location: `${capCity} Central Bazaar`,
      rating: 4.6,
      imageUrl: GENRE_FALLBACK_IMAGES['Shopping'],
      description: `Lively marketplace with local handicrafts, regional spices, street snacks, and authentic souvenirs.`,
      duration: '2 hours',
      suggestedTime: '03:00 PM',
      timings: '10:00 AM – 09:00 PM',
      suggestions: 'Bustling atmosphere with unique handmade items and street delicacies.',
    },
    {
      id: `fb-attr-3`,
      name: `Panoramic Sunset Lookout & Viewpoint`,
      category: 'Attractions',
      location: `${capCity} Heights`,
      rating: 4.8,
      imageUrl: GENRE_FALLBACK_IMAGES['General'],
      description: `Scenic vantage point offering sweeping panoramas over the skyline and surrounding landscapes of ${capCity}.`,
      duration: '1.5 hours',
      suggestedTime: '06:30 PM',
      timings: 'Open 24 Hours',
      suggestions: 'Bring a camera to capture the city lights as dusk sets in.',
    },
    {
      id: `fb-adv-1`,
      name: `Nature Trail & Outdoor Excursion`,
      category: 'Attractions',
      location: `${capCity} Outskirts`,
      rating: 4.7,
      imageUrl: GENRE_FALLBACK_IMAGES['Adventure'],
      description: `Scenic hiking paths and outdoor landscape trails celebrating the natural geography of ${capCity}.`,
      duration: '2.5 hours',
      suggestedTime: '08:00 AM',
      timings: '06:00 AM – 06:00 PM',
      suggestions: 'Wear comfortable hiking shoes and carry sunscreen and water.',
    },
    {
      id: `fb-night-1`,
      name: `Twilight Lounge & Evening Entertainment`,
      category: 'Food',
      location: `${capCity} Downtown`,
      rating: 4.6,
      imageUrl: GENRE_FALLBACK_IMAGES['Nightlife'],
      description: `Popular evening entertainment venue and social lounge featuring local music, cocktails, and night atmosphere.`,
      duration: '2 hours',
      suggestedTime: '08:00 PM',
      timings: '06:00 PM – Midnight',
      suggestions: 'Great spot to unwind with travel companions after a full day of sightseeing.',
    },
  ];
}
