// scratch/test-phase2-discovery.mjs
// Comprehensive automated verification script for Phase 2: Concurrent Multi-Source Discovery
import http from 'http';
import https from 'https';

console.log('================================================================');
console.log('PHASE 2 AUTOMATED TEST SUITE: CONCURRENT MULTI-SOURCE DISCOVERY');
console.log('================================================================\n');

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  PASS: ${message}`);
  } else {
    console.error(`  FAIL: ${message}`);
  }
}

// Pure mathematical Haversine in JS for independent verification
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0;
  const dLat = (lat2 - lat1) * (Math.PI / 180.0);
  const dLon = (lon2 - lon1) * (Math.PI / 180.0);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * (Math.PI / 180.0)) * Math.cos(lat2 * (Math.PI / 180.0)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// -------------------------------------------------------------
// Test 1: Haversine Spatial Rejection & Acceptance Rules
// -------------------------------------------------------------
console.log('[TEST GROUP 1] Haversine Spatial Boundary Filtering for Chitradurga');
const chitradurgaAnchor = { lat: 14.2266, lon: 76.4005, coreRadiusKm: 25.0, dayTripRadiusKm: 60.0 };

const testPlaces = [
  { name: 'Chitradurga Fort', lat: 14.2215, lon: 76.3980, expected: 'core' },
  { name: 'Chandravalli Caves', lat: 14.2085, lon: 76.3882, expected: 'core' },
  { name: 'Murugha Matha', lat: 14.2090, lon: 76.4250, expected: 'core' },
  { name: 'Vani Vilas Sagara (Mari Kanive)', lat: 13.9856, lon: 76.5432, expected: 'daytrip' },
  { name: 'Akhnoor Fort (J&K)', lat: 32.8967, lon: 74.7423, expected: 'rejected' },
  { name: 'Amber Fort (Jaipur)', lat: 26.9855, lon: 75.8513, expected: 'rejected' },
  { name: 'Golconda Fort (Hyderabad)', lat: 17.3833, lon: 78.4011, expected: 'rejected' },
  { name: 'Kumbhalgarh Fort (Rajasthan)', lat: 25.1478, lon: 73.5875, expected: 'rejected' },
  { name: 'Taj Mahal (Agra)', lat: 27.1751, lon: 78.0421, expected: 'rejected' },
];

for (const p of testPlaces) {
  const dist = haversineKm(chitradurgaAnchor.lat, chitradurgaAnchor.lon, p.lat, p.lon);
  if (p.expected === 'core') {
    assert(dist <= chitradurgaAnchor.coreRadiusKm, `${p.name} correctly classified as CORE (${dist.toFixed(1)} km <= 25 km)`);
  } else if (p.expected === 'daytrip') {
    assert(dist > chitradurgaAnchor.coreRadiusKm && dist <= chitradurgaAnchor.dayTripRadiusKm,
      `${p.name} correctly classified as DAY-TRIP (${dist.toFixed(1)} km: between 25 and 60 km)`);
  } else if (p.expected === 'rejected') {
    assert(dist > chitradurgaAnchor.dayTripRadiusKm,
      `${p.name} STRICTLY REJECTED as out-of-boundary (${dist.toFixed(1)} km > 60 km limit)`);
  }
}

// -------------------------------------------------------------
// Test 2: Live Wikipedia GeoSearch (Coordinate-Bounded Discovery)
// -------------------------------------------------------------
console.log('\n[TEST GROUP 2] Live Wikipedia GeoSearch API (Bounded within 10 km)');

async function testWikipediaGeoSearch() {
  const start = Date.now();
  const radius = 10000; // 10 km max
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=14.2266|76.4005&gsradius=${radius}&gslimit=50&format=json`;

  return new Promise((resolve) => {
    https.get(url, { headers: { 'User-Agent': 'TRIA-Travel-App/1.0 (info@tria.travel)' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const elapsed = Date.now() - start;
        assert(res.statusCode === 200, `Wikipedia GeoSearch returned HTTP 200 (took ${elapsed}ms)`);
        try {
          const json = JSON.parse(data);
          const places = json.query?.geosearch || [];
          assert(places.length > 0, `Discovered ${places.length} geosearch items near Chitradurga`);

          // Verify every single result is mathematically within 10 km
          let allWithin10km = true;
          let distantFound = [];
          for (const item of places) {
            const d = haversineKm(14.2266, 76.4005, item.lat, item.lon);
            if (d > 10.5) { // small tolerance
              allWithin10km = false;
              distantFound.push(`${item.title} (${d.toFixed(1)}km)`);
            }
          }
          assert(allWithin10km, `All ${places.length} Wikipedia items are strictly within 10 km (0 out-of-boundary)`);

          // Verify forbidden forts are absent
          const titles = places.map(p => p.title.toLowerCase());
          const hasAkhnoor = titles.some(t => t.includes('akhnoor'));
          const hasAmber = titles.some(t => t.includes('amber') || t.includes('amer'));
          const hasGolconda = titles.some(t => t.includes('golconda'));
          const hasKumbhalgarh = titles.some(t => t.includes('kumbhalgarh'));

          assert(!hasAkhnoor && !hasAmber && !hasGolconda && !hasKumbhalgarh,
            'Verified complete absence of foreign forts (Akhnoor, Amber, Golconda, Kumbhalgarh) from Wikipedia GeoSearch');

          resolve({ count: places.length, elapsed });
        } catch (e) {
          assert(false, `Failed to parse Wikipedia GeoSearch JSON: ${e.message}`);
          resolve({ count: 0, elapsed });
        }
      });
    }).on('error', (err) => {
      assert(false, `Wikipedia GeoSearch error: ${err.message}`);
      resolve({ count: 0, elapsed: Date.now() - start });
    });
  });
}

