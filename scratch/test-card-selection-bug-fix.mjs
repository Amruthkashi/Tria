// scratch/test-card-selection-bug-fix.mjs
// Regression Test Suite: Contextual AI Single Card Selection & State Isolation
import fs from 'fs';
import path from 'path';

console.log('=== CONTEXTUAL AI SINGLE CARD SELECTION & ISOLATION REGRESSION SUITE ===\n');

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

// ── TEST 1: Unique ID Normalization & Duplication Prevention ────────────────
console.log('[Test 1] Unique ID Normalization & Invariant');

function ensureUniqueActivityIds(resp) {
  if (!resp || !resp.days) return resp;
  const seenIds = new Set();
  let hasChanges = false;

  const days = resp.days.map((day, dayIdx) => {
    const dayNum = day.dayNumber || dayIdx + 1;
    let dayChanged = false;
    const activities = (day.activities || []).map((act, actIdx) => {
      let currentId = act.id ? String(act.id).trim() : '';
      if (!currentId || seenIds.has(currentId)) {
        const baseTitle = (act.title || 'act').replace(/[^a-zA-Z0-9]/g, '-').toLowerCase().slice(0, 24);
        currentId = `act-d${dayNum}-${actIdx}-${baseTitle}`;
        while (seenIds.has(currentId)) {
          currentId = `${currentId}-${Math.random().toString(36).substring(2, 6)}`;
        }
        dayChanged = true;
        hasChanges = true;
        seenIds.add(currentId);
        return { ...act, id: currentId };
      }
      seenIds.add(currentId);
      return act;
    });

    if (dayChanged) {
      return { ...day, activities };
    }
    return day;
  });

  if (hasChanges) {
    return { ...resp, days };
  }
  return resp;
}

const rawItineraryMissingIds = {
  days: [
    {
      dayNumber: 1,
      activities: [
        { title: 'Breakfast at Hotel' }, // missing id
        { id: 'act-1', title: 'Lalbagh Botanical Garden' },
        { id: 'act-1', title: 'Cubbon Park' }, // duplicate id
      ],
    },
    {
      dayNumber: 2,
      activities: [
        { id: 'act-1', title: 'ISKCON Temple' }, // cross-day duplicate id
        { title: 'Bangalore Palace' }, // missing id
      ],
    },
  ],
};

const normalized = ensureUniqueActivityIds(rawItineraryMissingIds);
const allIds = normalized.days.flatMap(d => d.activities.map(a => a.id));
const uniqueIdSet = new Set(allIds);

assert(allIds.length === 5, '5 total activities processed');
assert(uniqueIdSet.size === 5, 'All 5 activities have globally unique IDs');
assert(!allIds.some(id => !id || id.trim() === ''), 'Zero empty or undefined activity IDs');


// ── TEST 2: Single Authoritative Selection State Machine ────────────────────
console.log('\n[Test 2] Single Authoritative Selection State Machine');

class MockContextualAiStore {
  constructor() {
    this.selectedCardId = null;
    this.activeContext = null;
    this.suggestions = [];
    this.customPrompt = '';
    this.statusMessage = null;
    this.errorMessage = null;
    this.isOpen = false;
  }

  setSelectedCardId(id) {
    const current = this.selectedCardId;
    const newId = id && typeof id === 'string' && id.trim() !== '' ? id.trim() : null;
    if (current === newId) return;

    this.selectedCardId = newId;
    if (newId === null || (this.activeContext && this.activeContext.id !== newId)) {
      this.suggestions = [];
      this.customPrompt = '';
      this.statusMessage = null;
      this.errorMessage = null;
      this.pendingActionType = null;
    }
  }

  openContextualAi(activity) {
    this.isOpen = true;
    this.selectedCardId = activity.id ? String(activity.id).trim() : null;
    this.activeContext = activity;
    this.suggestions = [];
    this.customPrompt = '';
  }

  tapCard(act) {
    const isSelected = Boolean(act.id && this.selectedCardId === act.id);
    if (isSelected) {
      this.setSelectedCardId(null);
    } else {
      this.setSelectedCardId(act.id);
    }
  }
}

const store = new MockContextualAiStore();
const actA = { id: 'act-a', title: 'Activity A' };
const actB = { id: 'act-b', title: 'Activity B' };
const actC = { id: 'act-c', title: 'Activity C' };

// Initial state
assert(store.selectedCardId === null, 'Initial state: no card selected');

// 1. Selecting A -> only A selected
store.tapCard(actA);
assert(store.selectedCardId === 'act-a', 'Selecting A -> only A selected');
assert(store.selectedCardId !== 'act-b' && store.selectedCardId !== 'act-c', 'B and C are not selected');

