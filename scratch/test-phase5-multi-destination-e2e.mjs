// scratch/test-phase5-multi-destination-e2e.mjs
// Phase 5: End-to-End Pipeline Verification Gate across Multiple Destinations
import http from 'http';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

console.log('================================================================================');
console.log('PHASE 5: MULTI-DESTINATION END-TO-END PIPELINE VERIFICATION GATE');
console.log('Testing: Chitradurga (7d), Goa (3d), Bengaluru (4d), Delhi (5d), Bali (5d)');
console.log('================================================================================\n');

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

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0;
  const dLat = (lat2 - lat1) * Math.PI / 180.0;
  const dLon = (lon2 - lon1) * Math.PI / 180.0;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180.0) * Math.cos(lat2 * Math.PI / 180.0) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const destinationsToTest = [
  {
    name: 'Chitradurga, Karnataka',
    days: 7,
    travelerType: 'Couple',
    travelStyle: ['Culture', 'History', 'Relaxed'],
    pace: 'Balanced',
    budgetTier: 'Moderate',
    targetPlacesPerDay: 3,
    interests: ['Forts', 'Ancient Architecture', 'Scenic Views', 'Local Food'],
    specialRequirements: 'Avoid steep climbs in midday heat; group day trips logically.',
    anchorLat: 14.2266,
    anchorLon: 76.4005,
    maxRadiusKm: 65.0,
    forbiddenDistantNames: ['akhnoor', 'amber fort', 'golconda', 'kumbhalgarh', 'hampi', 'taj mahal']
  },
  {
    name: 'Goa',
    days: 3,
    travelerType: 'Friends',
    travelStyle: ['Beaches', 'Nightlife', 'Adventure'],
    pace: 'Packed',
    budgetTier: 'Moderate',
    targetPlacesPerDay: 4,
    interests: ['Beaches', 'Water Sports', 'Seafood', 'Sunsets'],
    specialRequirements: 'Group North Goa beaches together.',
    anchorLat: 15.4909,
    anchorLon: 73.8278,
    maxRadiusKm: 65.0,
    forbiddenDistantNames: ['chitradurga', 'delhi', 'mysore', 'kumbhalgarh']
  },
  {
    name: 'Bengaluru, Karnataka',
    days: 4,
    travelerType: 'Solo',
    travelStyle: ['Tech', 'Parks', 'Culture'],
    pace: 'Relaxed',
    budgetTier: 'Moderate',
    targetPlacesPerDay: 2,
    interests: ['Botanical Gardens', 'Palaces', 'Museums', 'Coffee Culture'],
    specialRequirements: 'Prefer central areas to avoid peak traffic.',
    anchorLat: 12.9716,
    anchorLon: 77.5946,
    maxRadiusKm: 50.0,
    forbiddenDistantNames: ['goa', 'delhi', 'chitradurga', 'agra']
  },
  {
    name: 'Delhi',
    days: 5,
    travelerType: 'Family',
    travelStyle: ['History', 'Monuments', 'Heritage'],
    pace: 'Balanced',
    budgetTier: 'Comfortable',
    targetPlacesPerDay: 3,
    interests: ['Mughal Architecture', 'Street Food', 'Museums', 'Handicrafts'],
    specialRequirements: 'Keep heritage walks manageable for seniors.',
    anchorLat: 28.6139,
    anchorLon: 77.2090,
    maxRadiusKm: 60.0,
    forbiddenDistantNames: ['chitradurga', 'goa', 'bangalore', 'bengaluru', 'mumbai']
  },
  {
    name: 'Bali',
    days: 5,
    travelerType: 'Couple',
    travelStyle: ['Temples', 'Nature', 'Coastal'],
    pace: 'Balanced',
    budgetTier: 'Luxury',
    targetPlacesPerDay: 3,
    interests: ['Balinese Temples', 'Rice Terraces', 'Waterfalls', 'Beach Clubs'],
    specialRequirements: 'Cluster Ubud cultural spots on dedicated days.',
    anchorLat: -8.4095,
    anchorLon: 115.1889,
    maxRadiusKm: 75.0,
    forbiddenDistantNames: ['india', 'chitradurga', 'delhi', 'karnataka']
  }
];

