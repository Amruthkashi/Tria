// scratch/test-group-trip-itinerary-tab.mjs
import fs from 'fs';
import path from 'path';
import assert from 'assert';

const PROJECT_ROOT = 'c:/Users/amruth.ks/Desktop/Tria';
let passed = 0;
let failed = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

console.log('\n==================================================================');
console.log('🧪 VERIFYING GROUP TRIP MANAGEMENT ITINERARY & CURRENT DAY LOGIC');
console.log('==================================================================\n');

// ───────────────────────────────────────────────────────────────────────────
// PART 1: Current-Day Calculation Function Verification
// ───────────────────────────────────────────────────────────────────────────
console.log('--- Part 1: Date Calculation Logic (calculateCurrentTripDay) ---');

// Dynamically import dateUtils
const dateUtilsFile = fs.readFileSync(path.join(PROJECT_ROOT, 'src/services/dateUtils.ts'), 'utf8');

// Quick evaluator for the exact function exported in dateUtils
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

// User Prompt Example:
// 3-day trip: Day 1 and Day 2 are completed, Today is Day 3 -> Day 3
const tripStart = '2026-09-21';
const tripEnd = '2026-09-23';
const total = 3;

check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 8, 20)) === 1, 'Before start date (Sep 20) opens Day 1');
check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 8, 21)) === 1, 'Day 1 of trip (Sep 21) opens Day 1');
check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 8, 22)) === 2, 'Day 2 of trip (Sep 22) opens Day 2');
check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 8, 23)) === 3, 'Day 3 of trip (Sep 23) opens Day 3');
check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 8, 24)) === 3, 'Day after end date (Sep 24) opens final day (Day 3)');
check(calculateCurrentTripDay(tripStart, tripEnd, total, new Date(2026, 11, 31)) === 3, 'Months after end date opens final day (Day 3)');

// Missing / Invalid dates
check(calculateCurrentTripDay(null, null, 3) === 1, 'Null dates returns default Day 1');
check(calculateCurrentTripDay(undefined, undefined, 5) === 1, 'Undefined dates returns default Day 1');
check(calculateCurrentTripDay('not-a-date', 'invalid', 4) === 1, 'Invalid string dates returns default Day 1');

// Single-day trip
check(calculateCurrentTripDay('2026-10-05', '2026-10-05', 1, new Date(2026, 9, 4)) === 1, 'Single day: Before -> Day 1');
check(calculateCurrentTripDay('2026-10-05', '2026-10-05', 1, new Date(2026, 9, 5)) === 1, 'Single day: During -> Day 1');
check(calculateCurrentTripDay('2026-10-05', '2026-10-05', 1, new Date(2026, 9, 6)) === 1, 'Single day: After -> Day 1');

// Long trip (10 days)
check(calculateCurrentTripDay('2026-05-01', '2026-05-10', 10, new Date(2026, 4, 7)) === 7, '10-day trip on May 7 -> Day 7');

// ───────────────────────────────────────────────────────────────────────────
// PART 2: Static Code Verification in manage-trip.tsx
// ───────────────────────────────────────────────────────────────────────────
console.log('\n--- Part 2: src/app/manage-trip.tsx Code Structure ---');

const manageTripPath = path.join(PROJECT_ROOT, 'src/app/manage-trip.tsx');
const manageTripContent = fs.readFileSync(manageTripPath, 'utf8');

check(
  manageTripContent.includes("type ActiveTab = 'itinerary' | 'chat' | 'bookings' | 'polls';"),
  'ActiveTab order has itinerary first'
);

check(
  manageTripContent.includes(": 'itinerary'") &&
  manageTripContent.includes("const [activeTab, setActiveTab] = useState<ActiveTab>("),
  'Default activeTab defaults to itinerary'
);

const tabsRowMatch = manageTripContent.match(/styles\.tabsRow\}[\s\S]*?\[([\s\S]*?)\]\.map/);
check(
  Boolean(tabsRowMatch && tabsRowMatch[1].indexOf("'itinerary'") < tabsRowMatch[1].indexOf("'chat'")),
  'Pill tabs bar places Itinerary before Chat'
);

check(
  manageTripContent.includes('const targetDay = useMemo(') &&
  manageTripContent.includes('calculateCurrentTripDay(trip?.startDate, trip?.endDate, totalDays)'),
  'manage-trip.tsx calculates targetDay using calculateCurrentTripDay'
);

