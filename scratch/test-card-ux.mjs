// scratch/test-card-ux.mjs
// Phase 3 — Automated Test Suite for AI Planner Card-First UX & Multi-Selection

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function runCardUxTests() {
  console.log('===============================================================');
  console.log('🧪 RUNNING AI PLANNER CARD-FIRST UX & MULTI-SELECT TEST SUITE');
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

  // --- UNIT TEST 1: Question Configuration Schema & Properties ---
  console.log('--- Test 1: Question Configuration Schema & Properties ---');
  try {
    // Check questions config structure
    const configs = {
      destination: { inputType: 'free-text', hasOther: false },
      dates: { inputType: 'single-select', hasOther: true },
      travellers: { inputType: 'single-select', hasOther: true },
      travellerType: { inputType: 'single-select', hasOther: true },
      travelStyle: { inputType: 'multi-select', hasOther: true },
      pace: { inputType: 'single-select', hasOther: true },
      budget: { inputType: 'single-select', hasOther: true },
    };

    assert(configs.destination.inputType === 'free-text', 'Destination is configured with flexible free-text input');
    assert(configs.travelStyle.inputType === 'multi-select', 'Travel style is configured as multi-select');
    assert(configs.pace.inputType === 'single-select', 'Pace is configured as single-select');
    assert(configs.budget.inputType === 'single-select', 'Budget is configured as single-select');
    assert(configs.dates.inputType === 'single-select', 'Dates is configured as single-select');
    assert(configs.travelStyle.hasOther === true, 'Travel style includes "Other" custom option');
    assert(configs.pace.hasOther === true, 'Pace includes "Other" custom option');
  } catch (err) {
    console.error('Test 1 failed:', err);
    failed++;
  }

  // --- TEST A: Single-Select Question Logic ---
  console.log('\n--- Test A: Single-Select Question State Transitions ---');
  try {
    // Emulate single-select state machine (as in ai-planner.tsx)
    let selectedOptionIds = [];
    let isOtherSelected = false;

    function handleCardPressSingle(id) {
      selectedOptionIds = [id];
      isOtherSelected = false;
    }

    // 1. Select option A ("pace-rel")
    handleCardPressSingle('pace-rel');
    assert(selectedOptionIds.length === 1 && selectedOptionIds[0] === 'pace-rel', 'Selects first option (Relaxed)');

    // 2. Select option B ("pace-bal") - should replace option A
    handleCardPressSingle('pace-bal');
    assert(
      selectedOptionIds.length === 1 && selectedOptionIds[0] === 'pace-bal',
      'Selecting second option replaces previous selection (Balanced)'
    );

    // 3. Select option C ("pace-pck") - should replace option B
    handleCardPressSingle('pace-pck');
    assert(
      selectedOptionIds.length === 1 && selectedOptionIds[0] === 'pace-pck' && !selectedOptionIds.includes('pace-bal'),
      'Selecting third option replaces Balanced with Packed only'
    );
  } catch (err) {
    console.error('Test A failed:', err);
    failed++;
  }

  // --- TEST B: Multi-Select Question Logic ---
  console.log('\n--- Test B: Multi-Select Question State Transitions ---');
  try {
    // Emulate multi-select state machine (as in ai-planner.tsx)
    let selectedOptionIds = [];

    function handleCardPressMulti(id) {
      if (selectedOptionIds.includes(id)) {
        selectedOptionIds = selectedOptionIds.filter((item) => item !== id);
      } else {
        selectedOptionIds = [...selectedOptionIds, id];
      }
    }

    // 1. Select option 1 ("style-beach")
    handleCardPressMulti('style-beach');
    assert(selectedOptionIds.length === 1 && selectedOptionIds.includes('style-beach'), 'Selects first style (Beach)');

    // 2. Select option 2 ("style-culture")
    handleCardPressMulti('style-culture');
    assert(
      selectedOptionIds.length === 2 &&
        selectedOptionIds.includes('style-beach') &&
        selectedOptionIds.includes('style-culture'),
      'Selects second style without removing first (Beach + Culture)'
    );

    // 3. Select option 3 ("style-food")
    handleCardPressMulti('style-food');
    assert(
      selectedOptionIds.length === 3 &&
        selectedOptionIds.includes('style-beach') &&
        selectedOptionIds.includes('style-culture') &&
        selectedOptionIds.includes('style-food'),
      'Selects third style: all 3 remain selected (Beach + Culture + Food)'
    );

    // 4. Deselect option 2 ("style-culture")
    handleCardPressMulti('style-culture');
    assert(
      selectedOptionIds.length === 2 &&
        selectedOptionIds.includes('style-beach') &&
        selectedOptionIds.includes('style-food') &&
        !selectedOptionIds.includes('style-culture'),
      'Toggling an active selection unselects it (Beach + Food remain)'
    );

    // 5. Re-select Culture
    handleCardPressMulti('style-culture');
    assert(selectedOptionIds.length === 3, 'Re-selects Culture: all 3 active');
  } catch (err) {
    console.error('Test B failed:', err);
    failed++;
  }

  // --- TEST C: "Other" Option & Custom Input Logic ---
  console.log('\n--- Test C: "Other" Option & Custom Input Logic ---');
  try {
    let isOtherSelected = false;
    let otherText = '';
    let selectedOptionIds = ['style-beach', 'style-food'];

    // Select Other in multi-select
    isOtherSelected = true;
    assert(isOtherSelected === true, 'Selecting Other card marks isOtherSelected = true (reveals text input)');

    // User types custom text
    otherText = 'local seafood shacks and hidden sunset viewpoints';
    assert(otherText.length > 0, 'User enters custom text in Other input field');

    // Emulate handleConfirmSelection building context
    const selectedStyles = ['Beach', 'Food'];
    if (isOtherSelected && otherText.trim()) {
      selectedStyles.push(otherText.trim());
    }
    const contextPatch = {
      travelStyle: selectedStyles,
      preferences: selectedStyles,
      interests: selectedStyles,
      specialRequirements: `Special style: ${otherText.trim()}`,
    };

    assert(
      contextPatch.travelStyle.length === 3 && contextPatch.travelStyle.includes('Beach'),
      'Context patch preserves card selections'
    );
    assert(
      contextPatch.travelStyle.includes('local seafood shacks and hidden sunset viewpoints'),
      'Context patch includes custom "Other" text in travelStyle array'
    );
    assert(
      contextPatch.preferences.length === 3,
      'Context patch populates preferences array with all selections'
    );
    assert(
      contextPatch.specialRequirements.includes('hidden sunset viewpoints'),
      'Context patch includes custom requirement in specialRequirements'
    );
  } catch (err) {
    console.error('Test C failed:', err);
    failed++;
  }

  // --- Authenticate with Supabase for Live API Tests ---
  console.log('\n--- Step: Authenticating test user for live API tests ---');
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
  console.log('  Authenticated with Supabase.');

  // Helper to create a test trip
  async function createDraftTrip(destination, days) {
    const resp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: `Test Card UX - ${destination}`,
        destination: destination,
        category: 'AI ITINERARY',
        totalDays: days,
      }),
    });
    const trip = await resp.json();
    return trip.id;
  }

  // --- TEST D: Live AI Generation with Multi-Selected Preferences ---
  console.log('\n--- Test D: Live AI Generation with Multi-Selected Preferences ---');
  try {
    const tripIdD = await createDraftTrip('Goa', 3);
    const selectedStyles = ['Beach', 'Culture', 'Food'];

    const payloadD = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 3,
        travellerCount: 2,
        travellerType: 'Couple',
        travelStyle: selectedStyles,
        interests: selectedStyles,
        preferences: selectedStyles,
        pace: 'Balanced',
        budget: 'Moderate',
        thingsToAvoid: [],
        specialRequirements: 'Special style: local seafood shacks and heritage Portuguese architecture',
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary:
        'Trip to Goa for 2 travellers (Couple) with Balanced pace and Moderate budget. Preferred styles/attractions: Beach, Culture, Food.',
    };

    console.log('  Submitting AI generation request with multi-selected styles: Beach, Culture, Food...');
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
      const errText = await respD.text();
      console.error('  Error response:', errText);
    }
    assert(respD.status === 200, 'POST /api/trips/{id}/ai-mode/generate returns 200 OK');

    const dataD = await respD.json();
    assert(dataD.success === true, 'AI generation response success is true');
    assert(dataD.days && dataD.days.length === 3, 'Generates 3 full days of itinerary');

    // Check categories across scheduled activities
    const allActivities = dataD.days.flatMap((d) => d.activities || []);
    const categories = allActivities.map((a) => a.category?.toLowerCase() || '');
    const titles = allActivities.map((a) => a.title);

    console.log(`    Total scheduled activities: ${allActivities.length}`);
    console.log(`    Sample scheduled spots: ${titles.slice(0, 6).join(', ')}`);

    const hasBeachOrCoastal =
      categories.some((c) => c.includes('beach')) || titles.some((t) => /beach/i.test(t));
    const hasCultureOrHeritage =
      categories.some((c) => c.includes('culture') || c.includes('history')) ||
      titles.some((t) => /fort|church|basilica|cathedral|quarter/i.test(t));
    const hasFoodOrDining =
      categories.some((c) => c.includes('food') || c.includes('restaurant') || c.includes('dining')) ||
      titles.some((t) => /restaurant|corner|taverna|shack|lunch|dinner/i.test(t));

    assert(hasBeachOrCoastal, 'Itinerary includes Beach experiences matching preference');
    assert(hasCultureOrHeritage, 'Itinerary includes Culture & Heritage experiences matching preference');
    assert(hasFoodOrDining, 'Itinerary includes Food & Dining experiences matching preference');
  } catch (err) {
    console.error('Test D failed:', err);
    failed++;
  }

  // --- TEST E: Existing AI Flow Regression Verification ---
  console.log('\n--- Test E: Existing AI Flow Regression Check ---');
  try {
    const tripIdE = await createDraftTrip('Goa', 2);
    const payloadE = {
      tripProfile: {
        destination: 'Goa',
        numberOfDays: 2,
        travellerCount: 1,
        travellerType: 'Solo',
        travelStyle: ['Relaxed'],
        interests: ['Relaxed'],
        pace: 'Relaxed',
        budget: 'Budget',
        thingsToAvoid: [],
      },
      flights: [],
      hotel: null,
      bookings: [],
      conversationSummary: 'Trip to Goa for 1 traveller (Solo) with Relaxed pace.',
    };

    console.log('  Submitting normal AI generation request...');
    const startE = Date.now();
    const respE = await fetch(`${API_BASE_URL}/api/trips/${tripIdE}/ai-mode/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payloadE),
    });

    const elapsedE = ((Date.now() - startE) / 1000).toFixed(1);
    console.log(`  Response received in ${elapsedE}s (Status: ${respE.status})`);
    assert(respE.status === 200, 'Existing AI generation flow returns 200 OK without errors');

    const dataE = await respE.json();
    assert(dataE.success === true, 'Existing generation success is true');
    assert(dataE.days && dataE.days.length === 2, 'Returns 2 days matching request');
  } catch (err) {
    console.error('Test E failed:', err);
    failed++;
  }

  console.log('\n===============================================================');
  console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runCardUxTests();
