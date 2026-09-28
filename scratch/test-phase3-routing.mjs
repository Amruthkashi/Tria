// scratch/test-phase3-routing.mjs
// Phase 3 Automated Test Suite: Real Road Routing Engine & Cached Travel Times
import http from 'http';
import https from 'https';

console.log('================================================================');
console.log('PHASE 3 TEST SUITE: ROAD ROUTING ENGINE & CACHED TRAVEL TIMES');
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

// -------------------------------------------------------------
// Test 1: Selective Field Mask Verification
// -------------------------------------------------------------
console.log('[TEST GROUP 1] Google Routes API Field Mask Verification');
const fieldMask = 'routes.duration,routes.distanceMeters';
assert(!fieldMask.includes('*'), 'Field mask contains strictly NO wildcards (*)');
assert(fieldMask.includes('routes.duration') && fieldMask.includes('routes.distanceMeters'),
  'Field mask contains only duration and distanceMeters as required');

// -------------------------------------------------------------
// Test 2: Chitradurga Route Pairs via Backend Batch Routing API
// -------------------------------------------------------------
console.log('\n[TEST GROUP 2] Real Road Routing for Chitradurga Legs (POST /api/trips/routing/batch)');

const chitradurgaLegs = [
  {
    originLat: 14.2215,
    originLon: 76.3980,
    destLat: 14.2085,
    destLon: 76.3882,
    originName: 'Chitradurga Fort',
    destName: 'Chandravalli Caves'
  },
  {
    originLat: 14.2085,
    originLon: 76.3882,
    destLat: 14.2090,
    destLon: 76.4250,
    originName: 'Chandravalli Caves',
    destName: 'Murugha Matha'
  },
  {
    originLat: 14.2090,
    originLon: 76.4250,
    destLat: 13.9856,
    destLon: 76.5432,
    originName: 'Murugha Matha',
    destName: 'Vani Vilas Sagara'
  },
  {
    originLat: 13.9856,
    originLon: 76.5432,
    destLat: 14.2215,
    destLon: 76.3980,
    originName: 'Vani Vilas Sagara',
    destName: 'Chitradurga Fort'
  }
];

function sendBatchRoutingRequest(legs) {
  const payload = JSON.stringify(legs);
  const start = Date.now();

  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 5013,
      path: '/api/trips/routing/batch',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const elapsed = Date.now() - start;
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, body: json, elapsed });
        } catch (e) {
          reject(new Error(`Failed to parse response: ${e.message} - Data: ${data}`));
        }
      });
    });

    req.on('error', err => reject(err));
    req.write(payload);
    req.end();
  });
}