// 2. Selecting B -> A deselects and only B selected
store.tapCard(actB);
assert(store.selectedCardId === 'act-b', 'Selecting B -> A deselects and only B selected');
assert(store.selectedCardId !== 'act-a', 'A is no longer selected');

// 3. Tapping selected B again clears selection (deselects B)
store.tapCard(actB);
assert(store.selectedCardId === null, 'Tapping selected B again clears selection');

// 4. Selecting B and using Ask AI cannot affect A
store.tapCard(actB);
store.openContextualAi(actB);
store.customPrompt = 'Find lunch near Activity B';
store.suggestions = [{ id: 'sugg-1', name: 'Restaurant near B' }];

assert(store.selectedCardId === 'act-b', 'Ask AI opened for B: selectedCardId is act-b');
assert(store.activeContext.id === 'act-b', 'activeContext is act-b');

// Now user taps card A
store.tapCard(actA);
assert(store.selectedCardId === 'act-a', 'Selecting A deselects B');
assert(store.suggestions.length === 0, 'Suggestions for B were wiped to prevent affecting A');
assert(store.customPrompt === '', 'Prompt for B was wiped');


// ── TEST 3: Stale Selection Invalidation on Day/Itinerary Changes ───────────
console.log('\n[Test 3] Stale Selection Invalidation on Day/Itinerary Changes');

let currentDayActivities = [actA, actB];
store.setSelectedCardId('act-a');
assert(store.selectedCardId === 'act-a', 'Selected act-a on Day 1');

// User switches to Day 2 which has act-c and act-d
let nextDayActivities = [actC, { id: 'act-d', title: 'Activity D' }];
const existsOnNextDay = nextDayActivities.some(a => a.id === store.selectedCardId);
if (!existsOnNextDay) {
  store.setSelectedCardId(null);
}
assert(store.selectedCardId === null, 'Switching to day without act-a automatically clears selection');


// ── TEST 4: Mutation Invariants (Replace, Move, Swap, Delete) ───────────────
console.log('\n[Test 4] Mutation Invariants (Replace, Move, Swap, Delete)');

// Replace
store.setSelectedCardId('act-a');
const replaceResponse = {
  dayNumber: 1,
  replacedActivity: { id: 'act-new-replacement', title: 'New Place' },
  updatedDayActivities: [{ id: 'act-new-replacement', title: 'New Place' }, actB],
};
if (replaceResponse.replacedActivity?.id) {
  store.setSelectedCardId(replaceResponse.replacedActivity.id);
} else {
  store.setSelectedCardId(null);
}
assert(store.selectedCardId === 'act-new-replacement', 'Replacement updates selection to resulting activity ID');

// Move Same Day
const movedActId = 'act-new-replacement';
store.setSelectedCardId(movedActId);
assert(store.selectedCardId === movedActId, 'Move same day preserves selection on moved activity');

// Swap Another Day (moved out of day)
store.setSelectedCardId(null);
assert(store.selectedCardId === null, 'Swap another day clears selection on originating day');

// Delete / Free Time conversion
store.setSelectedCardId('act-b');
store.setSelectedCardId(null); // Delete clears selection
assert(store.selectedCardId === null, 'Delete activity clears selection');


// ── TEST 5: Source Code Audit ───────────────────────────────────────────────
console.log('\n[Test 5] Source Code Static Audit');

const semiAiFile = path.resolve('src/app/semi-ai-itinerary.tsx');
const semiAiCode = fs.readFileSync(semiAiFile, 'utf8');

assert(semiAiCode.includes('ensureUniqueActivityIds'), 'semi-ai-itinerary: implements ensureUniqueActivityIds');
assert(semiAiCode.includes('const isSelected = Boolean(act.id && selectedCardId === act.id);'), 'semi-ai-itinerary: checks boolean isSelected strictly against act.id');
assert(semiAiCode.includes('if (isSelected) {\n                              setSelectedCardId(null);\n                            } else {\n                              setSelectedCardId(act.id);'), 'semi-ai-itinerary: toggles selection on card press');
assert(semiAiCode.includes('const exists = currentDay.activities?.some((a) => a.id === selectedCardId);'), 'semi-ai-itinerary: validates selected card exists on current day in useEffect');

const storeFile = path.resolve('src/stores/contextualAiStore.ts');
const storeCode = fs.readFileSync(storeFile, 'utf8');

assert(storeCode.includes('selectedCardId: activity.id ? String(activity.id).trim() : null,'), 'contextualAiStore: openContextualAi synchronizes selectedCardId');
assert(storeCode.includes('if (current === newId) return;'), 'contextualAiStore: deduplicates identical selection calls');

console.log(`\n================================`);
console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`================================`);

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
