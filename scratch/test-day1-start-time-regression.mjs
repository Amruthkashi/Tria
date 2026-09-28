// scratch/test-day1-start-time-regression.mjs
// Focused Regression Test: Day 1 Itinerary Start Time Normalization
import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failedTests++;
  }
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return h * 60 + m;
}

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function run() {
  console.log('==================================================================');
  console.log('🧪 DAY 1 ITINERARY START TIME REGRESSION TEST SUITE');
  console.log('==================================================================\n');

  // Step 1: Authentication
  console.log('--- Step 1: Authentication ---');
  const token = await getAuthToken();
  assert(Boolean(token), 'Obtained Supabase JWT token');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  // ───────────────────────────────────────────────────────────────────────────
  // TEST CASE 1: AI Mode with NO known flight arrival time
  // Expected: Day 1 starts in the morning around ~09:00 AM (between 08:30 and 10:30 AM).
  //           Activities occur before hotel check-in.
  //           Days 2+ start in the morning as usual.
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 2: AI Mode Generation (NO Flight Arrival Time) ---');
  const trip1Resp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Goa Morning Start Test Trip',
      destination: 'Goa',
      category: 'AI ITINERARY',
      totalDays: 3,
    }),
  });
  const trip1 = await trip1Resp.json();
  assert(Boolean(trip1.id), `Trip 1 created with ID: ${trip1.id}`);

  const aiGenPayloadNoFlight = {
    tripProfile: {
      destination: 'Goa',
      numberOfDays: 3,
      travellerType: 'Couple',
      travellerCount: 2,
      adultsCount: 2,
      childrenCount: 0,
      pace: 'Balanced',
      budget: 'Moderate',
      travelStyle: ['Beaches & Coastal', 'Culture & History'],
      interests: ['Forts', 'Beaches', 'Local Food'],
      thingsToAvoid: [],
      mustVisitPlaces: ['Fort Aguada'],
      dietaryPreferences: [],
      diningStyles: [],
    },
    flights: [],
    hotel: null,
    bookings: [],
  };

  console.log('Calling AI Mode generation without flights...');
  const t0 = Date.now();
  const genResp1 = await fetch(`${API_BASE_URL}/api/trips/${trip1.id}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(aiGenPayloadNoFlight),
  });
  console.log(`Generation finished in ${((Date.now() - t0) / 1000).toFixed(1)}s with status: ${genResp1.status}`);
  assert(genResp1.status === 200, 'Generation returned 200 OK');

  const itin1 = await genResp1.json();
  assert(Boolean(itin1.days && itin1.days.length === 3), 'Itinerary has 3 days');

  const day1Case1 = itin1.days[0];
  console.log(`\n  Day 1: "${day1Case1.title}" (${day1Case1.activities?.length || 0} activities)`);
  for (const act of day1Case1.activities || []) {
    console.log(`    - [${act.startTime} - ${act.endTime}] (${act.category || act.type}) ${act.title}`);
  }

  assert(day1Case1.activities && day1Case1.activities.length > 0, 'Day 1 has scheduled activities');

  const firstActCase1 = day1Case1.activities[0];
  const firstStartMinCase1 = parseTimeToMinutes(firstActCase1.startTime);
  console.log(`  First activity: "${firstActCase1.title}" starting at ${firstActCase1.startTime} (${firstStartMinCase1} min)`);

  // Assert Day 1 starts in morning (between 08:00 AM [480 min] and 10:30 AM [630 min])
  assert(
    firstStartMinCase1 >= 480 && firstStartMinCase1 <= 630,
    `Day 1 starts in the morning: ${firstActCase1.startTime} (between 08:00 and 10:30 AM, NOT at 15:00!)`
  );

  // Assert not starting at or after 14:00 (840 min)
  assert(
    firstStartMinCase1 < 840,
    `Day 1 does NOT start at 14:00 or 15:00 (actual start: ${firstActCase1.startTime})`
  );

  // Check if hotel check-in exists on Day 1
  const hotelActIndexCase1 = day1Case1.activities.findIndex(
    (a) =>
      a.category === 'Hotel' ||
      (a.title && a.title.toLowerCase().includes('check-in'))
  );

  if (hotelActIndexCase1 >= 0) {
    const hotelAct = day1Case1.activities[hotelActIndexCase1];
    const hotelStartMin = parseTimeToMinutes(hotelAct.startTime);
    console.log(`  Hotel check-in found at index ${hotelActIndexCase1}: "${hotelAct.title}" at ${hotelAct.startTime}`);

    // Hotel check-in must not be the first activity
    assert(
      hotelActIndexCase1 > 0,
      `Hotel check-in is NOT the first activity of Day 1 (index is ${hotelActIndexCase1}, preceding activities exist)`
    );

    // Hotel check-in should be in the afternoon around 14:00–16:00
    assert(
      hotelStartMin >= 840 && hotelStartMin <= 990,
      `Hotel check-in is scheduled in the afternoon: ${hotelAct.startTime} (14:00–16:30)`
    );
  } else {
    console.log('  (No separate hotel check-in activity on Day 1, trip planned seamlessly)');
  }

  // Verify Day 2 starts in the morning
  const day2Case1 = itin1.days[1];
  const day2FirstStartMin = parseTimeToMinutes(day2Case1.activities[0]?.startTime);
  assert(
    day2FirstStartMin >= 480 && day2FirstStartMin <= 600,
    `Day 2 starts in the morning as usual: ${day2Case1.activities[0]?.startTime}`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST CASE 2: AI Mode WITH a known flight arrival time (10:30 AM)
  // Expected: Day 1 starts after flight arrival + buffer (~12:00–12:30 PM).
  //           Does NOT force 15:00.
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 3: AI Mode Generation (WITH Flight Arrival at 10:30 AM) ---');
  const trip2Resp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Goa Flight Landing Test Trip',
      destination: 'Goa',
      category: 'AI ITINERARY',
      totalDays: 3,
    }),
  });
  const trip2 = await trip2Resp.json();
  assert(Boolean(trip2.id), `Trip 2 created with ID: ${trip2.id}`);

  const aiGenPayloadWithFlight = {
    tripProfile: {
      destination: 'Goa',
      numberOfDays: 3,
      travellerType: 'Couple',
      travellerCount: 2,
      adultsCount: 2,
      childrenCount: 0,
      pace: 'Balanced',
      budget: 'Moderate',
      travelStyle: ['Beaches & Coastal'],
      interests: ['Beaches', 'Local Food'],
      thingsToAvoid: [],
      mustVisitPlaces: [],
      dietaryPreferences: [],
      diningStyles: [],
    },
    flights: [
      {
        id: 'flight-1',
        type: 'Outbound',
        airline: 'IndiGo',
        flightNumber: '6E-245',
        departureAirport: 'BOM',
        departureTime: '09:00',
        arrivalAirport: 'GOI',
        arrivalTime: '10:30',
      },
    ],
    hotel: null,
    bookings: [],
  };

  console.log('Calling AI Mode generation with flight landing at 10:30 AM...');
  const t1 = Date.now();
  const genResp2 = await fetch(`${API_BASE_URL}/api/trips/${trip2.id}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(aiGenPayloadWithFlight),
  });
  console.log(`Generation finished in ${((Date.now() - t1) / 1000).toFixed(1)}s with status: ${genResp2.status}`);
  assert(genResp2.status === 200, 'Generation with flight returned 200 OK');

  const itin2 = await genResp2.json();
  const day1Case2 = itin2.days[0];
  console.log(`\n  Day 1: "${day1Case2.title}" (${day1Case2.activities?.length || 0} activities)`);
  for (const act of day1Case2.activities || []) {
    console.log(`    - [${act.startTime} - ${act.endTime}] (${act.category || act.type}) ${act.title}`);
  }

  const firstActCase2 = day1Case2.activities[0];
  const firstStartMinCase2 = parseTimeToMinutes(firstActCase2.startTime);
  console.log(`  First activity with flight: "${firstActCase2.title}" at ${firstActCase2.startTime} (${firstStartMinCase2} min)`);

  // Flight lands at 10:30 (630 min). Schedule starts at or after flight arrival.
  assert(
    firstStartMinCase2 >= 630,
    `Schedule starts at or after flight arrival (>= 10:30 AM, actual: ${firstActCase2.startTime})`
  );

  // Sightseeing place activities must start after 1.5h transfer buffer (>= 12:00 PM)
  const firstSightseeingAct = day1Case2.activities.find((a) => a.type === 'place' && a.category !== 'Hotel');
  if (firstSightseeingAct) {
    const sightStartMin = parseTimeToMinutes(firstSightseeingAct.startTime);
    console.log(`  First sightseeing activity: "${firstSightseeingAct.title}" at ${firstSightseeingAct.startTime} (${sightStartMin} min)`);
    assert(
      sightStartMin >= 720,
      `Sightseeing starts after landing + 1.5h transfer buffer (>= 12:00 PM, actual: ${firstSightseeingAct.startTime})`
    );
  }

  // Must NOT force 15:00 (900 min) when landing was 10:30 AM
  assert(
    firstStartMinCase2 < 900,
    `Activity does NOT wait until 15:00 when landing is 10:30 AM (actual start: ${firstActCase2.startTime})`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST CASE 3: Predefined / Semi-AI Mode with NO flight arrival time
  // Expected: Day 1 starts in the morning around ~09:00 AM.
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 4: Predefined / Semi-AI Mode Generation (NO Flight) ---');
  const trip3Resp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Goa Semi-AI Morning Test Trip',
      destination: 'Goa',
      category: 'SEMI-AI ITINERARY',
      totalDays: 3,
    }),
  });
  const trip3 = await trip3Resp.json();
  assert(Boolean(trip3.id), `Trip 3 created with ID: ${trip3.id}`);

  const semiAiPayload = {
    trip: {
      id: trip3.id,
      title: 'Goa Vacation',
      destination: 'Goa',
      totalDays: 3,
    },
    flights: [],
    hotel: {
      name: 'Taj Resort & Convention Centre',
      location: 'Panaji, Goa',
      checkInTime: '15:00',
      checkOutTime: '11:00',
    },
    bookings: [],
    selectedPlaces: [
      {
        id: 'goa-fort-aguada',
        name: 'Fort Aguada',
        category: 'Attractions',
        location: 'Candolim, Goa',
        latitude: 15.4921,
        longitude: 73.7736,
        estimatedVisitDurationMinutes: 90,
      },
      {
        id: 'goa-candolim-beach',
        name: 'Candolim Beach',
        category: 'Beaches',
        location: 'Candolim, Goa',
        latitude: 15.518,
        longitude: 73.764,
        estimatedVisitDurationMinutes: 90,
      },
      {
        id: 'goa-basilica-bom-jesus',
        name: 'Basilica of Bom Jesus',
        category: 'Attractions',
        location: 'Old Goa',
        latitude: 15.5009,
        longitude: 73.9116,
        estimatedVisitDurationMinutes: 75,
      },
      {
        id: 'goa-se-cathedral',
        name: 'Se Cathedral',
        category: 'Attractions',
        location: 'Old Goa',
        latitude: 15.5034,
        longitude: 73.9126,
        estimatedVisitDurationMinutes: 60,
      },
      {
        id: 'goa-curlies',
        name: 'Curlies Beach Shack',
        category: 'Food',
        location: 'Anjuna, Goa',
        latitude: 15.5731,
        longitude: 73.7405,
        estimatedVisitDurationMinutes: 90,
      },
      {
        id: 'goa-anjuna-beach',
        name: 'Anjuna Beach',
        category: 'Beaches',
        location: 'Anjuna, Goa',
        latitude: 15.5807,
        longitude: 73.7423,
        estimatedVisitDurationMinutes: 90,
      },
    ],
  };

  console.log('Calling Semi-AI generation with selected places and hotel at 15:00...');
  const t2 = Date.now();
  const semiResp = await fetch(`${API_BASE_URL}/api/trips/${trip3.id}/semi-ai/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(semiAiPayload),
  });
  console.log(`Semi-AI Generation finished in ${((Date.now() - t2) / 1000).toFixed(1)}s with status: ${semiResp.status}`);
  assert(semiResp.status === 200, 'Semi-AI generation returned 200 OK');

  const itin3 = await semiResp.json();
  const day1Case3 = itin3.days[0];
  console.log(`\n  Day 1: "${day1Case3.title}" (${day1Case3.activities?.length || 0} activities)`);
  for (const act of day1Case3.activities || []) {
    console.log(`    - [${act.startTime} - ${act.endTime}] (${act.category || act.type}) ${act.title}`);
  }

  const firstActCase3 = day1Case3.activities[0];
  const firstStartMinCase3 = parseTimeToMinutes(firstActCase3.startTime);
  console.log(`  First activity in Semi-AI: "${firstActCase3.title}" at ${firstActCase3.startTime} (${firstStartMinCase3} min)`);

  assert(
    firstStartMinCase3 >= 480 && firstStartMinCase3 <= 660,
    `Semi-AI Day 1 starts in the morning: ${firstActCase3.startTime} (between 08:00 and 11:00 AM, NOT at 15:00!)`
  );

  assert(
    firstStartMinCase3 < 840,
    `Semi-AI Day 1 does NOT start at 14:00 or 15:00 (actual start: ${firstActCase3.startTime})`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n==================================================================');
  console.log(`🏁 TEST RESULTS: ${passedTests} / ${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('==================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test threw unexpected error:', err);
  process.exit(1);
});
