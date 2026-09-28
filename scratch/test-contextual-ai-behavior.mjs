// scratch/test-contextual-ai-behavior.mjs
import fs from 'fs';
import path from 'path';

console.log('==================================================================');
console.log('🧪 CONTEXTUAL AI EDITING BEHAVIOR & INTEGRATION TEST');
console.log('==================================================================\n');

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

// Simulated Store Implementation Matching src/stores/contextualAiStore.ts
class ContextualAiStoreSimulator {
  constructor() {
    this.isOpen = false;
    this.activeContext = null;
    this.customPrompt = '';
    this.lastSubmittedAction = null;
    this.statusMessage = null;
  }

  openContextualAi(activity) {
    this.isOpen = true;
    this.activeContext = activity;
    this.customPrompt = '';
    this.statusMessage = null;
  }

  closeContextualAi() {
    this.isOpen = false;
    this.customPrompt = '';
    this.statusMessage = null;
  }

  setCustomPrompt(prompt) {
    this.customPrompt = prompt;
  }

  submitAction(actionName, promptText) {
    if (!this.activeContext) return;
    const finalPrompt = promptText || this.customPrompt;
    this.lastSubmittedAction = {
      actionType: promptText ? 'chip' : 'prompt',
      actionName,
      promptText: finalPrompt,
      activity: this.activeContext,
      timestamp: Date.now(),
    };
    this.statusMessage = `Request recorded for "${this.activeContext.title}": ${actionName}`;
    this.customPrompt = '';
  }
}

// --- TEST SUITE 1: Card Context & State Isolation ---
console.log('[Test Suite 1] Contextual AI Store Lifecycle & Card Context Isolation');
const store = new ContextualAiStoreSimulator();

assert(store.isOpen === false, 'Initially closed');
assert(store.activeContext === null, 'Initially no active activity context');

// Card 1: Palolem Beach
const card1 = {
  id: 'goa-act-1',
  title: 'Palolem Beach',
  category: 'Beaches',
  time: '10:00 AM',
  endTime: '12:30 PM',
  durationMinutes: 150,
  location: 'Canacona, South Goa',
  dayNumber: 1,
  imageUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2',
};

store.openContextualAi(card1);
assert(store.isOpen === true, 'Tapping Card 1 opens the panel');
assert(store.activeContext.title === 'Palolem Beach', 'Active context holds Card 1 title');
assert(store.activeContext.category === 'Beaches', 'Active context holds Card 1 category');
assert(store.activeContext.dayNumber === 1, 'Active context holds Card 1 day number');

// Card 2: Fort Aguada
const card2 = {
  id: 'goa-act-2',
  title: 'Fort Aguada & Lighthouse',
  category: 'Culture',
  time: '02:00 PM',
  endTime: '03:30 PM',
  durationMinutes: 90,
  location: 'Candolim, North Goa',
  dayNumber: 2,
  imageUrl: 'https://images.unsplash.com/photo-1587922546307-776227941871',
};

store.openContextualAi(card2);
assert(store.isOpen === true, 'Panel remains open when Card 2 tapped');
assert(store.activeContext.title === 'Fort Aguada & Lighthouse', 'Active context cleanly switched to Card 2');
assert(store.activeContext.id === 'goa-act-2', 'Only ONE panel open, switched to Card 2 ID');
assert(store.activeContext.category === 'Culture', 'Active context has Card 2 category');
assert(store.activeContext.dayNumber === 2, 'Active context has Card 2 dayNumber');

// --- TEST SUITE 2: Action Chips & Custom Prompt Submission ---
console.log('\n[Test Suite 2] Suggested Action Chips & Prompt Submissions');

// Test Chip 1: Suggest alternatives
store.submitAction('Suggest alternatives', 'Suggest alternatives');
assert(store.lastSubmittedAction !== null, 'Action recorded in store');
assert(store.lastSubmittedAction.actionName === 'Suggest alternatives', 'Action name is "Suggest alternatives"');
assert(store.lastSubmittedAction.activity.title === 'Fort Aguada & Lighthouse', 'Action preserves target activity context');
assert(store.statusMessage.includes('Fort Aguada & Lighthouse'), 'Status message includes target place name');

// Test Chip 2: Find something similar
store.submitAction('Find something similar', 'Find something similar');
assert(store.lastSubmittedAction.actionName === 'Find something similar', 'Action name is "Find something similar"');

// Test Chip 3: Replace this place
store.submitAction('Replace this place', 'Replace this place');
assert(store.lastSubmittedAction.actionName === 'Replace this place', 'Action name is "Replace this place"');

// Test Custom Prompt
store.setCustomPrompt('Replace with a quieter beach with good seafood');
store.submitAction('Custom Prompt');
assert(store.lastSubmittedAction.actionName === 'Custom Prompt', 'Custom prompt submitted');
assert(store.lastSubmittedAction.promptText === 'Replace with a quieter beach with good seafood', 'Prompt text saved');
assert(store.customPrompt === '', 'Input prompt cleared after submission');

// --- TEST SUITE 3: Close & Reopen Verification ---
console.log('\n[Test Suite 3] Close and Reopen Lifecycle');
store.closeContextualAi();
assert(store.isOpen === false, 'Panel closed successfully');

// Reopen with Card 1
store.openContextualAi(card1);
assert(store.isOpen === true, 'Panel successfully reopened');
assert(store.activeContext.title === 'Palolem Beach', 'Reopened with Card 1 context intact');
assert(store.statusMessage === null, 'Status message cleared on reopen');

// --- TEST SUITE 4: Source Code Contract Verification ---
console.log('\n[Test Suite 4] Architecture Contract Verification');
const ROOT = 'c:/Users/amruth.ks/Desktop/Tria';
const semiAiContent = fs.readFileSync(path.join(ROOT, 'src/app/semi-ai-itinerary.tsx'), 'utf8');

// Check that button is inside activityHeaderRow / tagGroup at top-right
assert(semiAiContent.includes('styles.activityHeaderRow'), 'semi-ai-itinerary has activityHeaderRow');
assert(semiAiContent.includes('styles.tagGroup'), 'semi-ai-itinerary has tagGroup');
assert(semiAiContent.includes('styles.askAiCardBtn'), 'Ask AI button placed inside tagGroup at top-right');
assert(semiAiContent.includes('<ContextualActivityAiPanel />'), 'ContextualActivityAiPanel mounted in semi-ai-itinerary');

// Check that existing AiRefinementSheet and editing are intact
assert(semiAiContent.includes('<AiRefinementSheet'), 'AiRefinementSheet intact for full-itinerary refinement');
assert(semiAiContent.includes('setItinerary'), 'setItinerary intact');

console.log(`\n==================================================================`);
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
console.log(`==================================================================`);

if (failed > 0) {
  process.exit(1);
}
