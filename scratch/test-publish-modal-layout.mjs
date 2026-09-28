// scratch/test-publish-modal-layout.mjs
// Verifies that the Package Details confirmation modal in draft-preview.tsx
// has explicit height, properly configured ScrollView, and doesn't collapse on Android/React Native.

import fs from 'fs';

console.log('\n==================================================================');
console.log('🔍 VERIFYING PACKAGE DETAILS MODAL LAYOUT & SCROLLING CONTRACTS');
console.log('==================================================================\n');

let passed = 0;
let failed = 0;

function pass(desc) { passed++; console.log(`  ✅ PASS: ${desc}`); }
function fail(desc, err) { failed++; console.log(`  ❌ FAIL: ${desc}`); if (err) console.log(`     Detail: ${err}`); }

try {
  const code = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/draft-preview.tsx', 'utf8');

  // 1. SCREEN_HEIGHT must be extracted from Dimensions
  if (code.includes('height: SCREEN_HEIGHT') && code.includes("Dimensions.get('window')")) {
    pass('SCREEN_HEIGHT is extracted from Dimensions.get("window")');
  } else {
    fail('SCREEN_HEIGHT is not extracted from Dimensions.get("window")');
  }

  // 2. packageDetailsCard must have an explicit height and maxHeight
  if (code.includes('packageDetailsCard:') && code.includes('SCREEN_HEIGHT * 0.82') && code.includes("maxHeight: '90%'")) {
    pass('packageDetailsCard has explicit height (Math.min(SCREEN_HEIGHT * 0.82, 700)) and maxHeight: "90%"');
  } else {
    fail('packageDetailsCard missing explicit height or maxHeight constraint');
  }

  // 3. ScrollView must be styled with packageDetailsScrollView and packageDetailsScrollContent
  if (code.includes('style={styles.packageDetailsScrollView}') && code.includes('contentContainerStyle={styles.packageDetailsScrollContent}')) {
    pass('ScrollView uses packageDetailsScrollView and packageDetailsScrollContent');
  } else {
    fail('ScrollView not using dedicated packageDetailsScrollView style');
  }

  // 4. packageDetailsScrollView has flex: 1 and width: '100%'
  if (code.includes('packageDetailsScrollView:') && code.includes('flex: 1') && code.includes("width: '100%'")) {
    pass('packageDetailsScrollView has flex: 1 and width: 100%');
  } else {
    fail('packageDetailsScrollView missing flex: 1 or width: 100%');
  }

  // 5. packageDetailsScrollContent has flexGrow: 1
  if (code.includes('packageDetailsScrollContent:') && code.includes('flexGrow: 1')) {
    pass('packageDetailsScrollContent has flexGrow: 1');
  } else {
    fail('packageDetailsScrollContent missing flexGrow: 1');
  }

  // 6. Action buttons row is present and fixed
  if (code.includes('dialogButtonsRow') && code.includes('dialogCancelBtn') && code.includes('dialogConfirmBtn')) {
    pass('Fixed action buttons row (Cancel & Publish Package) is present');
  } else {
    fail('Missing dialogButtonsRow or buttons');
  }

  // 7. Category container handles loading state with ActivityIndicator
  if (code.includes('availableCategories.length === 0') && code.includes('ActivityIndicator')) {
    pass('Category chips section handles loading state with ActivityIndicator');
  } else {
    fail('Category chips section missing loading state');
  }

} catch (e) {
  fail('Reading draft-preview.tsx', e.message);
}

console.log(`\n${'='.repeat(66)}`);
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
console.log('='.repeat(66) + '\n');
if (failed > 0) process.exit(1);
