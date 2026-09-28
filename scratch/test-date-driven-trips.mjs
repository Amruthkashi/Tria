// scratch/test-date-driven-trips.mjs
// Verification suite for date-driven Normal User trip organization
import fs from 'fs';
import path from 'path';

const PROJECT_ROOT = 'c:/Users/amruth.ks/Desktop/Tria';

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

async function run() {
  console.log('\n==================================================================');
  console.log('📅 VERIFYING DATE-DRIVEN TRIP ORGANIZATION & SORTING');
  console.log('==================================================================\n');

  // Import dateUtils from compiled/transpiled JS or directly evaluate its logic
  // We will read dateUtils.ts to test both the exported implementation and the source file
  const dateUtilsPath = path.join(PROJECT_ROOT, 'src/services/dateUtils.ts');
  const dateUtilsContent = fs.readFileSync(dateUtilsPath, 'utf8');
  const dateUtilsUrl = new URL(`file:///${dateUtilsPath.replace(/\\/g, '/')}`).href;

  const {
    isValidDateString,
    getTripDateCategory,
    getTripDisplayStatus,
    sortUpcomingTrips,
    sortOngoingTrips,
    sortCompletedTrips,
    categorizeAndSortTrips,
    getDefaultEndDateString,
  } = await import(dateUtilsUrl);

  // Simulated Reference Date: 2026-09-21 (Local midnight)
  const testRefDate = new Date(2026, 8, 21, 0, 0, 0, 0); // Sep 21, 2026

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Date String Validation & Edge Cases
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Date Validation & Edge Case Handling ---');
  assert(isValidDateString('2026-09-21'), 'Valid date string "2026-09-21" returns true');
  assert(isValidDateString('2024-02-29'), 'Valid leap year date "2024-02-29" returns true');
  assert(!isValidDateString('2026-02-29'), 'Invalid leap year date "2026-02-29" returns false');
  assert(!isValidDateString('invalid-date'), 'Arbitrary text "invalid-date" returns false');
  assert(!isValidDateString(''), 'Empty string returns false');
  assert(!isValidDateString(null), 'Null date returns false');
  assert(!isValidDateString(undefined), 'Undefined date returns false');
  assert(!isValidDateString('2026-13-40'), 'Out of range month/day returns false');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Date Boundaries (Before, During, After Trip)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Trip Date Classification (Ref Date: 2026-09-21) ---');

  // 2a. Before trip (today < startDate) -> Upcoming
  const futureTrip = getTripDateCategory('2026-09-22', '2026-09-25', 4, testRefDate);
  assert(futureTrip === 'Upcoming', 'Trip starting tomorrow (2026-09-22) is Upcoming');

  const distantFutureTrip = getTripDateCategory('2026-12-01', '2026-12-10', 10, testRefDate);
  assert(distantFutureTrip === 'Upcoming', 'Trip in Dec 2026 is Upcoming');

  // 2b. During trip (startDate <= today <= endDate) -> Ongoing
  const ongoingStartToday = getTripDateCategory('2026-09-21', '2026-09-25', 5, testRefDate);
  assert(ongoingStartToday === 'Ongoing', 'Trip starting today (today == startDate) is Ongoing');

  const ongoingEndToday = getTripDateCategory('2026-09-17', '2026-09-21', 5, testRefDate);
  assert(ongoingEndToday === 'Ongoing', 'Trip ending today (today == endDate) is Ongoing');

  const ongoingMiddle = getTripDateCategory('2026-09-19', '2026-09-24', 6, testRefDate);
  assert(ongoingMiddle === 'Ongoing', 'Trip currently in progress (startDate < today < endDate) is Ongoing');

  // Single day trip today
  const singleDayToday = getTripDateCategory('2026-09-21', '2026-09-21', 1, testRefDate);
  assert(singleDayToday === 'Ongoing', '1-day trip happening today is Ongoing');

  // 2c. After trip (today > endDate) -> Completed
  const completedYesterday = getTripDateCategory('2026-09-15', '2026-09-20', 6, testRefDate);
  assert(completedYesterday === 'Completed', 'Trip ending yesterday (2026-09-20) is Completed');

  const completedLastMonth = getTripDateCategory('2026-08-01', '2026-08-08', 8, testRefDate);
  assert(completedLastMonth === 'Completed', 'Trip from last month is Completed');

  // 2d. Duration fallback when endDate is omitted
  const durationOngoing = getTripDateCategory('2026-09-20', null, 3, testRefDate);
  assert(durationOngoing === 'Ongoing', 'Trip starting 2026-09-20 with 3 days (ends 2026-09-22) is Ongoing');

  const durationCompleted = getTripDateCategory('2026-09-15', null, 3, testRefDate);
  assert(durationCompleted === 'Completed', 'Trip starting 2026-09-15 with 3 days (ended 2026-09-17) is Completed');

  // 2e. Missing or Invalid Dates
  const missingStart = getTripDateCategory(null, null, null, testRefDate);
  assert(missingStart === 'Upcoming', 'Trip with null dates safely defaults to Upcoming without crashing');

  const invalidStart = getTripDateCategory('not-a-date', 'gibberish', null, testRefDate);
  assert(invalidStart === 'Upcoming', 'Trip with invalid date string safely defaults to Upcoming without crashing');

  // 2f. getTripDisplayStatus draft handling
  const draftWithDates = getTripDisplayStatus('2026-09-21', '2026-09-25', 'Draft', 5, testRefDate);
  assert(draftWithDates === 'Draft', 'Draft trip always returns "Draft" regardless of dates');

  const savedTripStatus = getTripDisplayStatus('2026-09-21', '2026-09-25', 'Saved', 5, testRefDate);
  assert(savedTripStatus === 'Ongoing', 'Saved trip returns date-driven status ("Ongoing")');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 3: Multiple Trips Sorting
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 3: Date-Based Sorting Rules ---');

  // 3a. Upcoming sorting: earliest start date first, missing/invalid dates at the end
  const rawUpcomingTrips = [
    { id: 'u4', title: 'Invalid Dates Trip', startDate: 'bad-date' },
    { id: 'u2', title: 'Tokyo Trip', startDate: '2026-11-10' },
    { id: 'u1', title: 'Goa Trip', startDate: '2026-10-01' },
    { id: 'u5', title: 'No Dates Trip', startDate: undefined },
    { id: 'u3', title: 'Paris Trip', startDate: '2026-10-15' },
  ];
  const sortedUpcoming = sortUpcomingTrips(rawUpcomingTrips);
  assert(
    sortedUpcoming[0].id === 'u1' &&
    sortedUpcoming[1].id === 'u3' &&
    sortedUpcoming[2].id === 'u2',
    'Upcoming trips sorted earliest start date first (Oct 01 -> Oct 15 -> Nov 10)'
  );
  assert(
    (sortedUpcoming[3].id === 'u4' && sortedUpcoming[4].id === 'u5') ||
    (sortedUpcoming[3].id === 'u5' && sortedUpcoming[4].id === 'u4'),
    'Trips with missing or invalid start dates placed after valid dates'
  );

  // 3b. Ongoing sorting: earliest start date first
  const rawOngoingTrips = [
    { id: 'o2', title: 'Started Yesterday', startDate: '2026-09-20' },
    { id: 'o1', title: 'Started 3 Days Ago', startDate: '2026-09-18' },
  ];
  const sortedOngoing = sortOngoingTrips(rawOngoingTrips);
  assert(
    sortedOngoing[0].id === 'o1' && sortedOngoing[1].id === 'o2',
    'Ongoing trips sorted by start date ascending (earlier start date first)'
  );

  // 3c. Completed sorting: most recently completed first (latest endDate descending)
  const rawCompletedTrips = [
    { id: 'c3', title: 'Summer Trip', startDate: '2026-07-01', endDate: '2026-07-10' },
    { id: 'c1', title: 'Yesterday Trip', startDate: '2026-09-15', endDate: '2026-09-20' },
    { id: 'c2', title: 'Last Week Trip', startDate: '2026-09-05', endDate: '2026-09-12' },
  ];
  const sortedCompleted = sortCompletedTrips(rawCompletedTrips);
  assert(
    sortedCompleted[0].id === 'c1' &&
    sortedCompleted[1].id === 'c2' &&
    sortedCompleted[2].id === 'c3',
    'Completed trips sorted most recently completed first (Sep 20 -> Sep 12 -> Jul 10)'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 4: Categorize and Sort All Trips (Complete Lifecycle)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 4: Categorize and Sort Full Suite ---');

  const allUserTrips = [
    { id: 't-draft', title: 'Draft Trip', status: 'Draft', startDate: '2026-09-21' },
    { id: 't-ongoing-2', title: 'Ongoing B', status: 'Saved', startDate: '2026-09-20', endDate: '2026-09-25' },
    { id: 't-ongoing-1', title: 'Ongoing A', status: 'Published', startDate: '2026-09-18', endDate: '2026-09-24' },
    { id: 't-upcoming-2', title: 'Upcoming Nov', status: 'Saved', startDate: '2026-11-01', endDate: '2026-11-05' },
    { id: 't-upcoming-1', title: 'Upcoming Oct', status: 'Saved', startDate: '2026-10-01', endDate: '2026-10-07' },
    { id: 't-completed-1', title: 'Completed Sep 20', status: 'Saved', startDate: '2026-09-15', endDate: '2026-09-20' },
    { id: 't-completed-2', title: 'Completed Aug', status: 'Active', startDate: '2026-08-01', endDate: '2026-08-05' },
  ];

  const categorized = categorizeAndSortTrips(allUserTrips, testRefDate);

  assert(categorized.drafts.length === 1 && categorized.drafts[0].id === 't-draft', 'Drafts partitioned separately');
  assert(
    categorized.ongoing.length === 2 &&
    categorized.ongoing[0].id === 't-ongoing-1' &&
    categorized.ongoing[1].id === 't-ongoing-2',
    'Ongoing trips categorized and sorted correctly'
  );
  assert(
    categorized.upcoming.length === 2 &&
    categorized.upcoming[0].id === 't-upcoming-1' &&
    categorized.upcoming[1].id === 't-upcoming-2',
    'Upcoming trips categorized and sorted correctly'
  );
  assert(
    categorized.completed.length === 2 &&
    categorized.completed[0].id === 't-completed-1' &&
    categorized.completed[1].id === 't-completed-2',
    'Completed trips categorized and sorted correctly (most recent first)'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 5: Home Screen Rules & Exclusions
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 5: Home Screen Rules & Exclusions ---');

  const homePath = path.join(PROJECT_ROOT, 'src/components/home/NormalUserHome.tsx');
  const homeContent = fs.readFileSync(homePath, 'utf8');

  // Verify Home uses categorizeAndSortTrips
  assert(
    homeContent.includes('categorizeAndSortTrips(upcomingTrips)'),
    'NormalUserHome.tsx uses categorizeAndSortTrips for date-driven trips'
  );

  // Verify Home strictly excludes Completed trips
  assert(
    !homeContent.includes('completedMapped') &&
    homeContent.includes('[...ongoingMapped, ...upcomingMapped]'),
    'NormalUserHome.tsx strictly excludes Completed trips and maps only Ongoing then Upcoming'
  );

  // Verify Home availablePackages excludes completed packages
  assert(
    homeContent.includes("cat !== 'Completed'"),
    'NormalUserHome.tsx filters available published packages to exclude completed ones'
  );

  // Verify Home badge text
  assert(
    homeContent.includes("badgeText: 'Ongoing Trip'") &&
    homeContent.includes("badgeText: 'Upcoming Trip'"),
    'NormalUserHome.tsx applies distinct "Ongoing Trip" and "Upcoming Trip" badges'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 6: My Trips ("wallet.tsx") Segment Controls & Defaults
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 6: My Trips (wallet.tsx) UI Verification ---');

  const walletPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/wallet.tsx');
  const walletContent = fs.readFileSync(walletPath, 'utf8');

  // Verify default section is 'Ongoing'
  assert(
    walletContent.includes("useState<TripDateCategory>('Ongoing')"),
    'wallet.tsx defaults selectedSection to "Ongoing"'
  );

  // Verify 3 sections supported: Ongoing, Upcoming, Completed
  assert(
    walletContent.includes("['Ongoing', 'Upcoming', 'Completed']"),
    'wallet.tsx supports switching between Ongoing, Upcoming, and Completed'
  );

  // Verify FlatList data is activeTripsList
  assert(
    walletContent.includes('data={activeTripsList}'),
    'wallet.tsx FlatList renders activeTripsList'
  );

  // Verify Drafts remain separate in header box & modal
  assert(
    walletContent.includes('draftsHeaderBox') &&
    walletContent.includes('draftTrips.length') &&
    walletContent.includes('draftsModalSheet'),
    'wallet.tsx retains separate top-right Drafts box and modal sheet'
  );

  // Verify Drafts are not present in activeTripsList
  assert(
    !walletContent.includes('if (selectedSection === \'Drafts\')'),
    'wallet.tsx does not mix Drafts into the Ongoing/Upcoming/Completed tabs'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 7: tripStore isTripActiveToday Consistency
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 7: Single Source of Truth in tripStore ---');

  const tripStorePath = path.join(PROJECT_ROOT, 'src/stores/tripStore.ts');
  const tripStoreContent = fs.readFileSync(tripStorePath, 'utf8');

  assert(
    tripStoreContent.includes("getTripDateCategory(startDateStr, endDateStr, totalDaysParam) === 'Ongoing'"),
    'tripStore.ts delegates isTripActiveToday to getTripDateCategory (single source of truth)'
  );

  console.log('\n==================================================================');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