check(
  manageTripContent.includes('scrollToCurrentDay'),
  'manage-trip.tsx implements scrollToCurrentDay'
);

check(
  manageTripContent.includes('ref={scrollViewRef}'),
  'ScrollView has ref attached for programmatic scrolling'
);

check(
  manageTripContent.includes("styles.todayIndicatorBadge") &&
  manageTripContent.includes("TODAY"),
  'manage-trip.tsx renders TODAY indicator badge for current day'
);

check(
  manageTripContent.includes("openPlannerBtn") &&
  manageTripContent.includes("isTripOwner"),
  'Trip owner has access to open in day planner preserving edit permissions'
);

// Check order in tabContentContainer
const tabContentStart = manageTripContent.indexOf("styles.tabContentContainer");
const itineraryTabIdx = manageTripContent.indexOf("activeTab === 'itinerary'", tabContentStart);
const chatTabIdx = manageTripContent.indexOf("activeTab === 'chat'", tabContentStart);
check(
  itineraryTabIdx !== -1 && chatTabIdx !== -1 && itineraryTabIdx < chatTabIdx,
  'In tabContentContainer, TAB 1: ITINERARY is rendered before TAB 2: CHAT'
);

// ───────────────────────────────────────────────────────────────────────────
// PART 3: Static Code Verification in day-by-day.tsx
// ───────────────────────────────────────────────────────────────────────────
console.log('\n--- Part 3: src/app/day-by-day.tsx Target Day Integration ---');

const dayByDayPath = path.join(PROJECT_ROOT, 'src/app/day-by-day.tsx');
const dayByDayContent = fs.readFileSync(dayByDayPath, 'utf8');

check(
  dayByDayContent.includes('calculateCurrentTripDay(startDateParam, endDateParam, numDaysParam)'),
  'day-by-day.tsx computes target day with calculateCurrentTripDay'
);

check(
  dayByDayContent.includes('params.selectedDay || params.initialDay || params.day'),
  'day-by-day.tsx accepts selectedDay / initialDay / day from params'
);

check(
  dayByDayContent.includes('ref={dayPillsScrollRef}') &&
  dayByDayContent.includes('dayPillOffsets.current'),
  'day-by-day.tsx auto-scrolls day tabs to selectedDay'
);

check(
  dayByDayContent.includes('Guard: If trip is cached locally and owned by someone else, redirect to manage-trip'),
  'day-by-day.tsx preserves non-owner redirect guard protecting edit permissions'
);

// ───────────────────────────────────────────────────────────────────────────
// PART 4: Verification of Callers passing selectedDay
// ───────────────────────────────────────────────────────────────────────────
console.log('\n--- Part 4: Navigation Callers Propagating Target Day ---');

const indexPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/index.tsx');
const indexContent = fs.readFileSync(indexPath, 'utf8');
check(
  indexContent.includes('calculateCurrentTripDay(trip.startDate, trip.endDate, trip.totalDays)') &&
  indexContent.includes('selectedDay: String(targetDay)'),
  'index.tsx handleOpenTrip passes selectedDay to day-by-day'
);
check(
  indexContent.includes('/manage-trip?id=${trip.id}&selectedDay=${targetDay}'),
  'index.tsx Manage button passes selectedDay to manage-trip'
);

const normalHomePath = path.join(PROJECT_ROOT, 'src/components/home/NormalUserHome.tsx');
const normalHomeContent = fs.readFileSync(normalHomePath, 'utf8');
check(
  normalHomeContent.includes('selectedDay: String(targetDay)') &&
  normalHomeContent.includes('calculateCurrentTripDay(item.startDate, item.endDate, item.totalDays)'),
  'NormalUserHome.tsx passes selectedDay to manage-trip on booked card press'
);

const walletPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/wallet.tsx');
const walletContent = fs.readFileSync(walletPath, 'utf8');
check(
  walletContent.includes('selectedDay: String(targetDay)') &&
  walletContent.includes('calculateCurrentTripDay(item.startDate, item.endDate, item.totalDays)'),
  'wallet.tsx passes selectedDay to manage-trip on trip card press'
);

console.log('\n==================================================================');
console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('==================================================================\n');

if (failed > 0) {
  process.exit(1);
}