async function run() {
  // 1. Authenticate with Supabase
  console.log('[AUTH] Authenticating test user with Supabase...');
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  assert(Boolean(token), 'Supabase JWT bearer token obtained');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  const telemetryTable = [];

  for (let destIndex = 0; destIndex < destinationsToTest.length; destIndex++) {
    const dest = destinationsToTest[destIndex];
    console.log(`\n================================================================================`);
    console.log(`[DESTINATION ${destIndex + 1}/${destinationsToTest.length}] ${dest.name} (${dest.days} Days, ${dest.travelerType}, ${dest.pace})`);
    console.log(`================================================================================`);

    // A. Create Trip
    const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: `${dest.days}-Day ${dest.name} AI Trip`,
        destination: dest.name,
        category: 'Leisure',
        totalDays: dest.days,
        price: '₹35,000',
        clientGroup: dest.travelerType
      })
    });
    const trip = await createResp.json();
    const tripId = trip.id;
    assert(Boolean(tripId), `Trip created for ${dest.name} (ID: ${tripId})`);

    // B. Trigger AI Mode Generation
    console.log(`  Triggering AI Mode generation for ${dest.name}...`);
    const reqPayload = {
      tripProfile: {
        destination: dest.name,
        numberOfDays: dest.days,
        travelerType: dest.travelerType,
        travelStyle: dest.travelStyle,
        pace: dest.pace,
        budgetTier: dest.budgetTier,
        targetPlacesPerDay: dest.targetPlacesPerDay,
        interests: dest.interests,
        specialRequirements: dest.specialRequirements
      }
    };

    const clientStart = Date.now();
    const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/ai-mode/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify(reqPayload)
    });
    const clientElapsed = Date.now() - clientStart;

    assert(genResp.status === 200, `${dest.name} AI Mode returned HTTP 200 OK (${clientElapsed}ms roundtrip)`);

    if (genResp.status !== 200) {
      const errText = await genResp.text();
      console.error(`  Generation error for ${dest.name}:`, errText);
      await fetch(`${API_BASE_URL}/api/trips/${tripId}`, { method: 'DELETE', headers });
      continue;
    }

    const result = await genResp.json();

    // C. Verify Basic Structure & Duration
    assert(result.success === true, `${dest.name} success == true`);
    assert(Array.isArray(result.days) && result.days.length === dest.days,
      `${dest.name} scheduled exactly ${dest.days} days (got ${result.days?.length})`);

    // D. Extract Telemetry
    const telemetryNote = result.optimizationNotes?.find(n => n.includes('Pipeline Telemetry')) || '';
    const discoveryMatch = telemetryNote.match(/Discovery=(\d+)ms/);
    const planningMatch = telemetryNote.match(/Planning=(\d+)ms/);
    const routingMatch = telemetryNote.match(/Routing=(\d+)ms/);
    const totalMatch = telemetryNote.match(/Total: (\d+)ms/);
    const repairsMatch = telemetryNote.match(/Repairs=(\d+)/);
    const promptTokMatch = telemetryNote.match(/Prompt=(\d+)/);
    const outputTokMatch = telemetryNote.match(/Output=(\d+)/);
    const thinkTokMatch = telemetryNote.match(/Thinking=(\d+)/);

    const discoveryMs = discoveryMatch ? parseInt(discoveryMatch[1]) : 0;
    const geminiMs = planningMatch ? parseInt(planningMatch[1]) : 0;
    const routingMs = routingMatch ? parseInt(routingMatch[1]) : 0;
    const totalMs = totalMatch ? parseInt(totalMatch[1]) : 0;
    const repairs = repairsMatch ? parseInt(repairsMatch[1]) : 0;
    const promptTokens = promptTokMatch ? parseInt(promptTokMatch[1]) : 0;
    const outputTokens = outputTokMatch ? parseInt(outputTokMatch[1]) : 0;
    const thinkingTokens = thinkTokMatch ? parseInt(thinkTokMatch[1]) : 0;

    console.log(`  Telemetry: Discovery=${discoveryMs}ms, Gemini=${geminiMs}ms, Routing=${routingMs}ms, Total=${totalMs}ms | Repairs=${repairs}`);
    console.log(`  Tokens: Prompt=${promptTokens}, Output=${outputTokens}, Thinking=${thinkingTokens}`);

    assert(repairs <= 1, `${dest.name}: Repairs strictly controlled (got ${repairs})`);
    assert(geminiMs <= 30000, `${dest.name}: Gemini planning latency under 30s threshold (took ${(geminiMs / 1000).toFixed(1)}s)`);

    // E. Verify Geographic Boundary & Zero Hallucinations
    let scheduledPlacesCount = 0;
    let scheduledMealsBreaks = 0;
    let routeLegsWithTravelTime = 0;
    let geographicViolations = [];
    let overlapViolations = [];
    const seenPlaceIds = new Set();

    for (const day of result.days) {
      for (let i = 0; i < (day.activities || []).length; i++) {
        const act = day.activities[i];
        const titleLower = (act.title || '').toLowerCase();

        // Check for forbidden distant places
        for (const forbidden of dest.forbiddenDistantNames) {
          if (titleLower.includes(forbidden)) {
            geographicViolations.push(`Forbidden distant place "${act.title}" on Day ${day.dayNumber}`);
          }
        }

        const isCheckout = titleLower.includes('check-out') || titleLower.includes('checkout');

        if (act.type === 'place') {
          scheduledPlacesCount++;
          if (act.placeId && !isCheckout) {
            if (seenPlaceIds.has(act.placeId)) {
              geographicViolations.push(`Duplicate placeId "${act.placeId}" for "${act.title}" on Day ${day.dayNumber}`);
            }
            seenPlaceIds.add(act.placeId);
          }

          // Check Haversine distance from anchor
          if (act.latitude && act.longitude) {
            const dist = haversineKm(dest.anchorLat, dest.anchorLon, act.latitude, act.longitude);
            if (dist > dest.maxRadiusKm) {
              geographicViolations.push(`Place "${act.title}" at (${act.latitude}, ${act.longitude}) is ${dist.toFixed(1)} km from anchor (max ${dest.maxRadiusKm} km)!`);
            }
          }
        } else {
          scheduledMealsBreaks++;
        }

        // Check road travel time
        if (act.travelTimeMinutes > 0) {
          routeLegsWithTravelTime++;
        }

        // Check chronological non-overlapping schedule
        if (i > 0) {
          const prev = day.activities[i - 1];
          if (prev.endTime && act.startTime && act.startTime < prev.endTime) {
            overlapViolations.push(`Day ${day.dayNumber}: "${act.title}" (${act.startTime}) starts before "${prev.title}" (${prev.endTime})`);
          }
        }
      }
    }

    assert(geographicViolations.length === 0,
      `${dest.name}: Zero geographic violations or distant hallucinations (${geographicViolations.join(', ') || 'Clean'})`);
    assert(scheduledPlacesCount >= dest.days,
      `${dest.name}: Adequate verified places scheduled across ${dest.days} days (got ${scheduledPlacesCount} places)`);
    assert(scheduledMealsBreaks > 0,
      `${dest.name}: Appropriate meals/breaks handled (got ${scheduledMealsBreaks} meal/break stops)`);
    assert(overlapViolations.length === 0,
      `${dest.name}: Zero overlapping activities across the schedule`);
    assert(routeLegsWithTravelTime > 0,
      `${dest.name}: Real road routing travel times assigned to consecutive stops (got ${routeLegsWithTravelTime} legs)`);

    telemetryTable.push({
      Destination: dest.name,
      Days: dest.days,
      'Discovery (ms)': discoveryMs,
      'Gemini (ms)': geminiMs,
      'Routing (ms)': routingMs,
      'Total (ms)': totalMs,
      'Prompt Tok': promptTokens,
      'Output Tok': outputTokens,
      'Thinking Tok': thinkingTokens,
      Places: scheduledPlacesCount,
      Legs: routeLegsWithTravelTime,
      Repairs: repairs
    });

    // F. Clean up test trip
    await fetch(`${API_BASE_URL}/api/trips/${tripId}`, { method: 'DELETE', headers });
    console.log(`  Cleaned up test trip ${tripId}.`);
  }

  // Print Telemetry Summary Table
  console.log('\n================================================================================');
  console.log('MULTI-DESTINATION TELEMETRY & AUDIT SUMMARY');
  console.log('================================================================================');
  console.table(telemetryTable);

  console.log('\n================================================================================');
  console.log(`FINAL RESULTS: ${passedTests}/${totalTests} Passed (${totalTests - passedTests} Failed)`);
  console.log('================================================================================\n');

  if (passedTests === totalTests) {
    console.log('ALL PHASE 5 MULTI-DESTINATION VERIFICATION CHECKS PASSED!');
  } else {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal Phase 5 test error:', err);
  process.exit(1);
});
