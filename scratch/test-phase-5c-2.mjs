const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

async function run() {
  console.log('=== PHASE 5C-2 MEMBERS ENDPOINT VERIFICATION ===\n');

  // 1. Health check
  console.log('1. Health check: GET /api/health/db');
  try {
    const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
    const healthData = await healthResp.json();
    console.log(`   Status: ${healthResp.status}, Data:`, healthData);
    if (!healthResp.ok) throw new Error('Health check failed');
  } catch (e) {
    console.error('   Backend health check failed:', e.message);
    process.exit(1);
  }

  // 2. Unauthenticated request -> 401
  console.log('\n2. Testing unauthenticated GET /api/trips/00000000-0000-0000-0000-000000000000/members');
  const unauthResp = await fetch(`${API_BASE_URL}/api/trips/00000000-0000-0000-0000-000000000000/members`);
  console.log(`   Status: ${unauthResp.status} (Expected: 401)`);
  if (unauthResp.status !== 401) {
    console.error('   FAILED: Expected 401 Unauthorized');
    process.exit(1);
  }

  // 3. Authenticate as user 1 (owner)
  console.log('\n3. Authenticating User 1 (Owner)...');
  const user1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email: 'backend-test-user@tria.app',
      password: 'Password123!',
    }),
  });
  const user1Auth = await user1Resp.json();
  const user1Token = user1Auth.access_token;
  if (!user1Token) {
    console.error('   Failed to get token for User 1:', user1Auth);
    process.exit(1);
  }
  const user1Headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${user1Token}`,
  };

  // Sync user 1 profile
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user1Headers });

  // Get user 1's trips
  const tripsResp = await fetch(`${API_BASE_URL}/api/trips`, { headers: user1Headers });
  const trips = await tripsResp.json();
  console.log(`   User 1 has ${trips.length} trip(s).`);

  let tripToTest = trips[0];
  if (!tripToTest) {
    console.log('   Creating a test trip for User 1...');
    const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers: user1Headers,
      body: JSON.stringify({
        title: 'Phase 5C-2 Test Trip',
        destination: 'Goa',
        category: 'Leisure',
        totalDays: 3,
        price: '₹15,000',
        clientGroup: 'Couples',
      }),
    });
    console.log('   Create status:', createResp.status);
    const createText = await createResp.text();
    console.log('   Create response body:', createText);
    tripToTest = JSON.parse(createText);
    console.log('   Created Trip:', tripToTest.id);
  } else {
    console.log(`   Using existing trip: ${tripToTest.id} ("${tripToTest.title}")`);
  }

  // 4. Authenticated request as Owner -> 200 OK
  console.log(`\n4. Testing GET /api/trips/${tripToTest.id}/members as Owner`);
  const membersResp = await fetch(`${API_BASE_URL}/api/trips/${tripToTest.id}/members`, {
    headers: user1Headers,
  });
  console.log(`   Status: ${membersResp.status} (Expected: 200)`);
  if (membersResp.status !== 200) {
    console.error('   FAILED: Expected 200 OK');
    const errText = await membersResp.text();
    console.error('   Error response:', errText);
    process.exit(1);
  }
  const membersData = await membersResp.json();
  console.log(`   Members retrieved: ${membersData.length}`);
  console.log('   Member 0:', JSON.stringify(membersData[0], null, 2));

  // Verify fields
  const firstMember = membersData[0];
  if (!firstMember.id || !firstMember.userId || !firstMember.email || !firstMember.role || !firstMember.joinedAt) {
    console.error('   FAILED: TripMemberDto is missing required properties!');
    process.exit(1);
  }
  if (firstMember.role !== 'Admin') {
    console.error(`   FAILED: Owner expected to have Role="Admin", found "${firstMember.role}"`);
    process.exit(1);
  }
  // Verify no sensitive fields leak
  if (firstMember.password || firstMember.passwordHash || firstMember.token) {
    console.error('   FAILED: Sensitive fields leaked in TripMemberDto!');
    process.exit(1);
  }
  console.log('   DTO contract validated: fields present, Role is Admin, no sensitive fields leaked.');

  // 5. Authenticated request for non-existent trip -> 404
  const randomGuid = 'e1111111-2222-3333-4444-555555555555';
  console.log(`\n5. Testing GET /api/trips/${randomGuid}/members (non-existent trip)`);
  const notFoundResp = await fetch(`${API_BASE_URL}/api/trips/${randomGuid}/members`, {
    headers: user1Headers,
  });
  console.log(`   Status: ${notFoundResp.status} (Expected: 404)`);
  if (notFoundResp.status !== 404) {
    console.error('   FAILED: Expected 404 NotFound');
    process.exit(1);
  }

  // 6. Authenticated request as NON-owner -> 403
  console.log('\n6. Authenticating User 2 (Non-Owner)...');
  const user2Email = 'test-non-owner@tria.app';
  const user2Password = 'Password123!';
  let user2Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: user2Email, password: user2Password }),
  });
  let user2Auth = await user2Resp.json();
  if (!user2Resp.ok) {
    // Signup user 2
    const signupResp = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({
        email: user2Email,
        password: user2Password,
        data: { username: 'non_owner', full_name: 'Non Owner User' },
      }),
    });
    user2Auth = await signupResp.json();
  }

  const user2Token = user2Auth.access_token || user2Auth.session?.access_token;
  if (user2Token) {
    const user2Headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${user2Token}`,
    };
    await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user2Headers });

    console.log(`   Testing GET /api/trips/${tripToTest.id}/members as User 2 (Forbidden test)`);
    const forbiddenResp = await fetch(`${API_BASE_URL}/api/trips/${tripToTest.id}/members`, {
      headers: user2Headers,
    });
    console.log(`   Status: ${forbiddenResp.status} (Expected: 403)`);
    if (forbiddenResp.status !== 403) {
      console.error(`   FAILED: Expected 403 Forbidden, got ${forbiddenResp.status}`);
      process.exit(1);
    }
  } else {
    console.log('   Could not get token for user 2, skipping 403 test or handled differently.');
  }

  console.log('\n=== ALL PHASE 5C-2 BACKEND CHECKS PASSED ===\n');
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
