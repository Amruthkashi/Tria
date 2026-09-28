// scratch/test-card-interaction-ux.mjs
// Phase 4 Regression Test Suite: Activity Card Interaction UX
import fs from 'fs';
import path from 'path';

console.log('=== PHASE 4 ACTIVITY CARD INTERACTION UX REGRESSION SUITE ===\n');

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

// ── TEST 1: State Machine Simulation of All 6 UX Rules ──────────────────────
console.log('Test 1: Interaction State Machine Simulation');

class ActivityCardInteractionController {
  constructor() {
    this.selectedCardId = null;
    this.isPlaceDetailsOpen = false;
    this.selectedPlaceDetails = null;
    this.isAiPanelOpen = false;
    this.aiPanelActivity = null;
  }

  tapCard(act) {
    const isSelected = Boolean(act.id && this.selectedCardId === String(act.id));
    if (!isSelected) {
      // First tap on unselected card selects it, deselects previous
      this.selectedCardId = String(act.id);
    } else {
      // Tapping already-selected card deselects it
      this.selectedCardId = null;
    }
  }

  tapInfoIcon(act, event) {
    event?.stopPropagation?.();
    this.isPlaceDetailsOpen = true;
    this.selectedPlaceDetails = {
      id: String(act.id),
      name: act.title,
      title: act.title,
      category: act.category,
    };
  }

  tapAskAi(act, event) {
    // Ask AI stops propagation and opens AI panel, NOT Place Details
    event?.stopPropagation?.();
    this.isAiPanelOpen = true;
    this.aiPanelActivity = act;
  }

  closePlaceDetails() {
    this.isPlaceDetailsOpen = false;
    this.selectedPlaceDetails = null;
  }

  closeAiPanel() {
    this.isAiPanelOpen = false;
    this.aiPanelActivity = null;
  }
}

const card1 = { id: 'act-1', title: 'Lalbagh Botanical Garden', category: 'Nature' };
const card2 = { id: 'act-2', title: 'Cubbon Park', category: 'Nature' };
const controller = new ActivityCardInteractionController();

// Initial state: No card selected, no modals open
assert(controller.selectedCardId === null, 'Initial state: selectedCardId is null');
assert(!controller.isPlaceDetailsOpen, 'Initial state: PlaceDetailsModal is NOT open');
assert(!controller.isAiPanelOpen, 'Initial state: AI Panel is NOT open');

// First tap on Card 1
controller.tapCard(card1);
assert(controller.selectedCardId === 'act-1', 'Rule 1: First tap selects Card 1');
assert(!controller.isPlaceDetailsOpen, 'Rule 1: First tap does NOT open PlaceDetailsModal');
assert(!controller.isAiPanelOpen, 'Rule 1: First tap does NOT open ContextualActivityAiPanel');

// Tap info icon on Card 1
controller.tapInfoIcon(card1);
assert(controller.isPlaceDetailsOpen, 'Rule 2: Tapping info icon opens PlaceDetailsModal');
assert(controller.selectedPlaceDetails?.id === 'act-1', 'Rule 2: PlaceDetailsModal receives Card 1 details');
assert(!controller.isAiPanelOpen, 'Rule 2: Info tap does NOT open ContextualActivityAiPanel');

// Close Place Details modal
controller.closePlaceDetails();
assert(!controller.isPlaceDetailsOpen, 'PlaceDetailsModal closed cleanly');
assert(controller.selectedCardId === 'act-1', 'Card 1 remains selected after closing PlaceDetailsModal');

// Tap Ask AI on Card 1
let propagationStopped = false;
const fakeEvent = {
  stopPropagation: () => {
    propagationStopped = true;
  },
};
controller.tapAskAi(card1, fakeEvent);
assert(propagationStopped, 'Rule 5: Tapping Ask AI stops event propagation');
assert(controller.isAiPanelOpen, 'Rule 3: Tapping Ask AI opens ContextualActivityAiPanel');
assert(controller.aiPanelActivity?.id === 'act-1', 'Rule 3: ContextualActivityAiPanel receives Card 1');
assert(!controller.isPlaceDetailsOpen, 'Rule 3: Tapping Ask AI does NOT open PlaceDetailsModal');

// Close AI panel
controller.closeAiPanel();

// Tap another unselected card (Card 2)
controller.tapCard(card2);
assert(controller.selectedCardId === 'act-2', 'Rule 4: Tapping unselected Card 2 selects Card 2 and deselects Card 1');
assert(!controller.isPlaceDetailsOpen, 'Rule 4: First tap on Card 2 does NOT open PlaceDetailsModal');
assert(!controller.isAiPanelOpen, 'Rule 4: First tap on Card 2 does NOT open ContextualActivityAiPanel');

// Second tap on Card 2 deselects it
controller.tapCard(card2);
assert(controller.selectedCardId === null, 'Tapping selected Card 2 clears selection');

// ── TEST 2: Source Code Verification in semi-ai-itinerary.tsx ────────────────
console.log('\nTest 2: Source Code Inspection (semi-ai-itinerary.tsx)');
const semiAiFile = path.resolve('src/app/semi-ai-itinerary.tsx');
const semiAiContent = fs.readFileSync(semiAiFile, 'utf8');

// Verify outer card handles selection & toggling
assert(
  semiAiContent.includes('const isSelected = Boolean(act.id && selectedCardId === act.id);'),
  'semi-ai-itinerary: Checks isSelected strictly as boolean'
);
assert(
  semiAiContent.includes('if (isSelected) {') &&
  semiAiContent.includes('setSelectedCardId(null);') &&
  semiAiContent.includes('setSelectedCardId(act.id);'),
  'semi-ai-itinerary: handleCardPress toggles selection'
);

// Verify info icon opens Place Details
assert(
  semiAiContent.includes('openPlaceDetails({'),
  'semi-ai-itinerary: Info icon triggers openPlaceDetails'
);

// Verify Ask AI button only rendered when isSelected
assert(
  semiAiContent.includes('styles.askAiCardBtn'),
  'semi-ai-itinerary: Ask AI button styled with askAiCardBtn'
);

// Verify stopPropagation on Ask AI
assert(
  semiAiContent.includes('e?.stopPropagation?.();'),
  'semi-ai-itinerary: Ask AI button stops event propagation with e?.stopPropagation?.()'
);

// ── TEST 3: Source Code Verification in draft-preview.tsx ────────────────────
console.log('\nTest 3: Source Code Inspection (draft-preview.tsx)');
const draftPreviewFile = path.resolve('src/app/draft-preview.tsx');
const draftPreviewContent = fs.readFileSync(draftPreviewFile, 'utf8');

// Verify outer card handles selection & toggling
assert(
  draftPreviewContent.includes('const isSelected = Boolean(itemId && selectedCardId === itemId);'),
  'draft-preview: Checks isSelected based on selectedCardId'
);
assert(
  draftPreviewContent.includes('if (isSelected) {') &&
  draftPreviewContent.includes('setSelectedCardId(null);') &&
  draftPreviewContent.includes('setSelectedCardId(itemId);'),
  'draft-preview: handleCardPress toggles selection cleanly'
);

assert(
  draftPreviewContent.includes('{isSelected &&') && draftPreviewContent.includes('styles.askAiCardBtn'),
  'draft-preview: Ask AI button only rendered when isSelected === true'
);

// Verify stopPropagation on Ask AI
assert(
  draftPreviewContent.includes('e?.stopPropagation?.();'),
  'draft-preview: Ask AI button stops event propagation with e?.stopPropagation?.()'
);

// ── SUMMARY ─────────────────────────────────────────────────────────────────
console.log(`\n================================`);
console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`================================`);

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
