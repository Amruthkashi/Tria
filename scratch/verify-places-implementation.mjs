// scratch/verify-places-implementation.mjs
import fs from 'fs';

import { findCityPreset, normalizeDestination, getFallbackPlacesForDestination } from 'file:///c:/Users/amruth.ks/Desktop/Tria/src/services/presetPlaces.ts';
import { getPlacesForDestination, clearPlacesCache } from 'file:///c:/Users/amruth.ks/Desktop/Tria/src/services/placesService.ts';

async function verify() {
  console.log('====================================================');
  console.log('TRIA PLACE SUGGESTIONS VERIFICATION');
  console.log('====================================================\n');

  // 1. Verify Suffix Stripping & Normalization
  console.log('1. Normalization & Suffix Stripping:');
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
    console.log(`  "${raw}" -> "${actual}" [${actual === expected ? 'PASS' : 'FAIL'}]`);
  }

  // 2. Verify Preset Matching (Positive & Negative)
  console.log('\n2. City Preset Matching:');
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
    { input: 'USA', expected: false, city: null },
    { input: 'India', expected: false, city: null },
    { input: 'Japan', expected: false, city: null },
    { input: 'France', expected: false, city: null },
    { input: 'Agra', expected: false, city: null }, // no preset, goes to Geosearch
  ];

  for (const t of matchTests) {
    const res = findCityPreset(t.input);
    const matched = res !== null;
    const pass = matched === t.expected;
    console.log(`  "${t.input}" -> ${matched ? res[0].name + ' (' + res.length + ' places)' : 'NULL (No preset)'} [${pass ? 'PASS' : 'FAIL'}]`);
  }

  // 3. Verify getPlacesForDestination multi-tier execution
  console.log('\n3. End-to-End Multi-Tier Place Loading:');
  clearPlacesCache();

  // Test Bengaluru (Tier 1 Preset)
  const blrPlaces = await getPlacesForDestination('Bengaluru');
  console.log(`\n  [Tier 1 Preset] Bengaluru returned ${blrPlaces.length} places:`);
  blrPlaces.slice(0, 3).forEach((p) => console.log(`    - ${p.name} (${p.category}) - ${p.location}`));

  // Test Chennai (Tier 1 Preset)
  const chnPlaces = await getPlacesForDestination('Chennai');
  console.log(`\n  [Tier 1 Preset] Chennai returned ${chnPlaces.length} places:`);
  chnPlaces.slice(0, 3).forEach((p) => console.log(`    - ${p.name} (${p.category}) - ${p.location}`));

  // Test Hyderabad (Tier 1 Preset)
  const hydPlaces = await getPlacesForDestination('Hyderabad');
  console.log(`\n  [Tier 1 Preset] Hyderabad returned ${hydPlaces.length} places:`);
  hydPlaces.slice(0, 3).forEach((p) => console.log(`    - ${p.name} (${p.category}) - ${p.location}`));

  // Test Tokyo (Tier 1 Preset)
  const tyoPlaces = await getPlacesForDestination('Tokyo');
  console.log(`\n  [Tier 1 Preset] Tokyo returned ${tyoPlaces.length} places:`);
  tyoPlaces.slice(0, 3).forEach((p) => console.log(`    - ${p.name} (${p.category}) - ${p.location}`));

  // Test Paris (Tier 1 Preset)
  const parPlaces = await getPlacesForDestination('Paris');
  console.log(`\n  [Tier 1 Preset] Paris returned ${parPlaces.length} places:`);
  parPlaces.slice(0, 3).forEach((p) => console.log(`    - ${p.name} (${p.category}) - ${p.location}`));

  // Test Destination with NO preset: Agra (Should use Tier 2.5 Wikipedia Geosearch)
  console.log('\n  [Tier 2.5 Wikipedia Geosearch] Fetching for "Agra"...');
  const agraPlaces = await getPlacesForDestination('Agra');
  console.log(`  Agra returned ${agraPlaces.length} places:`);
  agraPlaces.slice(0, 5).forEach((p) => console.log(`    - ${p.name} (${p.category}) [img: ${!!p.imageUrl}]`));

  // Verify that Agra places are real Agra places, NOT Tokyo, NOT Mumbai, NOT Bengaluru
  const hasRealAgraPlaces = agraPlaces.some(p => p.name.toLowerCase().includes('agra') || p.name.toLowerCase().includes('masjid') || p.name.toLowerCase().includes('mahal'));
  console.log(`  Destination-specific Agra validation: [${hasRealAgraPlaces ? 'PASS - Real Agra landmarks returned' : 'FAIL'}]`);

  // Verify that different destinations have distinct place lists
  const isDistinct = blrPlaces[0].name !== chnPlaces[0].name && chnPlaces[0].name !== hydPlaces[0].name && hydPlaces[0].name !== agraPlaces[0].name;
  console.log(`\n  Distinct places across destinations: [${isDistinct ? 'PASS - All different' : 'FAIL - Shared places'}]`);

  console.log('\n====================================================');
  console.log('ALL VERIFICATION CHECKS COMPLETED');
  console.log('====================================================');
}

verify().catch((err) => console.error('Verification error:', err));
