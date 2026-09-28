// scratch/test-contextual-ai-phase4.mjs
// Phase 4 Verification Suite: Atomic Whole-Day Revalidation, Prioritized Dependent Updates, and No Synthetic Coordinates

const BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('=== PHASE 4 CONTEXTUAL AI & WHOLE-DAY REVALIDATION TESTS ===\n');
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

  // ── TEST 1: Health & Server Availability ─────────────────────────────────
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

  // ── TEST 2: Whole-Day Revalidation with Real Verified Dependent Dining ────
  // Target: Replace Bull Temple (act-temple) with Lalbagh Botanical Garden (blr-1).
  // Act-lunch is "Lunch near Bull Temple" with RelatedActivityId="act-temple".
  // Expectation:
  // - Act-temple replaced with Lalbagh Botanical Garden & Glass House.
  // - Act-lunch detected as dependent via Priority 1 (RelatedActivityId).
  // - PlaceDiscoveryService finds real verified POI "Mavalli Tiffin Room (MTR)" (blr-5) near Lalbagh.
  // - Act-lunch coordinates updated strictly to verified POI coordinates (12.9554, 77.5861).
  // - NO synthetic offset coordinates generated.
  // - All routes across the whole day recalculated.
  // - Non-overlapping chronological order maintained.
  console.log('\nTest 2: Whole-Day Revalidation with Verified Dependent Dining (Bengaluru)');
  try {
    const payload = {
      destination: 'Bengaluru',
      dayNumber: 1,
      targetActivityId: 'act-temple',
      selectedPlaceId: 'blr-1',
      replacementPlace: {
        id: 'blr-1',
        name: 'Lalbagh Botanical Garden & Glass House',
        category: 'Nature',
        location: 'Mavalli, Bengaluru',
        latitude: 12.9507,
        longitude: 77.5848,
        estimatedVisitDurationMinutes: 120,
        openingTime: '06:00',
        closingTime: '19:00',
        rating: 4.7,
        description: 'Historic 240-acre botanical haven with over 1,800 plant species.',
        imageUrl: 'https://images.unsplash.com/photo-lalbagh.jpg',
      },
      dayActivities: [
        {
          id: 'act-morning',
          title: "Tipu Sultan's Summer Palace",
          category: 'Culture',
          startTime: '09:30 AM',
          endTime: '10:30 AM',
          durationMinutes: 60,
          travelTimeMinutes: 0,
          location: 'Chamrajpet, Bengaluru',
          latitude: 12.9593,
          longitude: 77.5737,
          isFixed: false,
        },
        {
          id: 'act-temple',
          title: 'Bull Temple (Nandi Temple)',
          category: 'Religious',
          startTime: '11:00 AM',
          endTime: '12:00 PM',
          durationMinutes: 60,
          travelTimeMinutes: 15,
          location: 'Basavanagudi, Bengaluru',
          latitude: 12.9427,
          longitude: 77.5681,
          isFixed: false,
        },
        {
          id: 'act-lunch',
          title: 'Lunch near Bull Temple',
          category: 'Food',
          startTime: '12:15 PM',
          endTime: '01:15 PM',
          durationMinutes: 60,
          travelTimeMinutes: 10,
          location: 'Gandhi Bazaar, Basavanagudi',
          latitude: 12.9430,
          longitude: 77.5690,
          relatedActivityId: 'act-temple',
          isFixed: false,
        },
        {
          id: 'act-afternoon',
          title: 'Commercial Street & Brigade Road',
          category: 'Shopping',
          startTime: '02:00 PM',
          endTime: '04:00 PM',
          durationMinutes: 120,
          travelTimeMinutes: 25,
          location: 'Shivaji Nagar, Bengaluru',
          latitude: 12.9818,
          longitude: 77.6074,
          isFixed: false,
        },
      ],
      hotel: 'The Oberoi Bengaluru',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    assert(res.ok && data.success === true, 'Response status is 200 OK and success is true');
    assert(Array.isArray(data.updatedDayActivities), 'Returned updatedDayActivities array');
    assert(data.updatedDayActivities.length === 4, `All 4 day activities preserved in timeline (got ${data.updatedDayActivities.length})`);

    const replacedAct = data.updatedDayActivities.find((a) => a.id === 'act-temple');
    assert(replacedAct && replacedAct.title === 'Lalbagh Botanical Garden & Glass House', `Target activity replaced with Lalbagh (got '${replacedAct?.title}')`);
    assert(Math.abs(replacedAct.latitude - 12.9507) < 0.0001, `Target coordinates strictly match verified POI (lat: ${replacedAct?.latitude})`);

    // Check dependent lunch activity
    const depLunch = data.updatedDayActivities.find((a) => a.id === 'act-lunch');
    assert(depLunch !== undefined, 'Dependent lunch activity found in updated day activities');
    assert(Array.isArray(data.changedActivityIds) && data.changedActivityIds.includes('act-lunch'),
      `act-lunch reported in changedActivityIds: ${JSON.stringify(data.changedActivityIds)}`);

    // Crucial check: Authoritative coordinates from verified POI "Mavalli Tiffin Room (MTR)" (lat: 12.9554, lon: 77.5861)
    assert(depLunch && Math.abs(depLunch.latitude - 12.9554) < 0.0001,
      `Dependent lunch coordinates strictly match verified venue MTR (lat: ${depLunch?.latitude}, expected: 12.9554)`);
    assert(depLunch && Math.abs(depLunch.longitude - 77.5861) < 0.0001,
      `Dependent lunch longitude strictly matches verified venue MTR (lon: ${depLunch?.longitude}, expected: 77.5861)`);
    assert(depLunch && depLunch.title.includes('Mavalli Tiffin Room'),
      `Dependent lunch title updated with verified venue name: "${depLunch?.title}"`);

    // Check routing recalculation across the whole day
    assert(replacedAct.travelTimeMinutes !== undefined && replacedAct.travelTimeMinutes >= 0,
      `Replaced activity has recalculated travel time: ${replacedAct?.travelTimeMinutes} mins`);
    assert(depLunch.travelTimeMinutes !== undefined && depLunch.travelTimeMinutes >= 0,
      `Dependent lunch has recalculated travel time: ${depLunch?.travelTimeMinutes} mins`);

    // Check chronological order & non-overlap
    let chronological = true;
    for (let i = 0; i < data.updatedDayActivities.length - 1; i++) {
      const curr = data.updatedDayActivities[i];
      const next = data.updatedDayActivities[i + 1];
      const currEnd = parseTime(curr.endTime);
      const nextStart = parseTime(next.startTime);
      if (currEnd > nextStart) {
        chronological = false;
        console.error(`Overlap detected between ${curr.title} (${curr.endTime}) and ${next.title} (${next.startTime})`);
      }
    }
    assert(chronological, 'All activities across the whole day maintain strict non-overlapping chronological timeline');

  } catch (err) {
    assert(false, `Test 2 error: ${err.message}`);
  }

  // ── TEST 3: Minimum Necessary Timeline Shift (Slack Preservation) ─────────
  console.log('\nTest 3: Minimum Necessary Timeline Shift (Slack Preservation)');
  try {
    const payload = {
      destination: 'Goa',
      dayNumber: 2,
      targetActivityId: 'act-fort',
      selectedPlaceId: 'place-chapora',
      replacementPlace: {
        id: 'place-chapora',
        name: 'Chapora Fort',
        category: 'Fort',
        location: 'Chapora, Goa',
        latitude: 15.6062,
        longitude: 73.7380,
        estimatedVisitDurationMinutes: 60,
        openingTime: '08:00',
        closingTime: '18:00',
        rating: 4.5,
        description: 'Dil Chahta Hai famous cliff fort with sea views.',
      },
      dayActivities: [
        {
          id: 'act-breakfast',
          title: 'Anjuna Beach Shack Breakfast',
          category: 'Food',
          startTime: '08:30 AM',
          endTime: '09:45 AM',
          durationMinutes: 75,
          travelTimeMinutes: 0,
          latitude: 15.5800,
          longitude: 73.7430,
        },
        {
          id: 'act-fort',
          title: 'Old Aguada Fort',
          category: 'Fort',
          startTime: '10:15 AM',
          endTime: '11:45 AM',
          durationMinutes: 90,
          travelTimeMinutes: 30,
          latitude: 15.4920,
          longitude: 73.7737,
        },
        {
          id: 'act-afternoon-slack',
          title: 'Vagator Sunset & Chill',
          category: 'Beach',
          startTime: '04:00 PM',
          endTime: '06:30 PM',
          durationMinutes: 150,
          travelTimeMinutes: 45,
          latitude: 15.6028,
          longitude: 73.7336,
        },
      ],
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    assert(res.ok && data.success === true, 'Response status is 200 OK');

    const slackAct = data.updatedDayActivities.find((a) => a.id === 'act-afternoon-slack');
    assert(slackAct && slackAct.startTime === '04:00 PM',
      `Later activity with ample slack preserves its original start time (got: ${slackAct?.startTime}, expected: 04:00 PM)`);

  } catch (err) {
    assert(false, `Test 3 error: ${err.message}`);
  }

  // ── TEST 4: Atomic Protection — Collision with Fixed Activity ─────────────
  console.log('\nTest 4: Atomic Protection — Collision with Fixed Activity');
  try {
    const payload = {
      destination: 'London',
      dayNumber: 1,
      targetActivityId: 'act-walk',
      selectedPlaceId: 'place-windsor',
      replacementPlace: {
        id: 'place-windsor',
        name: 'Windsor Castle Day Trip',
        category: 'Palace',
        location: 'Windsor, UK',
        latitude: 51.4839,
        longitude: -0.6044,
        estimatedVisitDurationMinutes: 300,
        openingTime: '09:30',
        closingTime: '17:15',
      },
      dayActivities: [
        {
          id: 'act-walk',
          title: 'Morning Hyde Park Walk',
          startTime: '10:00 AM',
          endTime: '11:00 AM',
          durationMinutes: 60,
          latitude: 51.5074,
          longitude: -0.1657,
          isFixed: false,
        },
        {
          id: 'act-theater',
          title: 'West End Matinee Theater Show',
          category: 'Entertainment',
          startTime: '01:30 PM',
          endTime: '04:00 PM',
          durationMinutes: 150,
          latitude: 51.5115,
          longitude: -0.1301,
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
    assert(data.success === false, `Atomic safety rejected replacement colliding with fixed activity (success: ${data.success})`);
    assert((data.warnings && data.warnings.length > 0) || !!data.errorMessage,
      `Warning message returned explaining conflict: "${data.warnings?.[0] || data.errorMessage}"`);

  } catch (err) {
    assert(false, `Test 4 error: ${err.message}`);
  }

  // ── TEST 5: Atomic Protection — Past 11:00 PM Day End Cutoff ───────────────
  console.log('\nTest 5: Atomic Protection — Past 11:00 PM Cutoff');
  try {
    const payload = {
      destination: 'Tokyo',
      dayNumber: 1,
      targetActivityId: 'act-evening',
      selectedPlaceId: 'place-onsen',
      replacementPlace: {
        id: 'place-onsen',
        name: 'Mount Fuji Onsen Excursion',
        category: 'Nature',
        location: 'Mount Fuji, Shizuoka Prefecture, Japan',
        estimatedVisitDurationMinutes: 360,
        latitude: 35.3606,
        longitude: 138.7274,
      },
      dayActivities: [
        {
          id: 'act-evening',
          title: 'Shinjuku Night Stroll',
          startTime: '08:00 PM',
          endTime: '09:30 PM',
          durationMinutes: 90,
          latitude: 35.6938,
          longitude: 139.7036,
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
    assert(data.success === false, `Atomic safety rejected replacement exceeding 11:00 PM cutoff (success: ${data.success})`);
  } catch (err) {
    assert(false, `Test 5 error: ${err.message}`);
  }

  // ── TEST 6: REGRESSION: NO Synthetic Coordinates When Dependent Venue Unverified ────
  // When replacing an activity with a remote venue where no verified dining exists within 7.5km,
  // and the dependent activity cannot remain geographically/contextually valid,
  // the system must:
  // 1. NOT invent synthetic coordinates (e.g. +0.0012 or 200m offset).
  // 2. NOT invent a fake restaurant name.
  // 3. Safely reject the replacement with success: false and a clear warning/explanation.
  // 4. Leave original day activities untouched.
  console.log('\nTest 6: REGRESSION — Zero Synthetic Coordinates When Dependent Venue Unverified');
  try {
    const originalLat = 28.5355;
    const originalLon = 77.3910;
    const targetRemoteLat = 28.9800; // 50km away
    const targetRemoteLon = 77.9500;

    const payload = {
      destination: 'RemoteDestination',
      dayNumber: 1,
      targetActivityId: 'act-anchor',
      selectedPlaceId: 'place-remote',
      replacementPlace: {
        id: 'place-remote',
        name: 'Remote Mountain Peak Lookout',
        category: 'Nature',
        location: 'Isolated Mountain Range, Remote Area',
        latitude: targetRemoteLat,
        longitude: targetRemoteLon,
        estimatedVisitDurationMinutes: 90,
        openingTime: '08:00',
        closingTime: '18:00',
      },
      dayActivities: [
        {
          id: 'act-anchor',
          title: 'Central City Monument',
          category: 'Attractions',
          startTime: '10:00 AM',
          endTime: '11:30 AM',
          durationMinutes: 90,
          latitude: originalLat,
          longitude: originalLon,
          isFixed: false,
        },
        {
          id: 'act-dependent-lunch',
          title: 'Lunch near Central City Monument',
          category: 'Food',
          startTime: '11:45 AM',
          endTime: '12:45 PM',
          durationMinutes: 60,
          latitude: originalLat,
          longitude: originalLon,
          relatedActivityId: 'act-anchor',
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
    assert(data.success === false, 'Safely rejected replacement when no verified nearby venue exists (success: false)');
    assert(data.errorMessage && data.errorMessage.includes('no verified dining venue was found'),
      `Clear error explaining why replacement was rejected: "${data.errorMessage}"`);

    // Verify NO synthetic coordinate offsets exist anywhere in the response
    const hasSyntheticLat = (data.updatedDayActivities || []).some(
      (a) => Math.abs(a.latitude - (targetRemoteLat + 0.0012)) < 0.00001 || Math.abs(a.latitude - (targetRemoteLat + 0.0005)) < 0.00001
    );
    assert(!hasSyntheticLat, 'No synthetic coordinate offsets (+0.0012 or +0.0005) were generated');

    // Original activities remain untouched
    const untouchedLunch = data.updatedDayActivities?.find((a) => a.id === 'act-dependent-lunch');
    assert(untouchedLunch && untouchedLunch.latitude === originalLat && untouchedLunch.longitude === originalLon,
      'Original activity coordinates preserved untouched (zero artificial drift)');

  } catch (err) {
    assert(false, `Test 6 error: ${err.message}`);
  }

  // ── TEST 7: Geographically Valid Dependent Venue Retains Known Coordinates ───
  // When an activity is replaced by a nearby place (< 2.5km away) and existing dining
  // has known coordinates and does not hardcode the old place name,
  // it remains geographically valid and keeps its exact existing coordinates without modification.
  console.log('\nTest 7: Geographically Valid Dependent Venue Retains Exact Known Coordinates');
  try {
    const knownLunchLat = 15.5786;
    const knownLunchLon = 73.7411;

    const payload = {
      destination: 'Goa',
      dayNumber: 1,
      targetActivityId: 'act-target-beach',
      selectedPlaceId: 'goa-8',
      replacementPlace: {
        id: 'goa-8',
        name: 'Vagator Beach & Sunsets',
        category: 'Beaches',
        location: 'Vagator, North Goa',
        latitude: 15.5986,
        longitude: 73.7381,
        estimatedVisitDurationMinutes: 120,
        openingTime: '06:00',
        closingTime: '22:00',
      },
      dayActivities: [
        {
          id: 'act-target-beach',
          title: 'Anjuna Beach & Flea Market',
          category: 'Beaches',
          startTime: '10:00 AM',
          endTime: '12:00 PM',
          durationMinutes: 120,
          latitude: 15.5818,
          longitude: 73.7431,
          isFixed: false,
        },
        {
          id: 'act-coastal-lunch',
          title: 'Curlies Beach Shack & Sunset Deck',
          placeId: 'goa-32',
          category: 'Food',
          startTime: '12:30 PM',
          endTime: '01:30 PM',
          durationMinutes: 60,
          latitude: knownLunchLat, // 1.8km from Vagator Beach (< 2.5km)
          longitude: knownLunchLon,
          relatedActivityId: 'act-target-beach',
          isFixed: false,
        },
        {
          id: 'act-thalassa',
          placeId: 'goa-12',
          title: 'Thalassa Greek Taverna',
          category: 'Food',
          startTime: '02:00 PM',
          endTime: '03:30 PM',
          durationMinutes: 90,
          latitude: 15.6172,
          longitude: 73.7494,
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
    assert(res.ok && data.success === true, 'Response status is 200 OK');

    const retainedLunch = data.updatedDayActivities.find((a) => a.id === 'act-coastal-lunch');
    assert(retainedLunch && retainedLunch.latitude === knownLunchLat && retainedLunch.longitude === knownLunchLon,
      `Known activity coordinates strictly retained without synthetic offset (lat: ${retainedLunch?.latitude}, lon: ${retainedLunch?.longitude})`);

  } catch (err) {
    assert(false, `Test 7 error: ${err.message}`);
  }

  console.log(`\n========================================`);
  console.log(`Phase 4 Test Results: ${passed} passed, ${failed} failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

function parseTime(t) {
  if (!t) return 0;
  const match = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return 0;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = (match[3] || '').toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

runTests();
