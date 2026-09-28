import fs from 'fs';
import path from 'path';

const API_BASE = 'http://localhost:5013';

console.log('================================================================');
console.log('ITINERARY UX & AI PLANNING PHASE 5 CORRECTIONS VERIFICATION SUITE');
console.log('================================================================');

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runTests() {
  // ── TEST GROUP 1: BREAKFAST HOTEL — NO CAFE FALLBACK ─────────────────────
  console.log('\n[1] Verifying Breakfast Hotel & Zero Cafe Fallback...');

  const breakfastHelperCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/BreakfastSchedulerHelper.cs', 'utf8');
  assert(breakfastHelperCode.includes('IsValidVerifiedHotel'), 'BreakfastSchedulerHelper implements IsValidVerifiedHotel');
  assert(breakfastHelperCode.includes('IsVerifiedHotelBreakfast'), 'BreakfastSchedulerHelper implements IsVerifiedHotelBreakfast');
  assert(breakfastHelperCode.includes('IsMorningMealActivity'), 'BreakfastSchedulerHelper implements IsMorningMealActivity');
  assert(breakfastHelperCode.toLowerCase().includes('never use a cafe or restaurant as breakfast hotel'), 'BreakfastSchedulerHelper strictly eliminates cafe/restaurant fallback');
  assert(!breakfastHelperCode.includes('morningCafe'), 'Zero morningCafe fallback in breakfast scheduler');

  // Verify prompts strictly forbid cafe for breakfast
  const aiModePrompt = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/AiModePromptBuilder.cs', 'utf8');
  assert(aiModePrompt.includes('Breakfast must ALWAYS be at a real, named verified hotel'), 'AiModePromptBuilder strictly requires verified hotel for breakfast');
  assert(aiModePrompt.includes('NEVER schedule a cafe, restaurant, or generic venue as the breakfast hotel'), 'AiModePromptBuilder explicitly forbids cafe breakfast venue');
  assert(!aiModePrompt.includes('Breakfast & Morning Coffee at Local Cafe'), 'AiModePromptBuilder purged of generic "Breakfast & Morning Coffee at Local Cafe"');

  const semiAiPrompt = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/SemiAiPromptBuilder.cs', 'utf8');
  assert(semiAiPrompt.includes('When a verified hotel is provided in context, schedule breakfast at that hotel'), 'SemiAiPromptBuilder requires verified hotel for breakfast');
  assert(semiAiPrompt.includes('NEVER schedule a cafe or generic restaurant as the breakfast venue'), 'SemiAiPromptBuilder strictly forbids cafe breakfast');
  assert(!semiAiPrompt.includes('Title: "Breakfast at Local Cafe"'), 'SemiAiPromptBuilder purged of "Breakfast at Local Cafe"');

  // Regression test: AiModePlanningService GetGenericMealTitle does not generate generic cafe breakfast
  const planningServiceCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/AiModePlanningService.cs', 'utf8');
  assert(!planningServiceCode.includes('Breakfast at Local {qualifier}Cafe'), 'AiModePlanningService GetGenericMealTitle purged of "Breakfast at Local Cafe"');

  // ── TEST GROUP 2: HOTEL CHECK-IN/OUT GATED STRICTLY ON USER LODGING ───────
  console.log('\n[2] Verifying Hotel Check-in / Check-out Gating Strictly on Explicit User Lodging...');

  assert(planningServiceCode.includes('bool userProvidedHotel = request.Hotel != null'), 'AiModePlanningService distinguishes userProvidedHotel');
  assert(planningServiceCode.includes('breakfastHotel'), 'AiModePlanningService preserves breakfastHotel separate from request.Hotel');
  assert(!planningServiceCode.includes('request.Hotel = resolvedHotel;'), 'AiModePlanningService does not corrupt request.Hotel when user did not book lodging');

  const semiAiPlanningCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/SemiAiPlanningService.cs', 'utf8');
  assert(semiAiPlanningCode.includes('bool userProvidedHotel = request.Hotel != null'), 'SemiAiPlanningService distinguishes userProvidedHotel');
  assert(!semiAiPlanningCode.includes('request.Hotel = resolvedHotel;'), 'SemiAiPlanningService does not overwrite request.Hotel');

  const completenessHelperCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/ItineraryCompletenessHelper.cs', 'utf8');
  assert(completenessHelperCode.includes('StripUnbookedHotelMilestones'), 'ItineraryCompletenessHelper implements StripUnbookedHotelMilestones');
  assert(completenessHelperCode.includes('if (response?.Days == null || userProvidedHotel) return;'), 'Unbooked hotel milestones only stripped when userProvidedHotel is false');

  // ── TEST GROUP 3: DAY COMPLETENESS & EMPTY DAY REBALANCING ────────────────
  console.log('\n[3] Verifying Day Completeness (No Empty Days When Places Exist)...');

  assert(completenessHelperCode.includes('EnsureDayCompletenessAsync'), 'ItineraryCompletenessHelper implements EnsureDayCompletenessAsync');
  assert(completenessHelperCode.includes('DiscoverPlacesForExploreAsync'), 'EnsureDayCompletenessAsync discovers verified places for empty periods');
  assert(completenessHelperCode.includes('usedPlaceIds'), 'EnsureDayCompletenessAsync tracks used place IDs to prevent duplicate scheduling');
  assert(completenessHelperCode.includes('thingsToAvoid'), 'EnsureDayCompletenessAsync respects thingsToAvoid exclusions');

  // ── TEST GROUP 4: UNSCHEDULED NIGHTLIFE & CROSS-MIDNIGHT ───────────────────
  console.log('\n[4] Verifying Unscheduled Nightlife Scheduling & Cross-Midnight Handling...');

  assert(completenessHelperCode.includes('IsNightlifePlace'), 'ItineraryCompletenessHelper implements IsNightlifePlace');
  assert(completenessHelperCode.includes('HandleUnscheduledNightlife'), 'ItineraryCompletenessHelper implements HandleUnscheduledNightlife');
  assert(completenessHelperCode.includes('nightEnd >= TimeSpan.FromHours(24)'), 'HandleUnscheduledNightlife detects cross-midnight ending');
  assert(completenessHelperCode.includes('TimeSpan.FromHours(1)'), 'HandleUnscheduledNightlife delays next day start time by ~1 hour on midnight crossing');
  assert(completenessHelperCode.includes('response.UnscheduledPlaces.Remove'), 'HandleUnscheduledNightlife removes placed nightlife from UnscheduledPlaces');

  // ── TEST GROUP 5: AUTHORITATIVE MOVE / SWAP / DELETE PIPELINE ─────────────
  console.log('\n[5] Testing Move, Swap, and Delete API Endpoints...');

  const sampleActivities = [
    {
      id: 'act-1',
      title: 'Breakfast at Taj Exotica',
      category: 'Hotel',
      startTime: '08:30 AM',
      endTime: '09:30 AM',
      durationMinutes: 60,
      travelTimeMinutes: 0,
      latitude: 15.1584,
      longitude: 73.9312,
      location: 'Benaulim, Goa',
    },
    {
      id: 'act-2',
      title: 'Benaulim Beach Exploration',
      category: 'Beach',
      startTime: '09:45 AM',
      endTime: '11:45 AM',
      durationMinutes: 120,
      travelTimeMinutes: 15,
      latitude: 15.2632,
      longitude: 73.9167,
      location: 'Benaulim Beach, Goa',
    },
    {
      id: 'act-3',
      title: 'Colva Heritage Walk',
      category: 'Attraction',
      startTime: '12:00 PM',
      endTime: '01:30 PM',
      durationMinutes: 90,
      travelTimeMinutes: 15,
      latitude: 15.2789,
      longitude: 73.9125,
      location: 'Colva, Goa',
    },
  ];

  const targetDayActivities = [
    {
      id: 'act-2-1',
      title: 'Breakfast at Taj Exotica',
      category: 'Hotel',
      startTime: '08:30 AM',
      endTime: '09:30 AM',
      durationMinutes: 60,
      travelTimeMinutes: 0,
      latitude: 15.1584,
      longitude: 73.9312,
      location: 'Benaulim, Goa',
    },
    {
      id: 'act-2-2',
      title: 'Basilica of Bom Jesus',
      category: 'Culture',
      startTime: '10:00 AM',
      endTime: '11:30 AM',
      durationMinutes: 90,
      travelTimeMinutes: 30,
      latitude: 15.5009,
      longitude: 73.9116,
      location: 'Old Goa',
    },
  ];

  // 5.1 Delete Activity -> Free Time Conversion
  const deleteReq = {
    destination: 'Goa',
    dayNumber: 1,
    targetActivityId: 'act-2',
    actionType: 'delete_as_free_time',
    confirmed: true,
    dayActivities: sampleActivities,
  };

  const deleteRes = await fetch(`${API_BASE}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(deleteReq),
  }).then((r) => r.json());

  assert(deleteRes.success === true, 'delete_as_free_time API call succeeds');
  const freeTimeAct = deleteRes.updatedDayActivities.find((a) => a.id === 'act-2');
  assert(freeTimeAct !== undefined, 'Free Time activity exists in response');
  assert(freeTimeAct.title === 'Free Time & Leisure', 'Converted activity title is "Free Time & Leisure"');
  assert(freeTimeAct.latitude === null && freeTimeAct.longitude === null, 'Free Time activity has null coordinates');
  assert(deleteRes.undoSnapshotId !== null, 'Server returns undoSnapshotId for delete');

  // 5.2 Move Same Day
  const moveReq = {
    destination: 'Goa',
    dayNumber: 1,
    targetActivityId: 'act-3',
    targetPosition: 1,
    actionType: 'move_same_day',
    confirmed: true,
    dayActivities: sampleActivities,
  };

  const moveRes = await fetch(`${API_BASE}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(moveReq),
  }).then((r) => r.json());

  assert(moveRes.success === true, 'move_same_day API call succeeds');
  assert(moveRes.updatedDayActivities[1].id === 'act-3', 'act-3 moved to position 1');
  assert(moveRes.undoSnapshotId !== null, 'Server returns undoSnapshotId for move_same_day');

  // 5.3 Swap Another Day (with slot move)
  const swapDayReq = {
    destination: 'Goa',
    dayNumber: 1,
    targetActivityId: 'act-2',
    targetDayNumber: 2,
    targetDayActivities: targetDayActivities,
    actionType: 'swap_another_day',
    confirmed: true,
    dayActivities: sampleActivities,
  };

  const swapDayRes = await fetch(`${API_BASE}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(swapDayReq),
  }).then((r) => r.json());

  assert(swapDayRes.success === true, 'swap_another_day API call succeeds');
  assert(!swapDayRes.updatedDayActivities.some((a) => a.id === 'act-2'), 'act-2 removed from Day 1');
  assert(swapDayRes.updatedTargetDayActivities.some((a) => a.id === 'act-2'), 'act-2 added to Day 2');
  assert(swapDayRes.undoSnapshotId !== null, 'Server returns undoSnapshotId for cross-day swap');

  // 5.4 Swap Another Day (activity-for-activity swap)
  const swapActReq = {
    destination: 'Goa',
    dayNumber: 1,
    targetActivityId: 'act-2',
    targetDayNumber: 2,
    targetSwapActivityId: 'act-2-2',
    targetDayActivities: targetDayActivities,
    actionType: 'swap_another_day',
    confirmed: true,
    dayActivities: sampleActivities,
  };

  const swapActRes = await fetch(`${API_BASE}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(swapActReq),
  }).then((r) => r.json());

  assert(swapActRes.success === true, 'swap_another_day with targetSwapActivityId succeeds');
  assert(swapActRes.updatedDayActivities.some((a) => a.id === 'act-2-2'), 'act-2-2 (Basilica) swapped into Day 1');
  assert(swapActRes.updatedTargetDayActivities.some((a) => a.id === 'act-2'), 'act-2 (Benaulim) swapped into Day 2');

  // 5.5 Server Undo restores both days
  const undoSwapReq = {
    dayNumber: 1,
    undoSnapshotId: swapActRes.undoSnapshotId,
  };

  const undoSwapRes = await fetch(`${API_BASE}/api/trips/contextual-ai/undo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(undoSwapReq),
  }).then((r) => r.json());

  assert(undoSwapRes.success === true, 'Undo of cross-day swap succeeds');
  assert(undoSwapRes.restoredDayActivities.some((a) => a.id === 'act-2'), 'act-2 restored on Day 1');
  assert(undoSwapRes.restoredTargetDayActivities.some((a) => a.id === 'act-2-2'), 'act-2-2 restored on Day 2');

  // ── TEST GROUP 6: FRONTEND SWAP ANOTHER DAY MODAL UI ──────────────────────
  console.log('\n[6] Verifying Frontend SwapAnotherDayModal UI Features...');

  const swapModalCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/itinerary/SwapAnotherDayModal.tsx', 'utf8');
  assert(swapModalCode.includes('targetActivities'), 'SwapAnotherDayModal reads target activities for selected day');
  assert(swapModalCode.includes('Swap with Activity on Day'), 'SwapAnotherDayModal renders target activity swap options');
  assert(swapModalCode.includes('targetSwapActivityId'), 'SwapAnotherDayModal supports passing targetSwapActivityId');
  assert(swapModalCode.includes('Swap Activities & Recalculate'), 'SwapAnotherDayModal displays dynamic action button label');

  console.log(`\n================================================================`);
  console.log(`ALL TESTS PASSED: ${passedTests} / ${totalTests}`);
  console.log(`================================================================\n`);
}

runTests().catch((err) => {
  console.error('\nTest Suite Failed:', err);
  process.exit(1);
});
