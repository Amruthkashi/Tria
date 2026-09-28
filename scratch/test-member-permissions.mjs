// scratch/test-member-permissions.mjs
// Automated verification for Normal User Trip Member permission hardening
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
  console.log('🧪 VERIFYING TRIP MEMBER PERMISSION HARDENING');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Frontend Static Checks
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Frontend Ownership Guards & Mappings ---');

  const draftPreviewPath = path.join(PROJECT_ROOT, 'src/app/draft-preview.tsx');
  const draftContent = fs.readFileSync(draftPreviewPath, 'utf8');
  assert(
    draftContent.includes('currentUserId && trip.ownerId !== currentUserId') &&
    draftContent.includes("router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });"),
    'draft-preview.tsx redirects non-owners from cached trip to /manage-trip'
  );
  assert(
    draftContent.includes('currentUserId && remote.ownerId !== currentUserId') &&
    draftContent.includes("router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });"),
    'draft-preview.tsx redirects non-owners from remote trip to /manage-trip'
  );

  const dayByDayPath = path.join(PROJECT_ROOT, 'src/app/day-by-day.tsx');
  const dayContent = fs.readFileSync(dayByDayPath, 'utf8');
  assert(
    dayContent.includes('currentUserId && trip.ownerId !== currentUserId') &&
    dayContent.includes("router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });"),
    'day-by-day.tsx redirects non-owners from cached trip to /manage-trip'
  );
  assert(
    dayContent.includes('currentUserId && remote.ownerId !== currentUserId') &&
    dayContent.includes("router.replace({ pathname: '/manage-trip' as any, params: { id: tripIdStr } });"),
    'day-by-day.tsx redirects non-owners from remote trip to /manage-trip'
  );

  const tripApiPath = path.join(PROJECT_ROOT, 'src/services/tripApi.ts');
  const tripApiContent = fs.readFileSync(tripApiPath, 'utf8');
  assert(
    tripApiContent.includes('ownerId: trip.ownerId,'),
    'mapTripResponseToSavedTrip maps ownerId to SavedTrip'
  );

  const manageTripPath = path.join(PROJECT_ROOT, 'src/app/manage-trip.tsx');
  const manageContent = fs.readFileSync(manageTripPath, 'utf8');
  assert(
    manageContent.includes('{joinCode}'),
    'manage-trip.tsx preserves joinCode visibility for travelers to share'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Backend Live Authorization Checks
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Backend Live Authorization Checks (http://localhost:5013) ---');

  // 1. Health check
  const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
  assert(healthResp.ok, 'Backend health check OK');

  // 1b. Fetch available categories
  const catsResp = await fetch(`${API_BASE_URL}/api/categories`);
  const categories = await catsResp.json();
  assert(Array.isArray(categories) && categories.length > 0, 'Categories endpoint returned categories');
  const firstCategoryId = categories[0].id;

  // 2. Authenticate User 1 (Agent / Owner)
  const user1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const user1Auth = await user1Resp.json();
  const user1Token = user1Auth.access_token;
  assert(!!user1Token, 'User 1 (Owner) authenticated');
  const user1Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user1Headers });

  // 3. Authenticate User 2 (Normal User / Member)
  const user2Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'test-non-owner@tria.app', password: 'Password123!' }),
  });
  const user2Auth = await user2Resp.json();
  const user2Token = user2Auth.access_token;
  assert(!!user2Token, 'User 2 (Member) authenticated');
  const user2Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user2Headers });

  // 4. Create a test trip as Owner
  const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `Permission Test Trip ${Date.now()}`,
      destination: 'Goa',
      category: 'Leisure',
      totalDays: 3,
      price: '₹15,000',
      clientGroup: 'Adventurers',
    }),
  });
  assert(createResp.ok, `Owner created trip (status ${createResp.status})`);
  const testTrip = await createResp.json();
  const tripId = testTrip.id;

  // 4b. Owner publishes trip so it can be joined
  const publishResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    method: 'PUT',
    headers: user1Headers,
    body: JSON.stringify({
      title: testTrip.title,
      destination: testTrip.destination,
      status: 'Published',
      totalDays: testTrip.totalDays,
      categoryIds: [firstCategoryId],
    }),
  });
  assert(publishResp.ok, `Owner published trip successfully (status ${publishResp.status})`);

  // 5. User 2 joins trip as Member
  const joinResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/join`, {
    method: 'POST',
    headers: user2Headers,
  });
  assert(joinResp.ok, `User 2 joined trip as Member (status ${joinResp.status})`);

  // 6. Member can GET trip
  const getTripResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    headers: user2Headers,
  });
  assert(getTripResp.ok, `Member GET /api/trips/{id} returns 200 OK`);

  // 7. Member can GET members
  const getMembersResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/members`, {
    headers: user2Headers,
  });
  assert(getMembersResp.ok, `Member GET /api/trips/{id}/members returns 200 OK`);

  // 8. Member can GET messages
  const getMsgsResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    headers: user2Headers,
  });
  assert(getMsgsResp.ok, `Member GET /api/trips/{id}/messages returns 200 OK`);

  // 9. Member can POST messages
  const postMsgResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user2Headers,
    body: JSON.stringify({ text: 'Hello from TripMember!' }),
  });
  assert(postMsgResp.ok, `Member POST /api/trips/{id}/messages returns 200/201 OK`);

  // 10. Member PUT /api/trips/{id} -> EXPECT 403 Forbidden
  const memberPutResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    method: 'PUT',
    headers: user2Headers,
    body: JSON.stringify({
      title: 'Hacked Trip Title by Member',
      destination: 'Goa',
      category: 'Hacked',
      totalDays: 5,
    }),
  });
  assert(
    memberPutResp.status === 403,
    `Member PUT /api/trips/{id} returned HTTP ${memberPutResp.status} (Expected: 403 Forbidden)`
  );
  const putErrorData = await memberPutResp.json();
  assert(
    putErrorData.error === 'Only the Travel Agent owner can modify or delete this trip.',
    `PUT 403 body contains expected message: "${putErrorData.error}"`
  );

  // 11. Member DELETE /api/trips/{id} -> EXPECT 403 Forbidden
  const memberDelResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    method: 'DELETE',
    headers: user2Headers,
  });
  assert(
    memberDelResp.status === 403,
    `Member DELETE /api/trips/{id} returned HTTP ${memberDelResp.status} (Expected: 403 Forbidden)`
  );
  const delErrorData = await memberDelResp.json();
  assert(
    delErrorData.error === 'Only the Travel Agent owner can modify or delete this trip.',
    `DELETE 403 body contains expected message: "${delErrorData.error}"`
  );

  // 12. Nonexistent trip PUT -> EXPECT 404 Not Found
  const randomGuid = '00000000-0000-0000-0000-000000000999';
  const nonexistentPut = await fetch(`${API_BASE_URL}/api/trips/${randomGuid}`, {
    method: 'PUT',
    headers: user2Headers,
    body: JSON.stringify({
      title: 'Nonexistent',
      destination: 'Nowhere',
      category: 'Ghost',
      totalDays: 1,
    }),
  });
  assert(
    nonexistentPut.status === 404,
    `Nonexistent trip PUT returned HTTP ${nonexistentPut.status} (Expected: 404 Not Found)`
  );

  // 13. Nonexistent trip DELETE -> EXPECT 404 Not Found
  const nonexistentDel = await fetch(`${API_BASE_URL}/api/trips/${randomGuid}`, {
    method: 'DELETE',
    headers: user2Headers,
  });
  assert(
    nonexistentDel.status === 404,
    `Nonexistent trip DELETE returned HTTP ${nonexistentDel.status} (Expected: 404 Not Found)`
  );

  // 14. Owner PUT /api/trips/{id} -> EXPECT 200 OK
  const ownerPutResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    method: 'PUT',
    headers: user1Headers,
    body: JSON.stringify({
      title: 'Updated by Legitimate Owner',
      destination: 'Goa',
      category: 'Leisure',
      totalDays: 4,
    }),
  });
  assert(
    ownerPutResp.status === 200,
    `Owner PUT /api/trips/{id} returned HTTP ${ownerPutResp.status} (Expected: 200 OK)`
  );

  // 15. Owner DELETE /api/trips/{id} -> EXPECT 204 No Content
  const ownerDelResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}`, {
    method: 'DELETE',
    headers: user1Headers,
  });
  assert(
    ownerDelResp.status === 204,
    `Owner DELETE /api/trips/{id} returned HTTP ${ownerDelResp.status} (Expected: 204 No Content)`
  );

  console.log('\n==================================================================');
  console.log(`FINAL RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
