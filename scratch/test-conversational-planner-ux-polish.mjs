// scratch/test-conversational-planner-ux-polish.mjs
// Verification of Conversational AI Planner UX Polish & Optimization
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
  const res = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data: json };
}

async function runTests() {
  console.log('==================================================================');
  console.log('🎯 VERIFYING CONVERSATIONAL AI PLANNER UX POLISH & FIXES');
  console.log('==================================================================\n');

  const token = await getAuthToken();
  assert(!!token, 'Obtained test user auth token');

  // Sync user with backend
  await fetch(`${API_BASE_URL}/api/auth/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 1: Normal planning message with 3 required fields
  // Must NOT show place cards, MUST give 100% readiness, MUST NOT list optional fields
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 1: Multi-detail normal planning message ---');
  const t1Prompt = 'I want to take my wife to Goa for 5 days and we like beaches.';
  console.log(`User says: "${t1Prompt}"`);
  const t1Res = await callChat(token, {
    message: t1Prompt,
    conversationHistory: [],
    currentProfile: {},
  });

  assert(t1Res.ok, `Chat request succeeded (status ${t1Res.status})`);
  const d1 = t1Res.data;
  console.log('AI Reply:', d1?.reply);
  console.log('Readiness Score:', d1?.readinessScore, 'IsReadyToBuild:', d1?.isReadyToBuild);
  console.log('Missing Fields:', d1?.missingFields);
  console.log('Suggestions Count:', d1?.suggestions?.length);

  const d1CardPlaces = d1?.suggestions?.filter((s) => s.category === 'place' || s.type === 'card') || [];
  console.log('Place/Destination Cards returned in Turn 1:', d1CardPlaces.length);

  assert(
    d1?.isReadyToBuild === true,
    '3 required fields present (Destination, 5 Days, 2 Travellers) -> isReadyToBuild is true'
  );
  assert(
    d1?.readinessScore === 100,
    `Readiness score is 100% (got: ${d1?.readinessScore}%)`
  );
  assert(
    !d1?.missingFields || d1?.missingFields.length === 0,
    'missingFields is empty (optional fields like Budget/Pace/Interests are NEVER listed as missing)'
  );
  assert(
    d1CardPlaces.length === 0,
    'UX FIX: Place/attraction cards are NOT automatically shown on normal planning messages'
  );
  const hasBuildPlanAction = d1?.suggestions?.some((s) => s.value === 'action:build_itinerary');
  assert(
    hasBuildPlanAction,
    'Interactive suggestions include "🚀 Build Plan" action chip when trip is ready'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 2: User answers an optional planning question (e.g. pace / budget)
  // Must maintain 100% readiness, NO place cards
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 2: Answering normal planning detail (Relaxed pace) ---');
  const historyTurn2 = [
    { role: 'user', text: t1Prompt },
    { role: 'assistant', text: d1.reply },
  ];
  const t2Res = await callChat(token, {
    message: 'We prefer a relaxed pace',
    conversationHistory: historyTurn2,
    currentProfile: d1.updatedProfile,
  });

  assert(t2Res.ok, `Turn 2 succeeded (status ${t2Res.status})`);
  const d2 = t2Res.data;
  console.log('AI Reply:', d2?.reply);
  const d2CardPlaces = d2?.suggestions?.filter((s) => s.category === 'place' || s.type === 'card') || [];
  console.log('Place Cards in Turn 2:', d2CardPlaces.length);

  assert(
    d2CardPlaces.length === 0,
    'UX FIX: No place cards shown when answering pace question'
  );
  assert(
    d2.readinessScore === 100 && d2.isReadyToBuild === true,
    'Readiness remains 100% after answering optional pace'
  );
  assert(
    d2.updatedProfile?.pace?.toLowerCase().includes('relax'),
    'Profile pace updated to relaxed'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 3: User rejects destination: "I don't want Goa, suggest another city"
  // Must clear Goa, return destination suggestion cards, and ZERO Goa attraction cards
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 3: Destination Rejection ("I don\'t want Goa, suggest another city") ---');
  const historyTurn3 = [
    ...historyTurn2,
    { role: 'user', text: 'We prefer a relaxed pace' },
    { role: 'assistant', text: d2.reply },
  ];
  const t3Res = await callChat(token, {
    message: "I don't want Goa, suggest another city",
    conversationHistory: historyTurn3,
    currentProfile: d2.updatedProfile,
  });

  assert(t3Res.ok, `Turn 3 succeeded (status ${t3Res.status})`);
  const d3 = t3Res.data;
  console.log('AI Reply:', d3?.reply);
  console.log('Updated Profile Destination:', d3?.updatedProfile?.destination);
  console.log('Readiness after rejection:', d3?.readinessScore, 'IsReady:', d3?.isReadyToBuild);
  console.log('Missing Fields after rejection:', d3?.missingFields);

  const d3DestCards = d3?.suggestions?.filter((s) => s.category === 'destination' && s.type === 'card') || [];
  const d3GoaCards = d3?.suggestions?.filter((s) => s.label.toLowerCase().includes('goa')) || [];
  const d3AttractionCards = d3?.suggestions?.filter((s) => s.category === 'place') || [];

  console.log(`Destination suggestion cards returned: ${d3DestCards.length}`);
  d3DestCards.forEach((c) => console.log(`  - ${c.label} (${c.badge})`));
  console.log(`Goa cards returned: ${d3GoaCards.length}`);
  console.log(`Attraction cards returned: ${d3AttractionCards.length}`);

  assert(
    !d3?.updatedProfile?.destination || d3?.updatedProfile?.destination.toLowerCase() !== 'goa',
    'Goa was removed/cleared as the selected destination'
  );
  assert(
    d3DestCards.length > 0,
    'Returned alternative destination suggestion cards'
  );
  assert(
    d3AttractionCards.length === 0,
    'CRITICAL UX FIX: ZERO attraction cards returned for rejected Goa'
  );
  assert(
    d3?.isReadyToBuild === false,
    'isReadyToBuild is false since destination is missing after rejection'
  );
  assert(
    d3?.missingFields?.includes('Destination'),
    'missingFields correctly lists "Destination" as the single missing item'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 4: Explicit attraction request: "What can I visit in Manali?"
  // Must return verified attraction cards (Hadimba, Solang Valley, etc.) excluding hotels
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 4: Explicit Attraction Request ("What can I visit in Manali?") ---');
  const t4Res = await callChat(token, {
    message: 'What can I visit in Manali?',
    conversationHistory: [],
    currentProfile: {
      destination: 'Manali',
      numberOfDays: 4,
      travellerCount: 2,
    },
  });

  assert(t4Res.ok, `Turn 4 succeeded (status ${t4Res.status})`);
  const d4 = t4Res.data;
  const d4AttractionCards = d4?.suggestions?.filter((s) => s.category === 'place' && s.type === 'card') || [];
  console.log(`Attraction cards returned for explicit query: ${d4AttractionCards.length}`);
  d4AttractionCards.forEach((a) => console.log(`  - ${a.label} [${a.badge}]`));

  assert(
    d4AttractionCards.length > 0,
    'Returned verified attraction cards when explicitly requested by user'
  );
  const hasHotel = d4AttractionCards.some(
    (a) =>
      a.badge?.toLowerCase() === 'hotel' ||
      a.label.toLowerCase().includes('hotel') ||
      a.label.toLowerCase().includes('hostel') ||
      a.label.toLowerCase().includes('zostel') ||
      a.label.toLowerCase().includes('resort')
  );
  assert(!hasHotel, 'No hotels or hostels (Zostel) in attraction cards');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST 5: Optional information never blocks building
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test 5: Optional information never blocks building ---');
  const t5Res = await callChat(token, {
    message: 'We are 4 friends going to Jaipur for 3 days',
    conversationHistory: [],
    currentProfile: {},
  });
  assert(t5Res.ok, `Turn 5 succeeded (status ${t5Res.status})`);
  const d5 = t5Res.data;
  console.log('Turn 5 Readiness:', d5.readinessScore, 'Missing:', d5.missingFields);

  assert(
    d5.isReadyToBuild === true,
    'Trip is immediately ready with only Destination, 3 Days, and 4 Friends'
  );
  assert(
    d5.readinessScore === 100,
    'Readiness score is 100% without answering budget, pace, or interests'
  );
  assert(
    !d5.missingFields || d5.missingFields.length === 0,
    'Missing fields array is empty'
  );

  console.log('\n==================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
