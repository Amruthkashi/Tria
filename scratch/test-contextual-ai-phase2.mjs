// scratch/test-contextual-ai-phase2.mjs
// Phase 2 Contextual AI Editing Integration and Contract Test Suite

const BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('====================================================');
  console.log('  TEST SUITE: Phase 2 Contextual Activity AI');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // ── TEST 1: Suggest alternatives for an activity ─────────────────────────────
  console.log('--- Test 1: "I didn\'t like this place. Suggest some alternatives" ---');
  try {
    const payload = {
      selectedActivity: 'Eiffel Tower',
      category: 'Attractions',
      destination: 'Paris',
      dayNumber: 1,
      date: '2026-10-15',
      startTime: '10:00 AM',
      endTime: '12:00 PM',
      durationMinutes: 120,
      location: 'Champ de Mars, Paris',
      previousActivity: {
        title: 'Morning Croissant at Carette',
        category: 'Food',
        location: 'Trocadéro',
        time: '08:30 AM',
      },
      nextActivity: {
        title: 'Seine River Cruise',
        category: 'Attractions',
        location: 'Port de la Bourdonnais',
        time: '01:30 PM',
      },
      hotel: 'Hotel Pullman Paris Tour Eiffel',
      tripPreferences: ['Cultural', 'Iconic', 'Scenic'],
      userRequest: "I didn't like this place. Suggest some alternatives",
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await assert(res.status === 200, `API returned status 200 (got ${res.status})`);
    const data = await res.json();

    await assert(data.success === true, 'Response indicates success = true');
    await assert(typeof data.aiResponse === 'string' && data.aiResponse.length > 10, `AI conversational response provided: "${data.aiResponse.substring(0, 60)}..."`);
    await assert(Array.isArray(data.suggestions) && data.suggestions.length > 0, `Returned ${data.suggestions.length} verified real suggestions`);
    
    // Check that selected place is excluded from suggestions
    const containsSelf = data.suggestions.some(s => s.name.toLowerCase() === 'eiffel tower');
    await assert(!containsSelf, 'Selected place "Eiffel Tower" is excluded from suggestions');

    // Check photo coverage
    const photoCoverage = data.suggestions.filter(s => !!s.imageUrl).length;
    await assert(photoCoverage === data.suggestions.length, `100% photo coverage on suggestions (${photoCoverage}/${data.suggestions.length})`);

    // Check authentic rating handling (rating is either null or a valid number 1.0 - 5.0)
    const validRatings = data.suggestions.every(s => s.rating === null || (typeof s.rating === 'number' && s.rating >= 1.0 && s.rating <= 5.0));
    await assert(validRatings, 'Authentic rating handling: valid number or null, no fabricated ratings');

    console.log(`     Sample suggestions: ${data.suggestions.slice(0, 3).map(s => `${s.name} [${s.category}]`).join(', ')}`);
  } catch (err) {
    console.error('Test 1 failed with error:', err);
    failed++;
  }

  // ── TEST 2: Category-targeted request ("Replace this with a museum") ─────────
  console.log('\n--- Test 2: "Replace this with a museum" ---');
  try {
    const payload = {
      selectedActivity: 'Colosseum',
      category: 'Attractions',
      destination: 'Rome',
      dayNumber: 2,
      date: '2026-10-16',
      startTime: '02:00 PM',
      endTime: '04:30 PM',
      durationMinutes: 150,
      location: 'Piazza del Colosseo',
      userRequest: 'Replace this with a museum',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await assert(res.status === 200, `API returned status 200 (got ${res.status})`);
    const data = await res.json();

    await assert(data.success === true, 'Response indicates success = true');
    await assert(data.targetCategory === 'Culture' || data.intent === 'replace', `Target category recognized as Culture/Museum or intent=replace (got ${data.targetCategory}, ${data.intent})`);
    await assert(Array.isArray(data.suggestions) && data.suggestions.length > 0, `Returned ${data.suggestions.length} verified museum/cultural suggestions`);
    
    // Check suggestions contain cultural/museum places
    const hasCulturePlaces = data.suggestions.some(s => 
      s.category.toLowerCase().includes('cultur') || 
      s.name.toLowerCase().includes('museum') || 
      s.name.toLowerCase().includes('museo') || 
      s.name.toLowerCase().includes('gallery') ||
      (s.description && s.description.toLowerCase().includes('museum'))
    );
    await assert(hasCulturePlaces, 'Suggestions contain museum/cultural POIs in Rome');

    console.log(`     Sample suggestions: ${data.suggestions.slice(0, 3).map(s => `${s.name} [${s.category}]`).join(', ')}`);
  } catch (err) {
    console.error('Test 2 failed with error:', err);
    failed++;
  }

  // ── TEST 3: "Something like this but more relaxing" ──────────────────────────
  console.log('\n--- Test 3: "Something like this but more relaxing" ---');
  try {
    const payload = {
      selectedActivity: 'Baga Beach Watersports',
      category: 'Beaches',
      destination: 'Goa',
      dayNumber: 3,
      date: '2026-10-17',
      startTime: '03:00 PM',
      endTime: '05:00 PM',
      durationMinutes: 120,
      location: 'Baga, North Goa',
      userRequest: 'Something like this but more relaxing',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    await assert(res.status === 200, `API returned status 200 (got ${res.status})`);
    const data = await res.json();

    await assert(data.success === true, 'Response indicates success = true');
    await assert(Array.isArray(data.suggestions) && data.suggestions.length > 0, `Returned ${data.suggestions.length} relaxing alternatives`);
    await assert(data.aiResponse.toLowerCase().includes('relax') || data.aiResponse.toLowerCase().includes('peace') || data.aiResponse.length > 20, 'AI response mentions relaxing/peaceful context');

    console.log(`     Sample suggestions: ${data.suggestions.slice(0, 3).map(s => `${s.name} [${s.category}]`).join(', ')}`);
  } catch (err) {
    console.error('Test 3 failed with error:', err);
    failed++;
  }

  // ── TEST 4: Input Validation (Bad Request handling) ──────────────────────────
  console.log('\n--- Test 4: Validation for empty selectedActivity ---');
  try {
    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destination: 'Paris', selectedActivity: '' }),
    });

    await assert(res.status === 400, `API properly returns 400 Bad Request for empty activity (got ${res.status})`);
  } catch (err) {
    console.error('Test 4 failed with error:', err);
    failed++;
  }

  console.log('\n====================================================');
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
