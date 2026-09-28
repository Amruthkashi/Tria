// scratch/test-conversational-ux-fixes.mjs
// Verification of Conversational AI UX fixes:
// 1. Destination Cards — Never Show Empty Photo Area
// 2. Trip Duration — Support Both Dates and Number of Days
// 3. Traveller Type Options — Fix Labels
// 4. Verification of Flow A (Dates) & Flow B (Days only) reaching READY state
// 5. Normal User vs Travel Agent completion flow preservation

import { readFileSync } from 'fs';
import { join } from 'path';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const BASE_URL = 'http://localhost:5013';

async function getAuthHeaders() {
  const userResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  if (!userResp.ok) {
    throw new Error(`Failed to login with Supabase: ${await userResp.text()}`);
  }
  const userAuth = await userResp.json();
  const token = userAuth.access_token;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  await fetch(`${BASE_URL}/api/auth/sync`, { method: 'POST', headers });
  return headers;
}

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('RUNNING CONVERSATIONAL AI UX FIXES VERIFICATION');
  console.log('================================================================\n');

  const headers = await getAuthHeaders();

  // -------------------------------------------------------------------------
  // TEST 1: Destination Cards have images (both suggestions and currentQuestion)
  // -------------------------------------------------------------------------
  console.log('----------------------------------------------------------------');
  console.log('TEST 1: Destination Suggestion Cards & Question Option Images');
  console.log('----------------------------------------------------------------');

  const destRes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'Can you recommend some top destinations in Japan?',
      currentProfile: { destination: '', numberOfDays: 0, travellerCount: 1 },
      conversationHistory: []
    })
  });
  assert(destRes.ok, `Destination chat request succeeded (${destRes.status})`);
  const destData = await destRes.json();

  const destCards = (destData.suggestions || []).filter(s => s.category === 'destination' && s.type === 'card');
  console.log(`  Found ${destCards.length} destination suggestion cards`);
  assert(destCards.length > 0, 'Destination suggestion cards returned for prompt');
  
  let allDestCardsHaveImages = true;
  for (const c of destCards) {
    if (!c.imageUrl || c.imageUrl.trim() === '') {
      allDestCardsHaveImages = false;
      console.log(`    Missing imageUrl on card: ${c.label || c.value}`);
    } else {
      console.log(`    [Card] ${c.label || c.value}: ${c.imageUrl.substring(0, 55)}...`);
    }
  }
  assert(allDestCardsHaveImages, 'All destination suggestion cards have non-empty imageUrl');

  // Check currentQuestion if it is destination_cards
  if (destData.currentQuestion && destData.currentQuestion.type === 'destination_cards') {
    const opts = destData.currentQuestion.options || [];
    console.log(`  CurrentQuestion destination_cards has ${opts.length} options`);
    let allOptsHaveImages = true;
    for (const opt of opts) {
      if (!opt.imageUrl || opt.imageUrl.trim() === '') {
        allOptsHaveImages = false;
        console.log(`    Missing imageUrl on question option: ${opt.label}`);
      } else {
        console.log(`    [Option] ${opt.label}: ${opt.imageUrl.substring(0, 55)}...`);
      }
    }
    assert(allOptsHaveImages, 'All destination_cards question options have non-empty imageUrl');
  }

  // -------------------------------------------------------------------------
  // TEST 2: Duration Question Offers Both Dates & Number of Days
  // -------------------------------------------------------------------------
  console.log('\n----------------------------------------------------------------');
  console.log('TEST 2: Duration Question Options (Select Dates + Day options)');
  console.log('----------------------------------------------------------------');

  const durRes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'I want to visit Tokyo',
      currentProfile: { destination: '', numberOfDays: 0, travellerCount: 1 },
      conversationHistory: []
    })
  });
  assert(durRes.ok, `Duration request succeeded (${durRes.status})`);
  const durData = await durRes.json();

  const durQuestion = durData.currentQuestion;
  assert(!!durQuestion, 'Current question exists for duration stage');
  console.log(`  Question text: "${durQuestion?.question}"`);
  console.log(`  Question type: "${durQuestion?.type}"`);

  const durOptions = durQuestion?.options || [];
  console.log('  Duration options:');
  for (const opt of durOptions) {
    console.log(`    - label: "${opt.label}", value: "${opt.value}", icon: "${opt.icon || ''}"`);
  }

  const hasCalendarOption = durOptions.some(o => o.value === 'action:open_calendar' || o.label.toLowerCase().includes('date'));
  const hasDayOptions = durOptions.some(o => /\d+\s*days?/i.test(o.label) || /\d+\s*days?/i.test(o.value));
  assert(hasCalendarOption, 'Duration question contains "Select Dates" action option');
  assert(hasDayOptions, 'Duration question contains number-of-days options (e.g. 3 days, 5 days, 7 days)');

  // -------------------------------------------------------------------------
  // TEST 3: Flow A — Exact Trip Dates (Start Date + End Date)
  // -------------------------------------------------------------------------
  console.log('\n----------------------------------------------------------------');
  console.log('TEST 3: Flow A — Exact Trip Dates Extraction & Advancement');
  console.log('----------------------------------------------------------------');

  const flowARes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: '2026-10-10 to 2026-10-14',
      currentProfile: { destination: 'Tokyo', numberOfDays: 0, travellerCount: 1 },
      conversationHistory: [
        { role: 'user', content: 'I want to visit Tokyo' },
        { role: 'assistant', content: durData.reply }
      ]
    })
  });
  assert(flowARes.ok, `Flow A date selection succeeded (${flowARes.status})`);
  const flowAData = await flowARes.json();
  const profileA = flowAData.updatedProfile;

  console.log('  Updated Profile Flow A:');
  console.log(`    destination: ${profileA?.destination}`);
  console.log(`    startDate: ${profileA?.startDate}`);
  console.log(`    endDate: ${profileA?.endDate}`);
  console.log(`    numberOfDays: ${profileA?.numberOfDays}`);

  assert(profileA?.startDate === '2026-10-10', 'Flow A extracted startDate = "2026-10-10"');
  assert(profileA?.endDate === '2026-10-14', 'Flow A extracted endDate = "2026-10-14"');
  assert(profileA?.numberOfDays === 5, 'Flow A computed numberOfDays = 5 (Oct 10 to Oct 14 inclusive)');

  // Next question should be Traveller Type
  const travQuestionA = flowAData.currentQuestion;
  assert(!!travQuestionA, 'Next current question exists (Traveller Type)');
  console.log(`  Traveller Question: "${travQuestionA?.question}"`);
  
  const travOptsA = travQuestionA?.options || [];
  console.log('  Traveller Type options:');
  for (const opt of travOptsA) {
    console.log(`    - label: "${opt.label}", value: "${opt.value}", icon: "${opt.icon || ''}"`);
  }

  // Verify labels do NOT have "user Solo", "heart Couple", etc.
  const hasMalformedLabels = travOptsA.some(o => /^(user|heart|home|users|user-plus)\s+/i.test(o.label));
  assert(!hasMalformedLabels, 'Traveller type options do NOT contain raw icon name prefixes in label');
  const hasCleanLabels = travOptsA.some(o => o.label === 'Solo') &&
                         travOptsA.some(o => o.label === 'Couple') &&
                         travOptsA.some(o => o.label === 'Family');
  assert(hasCleanLabels, 'Traveller type options have clean labels: Solo, Couple, Family, etc.');

  // Now complete Flow A with Traveller Type "Couple"
  console.log('\n  Completing Flow A with "Couple"...');
  const flowAFinishRes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'Couple',
      currentProfile: profileA,
      conversationHistory: [
        { role: 'user', content: 'I want to visit Tokyo' },
        { role: 'assistant', content: durData.reply },
        { role: 'user', content: '2026-10-10 to 2026-10-14' },
        { role: 'assistant', content: flowAData.reply }
      ]
    })
  });
  assert(flowAFinishRes.ok, `Flow A completion request succeeded`);
  const flowAFinishData = await flowAFinishRes.json();
  console.log(`  Flow A Readiness: score=${flowAFinishData.readinessScore}%, isReady=${flowAFinishData.isReadyToBuild}`);
  assert(flowAFinishData.isReadyToBuild === true, 'Flow A (with exact dates) achieved isReadyToBuild = true');
  assert(flowAFinishData.readinessScore === 100, 'Flow A achieved readinessScore = 100%');

  // -------------------------------------------------------------------------
  // TEST 4: Flow B — Number of Days Only (No Dates)
  // -------------------------------------------------------------------------
  console.log('\n----------------------------------------------------------------');
  console.log('TEST 4: Flow B — Number of Days Only (Duration without dates)');
  console.log('----------------------------------------------------------------');

  const flowBRes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: '5 days',
      currentProfile: { destination: 'Paris', numberOfDays: 0, travellerCount: 1 },
      conversationHistory: [
        { role: 'user', content: 'I want to go to Paris' },
        { role: 'assistant', content: 'How long do you plan to stay?' }
      ]
    })
  });
  assert(flowBRes.ok, `Flow B duration request succeeded (${flowBRes.status})`);
  const flowBData = await flowBRes.json();
  const profileB = flowBData.updatedProfile;

  console.log('  Updated Profile Flow B:');
  console.log(`    destination: ${profileB?.destination}`);
  console.log(`    startDate: ${profileB?.startDate}`);
  console.log(`    endDate: ${profileB?.endDate}`);
  console.log(`    numberOfDays: ${profileB?.numberOfDays}`);

  assert(profileB?.numberOfDays === 5, 'Flow B extracted numberOfDays = 5');
  assert(!profileB?.startDate, 'Flow B startDate remains null/empty');
  assert(!profileB?.endDate, 'Flow B endDate remains null/empty');

  // Traveller question presented
  const travQuestionB = flowBData.currentQuestion;
  assert(!!travQuestionB, 'Flow B presented Traveller Type question');

  // Now complete Flow B with Traveller Type "Solo"
  console.log('\n  Completing Flow B with "Solo"...');
  const flowBFinishRes = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'Solo',
      currentProfile: profileB,
      conversationHistory: [
        { role: 'user', content: 'I want to go to Paris' },
        { role: 'assistant', content: 'How long do you plan to stay?' },
        { role: 'user', content: '5 days' },
        { role: 'assistant', content: flowBData.reply }
      ]
    })
  });
  assert(flowBFinishRes.ok, `Flow B completion request succeeded`);
  const flowBFinishData = await flowBFinishRes.json();
  console.log(`  Flow B Readiness: score=${flowBFinishData.readinessScore}%, isReady=${flowBFinishData.isReadyToBuild}`);
  assert(flowBFinishData.isReadyToBuild === true, 'Flow B (duration only) achieved isReadyToBuild = true');
  assert(flowBFinishData.readinessScore === 100, 'Flow B achieved readinessScore = 100%');

  // -------------------------------------------------------------------------
  // TEST 5: Frontend Code & Role Flow Integrity
  // -------------------------------------------------------------------------
  console.log('\n----------------------------------------------------------------');
  console.log('TEST 5: Frontend Component & Role Integrity Verification');
  console.log('----------------------------------------------------------------');

  const plannerCode = readFileSync(join(process.cwd(), 'src/app/ai-planner.tsx'), 'utf8');

  // Verify DestinationCardImage component is used for destination cards
  assert(
    plannerCode.includes('<DestinationCardImage') &&
    plannerCode.includes('function DestinationCardImage'),
    'ai-planner.tsx implements and renders <DestinationCardImage>'
  );

  // Verify no map-pin placeholder is used for destination cards
  assert(
    !plannerCode.includes('styles.suggestionCardPlaceholder'),
    'ai-planner.tsx has eliminated styles.suggestionCardPlaceholder'
  );

  // Verify fallback image functions are used
  assert(
    plannerCode.includes('getDestinationCoverImage'),
    'ai-planner.tsx uses getDestinationCoverImage fallback hierarchy'
  );

  // Verify CalendarPickerModal is imported and used
  assert(
    plannerCode.includes('CalendarPickerModal') &&
    plannerCode.includes('datePickerVisible') &&
    plannerCode.includes('setDatePickerVisible'),
    'ai-planner.tsx integrates CalendarPickerModal with datePickerVisible state'
  );

  // Verify action:open_calendar handling
  assert(
    plannerCode.includes("item.value === 'action:open_calendar'") ||
    plannerCode.includes("opt.value === 'action:open_calendar'"),
    'ai-planner.tsx intercepts action:open_calendar to trigger calendar picker'
  );

  // Verify cleanOptionLabel and renderOptionIcon
  assert(
    plannerCode.includes('cleanOptionLabel') &&
    plannerCode.includes('renderOptionIcon'),
    'ai-planner.tsx includes cleanOptionLabel and renderOptionIcon helper functions'
  );

  // Verify role-based completion flow in draft-preview.tsx
  const draftCode = readFileSync(join(process.cwd(), 'src/app/draft-preview.tsx'), 'utf8');
  assert(
    draftCode.includes('handleNormalUserAddToMyTrips') &&
    draftCode.includes('executeNormalUserAddToMyTrips') &&
    draftCode.includes('setNormalUserDatePickerVisible(true)') &&
    draftCode.includes('Add to My Trips'),
    'draft-preview.tsx preserves Normal User "Add to My Trips" with date collection before save'
  );

  assert(
    draftCode.includes('handleOpenPublishModal') &&
    draftCode.includes('handleConfirmPublish') &&
    draftCode.includes('Publish Package'),
    'draft-preview.tsx preserves Travel Agent "Publish Package" flow'
  );

  console.log('\n================================================================');
  console.log(`VERIFICATION SUMMARY: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('================================================================');

  if (passedTests === totalTests) {
    console.log('\n🎉 ALL CONVERSATIONAL AI UX FIXES VERIFIED SUCCESSFULLY!\n');
    process.exit(0);
  } else {
    console.error(`\n❌ ${totalTests - passedTests} TESTS FAILED\n`);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
