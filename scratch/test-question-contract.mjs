// scratch/test-question-contract.mjs
// Phase 1 — Conversational Planner Question Contract Verification

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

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

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function callChat(token, payload) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  const res = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data: json };
}

async function run() {
  console.log('==================================================================');
  console.log('🎯 VERIFYING PHASE 1: CONVERSATIONAL PLANNER QUESTION CONTRACT');
  console.log('==================================================================\n');

  const token = await getAuthToken();
  assert(!!token, 'Obtained Supabase JWT token');

  // Sync user with backend
  await fetch(`${API_BASE_URL}/api/auth/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 1: Destination Only -> Must ask Duration next (Sequencing Rule 1)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 1: Destination Only -> Ask Duration Next ---');
  const t1Res = await callChat(token, {
    message: 'I want to visit Tokyo',
    conversationHistory: [],
    currentProfile: {},
  });

  assert(t1Res.ok, `Turn 1 succeeded (status ${t1Res.status})`);
  const d1 = t1Res.data;
  console.log('Turn 1 Reply:', d1?.reply);
  console.log('Turn 1 PlanningStage:', d1?.planningStage);
  console.log('Turn 1 CurrentQuestion:', JSON.stringify(d1?.currentQuestion, null, 2));
  console.log('Turn 1 MissingFields:', d1?.missingFields);

  assert(
    d1?.updatedProfile?.destination?.toLowerCase().includes('tokyo'),
    `Destination extracted as Tokyo: ${d1?.updatedProfile?.destination}`
  );
  assert(
    d1?.isReadyToBuild === false,
    `isReadyToBuild is false when duration & traveller type are missing`
  );
  assert(
    d1?.planningStage === 'ESSENTIALS' || d1?.planningStage === 'ESSENTIAL',
    `planningStage is ESSENTIALS (got: ${d1?.planningStage})`
  );
  assert(
    d1?.currentQuestion?.key === 'duration',
    `currentQuestion.key is 'duration' (got: ${d1?.currentQuestion?.key})`
  );
  assert(
    d1?.currentQuestion?.required === true,
    `currentQuestion.required is true`
  );
  assert(
    d1?.currentQuestion?.type === 'single_select',
    `currentQuestion.type is 'single_select' (got: ${d1?.currentQuestion?.type})`
  );
  assert(
    d1?.currentQuestion?.options?.length >= 3,
    `currentQuestion.options provides duration presets (count: ${d1?.currentQuestion?.options?.length})`
  );
  assert(
    d1?.missingFields?.includes('Dates or Duration'),
    `missingFields includes 'Dates or Duration'`
  );
  assert(
    d1?.missingFields?.includes('Traveller Type'),
    `missingFields includes 'Traveller Type'`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 2: Destination + Duration -> Must ask Traveller Type next (Sequencing Rule 2)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 2: Destination + Duration -> Ask Traveller Type Next ---');
  const t2Res = await callChat(token, {
    message: '4 days',
    conversationHistory: [
      { id: '1', role: 'user', text: 'I want to visit Tokyo' },
      { id: '2', role: 'assistant', text: d1.reply },
    ],
    currentProfile: d1.updatedProfile,
  });

  assert(t2Res.ok, `Turn 2 succeeded (status ${t2Res.status})`);
  const d2 = t2Res.data;
  console.log('Turn 2 Reply:', d2?.reply);
  console.log('Turn 2 PlanningStage:', d2?.planningStage);
  console.log('Turn 2 CurrentQuestion:', JSON.stringify(d2?.currentQuestion, null, 2));
  console.log('Turn 2 MissingFields:', d2?.missingFields);

  assert(
    d2?.updatedProfile?.numberOfDays === 4,
    `Duration updated to 4 days: ${d2?.updatedProfile?.numberOfDays}`
  );
  assert(
    d2?.isReadyToBuild === false,
    `isReadyToBuild is false when traveller type is missing`
  );
  assert(
    d2?.planningStage === 'ESSENTIALS' || d2?.planningStage === 'ESSENTIAL',
    `planningStage is ESSENTIALS (got: ${d2?.planningStage})`
  );
  assert(
    d2?.currentQuestion?.key === 'traveller_type',
    `currentQuestion.key is 'traveller_type' (got: ${d2?.currentQuestion?.key})`
  );
  assert(
    d2?.currentQuestion?.required === true,
    `currentQuestion.required is true`
  );
  assert(
    d2?.currentQuestion?.options?.some((o) => o.value === 'Solo') &&
      d2?.currentQuestion?.options?.some((o) => o.value === 'Couple') &&
      d2?.currentQuestion?.options?.some((o) => o.value === 'Family') &&
      d2?.currentQuestion?.options?.some((o) => o.value === 'Friends'),
    `currentQuestion.options includes Solo, Couple, Family, Friends`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 3: All 3 Essentials Complete -> 100% READY, Rule 7 text, not blocked
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 3: All 3 Essentials Complete -> 100% READY ---');
  const t3Res = await callChat(token, {
    message: 'Just me, solo trip',
    conversationHistory: [
      { id: '1', role: 'user', text: 'I want to visit Tokyo' },
      { id: '2', role: 'assistant', text: d1.reply },
      { id: '3', role: 'user', text: '4 days' },
      { id: '4', role: 'assistant', text: d2.reply },
    ],
    currentProfile: d2.updatedProfile,
  });

  assert(t3Res.ok, `Turn 3 succeeded (status ${t3Res.status})`);
  const d3 = t3Res.data;
  console.log('Turn 3 Reply:', d3?.reply);
  console.log('Turn 3 PlanningStage:', d3?.planningStage);
  console.log('Turn 3 ReadinessScore:', d3?.readinessScore);
  console.log('Turn 3 IsReadyToBuild:', d3?.isReadyToBuild);
  console.log('Turn 3 CurrentQuestion:', JSON.stringify(d3?.currentQuestion, null, 2));

  assert(
    d3?.updatedProfile?.travellerType?.toLowerCase().includes('solo'),
    `TravellerType extracted as Solo: ${d3?.updatedProfile?.travellerType}`
  );
  assert(
    d3?.isReadyToBuild === true,
    `isReadyToBuild is TRUE once all 3 essentials are provided`
  );
  assert(
    d3?.readinessScore === 100,
    `ReadinessScore is 100% (got: ${d3?.readinessScore})`
  );
  assert(
    !d3?.missingFields || d3?.missingFields.length === 0,
    `missingFields is empty [] (got: ${JSON.stringify(d3?.missingFields)})`
  );
  assert(
    d3?.planningStage === 'READY' || d3?.planningStage === 'PERSONALIZING',
    `planningStage is READY or PERSONALIZING (got: ${d3?.planningStage})`
  );
  assert(
    d3?.reply?.toLowerCase().includes('enough to build') &&
      d3?.reply?.toLowerCase().includes('personalized itinerary'),
    `Rule 7: Reply clearly informs user: "I have enough to build your trip. You can build it now, or add preferences for a more personalized itinerary."`
  );
  assert(
    d3?.currentQuestion == null || d3?.currentQuestion?.required === false,
    `currentQuestion is either null or has required === false (never blocks)`
  );
  assert(
    d3?.suggestions?.some((s) => s.value === 'action:build_itinerary'),
    `suggestions includes '🚀 Build Plan' action button`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 4: All 3 in single turn -> Immediate READY
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 4: All 3 Essentials in Single Turn -> Immediate READY ---');
  const t4Res = await callChat(token, {
    message: 'I want to go to Bali with my wife for 7 days',
    conversationHistory: [],
    currentProfile: {},
  });

  assert(t4Res.ok, `Test 4 succeeded (status ${t4Res.status})`);
  const d4 = t4Res.data;
  console.log('Test 4 Reply:', d4?.reply);
  console.log('Test 4 Stage:', d4?.planningStage, 'Score:', d4?.readinessScore);

  assert(
    d4?.updatedProfile?.destination?.toLowerCase().includes('bali'),
    `Extracted destination Bali: ${d4?.updatedProfile?.destination}`
  );
  assert(
    d4?.updatedProfile?.numberOfDays === 7,
    `Extracted numberOfDays 7: ${d4?.updatedProfile?.numberOfDays}`
  );
  assert(
    d4?.updatedProfile?.travellerType?.toLowerCase().includes('couple'),
    `Extracted travellerType Couple: ${d4?.updatedProfile?.travellerType}`
  );
  assert(
    d4?.isReadyToBuild === true,
    `isReadyToBuild is true in turn 1`
  );
  assert(
    d4?.readinessScore === 100,
    `readinessScore is 100 in turn 1`
  );
  assert(
    !d4?.missingFields || d4?.missingFields.length === 0,
    `missingFields is empty []`
  );
  assert(
    d4?.reply?.toLowerCase().includes('enough to build'),
    `Rule 7 ready text present in single-turn completion`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 5: Exact traveller count is OPTIONAL and NEVER blocks building
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 5: Exact Traveller Count is Optional ---');
  const t5Res = await callChat(token, {
    message: 'We are travelling as friends',
    conversationHistory: [],
    currentProfile: {
      destination: 'Rome',
      numberOfDays: 5,
      // No adults/children, no explicit count
    },
  });

  assert(t5Res.ok, `Test 5 succeeded (status ${t5Res.status})`);
  const d5 = t5Res.data;
  console.log('Test 5 Profile:', JSON.stringify(d5?.updatedProfile, null, 2));
  console.log('Test 5 Readiness:', d5?.isReadyToBuild, 'Score:', d5?.readinessScore);

  assert(
    d5?.updatedProfile?.travellerType?.toLowerCase().includes('friends'),
    `TravellerType extracted as Friends`
  );
  assert(
    d5?.isReadyToBuild === true,
    `isReadyToBuild is true with travellerType without exact count`
  );
  assert(
    d5?.readinessScore === 100,
    `readinessScore is 100 (exact count is optional)`
  );
  assert(
    !d5?.missingFields || d5?.missingFields.length === 0,
    `missingFields is empty []`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 6: Changing traveller type updates profile without breaking readiness
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 6: Changing Traveller Type ---');
  const t6Res = await callChat(token, {
    message: "Actually it's a family trip with my kids",
    conversationHistory: [
      { id: '1', role: 'user', text: 'I want to visit Tokyo' },
      { id: '2', role: 'assistant', text: d1.reply },
      { id: '3', role: 'user', text: '4 days' },
      { id: '4', role: 'assistant', text: d2.reply },
      { id: '5', role: 'user', text: 'Just me, solo trip' },
      { id: '6', role: 'assistant', text: d3.reply },
    ],
    currentProfile: d3.updatedProfile,
  });

  assert(t6Res.ok, `Test 6 succeeded (status ${t6Res.status})`);
  const d6 = t6Res.data;
  console.log('Test 6 TravellerType:', d6?.updatedProfile?.travellerType);

  assert(
    d6?.updatedProfile?.travellerType?.toLowerCase().includes('family'),
    `TravellerType updated to Family: ${d6?.updatedProfile?.travellerType}`
  );
  assert(
    d6?.isReadyToBuild === true,
    `Trip remains 100% ready after changing traveller type`
  );
  assert(
    d6?.readinessScore === 100,
    `readinessScore is 100%`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 7: Changing / Rejecting Destination -> clears destination & asks destination
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 7: Rejecting Destination -> Clears & Asks Destination ---');
  const t7Res = await callChat(token, {
    message: "I don't want Bali, suggest another city",
    conversationHistory: [
      { id: '1', role: 'user', text: 'I want to go to Bali with my wife for 7 days' },
      { id: '2', role: 'assistant', text: d4.reply },
    ],
    currentProfile: d4.updatedProfile,
  });

  assert(t7Res.ok, `Test 7 succeeded (status ${t7Res.status})`);
  const d7 = t7Res.data;
  console.log('Test 7 Cleared Destination:', d7?.updatedProfile?.destination);
  console.log('Test 7 PlanningStage:', d7?.planningStage);
  console.log('Test 7 MissingFields:', d7?.missingFields);
  console.log('Test 7 CurrentQuestion:', JSON.stringify(d7?.currentQuestion, null, 2));

  assert(
    !d7?.updatedProfile?.destination,
    `Destination successfully cleared from updatedProfile`
  );
  assert(
    d7?.isReadyToBuild === false,
    `isReadyToBuild is FALSE after destination is rejected`
  );
  assert(
    d7?.missingFields?.includes('Destination'),
    `missingFields includes 'Destination'`
  );
  assert(
    d7?.planningStage === 'DESTINATION',
    `planningStage transitioned to 'DESTINATION' (got: ${d7?.planningStage})`
  );
  assert(
    d7?.currentQuestion?.key === 'destination',
    `currentQuestion.key is 'destination'`
  );
  assert(
    d7?.currentQuestion?.required === true,
    `currentQuestion.required is true for destination`
  );
  const baliAttractions = d7?.suggestions?.filter(
    (s) => (s.category === 'attraction' || s.type === 'place') && s.label?.toLowerCase().includes('bali')
  ) || [];
  assert(
    baliAttractions.length === 0,
    `Zero attraction cards returned for rejected destination Bali (count: ${baliAttractions.length})`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 8: Optional Personalization after READY -> updates profile, eliminates topic
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 8: Optional Personalization After READY ---');
  const t8Res = await callChat(token, {
    message: 'We want relaxed pace and love street food',
    conversationHistory: [
      { id: '1', role: 'user', text: 'I want to go to Bali with my wife for 7 days' },
      { id: '2', role: 'assistant', text: d4.reply },
    ],
    currentProfile: d4.updatedProfile,
  });

  assert(t8Res.ok, `Test 8 succeeded (status ${t8Res.status})`);
  const d8 = t8Res.data;
  console.log('Test 8 Pace:', d8?.updatedProfile?.pace);
  console.log('Test 8 Food:', d8?.updatedProfile?.dietaryPreferences, d8?.updatedProfile?.diningStyles, d8?.updatedProfile?.interests);
  console.log('Test 8 RemainingOptionalTopics:', d8?.remainingOptionalTopics);
  console.log('Test 8 Stage:', d8?.planningStage);

  assert(
    d8?.updatedProfile?.pace?.toLowerCase().includes('relaxed'),
    `Pace extracted as Relaxed: ${d8?.updatedProfile?.pace}`
  );
  const hasStreetFood =
    d8?.updatedProfile?.diningStyles?.some((s) => s.toLowerCase().includes('street food')) ||
    d8?.updatedProfile?.interests?.some((s) => s.toLowerCase().includes('street food')) ||
    d8?.updatedProfile?.dietaryPreferences?.some((s) => s.toLowerCase().includes('street food'));
  assert(
    hasStreetFood,
    `Street food preference extracted`
  );
  assert(
    !d8?.remainingOptionalTopics?.includes('pace'),
    `remainingOptionalTopics excludes 'pace' now that it is configured`
  );
  assert(
    !d8?.remainingOptionalTopics?.includes('food'),
    `remainingOptionalTopics excludes 'food' now that it is configured`
  );
  assert(
    d8?.isReadyToBuild === true,
    `isReadyToBuild is still TRUE after personalization`
  );
  assert(
    d8?.readinessScore === 100,
    `readinessScore remains 100%`
  );
  assert(
    d8?.reply?.toLowerCase().includes('enough to build'),
    `Reply reminds user that trip is ready to build`
  );

  console.log('\n==================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
