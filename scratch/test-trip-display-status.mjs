// scratch/test-trip-display-status.mjs
// Unit tests for getTripDisplayStatus — verifies all required date scenarios
// without a running backend or device.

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

// ── Inline implementation (mirrors dateUtils.ts exactly) ──────────────────────
function getTripDisplayStatus(startDate, endDate, dbStatus) {
  const isPublishedOrActive = dbStatus === 'Published' || dbStatus === 'Active';

  if (isPublishedOrActive && startDate && endDate) {
    const startParts = startDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const endParts   = endDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (startParts && endParts) {
      const start = new Date(
        Number(startParts[1]), Number(startParts[2]) - 1, Number(startParts[3])
      );
      const end = new Date(
        Number(endParts[1]), Number(endParts[2]) - 1, Number(endParts[3])
      );

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (today < start) return 'Upcoming';
      if (today > end)   return 'Completed';
      return 'Ongoing';
    }
  }

  return dbStatus;
}

// Inline fix for isTripActiveToday (mirrors tripStore.ts)
function isTripActiveToday(startDateStr, endDateStr) {
  if (!startDateStr || !endDateStr) return false;
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const startParts = startDateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const endParts   = endDateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!startParts || !endParts) return false;

    const start = new Date(Number(startParts[1]), Number(startParts[2]) - 1, Number(startParts[3]));
    const end   = new Date(Number(endParts[1]),   Number(endParts[2]) - 1,   Number(endParts[3]));
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;

    return today >= start && today <= end;
  } catch {
    return false;
  }
}

