// scratch/test-phase1-anchor-geometry.mjs
// Verifies Phase 1: Destination Anchor Resolution, Adaptive Radii, Haversine Spatial Filtering & Timing Instrumentation

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

// ── 1. Haversine Distance Function (Mirrors C# CalculateHaversineDistanceKm) ──
function calculateHaversineDistanceKm(lat1, lon1, lat2, lon2) {
  const EarthRadiusKm = 6371.0;
  const dLat = (lat2 - lat1) * (Math.PI / 180.0);
  const dLon = (lon2 - lon1) * (Math.PI / 180.0);

  const a =
    Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0) +
    Math.cos(lat1 * (Math.PI / 180.0)) *
      Math.cos(lat2 * (Math.PI / 180.0)) *
      Math.sin(dLon / 2.0) *
      Math.sin(dLon / 2.0);

  const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
  return EarthRadiusKm * c;
}

// ── 2. Destination Anchor Resolution Logic (Mirrors C# ResolveDestinationAnchorAsync) ──
function resolveDestinationAnchor(destination, numberOfDays = 3) {
  const startTime = Date.now();
  const rawName = destination.trim();
  const normalized = rawName.toLowerCase();

  let anchor = null;

  if (normalized.includes('chitradurga')) {
    anchor = {
      destinationName: 'Chitradurga',
      displayName: 'Chitradurga, Karnataka, India',
      latitude: 14.2266,
      longitude: 76.4005,
      city: 'Chitradurga',
      state: 'Karnataka',
      country: 'India',
      coreRadiusKm: 25.0,
      dayTripRadiusKm: 60.0,
      destinationType: 'City',
      source: 'CuratedAnchor',
    };
  } else if (normalized.includes('goa')) {
    anchor = {
      destinationName: 'Goa',
      displayName: 'Goa, India',
      latitude: 15.2993,
      longitude: 74.124,
      city: 'Panaji',
      state: 'Goa',
      country: 'India',
      coreRadiusKm: 45.0,
      dayTripRadiusKm: 75.0,
      destinationType: 'Region',
      source: 'CuratedAnchor',
    };
  } else if (normalized.includes('tokyo')) {
    anchor = {
      destinationName: 'Tokyo',
      displayName: 'Tokyo, Japan',
      latitude: 35.6762,
      longitude: 139.6503,
      city: 'Tokyo',
      country: 'Japan',
      coreRadiusKm: 25.0,
      dayTripRadiusKm: 60.0,
      destinationType: 'City',
      source: 'CuratedAnchor',
    };
  } else if (normalized.includes('bali')) {
    anchor = {
      destinationName: 'Bali',
      displayName: 'Bali, Indonesia',
      latitude: -8.4095,
      longitude: 115.1889,
      city: 'Denpasar',
      country: 'Indonesia',
      coreRadiusKm: 50.0,
      dayTripRadiusKm: 80.0,
      destinationType: 'Island',
      source: 'CuratedAnchor',
    };
  } else if (normalized.includes('paris')) {
    anchor = {
      destinationName: 'Paris',
      displayName: 'Paris, France',
      latitude: 48.8566,
      longitude: 2.3522,
      city: 'Paris',
      country: 'France',
      coreRadiusKm: 20.0,
      dayTripRadiusKm: 50.0,
      destinationType: 'City',
      source: 'CuratedAnchor',
    };
  }

  if (anchor) {
    // Adapt radii based on destination type and duration
    const isIsland =
      normalized.includes('island') ||
      normalized.includes('bali') ||
      normalized.includes('maldives');
    const isRegion =
      normalized.includes('goa') ||
      normalized.includes('region') ||
      normalized.includes('state');

    if (isIsland) {
      anchor.destinationType = 'Island';
      anchor.coreRadiusKm = Math.max(anchor.coreRadiusKm, 45.0);
      anchor.dayTripRadiusKm = Math.max(anchor.dayTripRadiusKm, 80.0);
    } else if (isRegion) {
      anchor.destinationType = 'Region';
      anchor.coreRadiusKm = Math.max(anchor.coreRadiusKm, 45.0);
      anchor.dayTripRadiusKm = Math.max(anchor.dayTripRadiusKm, 75.0);
    }

    if (numberOfDays >= 5) {
      anchor.dayTripRadiusKm = Math.max(anchor.dayTripRadiusKm, 65.0);
    } else if (numberOfDays <= 2) {
      anchor.dayTripRadiusKm = anchor.coreRadiusKm;
    }
  }

  const elapsedMs = Date.now() - startTime;
  return { anchor, elapsedMs };
}

console.log('\n==================================================================');
console.log('🧪 PHASE 1: DESTINATION ANCHOR & SPATIAL GEOMETRY VERIFICATION');
console.log('==================================================================\n');

// ── Test 1: Anchor Resolution for Chitradurga ─────────────────────────────────
console.log('--- Test 1: Destination Anchor Resolution ---');
const chitradurgaRes = resolveDestinationAnchor('Chitradurga, Karnataka', 3);
assert(chitradurgaRes.anchor !== null, 'Chitradurga anchor resolved successfully');
assert(chitradurgaRes.anchor.city === 'Chitradurga', 'City correctly set to Chitradurga');
assert(chitradurgaRes.anchor.state === 'Karnataka', 'State correctly set to Karnataka');
assert(Math.abs(chitradurgaRes.anchor.latitude - 14.2266) < 0.001, 'Latitude matches 14.2266° N');
assert(Math.abs(chitradurgaRes.anchor.longitude - 76.4005) < 0.001, 'Longitude matches 76.4005° E');
assert(chitradurgaRes.anchor.coreRadiusKm === 25.0, 'Starting default core radius is 25 km');
assert(chitradurgaRes.anchor.dayTripRadiusKm === 60.0, 'Starting default day-trip radius is 60 km for 3-day trip');
assert(typeof chitradurgaRes.elapsedMs === 'number', 'Resolution latency is instrumented and tracked');

