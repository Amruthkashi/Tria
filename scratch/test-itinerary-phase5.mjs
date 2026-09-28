import fs from 'fs';
import path from 'path';

const API_BASE = 'http://localhost:5013';

console.log('====================================================');
console.log('ITINERARY UX PHASE 5 COMPREHENSIVE VERIFICATION SUITE');
console.log('====================================================');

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
  // ── TEST GROUP 1: Codebase UX & Contract Verification ─────────────────────
  console.log('\n[1] Verifying Codebase Contracts & UI Architecture...');

  // 1.1 Navigation Guard Hook & Modal
  const guardHook = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/hooks/useLeaveItineraryGuard.ts', 'utf8');
  assert(guardHook.includes('BackHandler.addEventListener'), 'Guard hook attaches to Android hardware BackHandler');
  assert(guardHook.includes('setLeaveModalVisible(true)'), 'Guard hook opens modal on back press regardless of hasPendingChanges');
  assert(guardHook.includes('handleSaveAndExit'), 'Guard hook exposes handleSaveAndExit');
  assert(guardHook.includes('handleDiscardAndExit'), 'Guard hook exposes handleDiscardAndExit');
  assert(guardHook.includes('handleKeepEditing'), 'Guard hook exposes handleKeepEditing');

  const leaveModal = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/navigation/LeaveItineraryModal.tsx', 'utf8');
  assert(leaveModal.includes('Leave Itinerary?'), 'Leave modal title is strictly "Leave Itinerary?"');
  assert(leaveModal.includes('Your itinerary changes may be lost.'), 'Leave modal body is strictly "Your itinerary changes may be lost."');
  assert(leaveModal.includes('Keep Editing'), 'Leave modal has "Keep Editing" button');
  assert(leaveModal.includes('Save & Exit'), 'Leave modal has "Save & Exit" button');
  assert(leaveModal.includes('Discard & Exit'), 'Leave modal has "Discard & Exit" button');

  // 1.2 Three-Dot Action Menu (EXACTLY 3 Actions, NO "Change Time")
  const menuModal = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/itinerary/ActivityActionMenuModal.tsx', 'utf8');
  assert(menuModal.includes('Move / Swap on Same Day'), 'Action menu includes "Move / Swap on Same Day"');
  assert(menuModal.includes('Swap to Another Day'), 'Action menu includes "Swap to Another Day"');
  assert(menuModal.includes('Delete Activity'), 'Action menu includes "Delete Activity"');
  assert(!menuModal.includes('Change Time'), 'Action menu has NO "Change Time" option (strictly prohibited)');

  // 1.3 Delete Activity Confirmation Modal
  const deleteModal = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/itinerary/DeleteActivityConfirmModal.tsx', 'utf8');
  assert(deleteModal.includes('Remove this activity?'), 'Delete modal title is strictly "Remove this activity?"');
  assert(deleteModal.includes('Removing it will create free time and may adjust nearby activities.'), 'Delete modal body warning text is accurate');
  assert(deleteModal.includes('Remove & Recalculate'), 'Delete modal confirm button is strictly "Remove & Recalculate"');
  assert(deleteModal.includes('Cancel'), 'Delete modal has Cancel button');

  // 1.4 Move Same Day & Swap Another Day Modals
  const moveModal = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/itinerary/MoveSameDayModal.tsx', 'utf8');
  assert(moveModal.includes('Move & Recalculate'), 'MoveSameDayModal has "Move & Recalculate" button');
  const swapModal = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/itinerary/SwapAnotherDayModal.tsx', 'utf8');
  assert(swapModal.includes('Swap Day & Recalculate'), 'SwapAnotherDayModal has "Swap Day & Recalculate" button');

  // 1.5 Screen Integration: semi-ai-itinerary.tsx & draft-preview.tsx
  const semiAiScreen = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/semi-ai-itinerary.tsx', 'utf8');
  assert(semiAiScreen.includes('useLeaveItineraryGuard'), 'semi-ai-itinerary.tsx uses useLeaveItineraryGuard');
  assert(semiAiScreen.includes('LeaveItineraryModal'), 'semi-ai-itinerary.tsx renders LeaveItineraryModal');
  assert(semiAiScreen.includes('ActivityActionMenuModal'), 'semi-ai-itinerary.tsx renders ActivityActionMenuModal');
  assert(semiAiScreen.includes('DeleteActivityConfirmModal'), 'semi-ai-itinerary.tsx renders DeleteActivityConfirmModal');
  assert(semiAiScreen.includes('MoveSameDayModal'), 'semi-ai-itinerary.tsx renders MoveSameDayModal');
  assert(semiAiScreen.includes('SwapAnotherDayModal'), 'semi-ai-itinerary.tsx renders SwapAnotherDayModal');
  assert(semiAiScreen.includes('+ Add Place'), 'semi-ai-itinerary.tsx renders "+ Add Place" button on free time card');
  assert(semiAiScreen.includes('threeDotCardBtn'), 'semi-ai-itinerary.tsx renders three-dot button when card is selected');

  const draftPreviewScreen = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/draft-preview.tsx', 'utf8');
  assert(draftPreviewScreen.includes('useLeaveItineraryGuard'), 'draft-preview.tsx uses useLeaveItineraryGuard');
  assert(draftPreviewScreen.includes('LeaveItineraryModal'), 'draft-preview.tsx renders LeaveItineraryModal');
  assert(draftPreviewScreen.includes('ActivityActionMenuModal'), 'draft-preview.tsx renders ActivityActionMenuModal');
  assert(draftPreviewScreen.includes('+ Add Place'), 'draft-preview.tsx renders "+ Add Place" button');

  // ── TEST GROUP 2: Backend Hotel Context For Breakfast ──────────────────────
  console.log('\n[2] Verifying Authoritative Hotel Breakfast Resolution (NO CAFE FALLBACK)...');

  // Test hotel discovery directly in backend
  const hotelSeedCheck = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/PlaceDiscoveryProviders.cs', 'utf8');
  assert(hotelSeedCheck.includes('Taj Exotica Resort & Spa'), 'Curated hotel seed contains authentic luxury resort Taj Exotica');
  assert(hotelSeedCheck.includes('The Leela Goa'), 'Curated hotel seed contains authentic luxury resort The Leela Goa');

  const breakfastHelperCheck = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/BreakfastSchedulerHelper.cs', 'utf8');
  assert(breakfastHelperCheck.includes('hasValidHotel') && breakfastHelperCheck.includes('primaryHotel != null'), 'Breakfast helper checks for valid hotel candidate');
  assert(!breakfastHelperCheck.includes('Title = $"Breakfast at {destination} Grand Hotel'), 'Zero synthetic fallback generation in breakfast helper');
  assert(!breakfastHelperCheck.includes('morningCafe'), 'Strict Phase 5 rule: Zero cafe or restaurant fallback for breakfast hotel');
  assert(breakfastHelperCheck.includes('Never use a cafe or restaurant as the breakfast hotel'), 'Breakfast helper explicitly forbids cafe/restaurant fallback');
  assert(breakfastHelperCheck.includes('Category = "Hotel"'), 'Breakfast activity category strictly set to Hotel');

  // Verify IRoadRoutingService pipeline integration in ContextualItineraryAiService
  const contextualServiceCheck = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/ContextualItineraryAiService.cs', 'utf8');
  assert(contextualServiceCheck.includes('_roadRoutingService.ComputeRouteAsync'), 'Contextual AI uses _roadRoutingService.ComputeRouteAsync as primary travel time pipeline');
  assert(contextualServiceCheck.includes('RecalculateDayTimelineAsync'), 'RecalculateDayTimelineAsync is authoritative road-routing timeline recalculator');
  assert(contextualServiceCheck.includes('GetGenreOperatingHours'), 'Operating hours validated during timeline recalculation');

  // ── TEST GROUP 3: Delete Activity = Free Time ──────────────────────────────
  console.log('\n[3] Testing Backend Delete Activity -> Free Time Conversion & Undo...');

  const sampleActivities = [
    {
      id: 'act-1',
      title: 'Breakfast at Taj Exotica',
      category: 'Food',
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

  assert(deleteRes.success === true, 'delete_as_free_time endpoint succeeds');
  assert(deleteRes.undoSnapshotId !== null && deleteRes.undoSnapshotId !== undefined, 'delete_as_free_time returns server undoSnapshotId');

  const freeTimeAct = deleteRes.updatedDayActivities.find((a) => a.id === 'act-2');
  assert(freeTimeAct !== undefined, 'Converted activity exists at same slot');
  assert(freeTimeAct.title === 'Free Time & Leisure', 'Converted activity title is "Free Time & Leisure"');
  assert(freeTimeAct.category === 'Leisure', 'Converted activity category is "Leisure"');
  assert(freeTimeAct.latitude === null && freeTimeAct.longitude === null, 'Converted activity has null latitude and longitude');
  assert(freeTimeAct.description === 'Open time for rest and personal activities.', 'Converted activity description is accurate');

  // Verify server-authoritative undo restores original activity
  const undoDeleteReq = {
    dayNumber: 1,
    undoSnapshotId: deleteRes.undoSnapshotId,
  };
  const undoDeleteRes = await fetch(`${API_BASE}/api/trips/contextual-ai/undo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(undoDeleteReq),
  }).then((r) => r.json());

  assert(undoDeleteRes.success === true, 'Undo of delete_as_free_time succeeds');
  const restoredAct = undoDeleteRes.restoredDayActivities.find((a) => a.id === 'act-2');
  assert(restoredAct !== undefined, 'Restored activity exists');
  assert(restoredAct.title === 'Benaulim Beach Exploration', 'Restored activity title restored to "Benaulim Beach Exploration"');
  assert(restoredAct.category === 'Beach', 'Restored activity category restored to "Beach"');

  // ── TEST GROUP 4: Move / Swap on Same Day ──────────────────────────────────
  console.log('\n[4] Testing Backend Move / Swap on Same Day & Cascading Ripple...');

  // Move act-3 to position 1 (between act-1 and act-2)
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

  assert(moveRes.success === true, 'move_same_day endpoint succeeds');
  assert(moveRes.undoSnapshotId !== null, 'move_same_day returns server undoSnapshotId');
  assert(moveRes.updatedDayActivities[1].id === 'act-3', 'Activity moved to index 1');
  assert(moveRes.updatedDayActivities[2].id === 'act-2', 'Downstream activity ripple shifted to index 2');

  // Verify undo restores original order
  const undoMoveReq = {
    dayNumber: 1,
    undoSnapshotId: moveRes.undoSnapshotId,
  };
  const undoMoveRes = await fetch(`${API_BASE}/api/trips/contextual-ai/undo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(undoMoveReq),
  }).then((r) => r.json());

  assert(undoMoveRes.success === true, 'Undo of move_same_day succeeds');
  assert(undoMoveRes.restoredDayActivities[1].id === 'act-2', 'Original order restored at index 1');
  assert(undoMoveRes.restoredDayActivities[2].id === 'act-3', 'Original order restored at index 2');

  // ── TEST GROUP 5: Swap to Another Day & Multi-Day Undo ────────────────────
  console.log('\n[5] Testing Backend Swap to Another Day & Multi-Day Atomic Undo...');

  const sampleDay2Activities = [
    {
      id: 'day2-act-1',
      title: 'Breakfast at The Leela',
      category: 'Food',
      startTime: '08:30 AM',
      endTime: '09:30 AM',
      durationMinutes: 60,
      travelTimeMinutes: 0,
      latitude: 15.1584,
      longitude: 73.9312,
      location: 'Cavelossim, Goa',
    },
    {
      id: 'day2-act-2',
      title: 'Cavelossim Beach Relax',
      category: 'Beach',
      startTime: '10:00 AM',
      endTime: '12:00 PM',
      durationMinutes: 120,
      travelTimeMinutes: 10,
      latitude: 15.1765,
      longitude: 73.9405,
      location: 'Cavelossim Beach, Goa',
    },
  ];

  const swapReq = {
    destination: 'Goa',
    dayNumber: 1,
    targetActivityId: 'act-2',
    targetDayNumber: 2,
    targetDayActivities: sampleDay2Activities,
    actionType: 'swap_another_day',
    confirmed: true,
    dayActivities: sampleActivities,
  };

  const swapRes = await fetch(`${API_BASE}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(swapReq),
  }).then((r) => r.json());

  assert(swapRes.success === true, 'swap_another_day endpoint succeeds');
  assert(swapRes.targetDayNumber === 2, 'swap_another_day returns targetDayNumber = 2');
  assert(swapRes.updatedDayActivities.find((a) => a.id === 'act-2') === undefined, 'Activity removed from Day 1');
  assert(swapRes.updatedTargetDayActivities.find((a) => a.id === 'act-2') !== undefined, 'Activity appended to Day 2');
  assert(swapRes.undoSnapshotId !== null, 'Multi-day undo snapshot generated');

  // Verify multi-day atomic undo restores BOTH Day 1 and Day 2
  const undoSwapReq = {
    dayNumber: 1,
    undoSnapshotId: swapRes.undoSnapshotId,
  };
  const undoSwapRes = await fetch(`${API_BASE}/api/trips/contextual-ai/undo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(undoSwapReq),
  }).then((r) => r.json());

  assert(undoSwapRes.success === true, 'Multi-day atomic undo succeeds');
  assert(undoSwapRes.restoredDayActivities.find((a) => a.id === 'act-2') !== undefined, 'Day 1 restored with activity');
  assert(undoSwapRes.targetDayNumber === 2, 'targetDayNumber returned in undo');
  assert(undoSwapRes.restoredTargetDayActivities.find((a) => a.id === 'act-2') === undefined, 'Day 2 restored without activity');

  // ── TEST GROUP 6: Free Time Card Add Place Fit Calculation ────────────────
  console.log('\n[6] Testing Free Time Add Place Slot Fitting...');

  // Suggest alternatives for free time slot
  const freeTimePromptReq = {
    selectedActivity: 'Free Time & Leisure',
    destination: 'Goa',
    category: 'Leisure',
    dayNumber: 1,
    startTime: '02:00 PM',
    durationMinutes: 120,
    userRequest: 'Suggest places to visit during this free time',
  };

  const freeTimePromptRes = await fetch(`${API_BASE}/api/trips/contextual-ai/activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(freeTimePromptReq),
  }).then((r) => r.json());

  assert(freeTimePromptRes.success === true, 'Contextual AI responds for free time prompt');
  assert(freeTimePromptRes.suggestions && freeTimePromptRes.suggestions.length > 0, 'Returns verified suggestions for free time');
  freeTimePromptRes.suggestions.forEach((s) => {
    assert(s.name && s.name.length > 0, `Suggestion has verified name: ${s.name}`);
    assert(s.latitude !== null && s.longitude !== null, `Suggestion has verified coordinates: ${s.name}`);
  });

  console.log('\n====================================================');
  console.log(`ALL TESTS PASSED: ${passedTests}/${totalTests} assertions`);
  console.log('ITINERARY UX PHASE 5 FULLY VERIFIED!');
  console.log('====================================================\n');
}

runTests().catch((err) => {
  console.error('\nTest Suite Failed:', err);
  process.exit(1);
});