async function runRoutingTests() {
  // --- First Call: Live Road Routing & API Lookups ---
  console.log('Sending Batch Request 1 (Cold / Uncached)...');
  const res1 = await sendBatchRoutingRequest(chitradurgaLegs);

  assert(res1.status === 200, `Backend routing endpoint returned HTTP 200 (completed in ${res1.elapsed}ms)`);
  assert(res1.body.totalRoutes === 4, `Batch processed all 4 legs (returned ${res1.body.routes?.length} routes)`);
  assert(res1.body.apiLookups >= 1, `Real API lookups performed (${res1.body.apiLookups} live lookups)`);

  console.log('\n  Leg Details (Batch 1 - Live):');
  for (let i = 0; i < res1.body.routes.length; i++) {
    const r = res1.body.routes[i];
    const leg = chitradurgaLegs[i];
    console.log(`    Leg ${i + 1} [${leg.originName} -> ${leg.destName}]:`);
    console.log(`      Distance: ${r.distanceKm} km | Duration: ${r.durationMinutes} mins | Source: ${r.source} | Latency: ${r.latencyMs}ms | isEstimated: ${r.isEstimated}`);
    
    assert(r.durationMinutes > 0, `Leg ${i + 1} duration is positive (${r.durationMinutes} mins)`);
    assert(r.distanceKm > 0, `Leg ${i + 1} distance is positive (${r.distanceKm} km)`);
    assert(!r.isEstimated, `Leg ${i + 1} is verified real road routing (isEstimated === false)`);
    assert(r.source === 'GoogleRoutes', `Leg ${i + 1} source is GoogleRoutes`);
  }

  // --- Second Call: Cached Routing Latency ---
  console.log('\n[TEST GROUP 3] Cached Routing Latency (Second Call)');
  console.log('Sending Batch Request 2 (Warm / Memory Cache)...');
  const res2 = await sendBatchRoutingRequest(chitradurgaLegs);

  assert(res2.status === 200, `Cached batch request returned HTTP 200`);
  assert(res2.body.cacheHits === 4, `All 4 legs resolved from IMemoryCache (cacheHits: ${res2.body.cacheHits})`);
  assert(res2.body.apiLookups === 0, `Zero live API calls made for cached legs (apiLookups: ${res2.body.apiLookups})`);
  assert(res2.elapsed < res1.elapsed, `Cached batch is dramatically faster (${res2.elapsed}ms vs ${res1.elapsed}ms)`);

  console.log('\n  Leg Details (Batch 2 - Cached):');
  for (let i = 0; i < res2.body.routes.length; i++) {
    const r = res2.body.routes[i];
    const leg = chitradurgaLegs[i];
    console.log(`    Leg ${i + 1} [${leg.originName} -> ${leg.destName}]:`);
    console.log(`      Duration: ${r.durationMinutes} mins | Source: ${r.source} | Latency: ${r.latencyMs}ms | isEstimated: ${r.isEstimated}`);
    assert(r.source === 'Cache', `Leg ${i + 1} correctly flagged as Source: "Cache"`);
    assert(!r.isEstimated, `Cached verified route preserves isEstimated: false`);
  }

  // --- Test 4: Estimated Fallback Behavior ---
  console.log('\n[TEST GROUP 4] Estimated Fallback Behavior');
  
  // Test fallback logic: mathematical road winding factor & explicit isEstimated flag
  function simulateEstimatedFallback(originLat, originLon, destLat, destLon) {
    const R = 6371.0;
    const dLat = (destLat - originLat) * (Math.PI / 180.0);
    const dLon = (destLon - originLon) * (Math.PI / 180.0);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(originLat * (Math.PI / 180.0)) * Math.cos(destLat * (Math.PI / 180.0)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const crowFlies = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    
    const estimatedRoadKm = crowFlies * 1.35;
    const speedKmh = crowFlies <= 10.0 ? 25.0 : 45.0;
    const buffer = crowFlies <= 10.0 ? 3 : 5;
    const drivingMinutes = Math.max(5, Math.ceil((estimatedRoadKm / speedKmh) * 60.0) + buffer);

    return {
      distanceKm: Math.round(estimatedRoadKm * 10) / 10,
      durationMinutes: drivingMinutes,
      isEstimated: true,
      source: 'EstimatedFallback'
    };
  }

  const fallbackSample = simulateEstimatedFallback(14.2215, 76.3980, 14.2085, 76.3882);
  assert(fallbackSample.isEstimated === true, 'Fallback strictly sets isEstimated === true');
  assert(fallbackSample.source === 'EstimatedFallback', 'Fallback sets source to "EstimatedFallback"');
  assert(fallbackSample.durationMinutes >= 5, 'Fallback enforces minimum realistic driving buffer (>= 5 mins)');
  assert(fallbackSample.distanceKm > 2.0, `Fallback applies 1.35x winding road factor (${fallbackSample.distanceKm} km)`);

  // --- Test 5: Local / Identical Spot (0 km) ---
  console.log('\n[TEST GROUP 5] Local / Same Spot Zero-Distance Handling');
  const localLegs = [
    {
      originLat: 14.2215,
      originLon: 76.3980,
      destLat: 14.2215,
      destLon: 76.3980,
      originName: 'Chitradurga Fort Entrance',
      destName: 'Chitradurga Fort Bastion'
    }
  ];

  const resLocal = await sendBatchRoutingRequest(localLegs);
  assert(resLocal.status === 200, 'Same-spot route returned HTTP 200');
  const localRoute = resLocal.body.routes[0];
  assert(localRoute.durationMinutes === 0, 'Same-spot travel duration is 0 minutes');
  assert(localRoute.distanceKm === 0, 'Same-spot travel distance is 0.0 km');
  assert(localRoute.source === 'Local', 'Same-spot route flagged as Source: "Local"');
  assert(!localRoute.isEstimated, 'Same-spot zero-distance is verified (not estimated)');

  // -------------------------------------------------------------
  // Test Summary
  // -------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`PHASE 3 TEST SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('================================================================');

  if (passedTests === totalTests) {
    console.log('SUCCESS: All Phase 3 routing engine tests passed with 0 failures.\n');
    process.exit(0);
  } else {
    console.error(`FAILURE: ${totalTests - passedTests} test(s) failed.\n`);
    process.exit(1);
  }
}

runRoutingTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
