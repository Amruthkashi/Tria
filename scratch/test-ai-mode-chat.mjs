// scratch/test-ai-mode-chat.mjs
// Comprehensive verification of Conversational AI Mode Chat Service (POST /api/ai-mode/chat)
import fs from 'fs';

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
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data: json };
}

async function runTests() {
  console.log('==================================================================');
  console.log('🤖 VERIFYING CONVERSATIONAL AI MODE CHAT SERVICE (POST /api/ai-mode/chat)');
  console.log('==================================================================\n');

  console.log('--- Step 0: Auth & Security Check ---');
  // 0a. Verify unauthorized request fails with 401
  const unauthRes = await callChat(null, { message: 'Hello' });
  assert(unauthRes.status === 401, `Unauthorized request returns 401 (got ${unauthRes.status})`);

  const token = await getAuthToken();
  assert(!!token, 'Obtained Supabase JWT token');

  // Sync user with backend
  await fetch(`${API_BASE_URL}/api/auth/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 1: Extraction of multiple details from single message
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 1: Multi-detail extraction from natural language ---');
  const t1Prompt = 'I want to take my wife to Goa for 5 days and we like beaches.';
  console.log(`User says: "${t1Prompt}"`);
  const t1Res = await callChat(token, {
    message: t1Prompt,
    conversationHistory: [],
    currentProfile: {},
  });

  assert(t1Res.ok, `Chat endpoint succeeded (status ${t1Res.status})`);
  const t1Data = t1Res.data;
  console.log('AI Reply:', t1Data?.reply);
  console.log('Updated Profile:', JSON.stringify(t1Data?.updatedProfile, null, 2));
  console.log('IsReadyToBuild:', t1Data?.isReadyToBuild, 'ReadinessScore:', t1Data?.readinessScore);
  console.log('BlueprintSummary:', t1Data?.blueprintSummary);
  console.log('Suggestions Count:', t1Data?.suggestions?.length);

  assert(
    t1Data?.updatedProfile?.destination?.toLowerCase().includes('goa'),
    `Extracted destination includes 'Goa' (got: ${t1Data?.updatedProfile?.destination})`
  );
  assert(
    t1Data?.updatedProfile?.numberOfDays === 5,
    `Extracted numberOfDays == 5 (got: ${t1Data?.updatedProfile?.numberOfDays})`
  );
  assert(
    t1Data?.updatedProfile?.travellerCount === 2 ||
      t1Data?.updatedProfile?.travellerType?.toLowerCase().includes('couple'),
    `Extracted travellers = 2 or travellerType = Couple (travellerCount: ${t1Data?.updatedProfile?.travellerCount}, travellerType: ${t1Data?.updatedProfile?.travellerType})`
  );
  const t1HasBeach =
    t1Data?.updatedProfile?.travelStyle?.some((i) => i.toLowerCase().includes('beach')) ||
    t1Data?.updatedProfile?.interests?.some((i) => i.toLowerCase().includes('beach'));
  assert(
    t1HasBeach,
    `Extracted travelStyle/interests include 'beach'`
  );
  assert(
    t1Data?.isReadyToBuild === true,
    `Profile with destination & 5 days has isReadyToBuild = true`
  );
  assert(
    t1Data?.readinessScore >= 70,
    `ReadinessScore >= 70 (got: ${t1Data?.readinessScore})`
  );
  assert(
    typeof t1Data?.blueprintSummary === 'string' && t1Data.blueprintSummary.length > 0,
    `BlueprintSummary generated: "${t1Data?.blueprintSummary}"`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 2: Multi-turn conversation & memory preservation
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 2: Multi-turn profile merging & memory preservation ---');
  // Turn 1: "Hi, I am planning a 3-day trip with friends to Jaipur."
  console.log('Turn 1: "Hi, I am planning a 3-day trip with friends to Jaipur."');
  const t2Turn1Res = await callChat(token, {
    message: 'Hi, I am planning a 3-day trip with friends to Jaipur.',
    conversationHistory: [],
    currentProfile: {},
  });
  assert(t2Turn1Res.ok, `Turn 1 succeeded (status ${t2Turn1Res.status})`);
  const profileTurn1 = t2Turn1Res.data.updatedProfile;
  assert(profileTurn1.destination?.toLowerCase().includes('jaipur'), 'Turn 1 extracted Jaipur');
  assert(profileTurn1.numberOfDays === 3, 'Turn 1 extracted 3 days');

  // Turn 2: "We want a budget trip and love street food and heritage."
  console.log('Turn 2: "We want a budget trip and love street food and heritage."');
  const historyTurn2 = [
    { id: '1', role: 'user', text: 'Hi, I am planning a 3-day trip with friends to Jaipur.' },
    { id: '2', role: 'assistant', text: t2Turn1Res.data.reply },
  ];
  const t2Turn2Res = await callChat(token, {
    message: 'We want a budget trip and love street food and heritage.',
    conversationHistory: historyTurn2,
    currentProfile: profileTurn1,
  });
  assert(t2Turn2Res.ok, `Turn 2 succeeded (status ${t2Turn2Res.status})`);
  const profileTurn2 = t2Turn2Res.data.updatedProfile;

  assert(
    profileTurn2.destination?.toLowerCase().includes('jaipur'),
    `Preserved destination across turns: ${profileTurn2.destination}`
  );
  assert(
    profileTurn2.numberOfDays === 3,
    `Preserved numberOfDays across turns: ${profileTurn2.numberOfDays}`
  );
  assert(
    profileTurn2.budget?.toLowerCase().includes('budget'),
    `Turn 2 extracted budget: ${profileTurn2.budget}`
  );
  const t2HasFoodOrHeritage =
    profileTurn2.diningStyles?.some((d) => d.toLowerCase().includes('street food')) ||
    profileTurn2.travelStyle?.some((s) => s.toLowerCase().includes('heritage')) ||
    profileTurn2.interests?.some((i) => i.toLowerCase().includes('food') || i.toLowerCase().includes('heritage'));
  assert(
    t2HasFoodOrHeritage,
    `Turn 2 extracted food or heritage preferences`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 3: User changes mind / non-linear preference updates
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 3: Non-linear preference updates (changing duration to 6 days & luxury) ---');
  const historyTurn3 = [
    ...historyTurn2,
    { id: '3', role: 'user', text: 'We want a budget trip and love street food and heritage.' },
    { id: '4', role: 'assistant', text: t2Turn2Res.data.reply },
  ];
  const t3Res = await callChat(token, {
    message: 'Actually, change the duration to 6 days and set budget to luxury style.',
    conversationHistory: historyTurn3,
    currentProfile: profileTurn2,
  });
  assert(t3Res.ok, `Turn 3 succeeded (status ${t3Res.status})`);
  const profileTurn3 = t3Res.data.updatedProfile;
  console.log('Turn 3 Updated Profile:', JSON.stringify(profileTurn3, null, 2));

  assert(
    profileTurn3.numberOfDays === 6,
    `Successfully updated duration to 6 days (got: ${profileTurn3.numberOfDays})`
  );
  assert(
    profileTurn3.budget?.toLowerCase().includes('luxury') ||
      profileTurn3.travelStyle?.some((s) => s.toLowerCase().includes('luxury')),
    `Successfully updated budget to Luxury (got: ${profileTurn3.budget})`
  );
  assert(
    profileTurn3.destination?.toLowerCase().includes('jaipur'),
    `Preserved destination Jaipur even when other fields were overwritten`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 4: Missing fields and dynamic readiness calculation
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 4: Dynamic readiness & missing field detection ---');
  const t4Res = await callChat(token, {
    message: 'Hi there! Can you suggest some good ideas for a vacation?',
    conversationHistory: [],
    currentProfile: {},
  });
  assert(t4Res.ok, `Greeting turn succeeded (status ${t4Res.status})`);
  const t4Data = t4Res.data;
  console.log('Missing fields:', t4Data.missingFields);
  console.log('Readiness score:', t4Data.readinessScore);
  console.log('IsReadyToBuild:', t4Data.isReadyToBuild);

  assert(
    t4Data.isReadyToBuild === false,
    `isReadyToBuild is false when destination and duration are missing`
  );
  assert(
    t4Data.readinessScore < 70,
    `Readiness score < 70 when missing core fields (got: ${t4Data.readinessScore})`
  );
  assert(
    t4Data.missingFields?.includes('Destination') || t4Data.missingFields?.includes('Duration'),
    `missingFields explicitly flags Destination and/or Duration`
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 5: Verified destination suggestions grounded via PlaceDiscoveryService
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 5: Grounded destination suggestions ---');
  const t5Res = await callChat(token, {
    message: 'Can you recommend 3 beach destinations in India?',
    conversationHistory: [],
    currentProfile: {},
  });
  assert(t5Res.ok, `Destination recommendation request succeeded (status ${t5Res.status})`);
  const t5Data = t5Res.data;
  console.log('AI Reply:', t5Data.reply);
  console.log('Suggestions received:', t5Data.suggestions?.length);
  if (t5Data.suggestions?.length > 0) {
    t5Data.suggestions.forEach((s) => {
      console.log(`  - [${s.type}/${s.category}] "${s.label}" -> payload:`, JSON.stringify(s.payload));
    });
  }
  const destinationCards = t5Data.suggestions?.filter((s) => s.category === 'destination');
  if (destinationCards?.length > 0) {
    const firstDest = destinationCards[0];
    assert(
      firstDest.payload?.latitude !== undefined && firstDest.payload?.longitude !== undefined,
      `Destination card "${firstDest.label}" has verified coordinates (${firstDest.payload?.latitude}, ${firstDest.payload?.longitude})`
    );
    assert(
      firstDest.payload?.latitude !== 0.0 || firstDest.payload?.longitude !== 0.0,
      `Destination card coordinates are non-zero`
    );
  } else {
    console.log('Note: AI answered conversationally or with contextual chips.');
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 6: Grounded attraction suggestions & fictional rejection
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 6: Grounded attraction candidates & fictional rejection ---');
  const t6Res = await callChat(token, {
    message: 'What attractions or places should I visit in Manali?',
    conversationHistory: [],
    currentProfile: {
      destination: 'Manali',
      totalDays: 3,
      travelersCount: 2,
    },
  });
  assert(t6Res.ok, `Attraction query succeeded (status ${t6Res.status})`);
  const t6Data = t6Res.data;
  console.log('AI Reply:', t6Data.reply);
  const placeCards = t6Data.suggestions?.filter((s) => s.category === 'place');
  console.log(`Place cards returned: ${placeCards?.length}`);
  assert(placeCards?.length > 0, `At least one attraction place card returned (got: ${placeCards?.length})`);
  if (placeCards?.length > 0) {
    placeCards.forEach((p) => {
      console.log(`  - "${p.label}" (${p.badge}) - Subtitle: ${p.subtitle}, Payload:`, JSON.stringify(p.payload));
    });

    const firstPlace = placeCards[0];
    assert(
      !!firstPlace.payload?.mustVisitPlace,
      `Place card has mustVisitPlace in payload: "${firstPlace.payload?.mustVisitPlace}"`
    );
    assert(
      firstPlace.payload?.latitude !== undefined && firstPlace.payload?.latitude !== null,
      `Place card has verified latitude: ${firstPlace.payload?.latitude}`
    );

    // REGRESSION CHECKS: Ensure NO hotels, hostels, accommodations, restaurants, or cafes
    const hasHotelCard = placeCards.some(
      (p) =>
        p.badge?.toLowerCase() === 'hotel' ||
        p.label.toLowerCase().includes('hotel') ||
        p.label.toLowerCase().includes('zostel') ||
        p.label.toLowerCase().includes('hostel') ||
        p.label.toLowerCase().includes('resort') ||
        p.id.startsWith('place-h_')
    );
    assert(!hasHotelCard, 'REGRESSION: No hotel or hostel (e.g. Zostel) returned in attraction cards');

    const hasDiningCard = placeCards.some(
      (p) =>
        p.badge?.toLowerCase() === 'food' ||
        p.badge?.toLowerCase() === 'restaurant' ||
        p.badge?.toLowerCase() === 'cafe' ||
        p.id.startsWith('place-r_')
    );
    assert(!hasDiningCard, 'REGRESSION: No restaurant or cafe returned in attraction cards');

    // Verify presence of iconic sights (Hadimba Devi Temple or Solang Valley)
    const hasSights = placeCards.some(
      (p) =>
        p.label.toLowerCase().includes('hadimba') ||
        p.label.toLowerCase().includes('solang') ||
        p.badge?.toLowerCase() === 'culture' ||
        p.badge?.toLowerCase() === 'attractions'
    );
    assert(hasSights, 'Verified sights (such as Hadimba Devi Temple or Solang Valley) preserved');
  }

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 7: Regression Test: Attraction Category Purity across destinations
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 7: Focused regression test for attraction category purity (Goa) ---');
  const t7Res = await callChat(token, {
    message: 'What are the top must-visit sights in Goa?',
    conversationHistory: [],
    currentProfile: {
      destination: 'Goa',
      numberOfDays: 4,
      travellerCount: 2,
    },
  });
  assert(t7Res.ok, `Goa sights query succeeded (status ${t7Res.status})`);
  const goaPlaceCards = t7Res.data?.suggestions?.filter((s) => s.category === 'place') || [];
  console.log(`Goa place cards returned: ${goaPlaceCards.length}`);
  goaPlaceCards.forEach((p) => {
    console.log(`  - "${p.label}" [Category/Badge: ${p.badge}]`);
  });

  assert(goaPlaceCards.length > 0, 'Returned attraction cards for Goa');
  const allowedBadges = new Set(['attractions', 'culture', 'beaches', 'nature', 'sightseeing', 'activity']);
  for (const card of goaPlaceCards) {
    const badgeLower = (card.badge || '').toLowerCase();
    assert(
      allowedBadges.has(badgeLower) || (!badgeLower.includes('hotel') && !badgeLower.includes('food')),
      `Card "${card.label}" has valid attraction category: "${card.badge}"`
    );
    assert(!card.id.startsWith('place-h_'), `Card "${card.label}" does not have hotel ID prefix`);
    assert(!card.id.startsWith('place-r_'), `Card "${card.label}" does not have restaurant ID prefix`);
    assert(
      !card.label.toLowerCase().includes('hotel') &&
      !card.label.toLowerCase().includes('resort') &&
      !card.label.toLowerCase().includes('restaurant') &&
      !card.label.toLowerCase().includes('cafe'),
      `Card "${card.label}" does not describe a hotel/restaurant`
    );
  }

  // Test fictional destination rejection:
  console.log('\nTesting fictional destination rejection: "Let\'s plan a trip to Narnia for 3 days"');
  const fictionalRes = await callChat(token, {
    message: 'Let us plan a trip to Narnia for 3 days.',
    conversationHistory: [],
    currentProfile: {},
  });
  assert(fictionalRes.ok, `Fictional destination request processed without crash (status ${fictionalRes.status})`);
  const fictionalDestCards = fictionalRes.data.suggestions?.filter(
    (s) => s.category === 'destination' && s.label.toLowerCase().includes('narnia')
  );
  assert(
    !fictionalDestCards || fictionalDestCards.length === 0,
    `Fictional destination "Narnia" was NOT returned as a verified destination card`
  );

  console.log('\n==================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Unhandled test execution error:', err);
  process.exit(1);
});
