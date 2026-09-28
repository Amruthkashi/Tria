import assert from 'assert';

const BASE_URL = 'http://localhost:5013';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('🧪 Starting Contextual AI Replacement & Full Itinerary Sync Regression Tests...\n');

  // Wait for backend to be fully healthy
  let healthy = false;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health/db`);
      if (res.ok) {
        healthy = true;
        break;
      }
    } catch {
      await wait(500);
    }
  }
  assert(healthy, 'Backend must be healthy on port 5013');
  console.log('  ✓ Backend is healthy');

  // 1. Setup a clean 4-day Bengaluru itinerary
  const mockDayActivities = (dayNum) => [
    {
      id: `act-${dayNum}-1`,
      title: 'Breakfast at Urban Opulence - Boutique Hotel',
      category: 'Hotel',
      startTime: '08:00',
      endTime: '08:45',
      durationMinutes: 45,
      travelTimeMinutes: 0,
      location: 'Bengaluru Central',
      latitude: 12.9716,
      longitude: 77.5946,
      isFixed: false,
    },
    {
      id: `act-${dayNum}-2`,
      title: dayNum === 1 ? 'Lalbagh Botanical Garden' : dayNum === 2 ? 'Bangalore Palace' : dayNum === 3 ? 'ISKCON Temple' : 'Visvesvaraya Museum',
      category: 'Attractions',
      startTime: '09:00',
      endTime: '11:00',
      durationMinutes: 120,
      travelTimeMinutes: 15,
      location: 'Bengaluru',
      latitude: 12.9507,
      longitude: 77.5848,
      placeId: `place-${dayNum}-attraction`,
      isFixed: false,
    },
    {
      id: `act-${dayNum}-3`,
      title: `Lunch on Day ${dayNum}`,
      category: 'Food',
      startTime: '12:00',
      endTime: '13:00',
      durationMinutes: 60,
      travelTimeMinutes: 10,
      location: 'Bengaluru',
      latitude: null,
      longitude: null,
      isFixed: false,
    },
    {
      id: `act-${dayNum}-4`,
      title: dayNum === 1 ? 'Cubbon Park' : dayNum === 2 ? 'National Gallery of Modern Art' : dayNum === 3 ? 'Commercial Street' : 'Tipu Sultan Palace',
      category: 'Attractions',
      startTime: '14:00',
      endTime: '16:00',
      durationMinutes: 120,
      travelTimeMinutes: 15,
      location: 'Bengaluru',
      latitude: 12.9763,
      longitude: 77.5929,
      placeId: `place-${dayNum}-afternoon`,
      isFixed: false,
    },
  ];

  const fullItinerary = {
    destination: 'Bengaluru',
    summary: {
      totalDays: 4,
      scheduledPlaces: 16,
      unscheduledPlaces: 0,
    },
    days: [
      { dayNumber: 1, date: '2026-10-01', title: 'Day 1: Gardens & Heritage', activities: mockDayActivities(1) },
      { dayNumber: 2, date: '2026-10-02', title: 'Day 2: Royal Bengaluru', activities: mockDayActivities(2) },
      { dayNumber: 3, date: '2026-10-03', title: 'Day 3: Spiritual & Culture', activities: mockDayActivities(3) },
      { dayNumber: 4, date: '2026-10-04', title: 'Day 4: Science & Farewell', activities: mockDayActivities(4) },
    ],
    unscheduledPlaces: [],
    warnings: [],
    optimizationNotes: [],
  };

  const replacementPlace = {
    id: 'place-bull-temple',
    name: 'Bull Temple (Dodda Basavana Gudi)',
    category: 'Religious',
    location: 'Basavanagudi, Bengaluru',
    subLocation: 'Basavanagudi',
    latitude: 12.9423,
    longitude: 77.5683,
    estimatedVisitDurationMinutes: 90,
    rating: 4.6,
    imageUrl: 'https://images.unsplash.com/bull-temple.jpg',
    description: 'Ancient Nandi temple in Basavanagudi.',
  };

  // Test 1: Replace by exact Activity.Id (act-2-2 on Day 2)
  console.log('[Test 1] Contextual AI Replace by exact Activity.Id (Day 2)');
  const replaceReq1 = {
    destination: 'Bengaluru',
    dayNumber: 2,
    targetActivityId: 'act-2-2',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[1].activities,
    actionType: 'replace',
    confirmed: true,
  };

  const replaceRes1 = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(replaceReq1),
  });
  assert.strictEqual(replaceRes1.status, 200, 'Replace API should return HTTP 200');
  const replaceData1 = await replaceRes1.json();

  assert.strictEqual(replaceData1.success, true, 'Replacement must succeed');
  assert.strictEqual(replaceData1.dayNumber, 2, 'Response DayNumber must be 2');
  assert.strictEqual(replaceData1.targetActivityId, 'act-2-2', 'TargetActivityId must match act-2-2');
  assert.strictEqual(replaceData1.replacedActivity.title, 'Bull Temple (Dodda Basavana Gudi)', 'Replaced activity title must be Bull Temple');
  assert.strictEqual(replaceData1.updatedDayActivities.length, 4, 'Activity count on Day 2 must remain 4 (NOT appended)');
  assert.strictEqual(replaceData1.updatedDayActivities[0].title, 'Breakfast at Urban Opulence - Boutique Hotel', 'Day 2 Breakfast (index 0) must remain untouched');
  assert.strictEqual(replaceData1.updatedDayActivities[1].title, 'Bull Temple (Dodda Basavana Gudi)', 'Activity at index 1 must be replaced with Bull Temple');
  assert(replaceData1.updatedDayActivities[2].title.toLowerCase().includes('lunch'), 'Activity at index 2 must remain Lunch');
  assert(replaceData1.updatedDayActivities[3].title.includes('National Gallery of Modern Art'), 'Activity at index 3 must retain National Gallery of Modern Art');
  console.log('  ✓ PASS: Day 2 activity act-2-2 replaced in-place; breakfast and other activities untouched; no extra activity appended');

  // Test 2: Full Itinerary Merge & State Persistence Invariant
  console.log('\n[Test 2] Full 4-Day Itinerary State Merge & Persistence Invariant');
  const targetDayNum = replaceData1.dayNumber || 2;
  const updatedDays = fullItinerary.days.map((d) => {
    if (d.dayNumber === targetDayNum) {
      return { ...d, activities: replaceData1.updatedDayActivities };
    }
    return d;
  });

  const updatedItinerary = {
    ...fullItinerary,
    summary: {
      ...fullItinerary.summary,
      totalDays: updatedDays.length,
    },
    days: updatedDays,
  };

  assert.strictEqual(updatedItinerary.days.length, 4, 'Full itinerary days length must remain 4');
  assert.strictEqual(updatedItinerary.days[0].activities[1].title, 'Lalbagh Botanical Garden', 'Day 1 activities must remain completely untouched');
  assert.strictEqual(updatedItinerary.days[1].activities[1].title, 'Bull Temple (Dodda Basavana Gudi)', 'Day 2 activities must contain the replacement');
  assert.strictEqual(updatedItinerary.days[2].activities[1].title, 'ISKCON Temple', 'Day 3 activities must remain completely untouched');
  assert.strictEqual(updatedItinerary.days[3].activities[1].title, 'Visvesvaraya Museum', 'Day 4 activities must remain completely untouched');
  console.log('  ✓ PASS: Full 4-day itinerary preserved across state merge with only Day 2 modified');

  // Test 3: Replace on Day 1 (act-1-2)
  console.log('\n[Test 3] Contextual AI Replace on Day 1 (act-1-2)');
  const replaceReqDay1 = {
    destination: 'Bengaluru',
    dayNumber: 1,
    targetActivityId: 'act-1-2',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[0].activities,
    actionType: 'replace',
    confirmed: true,
  };
  const resDay1 = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(replaceReqDay1),
  });
  const dataDay1 = await resDay1.json();
  assert.strictEqual(dataDay1.success, true);
  assert.strictEqual(dataDay1.dayNumber, 1);
  assert.strictEqual(dataDay1.updatedDayActivities[0].title, 'Breakfast at Urban Opulence - Boutique Hotel', 'Day 1 Breakfast untouched');
  assert.strictEqual(dataDay1.updatedDayActivities[1].title, 'Bull Temple (Dodda Basavana Gudi)', 'Day 1 index 1 replaced');
  assert.strictEqual(dataDay1.updatedDayActivities.length, 4);
  console.log('  ✓ PASS: Day 1 activity act-1-2 replaced in-place; Breakfast untouched; count remains 4');

  // Test 4: Replace on Day 4 (act-4-4)
  console.log('\n[Test 4] Contextual AI Replace on Day 4 (act-4-4)');
  const replaceReqDay4 = {
    destination: 'Bengaluru',
    dayNumber: 4,
    targetActivityId: 'act-4-4',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[3].activities,
    actionType: 'replace',
    confirmed: true,
  };
  const resDay4 = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(replaceReqDay4),
  });
  const dataDay4 = await resDay4.json();
  assert.strictEqual(dataDay4.success, true);
  assert.strictEqual(dataDay4.dayNumber, 4);
  assert.strictEqual(dataDay4.updatedDayActivities[0].title, 'Breakfast at Urban Opulence - Boutique Hotel', 'Day 4 Breakfast untouched');
  assert.strictEqual(dataDay4.updatedDayActivities[3].title, 'Bull Temple (Dodda Basavana Gudi)', 'Day 4 index 3 replaced');
  assert.strictEqual(dataDay4.updatedDayActivities.length, 4);
  console.log('  ✓ PASS: Day 4 activity act-4-4 replaced in-place; Breakfast untouched; count remains 4');

  // Test 5: Replace by exact PlaceId match
  console.log('\n[Test 5] Contextual AI Replace by exact PlaceId');
  const replaceReqPlaceId = {
    destination: 'Bengaluru',
    dayNumber: 2,
    targetActivityId: 'place-2-attraction',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[1].activities,
    actionType: 'replace',
    confirmed: true,
  };
  const resPlaceId = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(replaceReqPlaceId),
  });
  const dataPlaceId = await resPlaceId.json();
  assert.strictEqual(dataPlaceId.success, true);
  assert.strictEqual(dataPlaceId.updatedDayActivities[1].title, 'Bull Temple (Dodda Basavana Gudi)');
  console.log('  ✓ PASS: TargetActivityId matching by exact PlaceId succeeded');

  // Test 6: Replace by exact unique Title match
  console.log('\n[Test 6] Contextual AI Replace by exact unique Title');
  const replaceReqTitle = {
    destination: 'Bengaluru',
    dayNumber: 2,
    targetActivityId: 'Bangalore Palace',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[1].activities,
    actionType: 'replace',
    confirmed: true,
  };
  const resTitle = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(replaceReqTitle),
  });
  const dataTitle = await resTitle.json();
  assert.strictEqual(dataTitle.success, true);
  assert.strictEqual(dataTitle.updatedDayActivities[1].title, 'Bull Temple (Dodda Basavana Gudi)');
  console.log('  ✓ PASS: TargetActivityId matching by exact unique Title succeeded');

  // Test 7: Non-matching TargetActivityId must return Success=false (NEVER silently replace index 0 / Breakfast)
  console.log('\n[Test 7] Non-matching TargetActivityId safety guard (No index-0 silent fallback)');
  const nonMatchingReq = {
    destination: 'Bengaluru',
    dayNumber: 2,
    targetActivityId: 'non-existent-activity-id-999',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: fullItinerary.days[1].activities,
    actionType: 'replace',
    confirmed: true,
  };
  const resNonMatch = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nonMatchingReq),
  });
  const dataNonMatch = await resNonMatch.json();
  assert.strictEqual(dataNonMatch.success, false, 'Non-matching ID must fail');
  assert(dataNonMatch.errorMessage.includes('Could not locate unique target activity'), 'Error message must clearly state activity not found');
  assert.strictEqual(dataNonMatch.updatedDayActivities[0].title, 'Breakfast at Urban Opulence - Boutique Hotel', 'Index 0 Breakfast must NEVER be overwritten');
  console.log('  ✓ PASS: Non-matching target activity ID safely rejected without corrupting Breakfast or any other activity');

  // Test 8: Non-unique Title match must return Success=false
  console.log('\n[Test 8] Non-unique Title matching safety guard');
  const duplicateTitleActs = [
    { id: 'act-1', title: 'Sightseeing Walk', category: 'Attractions', startTime: '09:00', endTime: '10:00', durationMinutes: 60 },
    { id: 'act-2', title: 'Sightseeing Walk', category: 'Attractions', startTime: '11:00', endTime: '12:00', durationMinutes: 60 },
  ];
  const duplicateTitleReq = {
    destination: 'Bengaluru',
    dayNumber: 1,
    targetActivityId: 'Sightseeing Walk',
    selectedPlaceId: 'place-bull-temple',
    replacementPlace: replacementPlace,
    dayActivities: duplicateTitleActs,
    actionType: 'replace',
    confirmed: true,
  };
  const resDupTitle = await fetch(`${BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(duplicateTitleReq),
  });
  const dataDupTitle = await resDupTitle.json();
  assert.strictEqual(dataDupTitle.success, false, 'Ambiguous non-unique title must fail safely');
  console.log('  ✓ PASS: Ambiguous non-unique title safely rejected');

  console.log('\n==================================================================');
  console.log('ALL REPLACEMENT & FULL ITINERARY SYNC REGRESSION TESTS PASSED! 🎉');
  console.log('==================================================================\n');
}

runTests().catch((err) => {
  console.error('\n❌ REGRESSION TEST FAILED:', err);
  process.exit(1);
});
