// scratch/run-verification.mjs
import fs from 'fs';

// Read presetPlaces.ts and extract CITY_PRESETS and findCityPreset
const presetPlacesContent = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/services/presetPlaces.ts', 'utf8');

// We can test normalizeDestination and findCityPreset logic
eval(presetPlacesContent
  .replace(/import .+/g, '')
  .replace(/export /g, '')
  .replace(/: Record<.+?>/g, '')
  .replace(/: PlaceCategory/g, '')
  .replace(/: PlaceSuggestion\[\] \| null/g, '')
  .replace(/: PlaceSuggestion\[\]/g, '')
  .replace(/: string\[\]/g, '')
  .replace(/: string/g, '')
  .replace(/: number/g, '')
);

console.log('CITY_PRESETS keys count:', Object.keys(CITY_PRESETS).length);
console.log('Cities in presets:', Object.keys(CITY_PRESETS).join(', '));

// Test normalizeDestination
console.log('\n--- 1. Testing normalizeDestination ---');
const normTests = [
  ['Bengaluru', 'bengaluru'],
  ['Bengaluru Vacation', 'bengaluru'],
  ['Bengaluru Trip', 'bengaluru'],
  ['Trip to Mumbai', 'to mumbai'],
  ['Goa Holiday', 'goa'],
  ['Paris Itinerary', 'paris'],
];
for (const [raw, expected] of normTests) {
  const actual = normalizeDestination(raw);
  console.log(`"${raw}" => "${actual}" [${actual === expected ? 'PASS' : 'FAIL'}]`);
}

// Test findCityPreset
console.log('\n--- 2. Testing findCityPreset ---');
const matchTests = [
  { input: 'Bengaluru', expected: true, city: 'bengaluru' },
  { input: 'Bengaluru Vacation', expected: true, city: 'bengaluru' },
  { input: 'Bangalore', expected: true, city: 'bengaluru' },
  { input: 'Mumbai', expected: true, city: 'mumbai' },
  { input: 'Chennai', expected: true, city: 'chennai' },
  { input: 'Madras', expected: true, city: 'chennai' },
  { input: 'Hyderabad', expected: true, city: 'hyderabad' },
  { input: 'Paris', expected: true, city: 'paris' },
  { input: 'Tokyo', expected: true, city: 'tokyo' },
  { input: 'Kolkata', expected: true, city: 'kolkata' },
  { input: 'Singapore', expected: true, city: 'singapore' },
  { input: 'Rome', expected: true, city: 'rome' },
  { input: 'Bangkok', expected: true, city: 'bangkok' },
  // Negative tests - MUST NOT match presets!
  { input: 'USA', expected: false },
  { input: 'India', expected: false },
  { input: 'Japan', expected: false },
  { input: 'France', expected: false },
  { input: 'Agra', expected: false },
];

for (const t of matchTests) {
  const res = findCityPreset(t.input);
  const matched = res !== null;
  const pass = matched === t.expected;
  console.log(`"${t.input}" => ${matched ? res[0].name + ' (' + res.length + ' places)' : 'NULL'} [${pass ? 'PASS' : 'FAIL'}]`);
}
