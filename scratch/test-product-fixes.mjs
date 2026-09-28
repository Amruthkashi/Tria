import { readFileSync } from 'fs';
import { resolve } from 'path';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const BASE_URL = 'http://localhost:5013';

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

async function getAuthToken(email, password) {
  let userResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  if (!userResp.ok) {
    // Attempt sign up
    const signupResp = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ email, password, data: { full_name: 'Test User' } }),
    });
    const signupData = await signupResp.json();
    if (signupData.access_token) {
      const token = signupData.access_token;
      const userId = signupData.user?.id;
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      await fetch(`${BASE_URL}/api/auth/sync`, { method: 'POST', headers });
      return { token, userId, headers };
    }

    userResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ email, password }),
    });
    if (!userResp.ok) {
      throw new Error(`Failed to login with Supabase: ${await userResp.text()}`);
    }
  }
  const userAuth = await userResp.json();
  const token = userAuth.access_token;
  const userId = userAuth.user?.id;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  await fetch(`${BASE_URL}/api/auth/sync`, { method: 'POST', headers });
  return { token, userId, headers };
}

async function run() {
  console.log('==================================================================');
  console.log('🧪 RUNNING PRODUCT FIXES VERIFICATION SUITE');
  console.log('==================================================================\n');

  // ── PART 1: Telemetry Hiding Verification ───────────────────────────────────
  console.log('--- Part 1: Hide AI Engine Telemetry from UI ---');
  const semiAiSrc = readFileSync(resolve(process.cwd(), 'src/app/semi-ai-itinerary.tsx'), 'utf-8');
  assert(!semiAiSrc.includes('Planning Engine Notes'), 'semi-ai-itinerary.tsx does NOT render Planning Engine Notes in user-facing UI');
  assert(semiAiSrc.includes('Planning Engine telemetry notes are internal diagnostics'), 'semi-ai-itinerary.tsx documents notes hidden from user-facing UI');

  const packageDetailsSrc = readFileSync(resolve(process.cwd(), 'src/app/package-details.tsx'), 'utf-8');
  assert(packageDetailsSrc.includes('Already Joined • View in My Trips'), 'package-details.tsx includes Already Joined button');
  assert(packageDetailsSrc.includes('Package Expired'), 'package-details.tsx includes Package Expired state');
  assert(packageDetailsSrc.includes('isAlreadyMember'), 'package-details.tsx evaluates isAlreadyMember');
  assert(packageDetailsSrc.includes('isExpired'), 'package-details.tsx evaluates isExpired');

  const bookPackageSrc = readFileSync(resolve(process.cwd(), 'src/app/book-package.tsx'), 'utf-8');
  assert(bookPackageSrc.includes('if (isAlreadyMember)'), 'book-package.tsx guards against booking already-joined package');
  assert(bookPackageSrc.includes('if (isExpired)'), 'book-package.tsx guards against booking expired package');

  const exploreSrc = readFileSync(resolve(process.cwd(), 'src/app/(tabs)/explore.tsx'), 'utf-8');
  assert(exploreSrc.includes('useFocusEffect'), 'explore.tsx uses useFocusEffect to refresh when navigating back');
  assert(exploreSrc.includes('upcomingTrips.some'), 'explore.tsx filters out packages already joined by the user');

  const homeSrc = readFileSync(resolve(process.cwd(), 'src/components/home/NormalUserHome.tsx'), 'utf-8');
  assert(homeSrc.includes('fetchPublished()'), 'NormalUserHome.tsx refreshes published packages upon joining by code');

  // ── PART 2: Breakfast Guarantee & Non-Overlap Verification ─────────────────
  console.log('\n--- Part 2: Breakfast Guarantee in Multi-Day Itineraries ---');
  const user1 = await getAuthToken('backend-test-user@tria.app', 'Password123!');
  console.log('Logged in as user1:', user1.userId);

  // Create a 3-day test trip
  const createTripRes = await fetch(`${BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1.headers,
    body: JSON.stringify({
      title: 'Goa Coastal Adventure',
      destination: 'Goa',
      startDate: '2026-10-10',
      endDate: '2026-10-12',
      totalDays: 3,
      status: 'Draft',
    }),
  });
  const testTrip = await createTripRes.json();
  console.log('Created test trip for AI planning:', testTrip.id);

  // Generate AI Mode itinerary
  const aiGenRes = await fetch(`${BASE_URL}/api/trips/${testTrip.id}/ai-mode/generate`, {
    method: 'POST',
    headers: user1.headers,
    body: JSON.stringify({
      tripProfile: {
        destination: 'Goa',
        startDate: '2026-10-10',
        endDate: '2026-10-12',
        numberOfDays: 3,
        travelerType: 'Couple',
        budget: 'Moderate',
        pace: 'Moderate',
      },
      flights: [
        {
          type: 'Outbound',
          flightNumber: '6E-201',
          arrivalDate: '2026-10-10',
          arrivalTime: '07:30',
        },
        {
          type: 'Return',
          flightNumber: '6E-202',
          departureDate: '2026-10-12',
          departureTime: '19:00',
        },
      ],
    }),
  });
  assert(aiGenRes.ok, `AI generation succeeded with status ${aiGenRes.status}`);
  const genData = await aiGenRes.json();

  assert(genData.days && genData.days.length === 3, 'Generated itinerary contains exactly 3 days');

  // Verify daily breakfast on each day
  for (const day of genData.days) {
    const morningActs = (day.activities || []).filter((a) => {
      const parts = (a.startTime || '').split(':').map(Number);
      const hour = parts[0] + (parts[1] || 0) / 60;
      return hour < 11;
    });

    const hasBreakfast = morningActs.some(
      (a) =>
        a.type === 'meal' ||
        a.category === 'Food' ||
        (a.title || '').toLowerCase().includes('breakfast') ||
        (a.title || '').toLowerCase().includes('cafe')
    );
    assert(hasBreakfast, `Day ${day.dayNumber} contains a breakfast/morning meal activity`);

    // Verify 0 overlaps on this day
    let overlaps = 0;
    for (let i = 1; i < (day.activities || []).length; i++) {
      const prev = day.activities[i - 1];
      const curr = day.activities[i];
      const prevEndMin = prev.endTime.split(':').map(Number).reduce((h, m) => h * 60 + m);
      const currStartMin = curr.startTime.split(':').map(Number).reduce((h, m) => h * 60 + m);
      if (currStartMin < prevEndMin) {
        overlaps++;
        console.error(`  Overlap on Day ${day.dayNumber}: '${prev.title}' (${prev.startTime}-${prev.endTime}) overlaps '${curr.title}' (${curr.startTime}-${curr.endTime})`);
      }
    }
    assert(overlaps === 0, `Day ${day.dayNumber} has 0 timeline overlaps (gapless schedule)`);
  }

  // Verify telemetry was retained in DTO
  assert(genData.optimizationNotes && genData.optimizationNotes.length > 0, 'Telemetry notes retained in DTO for backend diagnostics');

  // ── PART 3: Expired Package Rules & Asia/Kolkata Business Date ───────────────
  console.log('\n--- Part 3: Expired Package Visibility & Rejection ---');
  // Asia/Kolkata date
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  console.log('Current Asia/Kolkata business date:', todayStr);

  // Create an expired package (EndDate in the past, e.g. 2026-01-05 = 5 days)
  const expiredPkgRes = await fetch(`${BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1.headers,
    body: JSON.stringify({
      title: 'Historical Expired Package 2026',
      destination: 'Shimla',
      startDate: '2026-01-01',
      endDate: '2026-01-05',
      totalDays: 5,
      status: 'Published',
    }),
  });
  const expiredPkg = await expiredPkgRes.json();
  console.log('Created expired published package:', expiredPkg.id, 'EndDate: 2026-01-05, JoinCode:', expiredPkg.joinCode);

  // Create an active package (EndDate in the future, e.g. 2026-11-14 = 5 days)
  const activePkgRes = await fetch(`${BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1.headers,
    body: JSON.stringify({
      title: 'Active Upcoming Package 2026',
      destination: 'Manali',
      startDate: '2026-11-10',
      endDate: '2026-11-14',
      totalDays: 5,
      status: 'Published',
    }),
  });
  const activePkg = await activePkgRes.json();
  console.log('Created active published package:', activePkg.id, 'EndDate: 2026-11-14, JoinCode:', activePkg.joinCode);

  // 1. Verify GET /api/trips/published does NOT include expired package
  const pubRes = await fetch(`${BASE_URL}/api/trips/published`);
  const pubPkgs = await pubRes.json();
  const foundExpired = pubPkgs.some((p) => p.id === expiredPkg.id);
  assert(!foundExpired, 'GET /api/trips/published does NOT return expired package');

  // 2. Verify GET /api/trips/published DOES include active package (for anonymous caller)
  const foundActive = pubPkgs.some((p) => p.id === activePkg.id);
  assert(foundActive, 'GET /api/trips/published DOES return active package');

  // 3. Verify user2 (another user) cannot join expired package via POST /api/trips/{id}/join
  const user2 = await getAuthToken('backend-test-agent@tria.app', 'Password123!');
  console.log('Logged in as user2:', user2.userId);

  const joinExpiredRes = await fetch(`${BASE_URL}/api/trips/${expiredPkg.id}/join`, {
    method: 'POST',
    headers: user2.headers,
  });
  assert(joinExpiredRes.status === 400, `POST /api/trips/{expiredId}/join rejected with 400 Bad Request (got ${joinExpiredRes.status})`);
  const joinExpiredErr = await joinExpiredRes.json();
  assert(joinExpiredErr.error?.includes('expired'), `Expired join error message indicates expiration: '${joinExpiredErr.error}'`);

  // 4. Verify user2 cannot join expired package via join-by-code
  const joinExpiredCodeRes = await fetch(`${BASE_URL}/api/trips/join-by-code`, {
    method: 'POST',
    headers: user2.headers,
    body: JSON.stringify({ code: expiredPkg.joinCode }),
  });
  assert(joinExpiredCodeRes.status === 400, `POST /api/trips/join-by-code on expired trip rejected with 400 (got ${joinExpiredCodeRes.status})`);

  // 5. Verify expired package details endpoint returns isExpired: true
  const expDetailsRes = await fetch(`${BASE_URL}/api/trips/published/${expiredPkg.id}`);
  const expDetails = await expDetailsRes.json();
  assert(expDetails.isExpired === true, 'PublishedPackageResponse.isExpired is true for expired package');

  // ── PART 4: Already-Joined Package Exclusion & Deduplication ─────────────────
  console.log('\n--- Part 4: Already-Joined Package Exclusion & Deduplication ---');

  // 1. User 2 joins activePkg via join-code
  const joinActiveRes = await fetch(`${BASE_URL}/api/trips/join-by-code`, {
    method: 'POST',
    headers: user2.headers,
    body: JSON.stringify({ code: activePkg.joinCode }),
  });
  assert(joinActiveRes.status === 200, `User 2 joins active package by code successfully (got ${joinActiveRes.status})`);
  const joinActiveData = await joinActiveRes.json();
  assert(joinActiveData.joined === true, 'JoinTripResponse indicates joined: true');

  // 2. Verify activePkg appears in User 2's My Trips (GET /api/trips)
  const user2TripsRes = await fetch(`${BASE_URL}/api/trips`, { headers: user2.headers });
  const user2Trips = await user2TripsRes.json();
  const user2HasTrip = user2Trips.some((t) => t.id === activePkg.id);
  assert(user2HasTrip, 'Joined package immediately appears in User 2 My Trips (GET /api/trips)');

  // 3. User 2 attempts to join AGAIN via POST /api/trips/{id}/join -> MUST return 400 Bad Request
  const duplicateJoinRes = await fetch(`${BASE_URL}/api/trips/${activePkg.id}/join`, {
    method: 'POST',
    headers: user2.headers,
  });
  assert(duplicateJoinRes.status === 400, `Duplicate join via POST /api/trips/{id}/join rejected with 400 (got ${duplicateJoinRes.status})`);
  const dupErr1 = await duplicateJoinRes.json();
  assert(dupErr1.error?.includes('already joined'), `Duplicate join error message says already joined: '${dupErr1.error}'`);

  // 4. User 2 attempts to join AGAIN via POST /api/trips/join-by-code -> MUST return 400 Bad Request
  const duplicateCodeRes = await fetch(`${BASE_URL}/api/trips/join-by-code`, {
    method: 'POST',
    headers: user2.headers,
    body: JSON.stringify({ code: activePkg.joinCode }),
  });
  assert(duplicateCodeRes.status === 400, `Duplicate join via POST /api/trips/join-by-code rejected with 400 (got ${duplicateCodeRes.status})`);
  const dupErr2 = await duplicateCodeRes.json();
  assert(dupErr2.error?.includes('already joined'), `Duplicate join-by-code error message says already joined: '${dupErr2.error}'`);

  // 5. Trip owner (User 1) attempts to join their own trip -> MUST return 400 Bad Request
  const ownerJoinRes = await fetch(`${BASE_URL}/api/trips/${activePkg.id}/join`, {
    method: 'POST',
    headers: user1.headers,
  });
  assert(ownerJoinRes.status === 400, `Owner attempt to join rejected with 400 (got ${ownerJoinRes.status})`);

  // 6. User 2 queries published packages -> MUST EXCLUDE activePkg because User 2 is already a member
  const user2ExploreRes = await fetch(`${BASE_URL}/api/trips/published?userId=${user2.userId}`, {
    headers: user2.headers,
  });
  const user2ExplorePkgs = await user2ExploreRes.json();
  const foundInUser2Explore = user2ExplorePkgs.some((p) => p.id === activePkg.id);
  assert(!foundInUser2Explore, 'GET /api/trips/published EXCLUDES active package for User 2 who already joined it');

  // 7. Verify package details for User 2 returns isAlreadyMember: true
  const pkgDetailsForUser2Res = await fetch(`${BASE_URL}/api/trips/published/${activePkg.id}?userId=${user2.userId}`, {
    headers: user2.headers,
  });
  const pkgDetailsForUser2 = await pkgDetailsForUser2Res.json();
  assert(pkgDetailsForUser2.isAlreadyMember === true, 'GET /api/trips/published/{id} reports isAlreadyMember: true for User 2');

  // 8. Verify package details for an anonymous/other user returns isAlreadyMember: false
  const anonDetailsRes = await fetch(`${BASE_URL}/api/trips/published/${activePkg.id}`);
  const anonDetails = await anonDetailsRes.json();
  assert(anonDetails.isAlreadyMember === false, 'GET /api/trips/published/{id} reports isAlreadyMember: false for anonymous user');

  // 9. Historical data preservation check: query directly via owner
  const checkOwnerTrip = await fetch(`${BASE_URL}/api/trips/${expiredPkg.id}`, { headers: user1.headers });
  assert(checkOwnerTrip.ok, 'Expired package was NOT deleted from PostgreSQL (historical data rule satisfied)');

  console.log('\n==================================================================');
  console.log(`🎉 TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
