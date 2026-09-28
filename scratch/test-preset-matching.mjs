import fs from 'fs';

const content = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/services/presetPlaces.ts', 'utf8');

const DESTINATION_CITY_KEYS = {
  tokyo: ['tokyo', 'shinjuku', 'shibuya', 'asakusa', 'ginza', 'japan / tokyo', 'tokyo, japan'],
  paris: ['paris', 'ile-de-france', 'france / paris', 'paris, france'],
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'south mumbai', 'mumbai, india'],
  goa: ['goa', 'panaji', 'panjim', 'north goa', 'south goa', 'calangute', 'baga', 'goa, india'],
  delhi: ['delhi', 'new delhi', 'ncr', 'central delhi', 'delhi, india'],
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru, india'],
  jaipur: ['jaipur', 'pink city', 'rajasthan / jaipur', 'jaipur, india'],
  kerala: ['kerala', 'kochi', 'cochin', 'munnar', 'alleppey', 'alappuzha', 'kerala, india'],
  chennai: ['chennai', 'madras', 'chennai, india'],
  bali: ['bali', 'denpasar', 'ubud', 'seminyak', 'kuta', 'canggu', 'bali, indonesia'],
  dubai: ['dubai', 'uae / dubai', 'dubai, uae'],
  london: ['london', 'greater london', 'london, uk', 'london, united kingdom'],
  newyork: ['new york', 'nyc', 'new york city', 'manhattan', 'brooklyn', 'new york, usa'],
};

// Check keys in CITY_PRESETS
const cityPresetsIndex = content.indexOf('export const CITY_PRESETS');
const findCityPresetIndex = content.indexOf('export function findCityPreset');
const presetsBlock = content.slice(cityPresetsIndex, findCityPresetIndex);
const existingPresetKeys = [...presetsBlock.matchAll(/^\s{2}([a-z]+):\s*\[/gm)].map(m => m[1]);

console.log('Keys defined in CITY_PRESETS:', existingPresetKeys);

// Replicate findCityPreset exactly as in presetPlaces.ts lines 1798-1827
function findCityPreset(destination) {
  if (!destination || typeof destination !== 'string') return null;
  const raw = destination.trim().toLowerCase();
  if (!raw) return null;

  if (existingPresetKeys.includes(raw)) {
    return raw;
  }

  const cleanStr = raw.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = cleanStr.split(' ');

  for (const [key, aliases] of Object.entries(DESTINATION_CITY_KEYS)) {
    for (const alias of aliases) {
      if (
        cleanStr === alias ||
        cleanStr.includes(alias) ||
        alias.includes(cleanStr) ||
        tokens.includes(alias)
      ) {
        if (existingPresetKeys.includes(key)) {
          return key;
        } else {
          return `KEY_${key}_FOUND_BUT_MISSING_FROM_CITY_PRESETS`;
        }
      }
    }
  }

  return null;
}

const testCases = [
  'Bengaluru',
  'Bangalore',
  'bengaluru, india',
  'Mumbai',
  'Bombay',
  'Delhi',
  'New Delhi',
  'Tokyo',
  'Paris',
  'Goa',
  'North Goa',
  'Jaipur',
  'Kerala',
  'Munnar',
  'Chennai',
  'Madras',
  'Hyderabad',
  'Kolkata',
  'Pune',
  'Singapore',
  'Bangkok',
  'Rome',
  'India',
  'France',
  'Japan',
  'USA',
  'London',
  'Dubai',
  'Bali',
  'New York',
  'Trip to Mumbai',
  'Goa Vacation',
  'Weekend in Paris',
  '',
  '   ',
  'Destination'
];

for (const dest of testCases) {
  const matched = findCityPreset(dest);
  console.log(`"${dest}" -> ${matched}`);
}
