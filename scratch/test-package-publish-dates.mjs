// test-package-publish-dates.mjs
// Comprehensive test suite for Travel Agent Package Details / Publish Package fixes:
// 1. Publish Modal UI / Category layout / fixed bottom buttons / no maxHeight
// 2. Strict package dates matching itinerary duration (EndDate = StartDate + TotalDays - 1)
// 3. Authoritative persisted TotalDays source of truth
// 4. Backend validation & rejection of duration mismatches

import fs from 'fs';
import path from 'path';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';
const PROJECT_ROOT = 'c:/Users/amruth.ks/Desktop/Tria';

let passed = 0;
let failed = 0;
const createdTripIds = [];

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
  console.log('📦 VERIFYING PUBLISH PACKAGE MODAL & STRICT DATE DURATION MATCHING');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Frontend Code Contracts & Architecture
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Frontend Code Contracts & UI Architecture ---');

  // 1. CalendarPickerModal.tsx: fixedDurationDays support
  const calendarModalPath = path.join(PROJECT_ROOT, 'src/components/ui/CalendarPickerModal.tsx');
  const calendarModalContent = fs.readFileSync(calendarModalPath, 'utf8');

  assert(
    calendarModalContent.includes('fixedDurationDays?: number;'),
    'CalendarPickerModal defines fixedDurationDays prop'
  );
  assert(
    calendarModalContent.includes('date.getDate() + fixedDurationDays - 1'),
    'CalendarPickerModal calculates EndDate as StartDate + (fixedDurationDays - 1)'
  );
  assert(
    calendarModalContent.includes('fixedDurationDays && fixedDurationDays >= 1'),
    'CalendarPickerModal guards single-tap selection when fixedDurationDays is active'
  );

  // 2. draft-preview.tsx: Modal layout, scrollability, fixed bottom buttons, flex category chips
  const draftPreviewPath = path.join(PROJECT_ROOT, 'src/app/draft-preview.tsx');
  const draftPreviewContent = fs.readFileSync(draftPreviewPath, 'utf8');

  assert(
    draftPreviewContent.includes('categoryChipsContainer: {') &&
      !draftPreviewContent.includes('maxHeight: 140'),
    'categoryChipsContainer has removed maxHeight: 140 and allows full scrollable wrapping'
  );
  assert(
    draftPreviewContent.includes('packageDetailsCard: {') &&
      draftPreviewContent.includes("display: 'flex'") &&
      draftPreviewContent.includes("flexDirection: 'column'"),
    'packageDetailsCard uses flex column layout for fixed header/footer and scrollable body'
  );
  assert(
    draftPreviewContent.includes('{selectedCategoryIds.length} selected'),
    'Category count header uses clean format "{count} selected"'
  );
  assert(
    draftPreviewContent.includes('FINAL PACKAGE SUMMARY') &&
      draftPreviewContent.indexOf('FINAL PACKAGE SUMMARY') >
        draftPreviewContent.indexOf('PACKAGE CATEGORIES (AT LEAST 1 REQUIRED)'),
    'FINAL PACKAGE SUMMARY appears after the complete category section'
  );
  assert(
    draftPreviewContent.includes('Publish Package') &&
      draftPreviewContent.indexOf('Publish Package') > draftPreviewContent.indexOf('</ScrollView>'),
    'Action buttons (Cancel / Publish Package) are fixed OUTSIDE the ScrollView at bottom'
  );
  assert(
    draftPreviewContent.includes('fixedDurationDays={itineraryTotalDays}'),
    'draft-preview.tsx passes fixedDurationDays={itineraryTotalDays} to CalendarPickerModal'
  );
  assert(
    draftPreviewContent.includes('computedDurationDays === itineraryTotalDays'),
    'areDatesValid strictly validates that computedDurationDays === itineraryTotalDays'
  );
  assert(
    draftPreviewContent.includes('publishStartDate!.getDate() + itineraryTotalDays - 1'),
    'handleConfirmPublish strictly computes EndDate as StartDate + (itineraryTotalDays - 1)'
  );

  // 3. backend/Services/TripService.cs: Backend duration guards
  const tripServicePath = path.join(PROJECT_ROOT, 'backend/Services/TripService.cs');
  const tripServiceContent = fs.readFileSync(tripServicePath, 'utf8');

  assert(
    tripServiceContent.includes('actualDuration != request.TotalDays'),
    'TripService ValidateCreateTripRequest enforces actualDuration == request.TotalDays'
  );
  assert(
    tripServiceContent.includes('expectedTotalDays = trip.TotalDays > 0 ? trip.TotalDays : request.TotalDays'),
    'TripService UpdateTripAsync enforces persisted trip.TotalDays as authoritative duration'
  );
  assert(
    tripServiceContent.includes('TotalDays cannot be modified for an existing itinerary'),
    'TripService UpdateTripAsync rejects tampering with existing trip TotalDays'
  );
  assert(
    tripServiceContent.includes('Package travel dates duration'),
    'TripService UpdateTripAsync rejects any update where actualDuration != expectedTotalDays'
  );
  assert(
    tripServiceContent.includes('Published packages require both StartDate and EndDate'),
    'TripService rejects publishing without both StartDate and EndDate'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Backend Live Security & Integration (http://localhost:5013)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Backend Live Integration & Duration Enforcement ---');

  // Authenticate Travel Agent user
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token;
  assert(!!token, 'Travel Agent authenticated with Supabase');

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  // Get active category for test publishing
  const catResp = await fetch(`${API_BASE_URL}/api/categories`);
  const categories = await catResp.json();
  const testCategoryId = categories?.[0]?.id;
  assert(!!testCategoryId, `Loaded active category: ${categories?.[0]?.name} (${testCategoryId})`);

  // ── TEST 1: Reject create when dates (4 days) != TotalDays (3 days)
  console.log('\n[Test 1] Reject create when actualDuration (4 days) != TotalDays (3 days)');
  const badCreateResp1 = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Mismatched 4-day on 3-day Draft',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-07', // 4 days (Oct 4, 5, 6, 7)
      totalDays: 3,
      status: 'Draft',
    }),
  });
  const badCreateData1 = await badCreateResp1.json();
  assert(
    badCreateResp1.status === 400,
    `Backend rejected 4-day date range on 3-day trip with HTTP 400 (${badCreateData1.error})`
  );

  // ── TEST 2: Reject create when dates (5 days) != TotalDays (3 days)
  console.log('\n[Test 2] Reject create when actualDuration (5 days) != TotalDays (3 days)');
  const badCreateResp2 = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Mismatched 5-day on 3-day Draft',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-08', // 5 days
      totalDays: 3,
      status: 'Draft',
    }),
  });
  assert(
    badCreateResp2.status === 400,
    `Backend rejected 5-day date range on 3-day trip with HTTP 400`
  );

  // ── TEST 3: Create valid 3-day Draft trip (TotalDays = 3)
  console.log('\n[Test 3] Create valid 3-day Draft itinerary');
  const validCreateResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Test 3-Day Goa Heritage Itinerary',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-06', // Exactly 3 days: Oct 4, 5, 6
      totalDays: 3,
      status: 'Draft',
      price: '35000',
    }),
  });
  const validTrip = await validCreateResp.json();
  assert(validCreateResp.status === 201 && validTrip.id, `Created 3-day Draft trip (${validTrip.id})`);
  if (validTrip.id) createdTripIds.push(validTrip.id);

  // ── TEST 4: Reject publish update with mismatched dates (4 days) on 3-day trip
  console.log('\n[Test 4] Reject publish update when actualDuration (4 days) != persisted TotalDays (3 days)');
  const badPublishResp1 = await fetch(`${API_BASE_URL}/api/trips/${validTrip.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'Test 3-Day Goa Heritage Package',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-07', // 4 days!
      totalDays: 3,
      status: 'Published',
      price: '35000',
      categoryIds: [testCategoryId],
    }),
  });
  const badPublishData1 = await badPublishResp1.json();
  assert(
    badPublishResp1.status === 400,
    `Backend rejected publish with 4 days for 3-day trip with HTTP 400 (${badPublishData1.error})`
  );

  // ── TEST 5: Reject publish update when client tries to tamper with TotalDays (e.g. TotalDays=4)
  console.log('\n[Test 5] Reject publish update when client tampers with TotalDays');
  const badPublishResp2 = await fetch(`${API_BASE_URL}/api/trips/${validTrip.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'Test 3-Day Goa Heritage Package',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-07', // 4 days with tampered totalDays
      totalDays: 4,
      status: 'Published',
      price: '35000',
      categoryIds: [testCategoryId],
    }),
  });
  const badPublishData2 = await badPublishResp2.json();
  assert(
    badPublishResp2.status === 400,
    `Backend rejected TotalDays tampering with HTTP 400 (${badPublishData2.error})`
  );

  // ── TEST 6: Reject publish update without dates
  console.log('\n[Test 6] Reject publish without dates');
  const noDatesPublishResp = await fetch(`${API_BASE_URL}/api/trips/${validTrip.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'Test 3-Day Goa Heritage Package',
      destination: 'Goa',
      startDate: null,
      endDate: null,
      totalDays: 3,
      status: 'Published',
      price: '35000',
      categoryIds: [testCategoryId],
    }),
  });
  assert(
    noDatesPublishResp.status === 400,
    `Backend rejected publishing without dates with HTTP 400`
  );

  // ── TEST 7: Publish package with EXACT matching dates (StartDate + 2 days = 3 calendar days)
  console.log('\n[Test 7] Successfully publish package with exact matching 3-day dates');
  const validPublishResp = await fetch(`${API_BASE_URL}/api/trips/${validTrip.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      title: 'Test 3-Day Goa Heritage Package',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-06', // Exactly 3 days (Oct 4, 5, 6)
      totalDays: 3,
      status: 'Published',
      price: '35000',
      categoryIds: [testCategoryId],
    }),
  });
  const validPublishData = await validPublishResp.json();
  assert(
    validPublishResp.status === 200 && validPublishData.status === 'Published',
    `Published package successfully with exact 3 days (Start: ${validPublishData.startDate}, End: ${validPublishData.endDate}, JoinCode: ${validPublishData.joinCode})`
  );

  // ── TEST 8: Test 1-day, 4-day, and 7-day exact date ranges
  console.log('\n[Test 8] Test 1-day, 4-day, and 7-day packages');
  
  // 1-day package (Start: Oct 4, End: Oct 4)
  const trip1DayResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Test 1-Day Gateway Tour',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-04', // 1 day
      totalDays: 1,
      status: 'Draft',
    }),
  });
  const trip1Day = await trip1DayResp.json();
  assert(trip1DayResp.status === 201, '1-day itinerary with StartDate == EndDate accepted');
  if (trip1Day.id) createdTripIds.push(trip1Day.id);

  // 4-day package (Start: Oct 4, End: Oct 7 = 4 days)
  const trip4DayResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Test 4-Day Coastal Escape',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-07', // 4 days: Oct 4, 5, 6, 7
      totalDays: 4,
      status: 'Draft',
    }),
  });
  const trip4Day = await trip4DayResp.json();
  assert(trip4DayResp.status === 201, '4-day itinerary (Oct 4 – Oct 7) accepted');
  if (trip4Day.id) createdTripIds.push(trip4Day.id);

  // 4-day package with 5 days -> rejected
  const trip4DayBadResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Bad 5-Day dates on 4-day trip',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-08', // 5 days!
      totalDays: 4,
      status: 'Draft',
    }),
  });
  assert(trip4DayBadResp.status === 400, '4-day itinerary with 5 days rejected with HTTP 400');

  // 7-day package (Start: Oct 4, End: Oct 10 = 7 days)
  const trip7DayResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Test 7-Day Ultimate Tour',
      destination: 'Goa',
      startDate: '2026-10-04',
      endDate: '2026-10-10', // 7 days: Oct 4..10
      totalDays: 7,
      status: 'Draft',
    }),
  });
  const trip7Day = await trip7DayResp.json();
  assert(trip7DayResp.status === 201, '7-day itinerary (Oct 4 – Oct 10) accepted');
  if (trip7Day.id) createdTripIds.push(trip7Day.id);

  // ───────────────────────────────────────────────────────────────────────────
  // PART 3: Test Data Cleanup
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 3: Test Data Cleanup ---');
  for (const id of createdTripIds) {
    const delResp = await fetch(`${API_BASE_URL}/api/trips/${id}`, {
      method: 'DELETE',
      headers,
    });
    assert(delResp.ok, `Cleaned up test trip ${id} from database (HTTP ${delResp.status})`);
  }

  // Verify none of the test published packages remain in Explore
  const exploreResp = await fetch(`${API_BASE_URL}/api/trips/published`);
  const explorePackages = await exploreResp.json();
  const lingeringTestPackages = explorePackages.filter((p) =>
    p.title.startsWith('Test 3-Day') || p.title.startsWith('Test 1-Day') || p.title.startsWith('Test 4-Day') || p.title.startsWith('Test 7-Day')
  );
  assert(
    lingeringTestPackages.length === 0,
    'Verified Explore marketplace is pristine with 0 lingering test packages'
  );

  console.log('\n==================================================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test suite failed with unexpected error:', err);
  process.exit(1);
});
