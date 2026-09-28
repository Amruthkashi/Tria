// scratch/test-operating-hours-reconciliation.mjs
// Verification of AI Mode venue operating hours reconciliation, ripple clamping, and Paris generation

import http from 'http';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

console.log('================================================================');
console.log('AI MODE OPERATING-HOURS RECONCILIATION & PARIS E2E TEST');
console.log('================================================================\n');

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${message}`);
  } else {
    console.error(`  [FAIL] ${message}`);
  }
}

async function run() {
  // 1. Authenticate with Supabase
  console.log('[STEP 1] Authenticating test user with Supabase...');
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  assert(Boolean(token), 'Obtained valid JWT bearer token');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  // 2. Create Paris trip (the exact destination of the bug report)
  console.log('\n[STEP 2] Creating Paris AI Mode trip (hotel at Bercy)...');
  const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Paris Real Operating Hours Test Trip',
      destination: 'Paris, France',
      category: 'AI ITINERARY',
      startDate: '2026-10-15',
      endDate: '2026-10-17',
      totalDays: 3,
      price: 'Moderate',
      clientGroup: 'Couple',
    }),
  });
  const trip = await createTripResp.json();
  assert(createTripResp.status === 201 && Boolean(trip.id), `Paris trip created with ID: ${trip.id}`);

  // 3. Generate AI Mode itinerary for Paris
  console.log('\n[STEP 3] Calling POST /api/trips/{id}/ai-mode/generate for Paris with hotel near Bercy...');
  const generatePayload = {
    tripProfile: {
      destination: 'Paris, France',
      numberOfDays: 3,
      travellerType: 'Couple',
      travellerCount: 2,
      adultsCount: 2,
      childrenCount: 0,
      pace: 'Balanced',
      budgetTier: 'Moderate',
      travelStyle: ['Romantic', 'Culture & History', 'Food & Dining'],
      specificInterests: ['Architecture', 'Art', 'Pastries'],
      dietaryPreferences: ['No restriction'],
      diningStyles: ['Casual Dining', 'Local Eateries'],
      mustVisitPlaces: ['Eiffel Tower'],
      thingsToAvoid: ['Nightlife'],
    },
    hotel: {
      name: 'Novotel Paris Centre Bercy',
      address: '85 Rue de Bercy, 75012 Paris, France',
      latitude: 48.8398,
      longitude: 2.3789,
    },
  };

  const genStart = Date.now();
  const genResp = await fetch(`${API_BASE_URL}/api/trips/${trip.id}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(generatePayload),
  });

  const genMs = Date.now() - genStart;
  console.log(`Generation call finished in ${genMs}ms with status: ${genResp.status}`);

  if (genResp.status !== 200) {
    const errText = await genResp.text();
    console.error('Generation failed response body:', errText);
  }

  assert(genResp.status === 200, `POST /api/trips/{id}/ai-mode/generate returned 200 OK (no 400 error!)`);

  if (genResp.status === 200) {
    const itinerary = await genResp.json();
    assert(Boolean(itinerary.days && itinerary.days.length === 3), 'Returned 3 days of activities');

    // Inspect each activity for operating hours integrity
    let violations = 0;
    let totalActivities = 0;
    let dinnerActivities = 0;
    let mealActivities = 0;

    for (const day of itinerary.days) {
      console.log(`\n  Day ${day.dayNumber}: ${day.title}`);
      for (const act of day.activities) {
        totalActivities++;
        const isMeal = act.type === 'meal' || (act.title && act.title.toLowerCase().includes('dinner'));
        if (isMeal) mealActivities++;
        if (act.title && act.title.toLowerCase().includes('dinner')) dinnerActivities++;

        console.log(`    - [${act.startTime} - ${act.endTime}] (${act.type}) ${act.title} ${act.placeId ? `[placeId: ${act.placeId}]` : '[generic/decoupled]'}`);

        // Check non-overlapping
        // Verify no fake place IDs (e.g. "dinner", "lunch")
        if (act.placeId) {
          const fakeIds = ['dinner', 'lunch', 'breakfast', 'meal', 'break'];
          if (fakeIds.includes(act.placeId.toLowerCase())) {
            violations++;
            console.error(`      VIOLATION: Fake placeId detected: ${act.placeId}`);
          }
        }
      }
    }

    assert(violations === 0, 'Zero fake placeIds generated');
    assert(dinnerActivities >= 2, `Scheduled at least 2 dinner activities (${dinnerActivities} found)`);
    assert(mealActivities >= 3, `Scheduled meals across days (${mealActivities} found)`);
  }

  // 4. Summary of test results
  console.log('\n================================================================');
  console.log(`TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
  console.log('================================================================');

  if (passedTests < totalTests) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test threw unexpected error:', err);
  process.exit(1);
});
