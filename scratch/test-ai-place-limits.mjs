// scratch/test-ai-place-limits.mjs
const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function runPlaceLimitTests() {
  console.log('===============================================================');
  console.log('🧪 RUNNING AI ITINERARY PLACE LIMIT TEST SUITE (PHASE 2)');
  console.log('===============================================================\n');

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

  // 1. Authenticate with Supabase
  console.log('--- Step 1: Authenticating test user ---');
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });

  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.error('Failed to get auth token');
    process.exit(1);
  }
  console.log('  Authenticated with Supabase.\n');

  // Helper to create a test trip
  async function createDraftTrip(destination, days) {
    const resp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: `Test AI Itinerary - ${destination}`,
        destination: destination,
        category: 'AI ITINERARY',
        totalDays: days,
      }),
    });
    const trip = await resp.json();
    return trip.id;
  }

  // --- TEST CASE A: Normal Request ("Create a 3-day Goa itinerary") ---
  console.log('--- Test Case A: Normal Request ("Create a 3-day Goa itinerary") ---');
  try {
    const tripIdA = await createDraftTrip('Goa', 3);
    const payloadA = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 3,
        travellerCount: 2,
        travellerType: 'Couple',
        travelStyle: ['Beach', 'Culture'],
        pace: 'Balanced',
        budget: 'Moderate',
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary: 'Trip to Goa for 2 travellers (Couple) with Balanced pace and Moderate budget.',
    };

    console.log('  Requesting normal 3-day AI itinerary generation...');
    const startA = Date.now();
    const respA = await fetch(`${API_BASE_URL}/api/trips/${tripIdA}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payloadA),
    });

    const elapsedA = ((Date.now() - startA) / 1000).toFixed(1);
    console.log(`  Response received in ${elapsedA}s (Status: ${respA.status})`);
    assert(respA.status === 200, 'POST /api/trips/{id}/ai-mode/generate returns 200 OK');

    const dataA = await respA.json();
    assert(dataA.success === true, 'Response success is true');
    assert(dataA.days && dataA.days.length === 3, 'Returns 3 days');

    let totalPlacesA = 0;
    dataA.days.forEach((d) => {
      const places = d.activities.filter((a) => a.type === 'place');
      totalPlacesA += places.length;
      console.log(`    Day ${d.dayNumber}: ${places.length} places (${places.map(a => a.title).join(', ')})`);
    });
    console.log(`  Total places scheduled: ${totalPlacesA}`);
    assert(totalPlacesA >= 6, `Schedules a well-rounded itinerary with ${totalPlacesA} places`);
  } catch (err) {
    console.error('Test Case A failed with error:', err);
    failed++;
  }

  // --- TEST CASE B: Explicit Target Count (5 attractions per day) ---
  console.log('\n--- Test Case B: Agent Requests "5 attractions per day" (3-Day Goa) ---');
  try {
    const tripIdB = await createDraftTrip('Goa', 3);
    const payloadB = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 3,
        travellerCount: 2,
        travellerType: 'Couple',
        travelStyle: ['Beach', 'Culture'],
        pace: 'Packed',
        budget: 'Moderate',
        targetPlacesPerDay: 5,
        specialRequirements: 'I want 5 attractions per day.',
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary: 'Trip to Goa for 2 travellers (Couple). Agent requested: I want 5 attractions per day. Target places per day: 5.',
    };

    console.log('  Requesting AI itinerary generation with targetPlacesPerDay = 5...');
    const startB = Date.now();
    const respB = await fetch(`${API_BASE_URL}/api/trips/${tripIdB}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payloadB),
    });

    const elapsedB = ((Date.now() - startB) / 1000).toFixed(1);
    console.log(`  Response received in ${elapsedB}s (Status: ${respB.status})`);
    assert(respB.status === 200, 'POST /api/trips/{id}/ai-mode/generate returns 200 OK');

    const dataB = await respB.json();
    assert(dataB.success === true, 'Itinerary response success is true');
    assert(dataB.days && dataB.days.length === 3, 'Returns 3 days');

    let totalPlacesB = 0;
    const dayCountsB = [];
    dataB.days.forEach((d) => {
      const places = d.activities.filter((a) => a.type === 'place');
      dayCountsB.push(places.length);
      totalPlacesB += places.length;
      console.log(`    Day ${d.dayNumber}: ${places.length} places (Activities: ${d.activities.map(a => a.title).join(', ')})`);
    });

    const avgPlacesB = totalPlacesB / 3;
    console.log(`  Total places scheduled: ${totalPlacesB}, Average: ${avgPlacesB.toFixed(1)}/day`);
    // Old limit was around 3 per day (total ~9). With 5 target, average should be at least 4.0/day and total >= 12!
    assert(avgPlacesB >= 4.0, `Average places per day (${avgPlacesB.toFixed(1)}) is >= 4.0 (exceeds old 3-place limit)`);
    assert(dayCountsB.some((c) => c >= 4), 'At least one day has 4 or more places scheduled');
  } catch (err) {
    console.error('Test Case B failed with error:', err);
    failed++;
  }

  // --- TEST CASE C: Explicit Request "I want more than 3 places each day" ---
  console.log('\n--- Test Case C: Explicit Request "I want more than 3 places each day" ---');
  try {
    const tripIdC = await createDraftTrip('Goa', 2);
    const payloadC = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 2,
        travellerCount: 1,
        travellerType: 'Solo',
        travelStyle: ['Attractions', 'Culture'],
        pace: 'Packed',
        budget: 'Budget',
        targetPlacesPerDay: 4,
        specialRequirements: 'I want more than 3 places each day. Make the itinerary packed.',
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary: 'Trip to Goa for 1 traveller. User message: I want more than 3 places each day. Make the itinerary packed.',
    };

    console.log('  Requesting AI itinerary generation...');
    const startC = Date.now();
    const respC = await fetch(`${API_BASE_URL}/api/trips/${tripIdC}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payloadC),
    });

    const elapsedC = ((Date.now() - startC) / 1000).toFixed(1);
    console.log(`  Response received in ${elapsedC}s (Status: ${respC.status})`);
    assert(respC.status === 200, 'Returns 200 OK');

    const dataC = await respC.json();
    assert(dataC.days && dataC.days.length === 2, 'Returns 2 days');

    dataC.days.forEach((d) => {
      const places = d.activities.filter((a) => a.type === 'place');
      console.log(`    Day ${d.dayNumber}: ${places.length} places (${d.activities.map(a => a.title).join(', ')})`);
      assert(places.length > 3, `Day ${d.dayNumber} has ${places.length} places (> 3 places)`);
    });
  } catch (err) {
    console.error('Test Case C failed with error:', err);
    failed++;
  }

  // --- TEST CASE D: Unrealistic Request (10 places in 1 day) ---
  console.log('\n--- Test Case D: Unrealistic Request ("Give me 10 places in one day") ---');
  try {
    const tripIdD = await createDraftTrip('Goa', 1);
    const payloadD = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 1,
        travellerCount: 2,
        travellerType: 'Friends',
        travelStyle: ['Sightseeing'],
        pace: 'Packed',
        budget: 'Moderate',
        targetPlacesPerDay: 10,
        specialRequirements: 'Give me 10 places in one day.',
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary: 'Trip to Goa for 1 day. Agent request: Give me 10 places in one day.',
    };

    console.log('  Requesting AI itinerary generation for 10 places in 1 day...');
    const startD = Date.now();
    const respD = await fetch(`${API_BASE_URL}/api/trips/${tripIdD}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payloadD),
    });

    const elapsedD = ((Date.now() - startD) / 1000).toFixed(1);
    console.log(`  Response received in ${elapsedD}s (Status: ${respD.status})`);
    if (respD.status !== 200) {
      const errBody = await respD.text();
      console.error(`  Error response body: ${errBody}`);
    }
    assert(respD.status === 200, 'Returns 200 OK without failing');

    const dataD = await respD.json();
    const day1Acts = dataD.days[0].activities.filter((a) => a.type === 'place');
    console.log(`    Day 1 scheduled places: ${day1Acts.length}`);
    console.log(`    AI Insight: "${dataD.days[0].aiInsight}"`);

    // Verify it didn't blindly force an impossible 10-place schedule with overlaps:
    // Activities must not overlap and must fit within day hours
    let hasOverlap = false;
    for (let i = 0; i < day1Acts.length - 1; i++) {
      if (day1Acts[i].endTime > day1Acts[i + 1].startTime) {
        hasOverlap = true;
      }
    }
    assert(!hasOverlap, 'Activities do NOT overlap (realism maintained)');
    assert(day1Acts.length >= 4 && day1Acts.length <= 10, `Schedules a realistic packed day (${day1Acts.length} places) without impossible overlap`);
  } catch (err) {
    console.error('Test Case D failed with error:', err);
    failed++;
  }

  // --- TEST CASE E: Existing AI Itinerary Loading ---
  console.log('\n--- Test Case E: Existing AI Itinerary Loading ---');
  try {
    const tripIdE = await createDraftTrip('Goa', 3);
    const getResp = await fetch(`${API_BASE_URL}/api/trips/${tripIdE}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    assert(getResp.status === 200, 'GET /api/trips/{id} loads trip successfully');
    const tripData = await getResp.json();
    assert(tripData.id === tripIdE, 'Loaded trip ID matches');
  } catch (err) {
    console.error('Test Case E failed with error:', err);
    failed++;
  }

  // --- TEST CASE F: AI Refinement ("Add more attractions to Day 2") ---
  console.log('\n--- Test Case F: AI Refinement ("Add more attractions to Day 2") ---');
  try {
    // Generate a baseline 2-day trip
    const tripIdF = await createDraftTrip('Goa', 2);
    const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripIdF}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tripProfile: {
          destination: 'Goa',
          numberOfDays: 2,
          travellerCount: 2,
          pace: 'Balanced',
        },
        flights: [],
        hotel: null,
        bookings: [],
      }),
    });

    const baselineData = await genResp.json();
    const day2Before = baselineData.days[1].activities.filter((a) => a.type === 'place').length;
    console.log(`    Baseline Day 2 place count: ${day2Before}`);

    // Call refine: "Add more attractions to Day 2"
    console.log('  Refining with prompt: "Add more attractions to Day 2"...');
    const refineStart = Date.now();
    const refineResp = await fetch(`${API_BASE_URL}/api/trips/${tripIdF}/ai-mode/refine`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        userPrompt: 'Add more attractions to Day 2',
        targetDayNumber: 2,
        currentItinerary: baselineData,
        tripProfile: {
          destination: 'Goa',
          numberOfDays: 2,
        },
      }),
    });

    const elapsedF = ((Date.now() - refineStart) / 1000).toFixed(1);
    console.log(`  Refinement response in ${elapsedF}s (Status: ${refineResp.status})`);
    assert(refineResp.status === 200, 'POST /api/trips/{id}/ai-mode/refine returns 200 OK');

    const refineData = await refineResp.json();
    assert(refineData.success === true, 'Refine success is true');
    const day2After = refineData.itinerary.days[1].activities.filter((a) => a.type === 'place').length;
    console.log(`    Refined Day 2 place count: ${day2After} (Before: ${day2Before})`);
    console.log(`    AI Explanation: "${refineData.aiExplanation}"`);
    assert(day2After >= day2Before, `Day 2 activity count after refinement (${day2After}) >= before (${day2Before})`);
  } catch (err) {
    console.error('Test Case F failed with error:', err);
    failed++;
  }

  console.log('\n===============================================================');
  console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed`);
  console.log('===============================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runPlaceLimitTests();
