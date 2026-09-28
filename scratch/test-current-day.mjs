// scratch/test-current-day.mjs
import assert from 'assert';

function parseLocalDate(dateValue) {
  if (!dateValue) return null;
  if (dateValue instanceof Date) return isNaN(dateValue.getTime()) ? null : dateValue;
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    const [year, month, day] = dateValue.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(dateValue);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function calculateCurrentTripDay(startDate, endDate, totalDays, referenceDate) {
  const startObj = parseLocalDate(startDate);
  if (!startObj) {
    // Missing or invalid start date -> preserve default (Day 1)
    return 1;
  }

  const startMidnight = new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate());
  const refObj = referenceDate ? new Date(referenceDate) : new Date();
  const todayMidnight = new Date(refObj.getFullYear(), refObj.getMonth(), refObj.getDate());

  // Rule 1: Before trip start date -> Day 1
  if (todayMidnight.getTime() < startMidnight.getTime()) {
    return 1;
  }

  // Derive total days or final day
  let finalDay = typeof totalDays === 'number' && totalDays > 0 ? totalDays : 0;

  let endObj = parseLocalDate(endDate);
  if (!endObj && finalDay > 0) {
    endObj = new Date(startMidnight.getFullYear(), startMidnight.getMonth(), startMidnight.getDate() + finalDay - 1);
  } else if (endObj && finalDay <= 0) {
    const endMidnight = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate());
    const dayDiff = Math.round((endMidnight.getTime() - startMidnight.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    finalDay = Math.max(1, dayDiff);
  } else if (!endObj && finalDay <= 0) {
    finalDay = 1;
  }

  // Rule 3: After trip end date -> open final day
  if (endObj) {
    const endMidnight = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate());
    if (todayMidnight.getTime() > endMidnight.getTime()) {
      return Math.max(1, finalDay);
    }
  }

  // Rule 2: During trip -> open today's corresponding day
  const diffMs = todayMidnight.getTime() - startMidnight.getTime();
  const elapsedDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;

  if (finalDay > 0) {
    return Math.min(Math.max(1, elapsedDays), finalDay);
  }
  return Math.max(1, elapsedDays);
}

// Test cases
console.log('Running test cases for calculateCurrentTripDay...');

// 3-day trip: 2026-09-21 to 2026-09-23
const start = '2026-09-21';
const end = '2026-09-23';
const total = 3;

// Before start
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 8, 20)), 1, 'Before start should be Day 1');
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 0, 1)), 1, 'Long before start should be Day 1');

// During trip
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 8, 21)), 1, 'Start day should be Day 1');
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 8, 22)), 2, 'Middle day should be Day 2');
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 8, 23)), 3, 'End day should be Day 3');

// After trip
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 8, 24)), 3, 'Day after end should be Day 3 (final day)');
assert.strictEqual(calculateCurrentTripDay(start, end, total, new Date(2026, 9, 15)), 3, 'Way after end should be Day 3 (final day)');

// Missing end date but totalDays provided
assert.strictEqual(calculateCurrentTripDay(start, null, 3, new Date(2026, 8, 22)), 2, 'No end date, day 2');
assert.strictEqual(calculateCurrentTripDay(start, null, 3, new Date(2026, 8, 24)), 3, 'No end date, after totalDays should be 3');

// Missing totalDays but end date provided
assert.strictEqual(calculateCurrentTripDay(start, end, 0, new Date(2026, 8, 22)), 2, 'No totalDays, day 2');
assert.strictEqual(calculateCurrentTripDay(start, end, 0, new Date(2026, 8, 25)), 3, 'No totalDays, after end date should be 3');

// Missing or invalid dates
assert.strictEqual(calculateCurrentTripDay(null, null, 3), 1, 'Null dates should return Day 1');
assert.strictEqual(calculateCurrentTripDay(undefined, undefined, 5), 1, 'Undefined dates should return Day 1');
assert.strictEqual(calculateCurrentTripDay('invalid', 'dates', 4), 1, 'Invalid string dates should return Day 1');

console.log('✅ ALL TEST CASES PASSED!');
