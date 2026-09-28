// Scratch script to test findCityPreset with actual strings and check cache behavior
import { CITY_PRESETS, findCityPreset } from './src/services/presetPlaces.ts';
import { getPlacesForDestination, clearPlacesCache } from './src/services/placesService.ts';

console.log('Available keys in CITY_PRESETS:');
console.log(Object.keys(CITY_PRESETS));

const testInputs = [
  'Bengaluru',
  'Bengaluru, Karnataka, India',
  'Bangalore',
  'Bangalore, India',
  'Tokyo',
  'Tokyo, Japan',
  'Paris',
  'Paris, France',
  'Mumbai',
  'Mumbai, Maharashtra, India',
  'Goa',
  'North Goa',
  'South Goa',
  'Delhi',
  'New Delhi',
  'Jaipur',
  'Kerala',
  'Kochi',
  'Munnar',
  'Chennai',
  'Madras',
  'Bali',
  'Dubai',
  'London',
  'New York',
  'NYC',
  'Rome',
  'Singapore',
  'Sydney',
];

for (const dest of testInputs) {
  const result = findCityPreset(dest);
  if (result) {
    console.log(`[PRESET MATCH] "${dest}" -> ${result.length} places (e.g. "${result[0]?.name}")`);
  } else {
    console.log(`[NO PRESET]    "${dest}" -> null`);
  }
}
