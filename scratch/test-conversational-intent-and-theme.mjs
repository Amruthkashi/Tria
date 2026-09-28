// scratch/test-conversational-intent-and-theme.mjs
// Verification Suite for:
// 1. Conversational Intent Handling (free_time, remove, query, suggest_alternatives, latest user intent priority override)
// 2. Free Time Behavior (open schedule block, ZERO synthetic coordinates, surrounding travel recalculation)
// 3. Activity Removal Behavior (route recalculation between prev and next real places, dependent activity re-anchoring)
// 4. Cascading Confirmation Gating & Server-Authoritative Undo Snapshotting
// 5. Atomic DB Undo Restoration

const BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('=== VERIFICATION SUITE: CONVERSATIONAL INTENTS, FREE TIME & REMOVAL ===\n');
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

  // ── TEST 2: Conversational Intent: "Free Time / Leisure" ──────────────────
  console.log('\n--- TEST 2: Conversational Intent: Free Time / Leisure ---');
  try {
    // User input from screenshot: "i dont wnat anything at this time , i wnat free time leisure"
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
      userRequest: 'i dont wnat anything at this time , i wnat free time leisure',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Successfully received AI response');
    assert(data.intent === 'free_time', `Intent is correctly classified as "free_time" (received: "${data.intent}")`);
    assert(data.proposedAction === 'free_time', `ProposedAction is "free_time" (received: "${data.proposedAction}")`);
    assert(Array.isArray(data.suggestions) && data.suggestions.length === 0, `No replacement suggestions returned (count: ${data.suggestions?.length})`);
    assert(data.primaryActionLabel === 'Make It Free Time', `Primary action label is "Make It Free Time" (received: "${data.primaryActionLabel}")`);
    assert(data.secondaryActionLabel === 'Remove Activity Instead', `Secondary action label is "Remove Activity Instead" (received: "${data.secondaryActionLabel}")`);
    assert(typeof data.aiResponse === 'string' && data.aiResponse.length > 0, `Conversational reasoning provided: "${data.aiResponse}"`);
  } catch (err) {
    assert(false, `Test 2 failed with exception: ${err.message}`);
  }

  // ── TEST 3: Conversational Intent: "Remove this place" ───────────────────
  console.log('\n--- TEST 3: Conversational Intent: Remove Activity ---');
  try {
    const askPayload = {
      selectedActivity: 'Bengaluru Palace',
      category: 'Culture',
      destination: 'Bengaluru',
      dayNumber: 1,
      startTime: '02:00 PM',
      durationMinutes: 90,
      currentPlaceId: 'blr-3',
      latitude: 12.9988,
      longitude: 77.5921,
      userRequest: 'Remove this place from my itinerary',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Successfully received AI response');
    assert(data.intent === 'remove', `Intent is correctly classified as "remove" (received: "${data.intent}")`);
    assert(data.proposedAction === 'remove', `ProposedAction is "remove" (received: "${data.proposedAction}")`);
    assert(Array.isArray(data.suggestions) && data.suggestions.length === 0, `No replacement suggestions returned (count: ${data.suggestions?.length})`);
    assert(data.primaryActionLabel === 'Remove Activity', `Primary action label is "Remove Activity" (received: "${data.primaryActionLabel}")`);
    assert(data.secondaryActionLabel === 'Keep as Free Time', `Secondary action label is "Keep as Free Time" (received: "${data.secondaryActionLabel}")`);
  } catch (err) {
    assert(false, `Test 3 failed with exception: ${err.message}`);
  }

  // ── TEST 4: Conversational Intent: "Latest user intent override" ──────────
  console.log('\n--- TEST 4: Latest User Intent Priority Override ---');
  try {
    // User mentions alternatives first but overrides with free time at the end
    const askPayload = {
      selectedActivity: 'Cubbon Park',
      category: 'Nature',
      destination: 'Bengaluru',
      dayNumber: 1,
      startTime: '11:00 AM',
      durationMinutes: 90,
      userRequest: 'I was thinking of an alternative museum. Actually, don\'t replace it. I want free time.',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Successfully received AI response');
    assert(data.intent === 'free_time', `Latest intent priority respected: classified as "free_time" (received: "${data.intent}")`);
    assert(data.suggestions?.length === 0, 'Does not return replacement cards when final intent is free time');
  } catch (err) {
    assert(false, `Test 4 failed with exception: ${err.message}`);
  }

  // ── TEST 5: Conversational Intent: Query (No replacements) ────────────────
  console.log('\n--- TEST 5: Conversational Intent: General Query ---');
  try {
    const askPayload = {
      selectedActivity: 'Tipu Sultan Summer Palace',
      category: 'Culture',
      destination: 'Bengaluru',
      dayNumber: 1,
      startTime: '03:00 PM',
      durationMinutes: 60,
      userRequest: 'What time does this place open and close?',
    };

    const res = await fetch(`${BASE_URL}/api/trips/contextual-ai/activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askPayload),
    });
    const data = await res.json();

    assert(res.ok && data.success, 'Successfully received AI response');
    assert(data.intent === 'query', `Classified as "query" (received: "${data.intent}")`);
    assert(data.proposedAction === 'query', `ProposedAction is "query" (received: "${data.proposedAction}")`);
    assert(data.suggestions?.length === 0, 'No replacement cards returned for query');
    assert(typeof data.aiResponse === 'string' && data.aiResponse.length > 0, `Conversational answer returned: "${data.aiResponse}"`);
  } catch (err) {
    assert(false, `Test 5 failed with exception: ${err.message}`);
  }

  // ── TEST 6: Execution of Free Time (Zero synthetic coordinates) ───────────
  console.log('\n--- TEST 6: Execution of Free Time & Zero Synthetic Coordinates ---');
  let testTripId = 'test-draft-freetime';
  let undoSnapshotIdFreeTime = null;

  try {
    const initialActivities = [
      {
        id: 'act-1',
        title: 'Lalbagh Botanical Garden',
        category: 'Nature',
        startTime: '09:00',
        endTime: '11:00',
        durationMinutes: 120,
        travelTimeMinutes: 15,
        latitude: 12.9507,
        longitude: 77.5848,
      },
      {
        id: 'act-2',
        title: 'Cubbon Park Walk',
        category: 'Nature',
        startTime: '11:30',
        endTime: '13:00',
        durationMinutes: 90,
        travelTimeMinutes: 20,
        latitude: 12.9763,
        longitude: 77.5929,
      },
      {
        id: 'act-3',
        title: 'Bengaluru Palace Tour',
        category: 'Culture',
        startTime: '14:00',
        endTime: '16:00',
        durationMinutes: 120,
        travelTimeMinutes: 25,
        latitude: 12.9988,
        longitude: 77.5921,
      },
    ];

    // 2. Request Free Time on act-2
    const freeTimePayload = {
      destination: 'Bengaluru',
      dayNumber: 1,
      targetActivityId: 'act-2',
      actionType: 'free_time',
      confirmed: true,
      tripId: testTripId,
      dayActivities: initialActivities,
    };

    const ftRes = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(freeTimePayload),
    });
    const ftData = await ftRes.json();

    assert(ftRes.ok && ftData.success, 'Free time replacement executed successfully');
    undoSnapshotIdFreeTime = ftData.undoSnapshotId;
    assert(!!undoSnapshotIdFreeTime, `Received server undo snapshot ID: ${undoSnapshotIdFreeTime}`);

    const freeTimeAct = ftData.updatedDayActivities?.find((a) => a.id === 'act-2');
    assert(!!freeTimeAct, 'Activity act-2 exists in updated day activities');
    assert(freeTimeAct.category === 'Leisure', `Category is "Leisure" (received: "${freeTimeAct.category}")`);
    assert(freeTimeAct.title.toLowerCase().includes('free time'), `Title reflects free time (received: "${freeTimeAct.title}")`);

    // Strict Rule: Zero Synthetic Coordinates!
    assert(freeTimeAct.latitude === null || freeTimeAct.latitude === undefined, `Zero synthetic coords: Latitude is null (received: ${freeTimeAct.latitude})`);
    assert(freeTimeAct.longitude === null || freeTimeAct.longitude === undefined, `Zero synthetic coords: Longitude is null (received: ${freeTimeAct.longitude})`);
    assert(freeTimeAct.travelTimeMinutes === 0, `Free time activity itself has 0 travel time (received: ${freeTimeAct.travelTimeMinutes})`);

    // Surrounding travel recalculated directly from Lalbagh (act-1) to Palace (act-3)
    const nextAct = ftData.updatedDayActivities?.find((a) => a.id === 'act-3');
    assert(!!nextAct, 'Next activity (act-3) exists');
    assert(nextAct.travelTimeMinutes > 0, `Next activity travel recalculated from previous real activity: ${nextAct.travelTimeMinutes} mins`);
  } catch (err) {
    assert(false, `Test 6 failed with exception: ${err.message}`);
  }

  // ── TEST 7: Server Undo for Free Time ─────────────────────────────────────
  console.log('\n--- TEST 7: Server-Authoritative Undo for Free Time ---');
  try {
    const undoPayload = {
      tripId: testTripId,
      dayNumber: 1,
      undoSnapshotId: undoSnapshotIdFreeTime,
    };

    const undoRes = await fetch(`${BASE_URL}/api/trips/contextual-ai/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(undoPayload),
    });
    const undoData = await undoRes.json();

    assert(undoRes.ok && undoData.success, 'Successfully executed server-authoritative undo');
    const restoredAct2 = undoData.restoredDayActivities?.find((a) => a.id === 'act-2');
    assert(!!restoredAct2, 'Original activity act-2 restored');
    assert(restoredAct2.title === 'Cubbon Park Walk', `Original title restored: "${restoredAct2.title}"`);
    assert(restoredAct2.latitude === 12.9763, `Original latitude restored: ${restoredAct2.latitude}`);
  } catch (err) {
    assert(false, `Test 7 failed with exception: ${err.message}`);
  }

  // ── TEST 8: Execution of Activity Removal & Cascading Confirmation ────────
  console.log('\n--- TEST 8: Execution of Activity Removal & Route Recalculation ---');
  let undoSnapshotIdRemove = null;

  try {
    const removePayload = {
      destination: 'Bengaluru',
      dayNumber: 1,
      targetActivityId: 'act-2',
      actionType: 'remove',
      confirmed: false, // test gating
      tripId: testTripId,
      dayActivities: [
        {
          id: 'act-1',
          title: 'Lalbagh Botanical Garden',
          category: 'Nature',
          startTime: '09:00',
          endTime: '11:00',
          durationMinutes: 120,
          travelTimeMinutes: 15,
          latitude: 12.9507,
          longitude: 77.5848,
        },
        {
          id: 'act-2',
          title: 'Cubbon Park Walk',
          category: 'Nature',
          startTime: '11:30',
          endTime: '13:00',
          durationMinutes: 90,
          travelTimeMinutes: 20,
          latitude: 12.9763,
          longitude: 77.5929,
        },
        {
          id: 'act-3',
          title: 'Bengaluru Palace Tour',
          category: 'Culture',
          startTime: '14:00',
          endTime: '16:00',
          durationMinutes: 120,
          travelTimeMinutes: 25,
          latitude: 12.9988,
          longitude: 77.5921,
        },
      ],
    };

    // First attempt without confirmed: true -> check impact gating
    const unconfirmedRes = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(removePayload),
    });
    const unconfirmedData = await unconfirmedRes.json();

    assert(unconfirmedRes.ok && unconfirmedData.success, 'Received impact assessment');
    assert(unconfirmedData.requiresConfirmation === true, 'Removal with timeline shifts requires confirmation');
    assert(!!unconfirmedData.impact, 'Impact detail object provided');
    assert(unconfirmedData.impact.affectedActivities?.length > 0, `Affected activities count: ${unconfirmedData.impact.affectedActivities?.length}`);

    // Now confirm the removal
    removePayload.confirmed = true;
    const confirmedRes = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(removePayload),
    });
    const confirmedData = await confirmedRes.json();

    assert(confirmedRes.ok && confirmedData.success, 'Confirmed removal executed successfully');
    undoSnapshotIdRemove = confirmedData.undoSnapshotId;
    assert(!!undoSnapshotIdRemove, `Received undo snapshot ID: ${undoSnapshotIdRemove}`);

    // Verify act-2 is REMOVED from updated day activities
    const remainingAct2 = confirmedData.updatedDayActivities?.find((a) => a.id === 'act-2');
    assert(!remainingAct2, 'Target activity act-2 was completely removed from the day');
    assert(confirmedData.updatedDayActivities?.length === 2, `Day now has 2 activities (received: ${confirmedData.updatedDayActivities?.length})`);

    // Verify direct travel connection between act-1 and act-3
    const newAct3 = confirmedData.updatedDayActivities?.find((a) => a.id === 'act-3');
    assert(!!newAct3, 'act-3 remains in the itinerary');
    assert(newAct3.travelTimeMinutes > 0, `Travel time to act-3 calculated from act-1: ${newAct3.travelTimeMinutes} mins`);
  } catch (err) {
    assert(false, `Test 8 failed with exception: ${err.message}`);
  }

  // ── TEST 9: Server Undo for Removal ───────────────────────────────────────
  console.log('\n--- TEST 9: Server-Authoritative Undo for Removal ---');
  try {
    const undoPayload = {
      tripId: testTripId,
      dayNumber: 1,
      undoSnapshotId: undoSnapshotIdRemove,
    };

    const undoRes = await fetch(`${BASE_URL}/api/trips/contextual-ai/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(undoPayload),
    });
    const undoData = await undoRes.json();

    assert(undoRes.ok && undoData.success, 'Successfully executed server-authoritative undo after removal');
    assert(undoData.restoredDayActivities?.length === 3, `All 3 activities restored to the day (count: ${undoData.restoredDayActivities?.length})`);
    const restoredAct2 = undoData.restoredDayActivities?.find((a) => a.id === 'act-2');
    assert(!!restoredAct2, 'Removed activity act-2 is restored');
  } catch (err) {
    assert(false, `Test 9 failed with exception: ${err.message}`);
  }

  // ── FINAL REPORT ──────────────────────────────────────────────────────────
  console.log('\n============================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
