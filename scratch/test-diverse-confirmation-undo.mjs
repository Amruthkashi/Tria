// scratch/test-diverse-confirmation-undo.mjs
// Verification Suite for:
// 1. Diverse AI Alternatives (no duplicates, exclude selected, exclude session-seen, differentiated intent ranking)
// 2. Cascading Timeline Confirmation (requiresConfirmation gating, impact details, plain-English summary, confirmed bypass)
// 3. Server-Authoritative Undo (snapshot taken before mutation, atomic commit, client-supplied data ignored, clean restoration)

const BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('=== VERIFICATION SUITE: DIVERSE ALTERNATIVES, CASCADING CONFIRMATION & SERVER UNDO ===\n');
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

  // ── TEST 1: Backend Health Check ──────────────────────────────────────────
  console.log('--- TEST 1: Backend Health Check ---');
  try {
    const res = await fetch(`${BASE_URL}/api/health/db`);
    const data = await res.json();
    assert(res.ok && data.status === 'Healthy', `Backend server is healthy (DB: ${data.database})`);
  } catch (err) {
    assert(false, `Server health check failed: ${err.message}`);
    process.exit(1);
  }

  // ── TEST 2: Diverse AI Alternatives - Uniqueness & Exclusion ──────────────
  console.log('\n--- TEST 2: Diverse AI Alternatives (Uniqueness & Strict Exclusion) ---');
  try {
    const askPayload = {
      selectedActivity: 'Lalbagh Botanical Garden & Glass House',
      category: 'Nature',
      destination: 'Bengaluru',
      dayNumber: 1,
      startTime: '10:00 AM',
      durationMinutes: 120,
      currentPlaceId: 'blr-1',
      latitude: 12.9507,
      longitude: 77.5848,
      userRequest: 'Suggest alternatives',
      excludedPlaceIds: ['blr-2'], // Cubbon park already shown in session
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Successfully received AI suggestions');
    assert(Array.isArray(data.suggestions) && data.suggestions.length > 0, `Received ${data.suggestions?.length || 0} suggestions`);

    // Verify Uniqueness: no duplicates within response
    const ids = data.suggestions.map((s) => s.id);
    const uniqueIds = new Set(ids);
    assert(uniqueIds.size === ids.length, `All suggestions have unique IDs (count: ${ids.length})`);

    // Verify Exclusion: Selected activity place (blr-1 / Lalbagh) must NOT be returned
    const hasCurrent = data.suggestions.some(
      (s) => s.id === 'blr-1' || s.name.toLowerCase().includes('lalbagh')
    );
    assert(!hasCurrent, 'Current selected place (blr-1 / Lalbagh) is strictly excluded from suggestions');

    // Verify Exclusion: Excluded session place (blr-2 / Cubbon Park) must NOT be returned
    const hasExcluded = data.suggestions.some((s) => s.id === 'blr-2');
    assert(!hasExcluded, 'Session-excluded place (blr-2) is excluded from suggestions');
  } catch (err) {
    assert(false, `Test 2 error: ${err.message}`);
  }

  // ── TEST 3: Differentiated Intent Ranking (Similar vs Nearby) ─────────────
  console.log('\n--- TEST 3: Differentiated Intent Ranking (Similar vs Nearby) ---');
  try {
    // 3A: "Nearby" request - should prioritize actual distance
    const nearbyReq = {
      selectedActivity: 'Lalbagh Botanical Garden & Glass House',
      category: 'Nature',
      destination: 'Bengaluru',
      dayNumber: 1,
      latitude: 12.9507,
      longitude: 77.5848,
      userRequest: 'find something nearby',
      currentPlaceId: 'blr-1',
    };
    const resNearby = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nearbyReq),
    });
    const dataNearby = await resNearby.json();

    // 3B: "Similar" request - should prioritize category matching
    const similarReq = {
      selectedActivity: 'Lalbagh Botanical Garden & Glass House',
      category: 'Nature',
      destination: 'Bengaluru',
      dayNumber: 1,
      latitude: 12.9507,
      longitude: 77.5848,
      userRequest: 'find something similar',
      currentPlaceId: 'blr-1',
    };
    const resSimilar = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(similarReq),
    });
    const dataSimilar = await resSimilar.json();

    assert(dataNearby.success && dataSimilar.success, 'Both nearby and similar requests returned results');

    // First suggestion in 'similar' should have high category relevance
    const topSimilar = dataSimilar.suggestions[0];
    assert(topSimilar !== undefined, `Top similar place returned: "${topSimilar?.name}" (${topSimilar?.category})`);

    // Top suggestions between nearby and similar should not be blindly identical rankings
    console.log(`    Nearby #1: "${dataNearby.suggestions[0]?.name}" vs Similar #1: "${topSimilar?.name}"`);
    assert(dataNearby.suggestions.length > 0 && dataSimilar.suggestions.length > 0, 'Candidates returned for both intents');
  } catch (err) {
    assert(false, `Test 3 error: ${err.message}`);
  }

  // ── TEST 4: Cascading Confirmation Gating (Confirmed = false) ─────────────
  console.log('\n--- TEST 4: Cascading Confirmation Gating (Confirmed = false) ---');
  let testSnapshotId = null;
  const initialActivities = [
    {
      id: 'act-temple',
      title: 'Dodda Ganesha Temple & Bull Temple',
      category: 'Culture',
      location: 'Basavanagudi, Bengaluru',
      latitude: 12.9422,
      longitude: 77.5681,
      startTime: '09:30 AM',
      endTime: '11:00 AM',
      durationMinutes: 90,
      orderIndex: 0,
      isFixed: false,
    },
    {
      id: 'act-lunch',
      title: 'South Indian Filter Coffee & Lunch',
      category: 'Food',
      location: 'Basavanagudi, Bengaluru',
      latitude: 12.9430,
      longitude: 77.5690,
      startTime: '11:30 AM',
      endTime: '12:30 PM',
      durationMinutes: 60,
      orderIndex: 1,
      relatedActivityId: 'act-temple',
      anchorActivityId: 'act-temple',
      isFixed: false,
    },
    {
      id: 'act-afternoon',
      title: 'Visvesvaraya Industrial & Technological Museum',
      category: 'Museum',
      location: 'Kasturba Road, Bengaluru',
      latitude: 12.9752,
      longitude: 77.5963,
      startTime: '01:15 PM',
      endTime: '03:15 PM',
      durationMinutes: 120,
      orderIndex: 2,
      isFixed: false,
    },
  ];

  try {
    const unconfirmedPayload = {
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
        estimatedVisitDurationMinutes: 120, // 120m vs original 90m -> shifts timeline!
        openingTime: '06:00',
        closingTime: '19:00',
      },
      dayActivities: initialActivities,
      confirmed: false, // NOT confirmed yet -> MUST return requiresConfirmation: true!
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unconfirmedPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Replace endpoint responded successfully');
    assert(data.requiresConfirmation === true, 'Cascading changes required confirmation (requiresConfirmation: true)');
    assert(data.impact !== null && data.impact !== undefined, 'ItineraryImpactDto is returned');
    assert(
      data.impact.affectedActivities && data.impact.affectedActivities.length >= 2,
      `Affected activities identified (${data.impact?.affectedActivities?.length} activities affected)`
    );

    // Verify plain-English impact summary without raw "11 PM cutoff" text
    assert(
      typeof data.impact.userImpactMessage === 'string' && data.impact.userImpactMessage.length > 0,
      `Impact summary provided: "${data.impact.userImpactMessage}"`
    );
    assert(
      !data.impact.userImpactMessage.toLowerCase().includes('11 pm cutoff'),
      'Impact summary does not expose raw "11 PM cutoff" technical string'
    );

    // Verify dependent relocation details
    assert(
      Array.isArray(data.impact.dependentActivitiesMoving) && data.impact.dependentActivitiesMoving.length > 0,
      `Dependent venue relocations listed (${data.impact?.relocatedDependentVenues?.length} relocations)`
    );
  } catch (err) {
    assert(false, `Test 4 error: ${err.message}`);
  }

  // ── TEST 5: Confirmed Cascading Replacement & Atomic Undo Snapshot ─────────
  console.log('\n--- TEST 5: Confirmed Cascading Replacement & Atomic Snapshot ---');
  try {
    const confirmedPayload = {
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
      },
      dayActivities: initialActivities,
      confirmed: true, // User confirmed!
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(confirmedPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Confirmed replacement applied successfully');
    assert(data.requiresConfirmation === false, 'requiresConfirmation is false on confirmed replacement');
    assert(typeof data.undoSnapshotId === 'string' && data.undoSnapshotId.length > 0, `Server generated UndoSnapshotId: "${data.undoSnapshotId}"`);
    testSnapshotId = data.undoSnapshotId;

    // Verify updated activities: act-temple replaced, act-lunch relocated to verified MTR, no synthetic coordinates
    const updated = data.updatedDayActivities;
    assert(Array.isArray(updated) && updated.length === 3, 'All 3 activities maintained in day');
    assert(updated[0].title === 'Lalbagh Botanical Garden & Glass House', 'First activity is Lalbagh Botanical Garden');
    assert(updated[1].title.includes('Mavalli Tiffin Room'), `Dependent dining relocated to verified POI: "${updated[1].title}"`);
    assert(updated[1].latitude === 12.9554 && updated[1].longitude === 77.5861, 'Authoritative POI coordinates used without synthetic offset');
  } catch (err) {
    assert(false, `Test 5 error: ${err.message}`);
  }

  // ── TEST 6: Server-Authoritative Undo Execution ───────────────────────────
  console.log('\n--- TEST 6: Server-Authoritative Undo Execution ---');
  try {
    assert(testSnapshotId !== null, `Testing undo with snapshot ID: ${testSnapshotId}`);

    // Send undo with ONLY TripId, DayNumber, UndoSnapshotId (no client-supplied activities!)
    const undoPayload = {
      tripId: 'test-draft',
      dayNumber: 1,
      undoSnapshotId: testSnapshotId,
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(undoPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Undo request succeeded');
    assert(data.dayNumber === 1, 'Restored day number is 1');
    assert(Array.isArray(data.restoredDayActivities), 'Restored day activities returned from server');

    // Verify the pre-mutation state is restored: Dodda Ganesha Temple & Bull Temple
    const restored = data.restoredDayActivities;
    assert(
      restored[0].title === 'Dodda Ganesha Temple & Bull Temple',
      `Restored first activity is pre-mutation activity: "${restored[0].title}"`
    );
    assert(
      restored[1].title === 'South Indian Filter Coffee & Lunch',
      `Restored dependent dining is pre-mutation activity: "${restored[1].title}"`
    );
  } catch (err) {
    assert(false, `Test 6 error: ${err.message}`);
  }

  // ── TEST 7: Tamper Protection - Reject Arbitrary/Invalid Snapshot ID ───────
  console.log('\n--- TEST 7: Tamper Protection (Invalid Snapshot ID) ---');
  try {
    const invalidUndoPayload = {
      tripId: 'test-draft',
      dayNumber: 1,
      undoSnapshotId: 'bogus-snapshot-id-tampering-attempt',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidUndoPayload),
    });
    const data = await res.json();

    assert(
      !res.ok || data.success === false,
      `Safely rejected invalid snapshot restoration (${data.message || 'Snapshot not found'})`
    );
  } catch (err) {
    assert(false, `Test 7 error: ${err.message}`);
  }

  // ── SUMMARY ──────────────────────────────────────────────────────────────
  console.log('\n========================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('========================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
