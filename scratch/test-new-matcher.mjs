const DESTINATION_CITY_KEYS = {
  tokyo: ['tokyo', 'shinjuku', 'shibuya', 'asakusa', 'ginza', 'tokyo japan'],
  paris: ['paris', 'ile de france', 'paris france'],
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'south mumbai', 'mumbai india'],
  goa: ['goa', 'panaji', 'panjim', 'north goa', 'south goa', 'calangute', 'baga', 'goa india'],
  delhi: ['delhi', 'new delhi', 'ncr', 'central delhi', 'delhi india'],
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru india', 'bangalore india'],
  jaipur: ['jaipur', 'pink city', 'jaipur rajasthan', 'jaipur india'],
  kerala: ['kerala', 'kochi', 'cochin', 'munnar', 'alleppey', 'alappuzha', 'kerala india', 'wayanad'],
  chennai: ['chennai', 'madras', 'chennai india'],
  hyderabad: ['hyderabad', 'secunderabad', 'hyderabad telangana', 'hyderabad india'],
  kolkata: ['kolkata', 'calcutta', 'kolkata west bengal', 'kolkata india'],
  singapore: ['singapore', 'singapore city', 'sentosa'],
  rome: ['rome', 'roma', 'rome italy', 'roma italia'],
  bangkok: ['bangkok', 'krung thep', 'bangkok thailand'],
  bali: ['bali', 'denpasar', 'ubud', 'seminyak', 'kuta', 'canggu', 'bali indonesia'],
  dubai: ['dubai', 'dubai uae', 'dubai united arab emirates'],
  london: ['london', 'greater london', 'london uk', 'london united kingdom', 'london england'],
  newyork: ['new york', 'nyc', 'new york city', 'manhattan', 'brooklyn', 'new york usa'],
};

const CITY_PRESET_KEYS = Object.keys(DESTINATION_CITY_KEYS);

function normalizeDestination(dest) {
  if (!dest || typeof dest !== 'string') return '';
  let cleaned = dest.trim().toLowerCase();
  cleaned = cleaned.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const tripWords = new Set([
    'vacation', 'vacations', 'trip', 'trips', 'holiday', 'holidays',
    'tour', 'tours', 'itinerary', 'itineraries', 'visit', 'getaway',
    'travel', 'travels', 'journey'
  ]);
  const tokens = cleaned.split(' ').filter((t) => t.length > 0 && !tripWords.has(t));
  return tokens.join(' ');
}

function findCityPreset(destination) {
  if (!destination || typeof destination !== 'string') return null;
  const normalized = normalizeDestination(destination);
  if (!normalized) return null;

  if (CITY_PRESET_KEYS.includes(normalized)) {
    return normalized;
  }

  const tokens = normalized.split(' ');

  for (const [key, aliases] of Object.entries(DESTINATION_CITY_KEYS)) {
    for (const alias of aliases) {
      if (normalized === alias) {
        return key;
      }

      if (alias.includes(' ') && normalized.includes(alias)) {
        const regex = new RegExp(`(^|\\s)${alias}(\\s|$)`, 'i');
        if (regex.test(normalized)) {
          return key;
        }
      }

      if (!alias.includes(' ') && tokens.includes(alias)) {
        return key;
      }
    }
  }

  return null;
}

const testInputs = [
  'Bengaluru',
  'Bengaluru Vacation',
  'Bengaluru Trip',
  'Bangalore',
  'Mumbai',
  'Trip to Mumbai',
  'Chennai',
  'Madras',
  'Chennai Holiday',
  'Hyderabad',
  'Hyderabad Tour',
  'Paris',
  'Weekend in Paris',
  'Tokyo',
  'Tokyo Journey',
  'USA',
  'United States',
  'India',
  'Japan',
  'France',
  'Rome',
  'Singapore',
  'Bangkok',
  'Agra',
  'Shimla',
  '',
  'Destination'
];

for (const input of testInputs) {
  const result = findCityPreset(input);
  console.log(`"${input}" => ${result || 'NULL'}`);
}
