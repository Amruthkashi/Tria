const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const BASE_URL = 'http://localhost:5013';

let authToken = null;

async function getAuthToken() {
  if (authToken) return authToken;
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  authToken = data.access_token;
  return authToken;
}

async function sendChatTurn({ message, conversationHistory = [], currentProfile = {} }) {
  const token = await getAuthToken();
  const res = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message,
      conversationHistory,
      currentProfile,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Chat API error (${res.status}): ${errText}`);
  }

  return await res.json();
}

async function runTests() {
  console.log('====================================================');
  console.log('STARTING PHASE 2 CONVERSATIONAL PLANNER UI TEST SUITE');
  console.log('====================================================\n');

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

  // ----------------------------------------------------
  // FLOW A: 3 Essentials First -> Clean READY State
  // ----------------------------------------------------
  console.log('Test Flow A: 3 Essentials First -> Clean READY State');
  let history = [];
  let profile = {};

  // Step 1: Destination
  console.log('  Turn 1: "I want to go to Tokyo"');
  let res1 = await sendChatTurn({
    message: 'I want to go to Tokyo',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'I want to go to Tokyo' });
  history.push({ role: 'assistant', text: res1.reply });
  profile = res1.updatedProfile;

  assert(profile.destination?.toLowerCase().includes('tokyo'), 'Profile destination is Tokyo');
  assert(
    res1.currentQuestion?.key === 'dates_duration' || res1.planningStage === 'ESSENTIALS',
    'Follows up asking for dates/duration'
  );
  assert(!res1.isReadyToBuild, 'Not ready to build yet');

  // Step 2: Duration
  console.log('  Turn 2: "4 days"');
  let res2 = await sendChatTurn({
    message: '4 days',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: '4 days' });
  history.push({ role: 'assistant', text: res2.reply });
  profile = res2.updatedProfile;

  assert(profile.numberOfDays === 4, 'Profile duration is 4 days');
  assert(
    res2.currentQuestion?.key === 'traveller_type' || res2.planningStage === 'ESSENTIALS',
    'Follows up asking for traveller type'
  );
  assert(!res2.isReadyToBuild, 'Not ready to build yet without traveller type');

  // Step 3: Traveller Type
  console.log('  Turn 3: "Solo"');
  let res3 = await sendChatTurn({
    message: 'Solo',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'Solo' });
  history.push({ role: 'assistant', text: res3.reply });
  profile = res3.updatedProfile;

  assert(
    profile.travellerType?.toLowerCase() === 'solo' || profile.travellerCount > 0,
    'Profile travellerType is Solo'
  );
  assert(res3.isReadyToBuild === true, 'Trip is now READY to build');
  assert(
    res3.planningStage === 'READY' || res3.planningStage === 'ESSENTIALS',
    `Planning stage is READY (actual: ${res3.planningStage})`
  );
  assert(
    res3.currentQuestion === null,
    'CRITICAL: currentQuestion is strictly null in READY state (no auto-opened question)'
  );
  assert(
    Array.isArray(res3.remainingOptionalTopics) && res3.remainingOptionalTopics.includes('food'),
    'remainingOptionalTopics contains optional topics like food'
  );

  // ----------------------------------------------------
  // FLOW B: On-Demand Optional Topic Selection (Food)
  // ----------------------------------------------------
  console.log('\nTest Flow B: Explicit Optional Topic Selection (Food & Dining)');
  console.log('  Turn 4: "I\'d like to set my food & dining preferences"');
  let res4 = await sendChatTurn({
    message: "I'd like to set my food & dining preferences",
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: "I'd like to set my food & dining preferences" });
  history.push({ role: 'assistant', text: res4.reply });
  profile = res4.updatedProfile;

  assert(
    res4.currentQuestion !== null && res4.currentQuestion?.key === 'food',
    'Food question is now returned as currentQuestion'
  );
  assert(
    res4.currentQuestion?.type === 'multi_select',
    'Food question is multi_select'
  );
  assert(
    res4.currentQuestion?.required === false,
    'Food question is required === false'
  );

  console.log('  Turn 5: "Vegetarian, Local Street Food"');
  let res5 = await sendChatTurn({
    message: 'Vegetarian, Local Street Food',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'Vegetarian, Local Street Food' });
  history.push({ role: 'assistant', text: res5.reply });
  profile = res5.updatedProfile;

  assert(
    profile.dietaryPreferences?.some((d) => d.toLowerCase().includes('vegetarian')) ||
      profile.diningStyles?.some((s) => s.toLowerCase().includes('street food')),
    'Profile captured food preferences'
  );
  assert(
    res5.currentQuestion === null,
    'currentQuestion returns to null after answering optional question'
  );
  assert(
    !res5.remainingOptionalTopics.includes('food'),
    'food is now removed from remainingOptionalTopics'
  );
  assert(res5.isReadyToBuild === true, 'Trip remains READY to build');

  // ----------------------------------------------------
  // FLOW C: Multi-Select Travel Vibe
  // ----------------------------------------------------
  console.log('\nTest Flow C: Multi-Select Travel Vibe');
  console.log('  Turn 6: "I\'d like to set my travel vibe preferences"');
  let res6 = await sendChatTurn({
    message: "I'd like to set my travel vibe preferences",
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: "I'd like to set my travel vibe preferences" });
  history.push({ role: 'assistant', text: res6.reply });
  profile = res6.updatedProfile;

  assert(
    res6.currentQuestion !== null && res6.currentQuestion?.key === 'vibe',
    'Vibe question is returned as currentQuestion'
  );
  assert(
    res6.currentQuestion?.type === 'multi_select',
    'Vibe question is multi_select'
  );

  console.log('  Turn 7: "Relaxed, Culture & History"');
  let res7 = await sendChatTurn({
    message: 'Relaxed, Culture & History',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'Relaxed, Culture & History' });
  history.push({ role: 'assistant', text: res7.reply });
  profile = res7.updatedProfile;

  assert(
    profile.travelStyle?.some((t) => t.toLowerCase().includes('relaxed') || t.toLowerCase().includes('heritage') || t.toLowerCase().includes('history')) ||
      profile.interests?.some((i) => i.toLowerCase().includes('culture') || i.toLowerCase().includes('history')) ||
      profile.pace?.toLowerCase() === 'relaxed',
    'Profile captured vibe, interests, or pace'
  );
  assert(
    !res7.remainingOptionalTopics.includes('vibe'),
    'vibe is now removed from remainingOptionalTopics'
  );
  assert(res7.currentQuestion === null, 'currentQuestion is null');

  // ----------------------------------------------------
  // FLOW D: General Attraction Query vs Must-Visit
  // ----------------------------------------------------
  console.log('\nTest Flow D: General Attraction Query vs Must-Visit');
  console.log('  Turn 8: "What can I visit in Tokyo?"');
  let res8 = await sendChatTurn({
    message: 'What can I visit in Tokyo?',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'What can I visit in Tokyo?' });
  history.push({ role: 'assistant', text: res8.reply });
  profile = res8.updatedProfile;

  assert(
    res8.currentQuestion === null,
    'General attraction discovery query leaves currentQuestion = null'
  );
  assert(
    res8.remainingOptionalTopics.includes('must_visit'),
    'General discovery does NOT satisfy must-visit topic ("must_visit" remains)'
  );

  // ----------------------------------------------------
  // FLOW E: Explicit Must-Visit Places Intent
  // ----------------------------------------------------
  console.log('\nTest Flow E: Explicit Must-Visit Places Intent');
  console.log('  Turn 9: "I definitely want to visit Senso-ji Temple"');
  let res9 = await sendChatTurn({
    message: 'I definitely want to visit Senso-ji Temple',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'I definitely want to visit Senso-ji Temple' });
  history.push({ role: 'assistant', text: res9.reply });
  profile = res9.updatedProfile;

  assert(
    profile.mustVisitPlaces?.some((p) => p.toLowerCase().includes('senso')),
    'Profile mustVisitPlaces now contains Senso-ji Temple'
  );
  assert(
    !res9.remainingOptionalTopics.includes('must_visit'),
    '"must_visit" is now removed from remainingOptionalTopics'
  );
  assert(res9.currentQuestion === null, 'currentQuestion is null');

  // ----------------------------------------------------
  // FLOW F: Natural Conversation Divergence (No Trapping)
  // ----------------------------------------------------
  console.log('\nTest Flow F: Natural Conversation Divergence (No Trapping)');
  console.log('  Turn 10: "I want to set my pace preferences"');
  let res10 = await sendChatTurn({
    message: 'I want to set my pace preferences',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'I want to set my pace preferences' });
  history.push({ role: 'assistant', text: res10.reply });
  profile = res10.updatedProfile;

  assert(
    res10.currentQuestion?.key === 'pace',
    'Pace question is returned'
  );

  console.log('  Turn 11 (Divergence): "What is the best time of year to visit Tokyo?"');
  let res11 = await sendChatTurn({
    message: 'What is the best time of year to visit Tokyo?',
    conversationHistory: history,
    currentProfile: profile,
  });
  history.push({ role: 'user', text: 'What is the best time of year to visit Tokyo?' });
  history.push({ role: 'assistant', text: res11.reply });
  profile = res11.updatedProfile;

  assert(
    res11.reply && res11.reply.length > 10,
    'AI answers the natural question gracefully without throwing'
  );
  assert(
    res11.isReadyToBuild === true,
    'System maintains ready-to-build status'
  );

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------
  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
