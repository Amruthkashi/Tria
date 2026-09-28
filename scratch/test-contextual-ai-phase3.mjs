// scratch/test-contextual-ai-phase3.mjs
// Phase 3 Verification Suite: Contextual AI Activity Replacement & Timeline Recalculation

const BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('=== PHASE 3 CONTEXTUAL AI ACTIVITY REPLACEMENT TESTS ===\n');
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

  // ── TEST 1: Health / Server Check ─────────────────────────────────────────
  console.log('Test 1: Health & Server Availability');
  try {
    const res = await fetch(`${BASE_URL}/api/health/db`);
    const data = await res.json();
    assert(res.ok && data.status === 'Healthy', `Backend server is healthy and responding (Database: ${data.database})`);
  } catch (err) {
    assert(false, `Backend connection failed: ${err.message}`);
    console.error('Aborting tests due to server connection failure.');
    process.exit(1);
  }

  // ── TEST 2: Successful Activity Replacement with Timeline Recalculation ────
  console.log('\nTest 2: Replace Activity & Recalculate Timeline (Paris)');
  try {
    const payload = {
      destination: 'Paris',
      dayNumber: 1,
      targetActivityId: 'act-2',
      selectedPlaceId: 'place-louvre',
      replacementPlace: {
        id: 'place-louvre',
        name: 'Louvre Museum',
        category: 'Museum',
        location: 'Rue de Rivoli, 75001 Paris, France',
        latitude: 48.8606,
        longitude: 2.3376,
        estimatedVisitDurationMinutes: 120,
        openingTime: '09:00',
        closingTime: '18:00',
        rating: 4.8,
        description: 'World famous art museum housing the Mona Lisa.',
        imageUrl: 'https://images.unsplash.com/photo-louvre.jpg',
      },
      dayActivities: [
        {
          id: 'act-1',
          title: 'Café de Flore Breakfast',
          category: 'Dining',
          startTime: '09:00 AM',
          endTime: '10:15 AM',
          durationMinutes: 75,
          travelTimeMinutes: 0,
          location: '172 Boulevard Saint-Germain, Paris',
          latitude: 48.8542,
          longitude: 2.3331,
          isFixed: true,
        },
        {
          id: 'act-2',
          title: 'Generic Old Gallery',
          category: 'Art',
          startTime: '10:30 AM',
          endTime: '11:45 AM',
          durationMinutes: 75,
          travelTimeMinutes: 15,
          location: 'Somewhere in Paris',
          latitude: 48.8550,
          longitude: 2.3350,
          isFixed: false,
        },
        {
          id: 'act-3',
          title: 'Tuileries Garden Walk',
          category: 'Nature',
          startTime: '12:00 PM',
          endTime: '01:00 PM',
          durationMinutes: 60,
          travelTimeMinutes: 15,
          location: 'Tuileries Garden, Paris',
          latitude: 48.8635,
          longitude: 2.3270,
          isFixed: false,
        },
      ],
      hotel: 'Hotel Regina Louvre',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    assert(res.ok && data.success === true, 'Replacement API returns success: true');
    assert(data.targetActivityId === 'act-2', 'TargetActivityId matches act-2');
    assert(data.replacedActivity && data.replacedActivity.title === 'Louvre Museum', 'Replaced activity has authoritative title "Louvre Museum"');
    assert(data.replacedActivity.category === 'Museum', 'Replaced activity category updated to "Museum"');
    assert(data.replacedActivity.durationMinutes === 120, 'Duration updated to 120 minutes from authoritative place');
    assert(data.replacedActivity.latitude === 48.8606 && data.replacedActivity.longitude === 2.3376, 'Coordinates updated accurately');
    assert(data.updatedDayActivities && data.updatedDayActivities.length === 3, 'Preserves exact count of 3 activities');

    const act3 = data.updatedDayActivities.find((a) => a.id === 'act-3');
    assert(act3 != null, 'Subsequent activity act-3 exists in updated activities');
    console.log(`    ℹ️ act-2 times: ${data.replacedActivity.startTime} - ${data.replacedActivity.endTime}`);
    console.log(`    ℹ️ act-3 updated times: ${act3?.startTime} - ${act3?.endTime}`);
    assert(data.timesShifted === true, 'TimesShifted is marked true due to ripple adjustment');
    assert(data.explanation && data.explanation.length > 0, `Explanation provided: "${data.explanation}"`);
  } catch (err) {
    assert(false, `Test 2 error: ${err.message}`);
  }

  // ── TEST 3: Zero Invented Data / Authoritative Preservation ───────────────
  console.log('\nTest 3: Authoritative Place Metadata Verification');
  try {
    const payload = {
      destination: 'Tokyo',
      dayNumber: 2,
      targetActivityId: 'act-tokyo-1',
      selectedPlaceId: 'place-sensoji',
      replacementPlace: {
        id: 'place-sensoji',
        name: 'Sensō-ji Temple',
        category: 'Temple',
        location: '2 Chome-3-1 Asakusa, Taito City, Tokyo',
        latitude: 35.7148,
        longitude: 139.7967,
        estimatedVisitDurationMinutes: 90,
        openingTime: '06:00',
        closingTime: '17:00',
        rating: 4.7,
        description: 'Ancient Buddhist temple located in Asakusa.',
        imageUrl: 'https://images.unsplash.com/sensoji.jpg',
      },
      dayActivities: [
        {
          id: 'act-tokyo-1',
          title: 'Old Tokyo Sight',
          category: 'Sightseeing',
          startTime: '10:00 AM',
          endTime: '11:00 AM',
          durationMinutes: 60,
          travelTimeMinutes: 0,
          location: 'Tokyo',
          isFixed: false,
        },
      ],
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    console.log(`    ℹ️ Replaced notes: "${data.replacedActivity?.notes}"`);
    assert(res.ok && data.success === true, 'Tokyo activity replaced successfully');
    assert(data.replacedActivity.imageUrl === 'https://images.unsplash.com/sensoji.jpg', 'Authoritative image preserved');
    assert(data.replacedActivity.description === 'Ancient Buddhist temple located in Asakusa.', 'Authoritative description preserved');
    assert(
      data.replacedActivity.notes && data.replacedActivity.notes.includes('4.7'),
      'Rating preserved in notes/metadata'
    );
  } catch (err) {
    assert(false, `Test 3 error: ${err.message}`);
  }

  // ── TEST 4: Collision / Fixed Activity Conflict Handling ──────────────────
  console.log('\nTest 4: Safety Rejection on Fixed Activity Overlap');
  try {
    const payload = {
      destination: 'London',
      dayNumber: 1,
      targetActivityId: 'act-flex',
      selectedPlaceId: 'place-giant-tour',
      replacementPlace: {
        id: 'place-giant-tour',
        name: 'All-Day Royal Palace Tour',
        category: 'Tour',
        location: 'London',
        latitude: 51.5014,
        longitude: -0.1419,
        estimatedVisitDurationMinutes: 300,
        openingTime: '09:00',
        closingTime: '18:00',
      },
      dayActivities: [
        {
          id: 'act-flex',
          title: 'Quick Stroll',
          category: 'Walking',
          startTime: '11:00 AM',
          endTime: '11:45 AM',
          durationMinutes: 45,
          travelTimeMinutes: 0,
          isFixed: false,
        },
        {
          id: 'act-fixed-booking',
          title: 'Fixed VIP Tea Time at The Ritz (Non-negotiable)',
          category: 'Dining',
          startTime: '01:00 PM',
          endTime: '02:30 PM',
          durationMinutes: 90,
          travelTimeMinutes: 15,
          isFixed: true,
        },
      ],
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    console.log(`    ℹ️ Response status: ${res.status}, success: ${data.success}, error: "${data.errorMessage}"`);
    assert(data.success === false, 'Safely rejects replacement when fixed activity collision occurs');
    assert(data.errorMessage && data.errorMessage.length > 0, 'Clear explanation message returned to user');
  } catch (err) {
    assert(false, `Test 4 error: ${err.message}`);
  }

  // ── TEST 5: Out of Bounds Destination Rejection ───────────────────────────
  console.log('\nTest 5: Geographic Bounds Enforcement');
  try {
    const payload = {
      destination: 'Paris',
      dayNumber: 1,
      targetActivityId: 'act-paris',
      selectedPlaceId: 'place-statue-liberty',
      replacementPlace: {
        id: 'place-statue-liberty',
        name: 'Statue of Liberty',
        category: 'Attraction',
        location: 'New York, USA',
        latitude: 40.6892,
        longitude: -74.0445,
        estimatedVisitDurationMinutes: 120,
      },
      dayActivities: [
        {
          id: 'act-paris',
          title: 'Montmartre Walk',
          category: 'Attraction',
          startTime: '10:00 AM',
          endTime: '11:30 AM',
          durationMinutes: 90,
          travelTimeMinutes: 0,
          isFixed: false,
        },
      ],
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    assert(data.success === false, 'Safely rejects place outside destination geographic anchor');
    assert(
      data.errorMessage && (data.errorMessage.includes('outside') || data.errorMessage.includes('too far')),
      `Clear geo error returned: "${data.errorMessage}"`
    );
  } catch (err) {
    assert(false, `Test 5 error: ${err.message}`);
  }

  // ── TEST SUMMARY ──────────────────────────────────────────────────────────
  console.log('\n======================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
