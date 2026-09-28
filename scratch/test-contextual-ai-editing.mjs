// scratch/test-contextual-ai-editing.mjs
import fs from 'fs';
import path from 'path';

console.log('==================================================================');
console.log('✨ VERIFYING PHASE 1 CONTEXTUAL AI EDITING FOR ITINERARY CARDS');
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

const ROOT = 'c:/Users/amruth.ks/Desktop/Tria';

// 1. Check Store
const storePath = path.join(ROOT, 'src/stores/contextualAiStore.ts');
assert(fs.existsSync(storePath), 'contextualAiStore.ts exists');
const storeContent = fs.readFileSync(storePath, 'utf8');
assert(storeContent.includes('export interface ContextualActivityContext'), 'contextualAiStore defines ContextualActivityContext');
assert(storeContent.includes('openContextualAi:'), 'contextualAiStore exports openContextualAi');
assert(storeContent.includes('closeContextualAi:'), 'contextualAiStore exports closeContextualAi');
assert(storeContent.includes('submitAction:'), 'contextualAiStore exports submitAction');
assert(storeContent.includes('activeContext: ContextualActivityContext | null'), 'contextualAiStore manages single activeContext');

// 2. Check ContextualActivityAiPanel
const panelPath = path.join(ROOT, 'src/components/ai/ContextualActivityAiPanel.tsx');
assert(fs.existsSync(panelPath), 'ContextualActivityAiPanel.tsx exists');
const panelContent = fs.readFileSync(panelPath, 'utf8');
assert(panelContent.includes('Ask AI'), 'Panel displays "Ask AI" header title');
assert(panelContent.includes('TARGET ACTIVITY'), 'Panel displays target activity badge');
assert(panelContent.includes('activeContext.title'), 'Panel renders selected activity title');
assert(panelContent.includes('Suggest alternatives'), 'Panel includes "Suggest alternatives" action chip');
assert(panelContent.includes('Find something similar'), 'Panel includes "Find something similar" action chip');
assert(panelContent.includes('Replace this place'), 'Panel includes "Replace this place" action chip');
assert(panelContent.includes('placeholder="How would you like to change this?"'), 'Panel has exact placeholder "How would you like to change this?"');
assert(panelContent.includes('sendBtn'), 'Panel provides send button');
assert(panelContent.includes('closeContextualAi'), 'Panel wires close button to closeContextualAi');

// 3. Check semi-ai-itinerary.tsx (Conversational AI & Semi-AI Generated Itinerary Screen)
const semiAiPath = path.join(ROOT, 'src/app/semi-ai-itinerary.tsx');
assert(fs.existsSync(semiAiPath), 'semi-ai-itinerary.tsx exists');
const semiAiContent = fs.readFileSync(semiAiPath, 'utf8');
assert(semiAiContent.includes('useContextualAiStore'), 'semi-ai-itinerary.tsx imports useContextualAiStore');
assert(semiAiContent.includes('ContextualActivityAiPanel'), 'semi-ai-itinerary.tsx imports ContextualActivityAiPanel');
assert(semiAiContent.includes('styles.askAiCardBtn'), 'semi-ai-itinerary.tsx renders askAiCardBtn on activity cards');
assert(semiAiContent.includes('Ask AI'), 'semi-ai-itinerary.tsx renders Ask AI text button');
assert(semiAiContent.includes('openContextualAi({'), 'semi-ai-itinerary.tsx passes complete activity context to openContextualAi');
assert(semiAiContent.includes('<ContextualActivityAiPanel />'), 'semi-ai-itinerary.tsx mounts ContextualActivityAiPanel');

// 4. Check draft-preview.tsx (Draft Timeline Preview Screen)
const draftPreviewPath = path.join(ROOT, 'src/app/draft-preview.tsx');
assert(fs.existsSync(draftPreviewPath), 'draft-preview.tsx exists');
const draftPreviewContent = fs.readFileSync(draftPreviewPath, 'utf8');
assert(draftPreviewContent.includes('useContextualAiStore'), 'draft-preview.tsx imports useContextualAiStore');
assert(draftPreviewContent.includes('ContextualActivityAiPanel'), 'draft-preview.tsx imports ContextualActivityAiPanel');
assert(draftPreviewContent.includes('styles.askAiCardBtn'), 'draft-preview.tsx renders askAiCardBtn in activityTitleRow');
assert(draftPreviewContent.includes('openContextualAi({'), 'draft-preview.tsx passes activity context to openContextualAi');
assert(draftPreviewContent.includes('<ContextualActivityAiPanel />'), 'draft-preview.tsx mounts ContextualActivityAiPanel');

console.log(`\n==================================================================`);
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
console.log(`==================================================================`);

if (failed > 0) {
  process.exit(1);
}
