// scratch/test-destinations.mjs
import fs from 'fs';

const presetPlacesContent = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/services/presetPlaces.ts', 'utf8');

const cleanCode = presetPlacesContent
  .replace(/import .+/g, '')
  .replace(/export const /g, 'globalThis.')
  .replace(/export function /g, 'globalThis.')
  .replace(/const /g, 'globalThis.')
  .replace(/function /g, 'globalThis.')
  .replace(/: Record<.+?>/g, '')
  .replace(/: PlaceCategory/g, '')
  .replace(/: PlaceSuggestion\[\] \| null/g, '')
  .replace(/: PlaceSuggestion\[\]/g, '')
  .replace(/: string\[\]/g, '')
  .replace(/: string/g, '')
  .replace(/: number/g, '');

eval(cleanCode);

function verifyDestination(destName) {
  console.log(`\n=== Verifying Destination: ${destName} ===`);
  const preset = globalThis.findCityPreset(destName);
  const places = preset || globalThis.getFallbackPlacesForDestination(destName);

  console.log(`Places found: ${places.length}`);
  if (places.length <= 3) {
    console.error(`[FAIL] Expected more than 3 places, got ${places.length}`);
    process.exit(1);
  }

  // Check unique names
  const names = new Set(places.map(p => p.name));
  if (names.size !== places.length) {
    console.error(`[FAIL] Found duplicate place names in ${destName}`);
    process.exit(1);
  }

  // Check required properties
  for (const p of places) {
    if (!p.id || !p.name || !p.category || !p.location || typeof p.rating !== 'number' || !p.imageUrl) {
      console.error(`[FAIL] Place missing required fields:`, p);
      process.exit(1);
    }
  }

  console.log(`Top 4 places in ${destName}:`);
  places.slice(0, 4).forEach((p, idx) => {
    console.log(`  ${idx + 1}. ${p.name} [${p.category}] - ${p.location} (Rating: ${p.rating})`);
    console.log(`     Image: ${p.imageUrl.slice(0, 60)}...`);
  });

  return places.map(p => p.name);
}

function run() {
  const goaPlaces = verifyDestination('Goa');
  const mumbaiPlaces = verifyDestination('Mumbai');
  const tokyoPlaces = verifyDestination('Tokyo');

  // Check destination isolation
  const goaSet = new Set(goaPlaces);
  const mumbaiSet = new Set(mumbaiPlaces);
  const tokyoSet = new Set(tokyoPlaces);

  const goaMumbaiOverlap = [...goaSet].filter(x => mumbaiSet.has(x));
  const goaTokyoOverlap = [...goaSet].filter(x => tokyoSet.has(x));
  const mumbaiTokyoOverlap = [...mumbaiSet].filter(x => tokyoSet.has(x));

  if (goaMumbaiOverlap.length > 0 || goaTokyoOverlap.length > 0 || mumbaiTokyoOverlap.length > 0) {
    console.error('[FAIL] Destinations share overlapping places!');
    process.exit(1);
  }

  console.log('\n[PASS] Destination isolation verified: Goa, Mumbai, and Tokyo have completely distinct place lists.');
  console.log(`[PASS] Each destination has >3 places (Goa: ${goaPlaces.length}, Mumbai: ${mumbaiPlaces.length}, Tokyo: ${tokyoPlaces.length}).`);
  console.log('[PASS] All places contain valid ratings, locations, categories, and image URLs.');
}

run();