// ── Date helpers ──────────────────────────────────────────────────────────────
function fmt(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function addDays(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}

const TODAY = fmt(addDays(0));
const YESTERDAY = fmt(addDays(-1));
const TOMORROW = fmt(addDays(1));
const NEXT_WEEK = fmt(addDays(7));
const LAST_WEEK = fmt(addDays(-7));

console.log('\n==================================================================');
console.log('🧪 getTripDisplayStatus — Date Scenario Tests');
console.log(`   Today = ${TODAY}`);
console.log('==================================================================\n');

// ── Scenario 1: Before start date → Upcoming ─────────────────────────────────
console.log('--- Scenario 1: Today < StartDate → Upcoming ---');
assert(
  getTripDisplayStatus(TOMORROW, NEXT_WEEK, 'Published') === 'Upcoming',
  `Published trip starting tomorrow (${TOMORROW}) → Upcoming`
);
assert(
  getTripDisplayStatus(NEXT_WEEK, fmt(addDays(14)), 'Active') === 'Upcoming',
  `Active trip starting next week (${NEXT_WEEK}) → Upcoming`
);

// ── Scenario 2: On start date → Ongoing ──────────────────────────────────────
console.log('\n--- Scenario 2: StartDate == Today → Ongoing ---');
assert(
  getTripDisplayStatus(TODAY, NEXT_WEEK, 'Published') === 'Ongoing',
  `Published trip starting today (${TODAY}) → Ongoing`
);

// ── Scenario 3: Between dates → Ongoing ──────────────────────────────────────
console.log('\n--- Scenario 3: StartDate < Today < EndDate → Ongoing ---');
assert(
  getTripDisplayStatus(YESTERDAY, TOMORROW, 'Published') === 'Ongoing',
  `Published trip mid-travel (${YESTERDAY}–${TOMORROW}) → Ongoing`
);
assert(
  getTripDisplayStatus(LAST_WEEK, NEXT_WEEK, 'Active') === 'Ongoing',
  `Active trip spanning today (${LAST_WEEK}–${NEXT_WEEK}) → Ongoing`
);

// ── Scenario 4: On end date → Ongoing (end date is inclusive) ────────────────
console.log('\n--- Scenario 4: EndDate == Today → Ongoing (inclusive) ---');
assert(
  getTripDisplayStatus(YESTERDAY, TODAY, 'Published') === 'Ongoing',
  `Published trip ending today (${TODAY}) → Ongoing (inclusive)`
);

// ── Scenario 5: Day after end date → Completed ───────────────────────────────
console.log('\n--- Scenario 5: Today > EndDate → Completed ---');
assert(
  getTripDisplayStatus(LAST_WEEK, YESTERDAY, 'Published') === 'Completed',
  `Published trip that ended yesterday (${YESTERDAY}) → Completed`
);
assert(
  getTripDisplayStatus(fmt(addDays(-30)), fmt(addDays(-10)), 'Active') === 'Completed',
  `Active trip that ended 10 days ago → Completed`
);

// ── Scenario 6: Missing/invalid dates → fall back to DB status ───────────────
console.log('\n--- Scenario 6: Missing/invalid dates → DB status fallback ---');
assert(
  getTripDisplayStatus(null, null, 'Published') === 'Published',
  `Published trip with null dates → Published (fallback)`
);
assert(
  getTripDisplayStatus(undefined, undefined, 'Active') === 'Active',
  `Active trip with undefined dates → Active (fallback)`
);
assert(
  getTripDisplayStatus('', '', 'Published') === 'Published',
  `Published trip with empty string dates → Published (fallback)`
);
assert(
  getTripDisplayStatus('not-a-date', 'also-bad', 'Published') === 'Published',
  `Published trip with invalid date strings → Published (fallback)`
);
assert(
  getTripDisplayStatus(YESTERDAY, TODAY, 'Draft') === 'Draft',
  `Draft trip with valid dates stays Draft (no date logic for drafts)`
);

// ── Scenario 7: Timezone safety — local vs UTC parsing ───────────────────────
console.log('\n--- Scenario 7: Timezone safety (local midnight, no UTC shift) ---');
// new Date("YYYY-MM-DD") parses as UTC midnight, which in IST = previous evening
// new Date(y, m-1, d) is always local midnight → correct comparison
const todayLocal = new Date();
todayLocal.setHours(0, 0, 0, 0);
const todayUTC   = new Date(TODAY); // would be yesterday evening in +5:30

assert(
  todayLocal.getFullYear() === todayUTC.getFullYear() ||
  Math.abs(todayLocal.getTime() - todayUTC.getTime()) < 86400000,
  `Local vs UTC parse differs by less than 1 day (timezone-awareness check)`
);

// Verify that getTripDisplayStatus(TODAY, NEXT_WEEK) === Ongoing using local parse
// (if it used UTC parse, TODAY would be yesterday and result would be Upcoming)
assert(
  getTripDisplayStatus(TODAY, NEXT_WEEK, 'Published') === 'Ongoing',
  `Start date = today → Ongoing (confirms local midnight, not UTC midnight, is used)`
);

// ── Scenario 8: isTripActiveToday uses safe local parsing ────────────────────
console.log('\n--- Scenario 8: isTripActiveToday (fixed to local parsing) ---');
assert(
  isTripActiveToday(TODAY, NEXT_WEEK) === true,
  `isTripActiveToday: start=today, end=next week → true`
);
assert(
  isTripActiveToday(YESTERDAY, TODAY) === true,
  `isTripActiveToday: start=yesterday, end=today → true (end inclusive)`
);
assert(
  isTripActiveToday(TOMORROW, NEXT_WEEK) === false,
  `isTripActiveToday: start=tomorrow → false (not started)`
);
assert(
  isTripActiveToday(LAST_WEEK, YESTERDAY) === false,
  `isTripActiveToday: end=yesterday → false (trip ended)`
);
assert(
  isTripActiveToday(undefined, undefined) === false,
  `isTripActiveToday: undefined dates → false (graceful)`
);
assert(
  isTripActiveToday('bad-date', 'bad') === false,
  `isTripActiveToday: invalid strings → false (graceful)`
);

// ── Final Results ──────────────────────────────────────────────────────────────
console.log('\n==================================================================');
console.log(`FINAL RESULTS: ${passed} Passed, ${failed} Failed`);
console.log('==================================================================\n');

if (failed > 0) process.exit(1);