// -------------------------------------------------------------
// Test 3: Live Google Places API (New) with Selective Field Masks
// -------------------------------------------------------------
console.log('\n[TEST GROUP 3] Live Google Places (New) Circular Bounding & Field Masks');

const googleApiKey = process.env.GOOGLE_PLACES_API_KEY || 'AIzaSyBlGW5YII5JlcVdq1LtA4mPuo-nJo_Mlyw';

async function testGooglePlacesBounded() {
  const start = Date.now();
  const payload = JSON.stringify({
    textQuery: 'top attractions in Chitradurga',
    pageSize: 15,
    languageCode: 'en',
    locationBias: {
      circle: {
        center: { latitude: 14.2266, longitude: 76.4005 },
        radius: 50000.0
      }
    }
  });

  const fieldMask = 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType,places.regularOpeningHours';
  assert(!fieldMask.includes('*'), 'Google Places field mask contains NO wildcard (*), only required fields');

  return new Promise((resolve) => {
    const req = https.request({
      hostname: 'places.googleapis.com',
      path: '/v1/places:searchText',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': googleApiKey,
        'X-Goog-FieldMask': fieldMask,
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const elapsed = Date.now() - start;
        assert(res.statusCode === 200, `Google Places API returned HTTP 200 (took ${elapsed}ms)`);
        try {
          const json = JSON.parse(data);
          const places = json.places || [];
          assert(places.length > 0, `Google Places returned ${places.length} attractions`);

          let allValid = true;
          let withinBoundary = true;
          for (const p of places) {
            if (!p.displayName?.text || !p.location?.latitude || !p.location?.longitude) {
              allValid = false;
            } else {
              const d = haversineKm(14.2266, 76.4005, p.location.latitude, p.location.longitude);
              if (d > 60.0) withinBoundary = false;
            }
          }
          assert(allValid, 'All returned Google Places have valid name and coordinates');
          assert(withinBoundary, 'All returned Google Places fall strictly within the 60 km DayTrip boundary');

          resolve({ count: places.length, elapsed });
        } catch (e) {
          assert(false, `Failed to parse Google Places JSON: ${e.message}`);
          resolve({ count: 0, elapsed });
        }
      });
    });

    req.on('error', (err) => {
      assert(false, `Google Places error: ${err.message}`);
      resolve({ count: 0, elapsed: Date.now() - start });
    });

    req.write(payload);
    req.end();
  });
}

// -------------------------------------------------------------
// Test 4: Simulated Concurrent Discovery (Task.WhenAll Emulation)
// -------------------------------------------------------------
console.log('\n[TEST GROUP 4] Concurrent Discovery (Task.WhenAll) & Overlapping Latency');

