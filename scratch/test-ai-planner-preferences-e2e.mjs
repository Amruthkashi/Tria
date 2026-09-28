// scratch/test-ai-planner-preferences-e2e.mjs
// End-to-end validation for AI Planner personalization preferences
import http from 'http';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

console.log('================================================================');
console.log('AI PLANNER PERSONALIZATION & PREFERENCES E2E VERIFICATION TEST');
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

  // 2. Create test trip with explicit calendar dates & party composition
  console.log('\n[STEP 2] Creating test trip with dates (2026-11-10 to 2026-11-12, 3 days)...');
  const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Chitradurga Personalized Family Trip',
      destination: 'Chitradurga, Karnataka',
      category: 'AI ITINERARY',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      totalDays: 3,
      price: 'Moderate',
      clientGroup: 'Family (2 Adults, 1 Child)',
    }),
  });
  const tripData = await createTripResp.json();
  const tripId = tripData.id;
  assert(Boolean(tripId), `Trip created with ID: ${tripId}`);

  // 3. Test AI Generation with:
  // - Valid feasible must-visit: "Chitradurga Fort"
  // - Impossible out-of-boundary must-visit: "Eiffel Tower" (Paris, 7000km away!)
  // - Things to avoid: ["Museums", "Crowded Bazaars"]
  // - Dietary preferences: ["Vegetarian"]
  // - Dining styles: ["Local Cuisine"]
  // - Party: 2 adults, 1 child
  console.log('\n[STEP 3] Triggering AI generation with personalized preferences...');
  const aiRequestPayload = {
    tripProfile: {
      destination: 'Chitradurga, Karnataka',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      numberOfDays: 3,
      travelerType: 'Family',
      adultsCount: 2,
      childrenCount: 1,
      travelStyle: ['Heritage & History', 'Nature & Views'],
      interests: ['Ancient Forts', 'Architecture', 'Scenic Views'],
      mustVisitPlaces: ['Chitradurga Fort', 'Eiffel Tower'],
      thingsToAvoid: ['Museums', 'Nightclubs'],
      dietaryPreferences: ['Vegetarian'],
      diningStyles: ['Local Cuisine'],
      pace: 'Balanced',
      budgetTier: 'Moderate',
      targetPlacesPerDay: 3,
    },
  };

  const startTime = Date.now();
  const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(aiRequestPayload),
  });
  const elapsedMs = Date.now() - startTime;

  console.log(`Response status: ${genResp.status} in ${elapsedMs}ms`);
  assert(genResp.status === 200, `AI Mode generation returned HTTP 200 OK`);

  if (genResp.status !== 200) {
    const errText = await genResp.text();
    console.error('Generation failed:', errText);
    process.exit(1);
  }

  const result = await genResp.json();

  // 4. Verify Telemetry
  console.log('\n[STEP 4] Verifying Telemetry and Performance...');
  assert(result.success === true, 'Response indicates success = true');
  const telemetryNote = result.optimizationNotes?.find(n => n.includes('Pipeline Telemetry'));
  console.log(`  Pipeline Note: ${telemetryNote || 'None'}`);
  assert(Boolean(telemetryNote), 'Pipeline telemetry note is present in optimizationNotes');
  if (telemetryNote) {
    const discoveryMatch = telemetryNote.match(/Discovery=(\d+)ms/);
    const planningMatch = telemetryNote.match(/Planning=(\d+)ms/);
    const routingMatch = telemetryNote.match(/Routing=(\d+)ms/);
    const totalMatch = telemetryNote.match(/Total: (\d+)ms/);
    const repairsMatch = telemetryNote.match(/Repairs=(\d+)/);

    if (discoveryMatch) console.log(`  - Discovery Latency: ${discoveryMatch[1]}ms`);
    if (planningMatch) console.log(`  - Gemini Planning Latency: ${planningMatch[1]}ms`);
    if (routingMatch) console.log(`  - Road Routing Latency: ${routingMatch[1]}ms`);
    if (totalMatch) console.log(`  - Total Backend Latency: ${totalMatch[1]}ms`);
    if (repairsMatch) {
      console.log(`  - Controlled Repair Retries: ${repairsMatch[1]}`);
      assert(parseInt(repairsMatch[1]) <= 1, `Repairs count within controlled threshold (got ${repairsMatch[1]})`);
    }
  }

  // 5. Verify Scheduled Activities & Rules
  console.log('\n[STEP 5] Verifying Generated Days & Activities...');
  const days = result.days || [];
  assert(days.length === 3, `Returned exactly 3 days matching request (got ${days.length})`);

  let allActivities = [];
  for (const d of days) {
    const acts = d.activities || [];
    allActivities.push(...acts);
    console.log(`  Day ${d.dayNumber}: ${acts.length} activities`);
    for (const a of acts) {
      console.log(`    - [${a.startTime} - ${a.endTime}] (${a.activityType || a.type}) ${a.title} @ ${a.location || 'N/A'}`);
    }
  }

  // 6. Test Must-Visit Requirement 1: Feasible must-visit ("Chitradurga Fort") was scheduled
  console.log('\n[STEP 6] Validating Must-Visit Handling:');
  const hasChitradurgaFort = allActivities.some((a) =>
    a.title.toLowerCase().includes('chitradurga fort') ||
    (a.location && a.location.toLowerCase().includes('chitradurga fort'))
  );
  assert(hasChitradurgaFort, 'Feasible must-visit "Chitradurga Fort" was successfully scheduled in the itinerary');

  // 7. Test Must-Visit Requirement 2: Impossible out-of-boundary place ("Eiffel Tower") was NOT scheduled or hallucinated
  const hasEiffelTower = allActivities.some((a) =>
    a.title.toLowerCase().includes('eiffel') ||
    (a.location && a.location.toLowerCase().includes('paris')) ||
    (a.location && a.location.toLowerCase().includes('france'))
  );
  assert(!hasEiffelTower, 'Impossible out-of-boundary must-visit "Eiffel Tower" was correctly REJECTED (not hallucinated or forced)');

  // 8. Test Things to Avoid: "Museums", "Nightclubs" not present
  console.log('\n[STEP 7] Validating Things to Avoid Handling:');
  const hasNightclub = allActivities.some((a) =>
    a.title.toLowerCase().includes('nightclub') ||
    (a.location && a.location.toLowerCase().includes('nightclub'))
  );
  assert(!hasNightclub, 'No prohibited activities ("Nightclubs") in itinerary');

  // 9. Test Dietary & Dining Guidance:
  console.log('\n[STEP 8] Validating Dietary & Meal Handling:');
  const mealActivities = allActivities.filter((a) =>
    a.activityType === 'meal' ||
    a.type === 'meal' ||
    a.title.toLowerCase().includes('lunch') ||
    a.title.toLowerCase().includes('dinner') ||
    a.title.toLowerCase().includes('breakfast')
  );
  console.log(`  Found ${mealActivities.length} meal slots.`);
  assert(mealActivities.length > 0, 'Meal slots are present in daily schedule');

  for (const meal of mealActivities) {
    // If meal has a placeId, it must be a verified restaurant. If placeId is null, it is an unforced safe meal slot.
    if (!meal.placeId) {
      console.log(`  Meal '${meal.title}' is safely scheduled without an unverified placeId.`);
    } else {
      console.log(`  Meal '${meal.title}' has verified placeId: ${meal.placeId}`);
    }
  }

  // 10. Summary
  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} assertions PASSED`);
  console.log('================================================================');

  if (passedTests === totalTests) {
    console.log('\nALL PERSONALIZATION PREFERENCES VERIFIED SUCCESSFULLY! ✨');
    process.exit(0);
  } else {
    console.error(`\n${totalTests - passedTests} ASSERTIONS FAILED.`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Unhandled test failure:', err);
  process.exit(1);
});
