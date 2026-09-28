// scratch/test-normal-user-privacy.mjs
// Automated verification for Normal User Private Itinerary & Backend Security
import fs from 'fs';
import path from 'path';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';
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
  console.log('🔒 VERIFYING NORMAL USER PRIVATE ITINERARY FLOW & SECURITY');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Frontend Static Code Verification
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Frontend Role Separation & Privacy UI Guards ---');

  // 1a. semi-ai-itinerary.tsx button label
  const semiAiPath = path.join(PROJECT_ROOT, 'src/app/semi-ai-itinerary.tsx');
  const semiAiContent = fs.readFileSync(semiAiPath, 'utf8');
  assert(
    semiAiContent.includes("'Review Itinerary'"),
    'semi-ai-itinerary.tsx uses "Review Itinerary"'
  );

  // 1b. draft-preview.tsx button label & handler
  const draftPreviewPath = path.join(PROJECT_ROOT, 'src/app/draft-preview.tsx');
  const draftPreviewContent = fs.readFileSync(draftPreviewPath, 'utf8');
  assert(
    draftPreviewContent.includes("'Add to My Trips'"),
    'draft-preview.tsx displays "Add to My Trips"'
  );
  assert(
    draftPreviewContent.includes("'Save as Draft'"),
    'draft-preview.tsx displays "Save as Draft"'
  );
  assert(
    draftPreviewContent.includes('const handleAddToMyTrips = async () => {') &&
    (draftPreviewContent.includes("buildTripData('Saved',") || draftPreviewContent.includes("buildTripData(isNormalUser ? 'Saved'")),
    'draft-preview.tsx implements handleAddToMyTrips saving with status "Saved"'
  );

  // 1c. day-by-day.tsx Save Draft button
  const dayByDayPath = path.join(PROJECT_ROOT, 'src/app/day-by-day.tsx');
  const dayByDayContent = fs.readFileSync(dayByDayPath, 'utf8');
  assert(
    dayByDayContent.includes('handleSaveDraft') &&
    dayByDayContent.includes('saveDraftBtn'),
    'day-by-day.tsx implements "Save Draft" in the header bar for mid-creation draft saving'
  );

  // 1d. wallet.tsx ("My Trips") Drafts Box and Separation
  const walletPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/wallet.tsx');
  const walletContent = fs.readFileSync(walletPath, 'utf8');
  assert(
    walletContent.includes('categorizeAndSortTrips(upcomingTrips)') &&
    walletContent.includes('data={activeTripsList}'),
    'wallet.tsx filters main list to exclude Drafts and segregates into date-driven sections'
  );
  assert(
    walletContent.includes('const draftTrips = drafts'),
    'wallet.tsx extracts draftTrips separately'
  );
  assert(
    walletContent.includes('draftsHeaderBox') &&
    walletContent.includes('draftsModalSheet'),
    'wallet.tsx features top-right Drafts button and dedicated private Drafts modal'
  );

  // 1e. dateUtils.ts TripDisplayStatus & getTripDisplayStatus supports 'Saved'
  const dateUtilsPath = path.join(PROJECT_ROOT, 'src/services/dateUtils.ts');
  const dateUtilsContent = fs.readFileSync(dateUtilsPath, 'utf8');
  assert(
    dateUtilsContent.includes('export type TripDisplayStatus') &&
    dateUtilsContent.includes("'Saved'"),
    'dateUtils.ts recognizes "Saved" in TripDisplayStatus and derives dynamic Ongoing/Upcoming/Completed badges'
  );

  // 1f. NormalUserHome.tsx carousel filters out drafts
  const homePath = path.join(PROJECT_ROOT, 'src/components/home/NormalUserHome.tsx');
  const homeContent = fs.readFileSync(homePath, 'utf8');
  assert(
    homeContent.includes('categorizeAndSortTrips(upcomingTrips)'),
    'NormalUserHome.tsx uses date-driven categorization excluding Drafts and Completed trips'
  );
  assert(
    homeContent.includes("badgeText: 'Ongoing Trip'") &&
    homeContent.includes("badgeText: 'Upcoming Trip'"),
    'NormalUserHome.tsx renders Ongoing and Upcoming trips with date-driven badges'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Live Backend Security & Privacy Verification
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Backend Live Security & Privacy (http://localhost:5013) ---');

  // Health check
  const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
  assert(healthResp.ok, 'Backend health check OK');

  // Authenticate User 1 (Normal User / Trip Owner)
  const user1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const user1Auth = await user1Resp.json();
  const user1Token = user1Auth.access_token;
  assert(!!user1Token, 'User 1 authenticated with Supabase');
  const user1Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user1Headers });

  // Authenticate User 2 (Different User, NOT owner, NOT member of User 1\'s trip)
  const user2Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'test-non-owner@tria.app', password: 'Password123!' }),
  });
  const user2Auth = await user2Resp.json();
  const user2Token = user2Auth.access_token;
  assert(!!user2Token, 'User 2 authenticated with Supabase');
  const user2Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user2Headers });

  // 2a. User 1 creates a personal Draft trip
  const draftCreateResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `User 1 Private Draft ${Date.now()}`,
      destination: 'Munnar',
      category: 'AI ITINERARY',
      totalDays: 4,
    }),
  });
  assert(draftCreateResp.ok, `User 1 created draft trip (Status ${draftCreateResp.status})`);
  const draftTrip = await draftCreateResp.json();
  const draftTripId = draftTrip.id;

  // 2b. Verify Draft trip has NO Join Code
  assert(
    draftTrip.joinCode === null || draftTrip.joinCode === undefined,
    `Personal Draft trip has no Join Code (joinCode: ${draftTrip.joinCode})`
  );

  // 2c. User 2 (non-owner, non-member) attempts to view User 1's Draft trip
  const user2ViewDraftResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    headers: user2Headers,
  });
  assert(
    user2ViewDraftResp.status === 404 || user2ViewDraftResp.status === 403,
    `User 2 cannot view User 1's private Draft trip (Returned HTTP ${user2ViewDraftResp.status})`
  );

  // 2d. User 2 attempts to mutate User 1's Draft trip
  const user2UpdateDraftResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    method: 'PUT',
    headers: user2Headers,
    body: JSON.stringify({
      title: 'Hacked Draft Title',
      destination: 'Hacked',
      totalDays: 2,
    }),
  });
  assert(
    user2UpdateDraftResp.status === 403 || user2UpdateDraftResp.status === 404,
    `User 2 cannot mutate User 1's private Draft trip (Returned HTTP ${user2UpdateDraftResp.status})`
  );

  // 2e. User 2 attempts to delete User 1's Draft trip
  const user2DeleteDraftResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    method: 'DELETE',
    headers: user2Headers,
  });
  assert(
    user2DeleteDraftResp.status === 403 || user2DeleteDraftResp.status === 404,
    `User 2 cannot delete User 1's private Draft trip (Returned HTTP ${user2DeleteDraftResp.status})`
  );

  // 2f. User 1 finalizes the trip as "Saved" (Add to My Trips)
  const savedUpdateResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    method: 'PUT',
    headers: user1Headers,
    body: JSON.stringify({
      title: `User 1 Private Saved Trip ${Date.now()}`,
      destination: 'Munnar',
      status: 'Saved',
      category: 'MY TRIP',
      totalDays: 4,
      startDate: '2026-10-01',
      endDate: '2026-10-04',
    }),
  });
  assert(savedUpdateResp.ok, `User 1 finalized trip as "Saved" (HTTP ${savedUpdateResp.status})`);
  const savedTrip = await savedUpdateResp.json();

  // 2g. Verify Saved trip has status "Saved" and NO Join Code
  assert(
    savedTrip.status === 'Saved',
    `Finalized personal trip has status "Saved" (status: ${savedTrip.status})`
  );
  assert(
    savedTrip.joinCode === null || savedTrip.joinCode === undefined,
    `Finalized personal Saved trip has NO Join Code (joinCode: ${savedTrip.joinCode})`
  );

  // 2h. User 2 (non-owner, non-member) attempts to view User 1's Saved trip
  const user2ViewSavedResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    headers: user2Headers,
  });
  assert(
    user2ViewSavedResp.status === 404 || user2ViewSavedResp.status === 403,
    `User 2 cannot view User 1's personal Saved trip (Returned HTTP ${user2ViewSavedResp.status})`
  );

  // 2i. User 2 attempts to mutate User 1's Saved trip
  const user2UpdateSavedResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, {
    method: 'PUT',
    headers: user2Headers,
    body: JSON.stringify({
      title: 'Hacked Saved Title',
      destination: 'Hacked',
      totalDays: 2,
    }),
  });
  assert(
    user2UpdateSavedResp.status === 403 || user2UpdateSavedResp.status === 404,
    `User 2 cannot mutate User 1's personal Saved trip (Returned HTTP ${user2UpdateSavedResp.status})`
  );

  // 2j. User 2 attempts to join User 1's Saved trip via /join
  const user2JoinResp = await fetch(`${API_BASE_URL}/api/trips/${draftTripId}/join`, {
    method: 'POST',
    headers: user2Headers,
  });
  assert(
    !user2JoinResp.ok,
    `User 2 cannot join User 1's personal Saved trip (Returned HTTP ${user2JoinResp.status})`
  );

  // 2k. Verify public Explore endpoint NEVER includes User 1's Draft or Saved trip
  const exploreResp = await fetch(`${API_BASE_URL}/api/trips/published`);
  assert(exploreResp.ok, 'Public explore endpoint accessible');
  const explorePackages = await exploreResp.json();
  const draftInExplore = explorePackages.find((p) => p.id === draftTripId);
  assert(
    !draftInExplore,
    'Personal Draft/Saved trip does NOT appear in public Explore catalog'
  );

  // 2l. Verify public details endpoint /api/trips/published/{id} rejects Saved trip
  const exploreDetailsResp = await fetch(`${API_BASE_URL}/api/trips/published/${draftTripId}`);
  assert(
    exploreDetailsResp.status === 404,
    `Public package details rejects personal Saved trip with 404 (Returned HTTP ${exploreDetailsResp.status})`
  );

  // 2m. Verify User 1 (Owner) CAN view their own trips in GET /api/trips
  const user1AllTripsResp = await fetch(`${API_BASE_URL}/api/trips`, {
    headers: user1Headers,
  });
  const user1Trips = await user1AllTripsResp.json();
  const user1HasTrip = user1Trips.find((t) => t.id === draftTripId);
  assert(
    !!user1HasTrip && user1HasTrip.status === 'Saved',
    'User 1 successfully retrieves their private Saved trip in GET /api/trips'
  );

  // 2n. Travel Agent Published Package Workflow Remains Intact:
  // User 1 creates and publishes a package with Join Code.
  // User 2 (as a legitimate TripMember) joins it and CAN view it.
  const agentPkgResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `Agent Public Package ${Date.now()}`,
      destination: 'Goa',
      category: 'Beach Holiday',
      totalDays: 5,
      price: '₹25,000',
    }),
  });
  const agentPkg = await agentPkgResp.json();
  const agentPkgId = agentPkg.id;

  const agentPublishResp = await fetch(`${API_BASE_URL}/api/trips/${agentPkgId}`, {
    method: 'PUT',
    headers: user1Headers,
    body: JSON.stringify({
      title: agentPkg.title,
      destination: agentPkg.destination,
      category: 'Beach Holiday',
      status: 'Published',
      totalDays: 5,
      price: '₹25,000',
    }),
  });
  const publishedPkg = await agentPublishResp.json();
  assert(
    publishedPkg.status === 'Published' && !!publishedPkg.joinCode,
    `Agent package published with unique Join Code (joinCode: ${publishedPkg.joinCode})`
  );

  // User 2 joins the Agent package
  const user2JoinPkgResp = await fetch(`${API_BASE_URL}/api/trips/${agentPkgId}/join`, {
    method: 'POST',
    headers: user2Headers,
  });
  assert(user2JoinPkgResp.ok, `User 2 legitimately joined Agent package (HTTP ${user2JoinPkgResp.status})`);

  // Legitimate TripMember verification: User 2 CAN now view the joined package!
  const user2ViewMemberPkgResp = await fetch(`${API_BASE_URL}/api/trips/${agentPkgId}`, {
    headers: user2Headers,
  });
  assert(
    user2ViewMemberPkgResp.ok,
    `Legitimate TripMember User 2 CAN view joined trip (HTTP ${user2ViewMemberPkgResp.status})`
  );

  // Clean up test trips
  await fetch(`${API_BASE_URL}/api/trips/${draftTripId}`, { method: 'DELETE', headers: user1Headers });
  await fetch(`${API_BASE_URL}/api/trips/${agentPkgId}`, { method: 'DELETE', headers: user1Headers });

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
