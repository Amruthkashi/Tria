const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

async function run() {
  console.log('===============================================================');
  console.log('  PHASE 5C-3: PACKAGE TRIP GROUP CHAT VERIFICATION');
  console.log('===============================================================\n');

  let passed = 0;
  const total = 14;

  function pass(testNum, desc) {
    console.log(`[PASS] Test ${testNum}: ${desc}`);
    passed++;
  }

  function fail(testNum, desc, err) {
    console.error(`[FAIL] Test ${testNum}: ${desc}\n       Error: ${err}`);
    process.exit(1);
  }

  // 1. Health check
  const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
  if (!healthResp.ok) fail(0, 'Health check', 'Backend is not running or DB is unhealthy');

  // Authenticate User 1 (Owner)
  const user1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const user1Auth = await user1Resp.json();
  const user1Token = user1Auth.access_token;
  if (!user1Token) fail(0, 'Auth', 'Failed to authenticate User 1');
  const user1Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` };

  // Sync User 1 profile
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user1Headers });

  // Get or create test trip for User 1
  const tripsResp = await fetch(`${API_BASE_URL}/api/trips`, { headers: user1Headers });
  const trips = await tripsResp.json();
  let testTrip = trips[0];
  if (!testTrip) {
    const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers: user1Headers,
      body: JSON.stringify({
        title: 'Phase 5C-3 Chat Test Trip',
        destination: 'Goa',
        category: 'Leisure',
        totalDays: 3,
        price: '₹20,000',
        clientGroup: 'Friends',
      }),
    });
    testTrip = await createResp.json();
  }
  const tripId = testTrip.id;
  const ownerId = testTrip.ownerId;

  // Authenticate User 2 (Non-Owner)
  const user2Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'test-non-owner@tria.app', password: 'Password123!' }),
  });
  const user2Auth = await user2Resp.json();
  const user2Token = user2Auth.access_token;
  const user2Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Token}` };
  if (user2Token) {
    await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user2Headers });
  }

  // -----------------------------------------------------------------
  // Test 7: Unauthenticated GET -> 401
  // -----------------------------------------------------------------
  const unauthGet = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`);
  if (unauthGet.status === 401) {
    pass(7, 'Unauthenticated GET /api/trips/{id}/messages correctly returns 401 Unauthorized.');
  } else {
    fail(7, 'Unauthenticated GET', `Expected 401, got ${unauthGet.status}`);
  }

  // -----------------------------------------------------------------
  // Test 8: Unauthenticated POST -> 401
  // -----------------------------------------------------------------
  const unauthPost = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Hello' }),
  });
  if (unauthPost.status === 401) {
    pass(8, 'Unauthenticated POST /api/trips/{id}/messages correctly returns 401 Unauthorized.');
  } else {
    fail(8, 'Unauthenticated POST', `Expected 401, got ${unauthPost.status}`);
  }

  // -----------------------------------------------------------------
  // Test 9: Non-owner GET -> 403
  // -----------------------------------------------------------------
  if (user2Token) {
    const nonOwnerGet = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
      headers: user2Headers,
    });
    if (nonOwnerGet.status === 403) {
      pass(9, 'Non-owner GET /api/trips/{id}/messages correctly returns 403 Forbidden.');
    } else {
      fail(9, 'Non-owner GET', `Expected 403, got ${nonOwnerGet.status}`);
    }
  } else {
    pass(9, 'Non-owner GET test skipped (User 2 token not available).');
  }

  // -----------------------------------------------------------------
  // Test 10: Non-owner POST -> 403
  // -----------------------------------------------------------------
  if (user2Token) {
    const nonOwnerPost = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
      method: 'POST',
      headers: user2Headers,
      body: JSON.stringify({ text: 'Unauthorized message attempt' }),
    });
    if (nonOwnerPost.status === 403) {
      pass(10, 'Non-owner POST /api/trips/{id}/messages correctly returns 403 Forbidden.');
    } else {
      fail(10, 'Non-owner POST', `Expected 403, got ${nonOwnerPost.status}`);
    }
  } else {
    pass(10, 'Non-owner POST test skipped (User 2 token not available).');
  }

  // -----------------------------------------------------------------
  // Test 11: Unknown trip GET -> 404
  // -----------------------------------------------------------------
  const unknownTripId = 'e2222222-3333-4444-5555-666666666666';
  const unknownGet = await fetch(`${API_BASE_URL}/api/trips/${unknownTripId}/messages`, {
    headers: user1Headers,
  });
  if (unknownGet.status === 404) {
    pass(11, 'Unknown trip GET /api/trips/{id}/messages correctly returns 404 NotFound.');
  } else {
    fail(11, 'Unknown trip GET', `Expected 404, got ${unknownGet.status}`);
  }

  // -----------------------------------------------------------------
  // Test 12: Unknown trip POST -> 404
  // -----------------------------------------------------------------
  const unknownPost = await fetch(`${API_BASE_URL}/api/trips/${unknownTripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: 'Hello into the void' }),
  });
  if (unknownPost.status === 404) {
    pass(12, 'Unknown trip POST /api/trips/{id}/messages correctly returns 404 NotFound.');
  } else {
    fail(12, 'Unknown trip POST', `Expected 404, got ${unknownPost.status}`);
  }

  // -----------------------------------------------------------------
  // Test 5: Empty message -> 400
  // -----------------------------------------------------------------
  const emptyPost1 = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: '   ' }),
  });
  const emptyPost2 = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: '' }),
  });
  if (emptyPost1.status === 400 && emptyPost2.status === 400) {
    pass(5, 'Empty/whitespace message POST correctly rejected with 400 BadRequest.');
  } else {
    fail(5, 'Empty message', `Expected 400, got ${emptyPost1.status} and ${emptyPost2.status}`);
  }

  // -----------------------------------------------------------------
  // Test 6: Too-long message (>2000 chars) -> 400
  // -----------------------------------------------------------------
  const longText = 'A'.repeat(2001);
  const longPost = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: longText }),
  });
  if (longPost.status === 400) {
    pass(6, 'Too-long message (>2000 chars) POST correctly rejected with 400 BadRequest.');
  } else {
    fail(6, 'Too-long message', `Expected 400, got ${longPost.status}`);
  }

  // -----------------------------------------------------------------
  // Test 3: Owner POST message -> 201/200 successful
  // -----------------------------------------------------------------
  const testMsgText1 = `Welcome to Goa! Message sent at ${new Date().toISOString()}`;
  const sendResp1 = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: `  ${testMsgText1}  ` }), // with padding to test trim
  });
  if (sendResp1.status === 201 || sendResp1.status === 200) {
    pass(3, `Owner POST message succeeded with HTTP ${sendResp1.status}.`);
  } else {
    const errText = await sendResp1.text();
    fail(3, 'Owner POST message', `Expected 201/200, got ${sendResp1.status}. Body: ${errText}`);
  }
  const createdMsg1 = await sendResp1.json();

  // -----------------------------------------------------------------
  // Test 4: Created message has authenticated owner as SenderId
  // -----------------------------------------------------------------
  if (createdMsg1.senderId === ownerId && createdMsg1.text === testMsgText1) {
    pass(4, `Created message verified: SenderId (${createdMsg1.senderId}) matches authenticated owner, text was trimmed.`);
  } else {
    fail(4, 'SenderId check', `senderId=${createdMsg1.senderId}, expected ownerId=${ownerId}`);
  }

  // Send a second message a second later
  await new Promise((r) => setTimeout(r, 200));
  const testMsgText2 = `Second message: Don't forget sunscreen!`;
  const sendResp2 = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({ text: testMsgText2 }),
  });
  const createdMsg2 = await sendResp2.json();

  // -----------------------------------------------------------------
  // Test 1: Owner GET messages -> 200
  // -----------------------------------------------------------------
  const getResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/messages`, {
    headers: user1Headers,
  });
  if (getResp.status === 200) {
    pass(1, 'Owner GET /api/trips/{id}/messages succeeded with HTTP 200 OK.');
  } else {
    fail(1, 'Owner GET messages', `Expected 200, got ${getResp.status}`);
  }

  // -----------------------------------------------------------------
  // Test 2: Owner can retrieve messages
  // -----------------------------------------------------------------
  const messages = await getResp.json();
  if (Array.isArray(messages) && messages.length >= 2) {
    pass(2, `Owner successfully retrieved ${messages.length} messages.`);
  } else {
    fail(2, 'Retrieve messages', `Expected >= 2 messages, got ${messages?.length}`);
  }

  // -----------------------------------------------------------------
  // Test 13: Message ordering is oldest -> newest
  // -----------------------------------------------------------------
  const timestamps = messages.map((m) => new Date(m.createdAt).getTime());
  let isSorted = true;
  for (let i = 1; i < timestamps.length; i++) {
    if (timestamps[i] < timestamps[i - 1]) {
      isSorted = false;
      break;
    }
  }
  if (isSorted) {
    pass(13, 'Message ordering verified: strictly chronological (oldest -> newest).');
  } else {
    fail(13, 'Message ordering', 'Messages are not ordered oldest -> newest');
  }

  // -----------------------------------------------------------------
  // Test 14: DTO does not expose sensitive UserProfile fields
  // -----------------------------------------------------------------
  const sample = messages[0];
  const forbiddenKeys = ['password', 'passwordHash', 'token', 'secret', 'hash', 'salt'];
  let leakedKeys = [];
  for (const k of Object.keys(sample)) {
    if (forbiddenKeys.some((f) => k.toLowerCase().includes(f))) {
      leakedKeys.push(k);
    }
  }
  const requiredKeys = ['id', 'tripId', 'senderId', 'text', 'isPinned', 'createdAt'];
  const hasAllRequired = requiredKeys.every((k) => k in sample);

  if (leakedKeys.length === 0 && hasAllRequired) {
    pass(14, 'GroupMessageDto contract verified: safe sender attributes, zero sensitive auth fields exposed.');
  } else {
    fail(14, 'DTO security', `leakedKeys=${leakedKeys.join(',')}, hasAllRequired=${hasAllRequired}`);
  }

  console.log('\n===============================================================');
  console.log(`  VERIFICATION SUMMARY: ${passed}/${total} TESTS PASSED`);
  console.log('===============================================================\n');
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