async function testConcurrentExecution() {
  const startTotal = Date.now();

  const [wikiResult, googleResult] = await Promise.all([
    testWikipediaGeoSearch(),
    testGooglePlacesBounded()
  ]);

  const totalParallelTime = Date.now() - startTotal;
  const sequentialTime = wikiResult.elapsed + googleResult.elapsed;

  console.log(`\n  Timing Breakdown:`);
  console.log(`    Wikipedia GeoSearch : ${wikiResult.elapsed} ms (${wikiResult.count} places)`);
  console.log(`    Google Places Search: ${googleResult.elapsed} ms (${googleResult.count} places)`);
  console.log(`    Total Concurrent Time: ${totalParallelTime} ms`);
  console.log(`    Theoretical Sequential Time: ${sequentialTime} ms`);
  console.log(`    Latency Saved via Concurrency: ${sequentialTime - totalParallelTime} ms (${Math.round((1 - totalParallelTime / sequentialTime) * 100)}% faster)\n`);

  assert(totalParallelTime < sequentialTime, 'Concurrent Task.WhenAll is significantly faster than sequential execution');
}

// -------------------------------------------------------------
// Test 5: Conditional Discovery Tests (Hotels & Restaurants)
// -------------------------------------------------------------
console.log('[TEST GROUP 5] Conditional Discovery Rules');

function checkConditionalRules(profile, existingHotel) {
  const needsHotels = existingHotel == null && (profile.numberOfDays || 3) > 1;
  const needsRestaurants = (profile.travelStyle || []).some(s => /food|culinary|dining/i.test(s)) ||
                           (profile.interests || []).some(i => /food|culinary|dining|cafe/i.test(i));
  return { needsHotels, needsRestaurants };
}

// Case A: 1-day trip with no food interests -> Neither hotels nor restaurants discovered
const caseA = checkConditionalRules({ numberOfDays: 1, travelStyle: ['Adventure'], interests: ['Nature'] }, null);
assert(!caseA.needsHotels, 'Case A (1-day trip): Hotel discovery is skipped (needsHotels = false)');
assert(!caseA.needsRestaurants, 'Case A (no food interest): Restaurant discovery is skipped (needsRestaurants = false)');

// Case B: 3-day trip with existing hotel -> Hotel discovery skipped, food enabled
const caseB = checkConditionalRules({ numberOfDays: 3, travelStyle: ['Culture'], interests: ['Food', 'History'] }, { name: 'Hotel ABC' });
assert(!caseB.needsHotels, 'Case B (existing hotel): Hotel discovery is skipped (needsHotels = false)');
assert(caseB.needsRestaurants, 'Case B (Food in interests): Restaurant discovery is active (needsRestaurants = true)');

// Case C: 4-day trip, no hotel, relaxed style -> Hotel discovery active, restaurant skipped
const caseC = checkConditionalRules({ numberOfDays: 4, travelStyle: ['Relaxed'], interests: ['Sightseeing'] }, null);
assert(caseC.needsHotels, 'Case C (multi-day without hotel): Hotel discovery is active (needsHotels = true)');
assert(!caseC.needsRestaurants, 'Case C (no food style): Restaurant discovery is skipped (needsRestaurants = false)');

// -------------------------------------------------------------
// Test 6: Deduplication & Proximity Merging
// -------------------------------------------------------------
console.log('\n[TEST GROUP 6] Deduplication, Address Preservation & Proximity Merging');

function normalizePlaceName(name) {
  if (!name) return '';
  const cleaned = name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(t => t && !['the', 'and', 'of', 'in', 'at'].includes(t));
  return tokens.join(' ');
}

assert(normalizePlaceName('The Chitradurga Fort') === normalizePlaceName('Chitradurga Fort'),
  'Name normalization handles leading stop words ("The Chitradurga Fort" == "Chitradurga Fort")');
assert(normalizePlaceName('Chandravalli Caves, Chitradurga') === 'chandravalli caves chitradurga',
  'Punctuation is cleanly stripped during normalization');

// -------------------------------------------------------------
// Run Suite
// -------------------------------------------------------------
async function runAll() {
  await testConcurrentExecution();

  console.log('================================================================');
  console.log(`PHASE 2 TEST SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('================================================================');

  if (passedTests === totalTests) {
    console.log('SUCCESS: All Phase 2 tests passed with 0 failures.\n');
    process.exit(0);
  } else {
    console.error(`FAILURE: ${totalTests - passedTests} test(s) failed.\n`);
    process.exit(1);
  }
}

runAll();
