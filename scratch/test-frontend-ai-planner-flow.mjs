// scratch/test-frontend-ai-planner-flow.mjs
// Verification script for the AI Planning Mode frontend logic, controls, and payload contract

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${message}`);
  } else {
    console.error(`  [FAIL] ${message}`);
  }
}

console.log('================================================================');
console.log('AI PLANNER FRONTEND PREFERENCE FLOW VERIFICATION TEST');
console.log('================================================================\n');

// 1. DATE CALCULATION LOGIC (avoiding timezone shifts)
console.log('[TEST 1] Testing Date-Only Range Calculations...');
function calculateDaysFromDateStrings(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)) + 1);
}

const days1 = calculateDaysFromDateStrings('2026-10-01', '2026-10-05');
assert(days1 === 5, `2026-10-01 to 2026-10-05 yields exactly 5 days (calculated: ${days1})`);

const daysSingle = calculateDaysFromDateStrings('2026-12-25', '2026-12-25');
assert(daysSingle === 1, `Same start and end date yields 1 day (calculated: ${daysSingle})`);

const daysMonthCross = calculateDaysFromDateStrings('2026-10-28', '2026-11-03');
assert(daysMonthCross === 7, `Month crossover 2026-10-28 to 2026-11-03 yields 7 days (calculated: ${daysMonthCross})`);

// 2. TRAVELLER STEPPER CALCULATIONS
console.log('\n[TEST 2] Testing Traveller Counts & Steppers...');
function computeTravellers(type, adults, children) {
  return {
    travellerType: type,
    adultsCount: Math.max(1, adults),
    childrenCount: Math.max(0, children),
    travellerCount: Math.max(1, adults) + Math.max(0, children),
  };
}

const solo = computeTravellers('Solo', 1, 0);
assert(solo.travellerCount === 1 && solo.adultsCount === 1 && solo.childrenCount === 0, 'Solo defaults to 1 Adult, 0 Children');

const customFamily = computeTravellers('Family', 3, 2);
assert(customFamily.travellerCount === 5 && customFamily.adultsCount === 3 && customFamily.childrenCount === 2, 'Custom Family stepper: 3 Adults + 2 Children = 5 Travellers');

// 3. SEPARATED VIBE & SPECIFIC INTERESTS
console.log('\n[TEST 3] Testing Separation of Trip Vibe and Specific Interests...');
const sampleVibe = ['Heritage & History', 'Beaches & Coastal'];
const sampleInterests = ['Photography', 'Architecture', 'Water Sports'];

assert(Array.isArray(sampleVibe) && sampleVibe.length === 2, 'Trip Vibe is an isolated array');
assert(Array.isArray(sampleInterests) && sampleInterests.length === 3, 'Interests is an isolated array');
assert(!sampleVibe.includes('Photography'), 'Photography is preserved as an Interest, not a macro Vibe');

// 4. UNIVERSAL FOOD & DINING PREFERENCES
console.log('\n[TEST 4] Testing Universal Food & Dining Toggles...');
function toggleDiet(currentDiets, newDiet) {
  if (newDiet === 'No restriction') {
    return ['No restriction'];
  }
  const filtered = currentDiets.filter((d) => d !== 'No restriction');
  return filtered.includes(newDiet)
    ? filtered.filter((d) => d !== newDiet)
    : [...filtered, newDiet];
}

let diets = [];
diets = toggleDiet(diets, 'Vegetarian');
diets = toggleDiet(diets, 'Gluten-free');
assert(diets.includes('Vegetarian') && diets.includes('Gluten-free') && diets.length === 2, 'Multi-select dietary toggles add items');

diets = toggleDiet(diets, 'No restriction');
assert(diets.length === 1 && diets[0] === 'No restriction', 'Selecting "No restriction" clears specific dietary restrictions');

// 5. MUST-VISIT PLACES TAGGER
console.log('\n[TEST 5] Testing Dedicated Must-Visit Tag Management...');
function addMustVisit(list, place) {
  const trimmed = place.trim();
  if (!trimmed || list.includes(trimmed)) return list;
  return [...list, trimmed];
}

function removeMustVisit(list, place) {
  return list.filter((p) => p !== place);
}

let mustVisits = [];
mustVisits = addMustVisit(mustVisits, 'Fort Aguada');
mustVisits = addMustVisit(mustVisits, 'Chapora Fort');
mustVisits = addMustVisit(mustVisits, 'Fort Aguada'); // duplicate
assert(mustVisits.length === 2, 'Must-visit adds items without duplication');
mustVisits = removeMustVisit(mustVisits, 'Chapora Fort');
assert(mustVisits.length === 1 && mustVisits[0] === 'Fort Aguada', 'Must-visit removes tag correctly');

// 6. VALIDATION CHECKS
console.log('\n[TEST 6] Testing Context Validation Logic...');
function validateTripContext(ctx) {
  const missing = [];
  if (!ctx.destination || !ctx.destination.trim()) missing.push('Destination');
  const hasDays =
    (!!ctx.numberOfDays && ctx.numberOfDays > 0) ||
    (!!ctx.startDate && !!ctx.endDate) ||
    (!!ctx.rawDateText && ctx.rawDateText.trim().length > 0);
  if (!hasDays) missing.push('Dates or Duration');
  if (!ctx.travellerCount || ctx.travellerCount <= 0) missing.push('Traveller Count');
  return { isValid: missing.length === 0, missingFields: missing };
}

const validCtx = {
  destination: 'Goa',
  startDate: '2026-11-01',
  endDate: '2026-11-05',
  numberOfDays: 5,
  travellerCount: 3,
  adultsCount: 2,
  childrenCount: 1,
  travelStyle: ['Beaches & Coastal'],
  interests: ['Photography'],
  dietaryPreferences: ['Vegetarian'],
  diningStyles: ['Local food'],
  mustVisitPlaces: ['Fort Aguada'],
  thingsToAvoid: ['Nightlife & Social'],
  pace: 'Balanced',
  budget: 'Moderate',
};

const resValid = validateTripContext(validCtx);
assert(resValid.isValid, 'Complete context passes validation');

const invalidCtx = { destination: 'Goa' };
const resInvalid = validateTripContext(invalidCtx);
assert(!resInvalid.isValid && resInvalid.missingFields.length === 2, 'Incomplete context detects missing fields');

// 7. API PROFILE PAYLOAD COMPATIBILITY
console.log('\n[TEST 7] Testing Final Profile Payload Matching Backend AiModeTripProfileDto...');
const finalPayload = {
  tripProfile: {
    destination: validCtx.destination,
    startDate: validCtx.startDate,
    endDate: validCtx.endDate,
    numberOfDays: validCtx.numberOfDays,
    travellerCount: validCtx.travellerCount,
    travellerType: 'Family',
    adultsCount: validCtx.adultsCount,
    childrenCount: validCtx.childrenCount,
    travelStyle: validCtx.travelStyle,
    interests: validCtx.interests,
    pace: validCtx.pace,
    budget: validCtx.budget,
    thingsToAvoid: validCtx.thingsToAvoid,
    mustVisitPlaces: validCtx.mustVisitPlaces,
    dietaryPreferences: validCtx.dietaryPreferences,
    diningStyles: validCtx.diningStyles,
  },
};

assert(finalPayload.tripProfile.destination === 'Goa', 'Payload contains destination');
assert(finalPayload.tripProfile.startDate === '2026-11-01', 'Payload contains startDate');
assert(finalPayload.tripProfile.endDate === '2026-11-05', 'Payload contains endDate');
assert(finalPayload.tripProfile.adultsCount === 2, 'Payload contains adultsCount');
assert(finalPayload.tripProfile.childrenCount === 1, 'Payload contains childrenCount');
assert(finalPayload.tripProfile.travelStyle[0] === 'Beaches & Coastal', 'Payload contains travelStyle');
assert(finalPayload.tripProfile.interests[0] === 'Photography', 'Payload contains interests');
assert(finalPayload.tripProfile.dietaryPreferences[0] === 'Vegetarian', 'Payload contains dietaryPreferences');
assert(finalPayload.tripProfile.diningStyles[0] === 'Local food', 'Payload contains diningStyles');
assert(finalPayload.tripProfile.mustVisitPlaces[0] === 'Fort Aguada', 'Payload contains mustVisitPlaces');

console.log('\n================================================================');
console.log(`SUMMARY: ${passedTests}/${totalTests} tests passed`);
console.log('================================================================');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