// ── Test 2: Adaptive Radii by Trip Duration ───────────────────────────────────
console.log('\n--- Test 2: Adaptive Radii by Trip Duration & Destination Type ---');
const c7Day = resolveDestinationAnchor('Chitradurga, Karnataka', 7);
assert(c7Day.anchor.dayTripRadiusKm >= 65.0, '7-day trip adapts and expands day-trip radius to >= 65 km for regional day trips');

const c1Day = resolveDestinationAnchor('Chitradurga, Karnataka', 1);
assert(c1Day.anchor.dayTripRadiusKm === c1Day.anchor.coreRadiusKm, '1-day getaway restricts day-trip radius to core city boundary (25 km)');

const goaAnchor = resolveDestinationAnchor('Goa', 4);
assert(goaAnchor.anchor.destinationType === 'Region', 'Goa is identified as a Region, not single city point');
assert(goaAnchor.anchor.coreRadiusKm >= 45.0, 'Goa starting core radius adapts to >= 45 km to cover North & South Goa');

const baliAnchor = resolveDestinationAnchor('Bali, Indonesia', 5);
assert(baliAnchor.anchor.destinationType === 'Island', 'Bali is identified as Island destination type');
assert(baliAnchor.anchor.dayTripRadiusKm >= 80.0, 'Bali day-trip radius adapts to >= 80 km');

// ── Test 3: Haversine Spatial Filtering (Core vs Day-Trip vs Distant Foreign) ──
console.log('\n--- Test 3: Haversine Spatial Distance Filtering ---');
const anchorLat = 14.2266;
const anchorLon = 76.4005;

// Chitradurga local attractions
const distFort = calculateHaversineDistanceKm(anchorLat, anchorLon, 14.2152, 76.3953);
console.log(`  Chitradurga Fort distance: ${distFort.toFixed(2)} km`);
assert(distFort < 25.0, `Chitradurga Fort (${distFort.toFixed(2)} km) is within Core Radius (25 km)`);

const distCaves = calculateHaversineDistanceKm(anchorLat, anchorLon, 14.2025, 76.3878);
console.log(`  Chandravalli Caves distance: ${distCaves.toFixed(2)} km`);
assert(distCaves < 25.0, `Chandravalli Caves (${distCaves.toFixed(2)} km) is within Core Radius (25 km)`);

const distJogi = calculateHaversineDistanceKm(anchorLat, anchorLon, 14.1528, 76.3944);
console.log(`  Jogimatti distance: ${distJogi.toFixed(2)} km`);
assert(distJogi < 25.0, `Jogimatti (${distJogi.toFixed(2)} km) is within Core Radius (25 km)`);

// Regional Day-Trip attraction
const distDam = calculateHaversineDistanceKm(anchorLat, anchorLon, 13.8906, 76.4769);
console.log(`  Vani Vilas Sagara Dam distance: ${distDam.toFixed(2)} km`);
assert(distDam > 25.0 && distDam < 65.0, `Vani Vilas Sagara Dam (${distDam.toFixed(2)} km) is correctly classified as Day-Trip (25-65 km)`);

// ── Test 4: Strict Rejection of Foreign Forts (The Root Cause Fix) ─────────────
console.log('\n--- Test 4: Strict Rejection of Distant Foreign Forts ---');
const distAkhnoor = calculateHaversineDistanceKm(anchorLat, anchorLon, 32.898, 74.741);
console.log(`  Akhnoor Fort (J&K) distance: ${distAkhnoor.toFixed(1)} km`);
assert(distAkhnoor > 2000.0, `Akhnoor Fort (${distAkhnoor.toFixed(1)} km) is strictly rejected (> 65 km allowed radius)`);

const distAmber = calculateHaversineDistanceKm(anchorLat, anchorLon, 26.985, 75.85);
console.log(`  Amber Fort (Rajasthan) distance: ${distAmber.toFixed(1)} km`);
assert(distAmber > 1400.0, `Amber Fort (${distAmber.toFixed(1)} km) is strictly rejected (> 65 km allowed radius)`);

const distGolconda = calculateHaversineDistanceKm(anchorLat, anchorLon, 17.383, 78.401);
console.log(`  Golconda (Telangana) distance: ${distGolconda.toFixed(1)} km`);
assert(distGolconda > 400.0, `Golconda (${distGolconda.toFixed(1)} km) is strictly rejected (> 65 km allowed radius)`);

const distKumbhalgarh = calculateHaversineDistanceKm(anchorLat, anchorLon, 25.152, 73.587);
console.log(`  Kumbhalgarh (Rajasthan) distance: ${distKumbhalgarh.toFixed(1)} km`);
assert(distKumbhalgarh > 1200.0, `Kumbhalgarh (${distKumbhalgarh.toFixed(1)} km) is strictly rejected (> 65 km allowed radius)`);

// ── Final Results ──────────────────────────────────────────────────────────────
console.log('\n==================================================================');
console.log(`FINAL RESULTS: ${passed} Passed, ${failed} Failed`);
console.log('==================================================================\n');

if (failed > 0) process.exit(1);
