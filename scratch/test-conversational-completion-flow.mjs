// scratch/test-conversational-completion-flow.mjs
// Automated verification for Conversational AI Itinerary Completion Flow
// Tests "Save as Draft" vs "Add to My Trips" for both Normal User and Travel Agent.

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
  console.log('🚀 CONVERSATIONAL AI COMPLETION FLOW: SAVE AS DRAFT vs ADD TO MY TRIPS');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Frontend Static Contract & UI Verification
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Frontend UI & Action Separation Contract ---');

  // 1a. draft-preview.tsx button labels & handlers
  const draftPreviewPath = path.join(PROJECT_ROOT, 'src/app/draft-preview.tsx');
  const draftPreviewContent = fs.readFileSync(draftPreviewPath, 'utf8');

  assert(
    draftPreviewContent.includes('<Text style={[styles.draftActionBtnText, { color: colors.textPrimary }]}>\n              Save as Draft\n            </Text>') ||
    draftPreviewContent.includes('Save as Draft'),
    'draft-preview.tsx has "Save as Draft" button for both roles'
  );

  assert(
    draftPreviewContent.includes('<Text style={styles.publishActionBtnText}>\n              Add to My Trips\n            </Text>') ||
    draftPreviewContent.includes('Add to My Trips'),
    'draft-preview.tsx has "Add to My Trips" button for both roles'
  );

  assert(
    draftPreviewContent.includes("const targetStatus: TripStatus = isNormalUser ? 'Saved' : 'Published';"),
    'draft-preview.tsx maps targetStatus: "Saved" for Normal User and "Published" for Travel Agent'
  );

  assert(
    draftPreviewContent.includes("router.replace('/(tabs)/wallet' as any);") &&
    draftPreviewContent.includes("router.replace('/(tabs)' as any);"),
    'draft-preview.tsx navigates to wallet for user and home for agent after Add to My Trips'
  );

  // 1b. semi-ai-itinerary.tsx badge and button
  const semiAiPath = path.join(PROJECT_ROOT, 'src/app/semi-ai-itinerary.tsx');
  const semiAiContent = fs.readFileSync(semiAiPath, 'utf8');

  assert(
    semiAiContent.includes("isAiMode ? 'ITINERARY READY' : 'DRAFT • SAVED'"),
    'semi-ai-itinerary.tsx displays "ITINERARY READY" badge instead of false "DRAFT • SAVED" in AI mode'
  );

  assert(
    semiAiContent.includes("mode: isAiMode ? 'ai' : undefined"),
    'semi-ai-itinerary.tsx passes mode: "ai" parameter to draft-preview'
  );

  assert(
    semiAiContent.includes("'Review Itinerary'"),
    'semi-ai-itinerary.tsx uses "Review Itinerary" button for AI mode'
  );

  // 1c. tripStore.ts updateTrip remote fetch resilience
  const tripStorePath = path.join(PROJECT_ROOT, 'src/stores/tripStore.ts');
  const tripStoreContent = fs.readFileSync(tripStorePath, 'utf8');

  assert(
    tripStoreContent.includes('const remote = await getTrip(id);'),
    'tripStore.ts updateTrip fetches remote trip if ID not yet in upcomingTrips cache'
  );

  assert(
    tripStoreContent.includes('const createDto = mapSavedTripToCreateDto(tripData);') &&
    !tripStoreContent.includes('// 2. If status was requested as \'Published\' or \'Active\', immediately update on backend'),
    'tripStore.ts addTrip creates trip directly with target status without creating temporary draft'
  );

  // 1d. wallet.tsx & index.tsx openDrafts support
  const walletPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/wallet.tsx');
  const walletContent = fs.readFileSync(walletPath, 'utf8');
  assert(
    walletContent.includes("params.openDrafts === 'true'"),
    'wallet.tsx opens drafts modal when openDrafts parameter is set'
  );

  const indexPath = path.join(PROJECT_ROOT, 'src/app/(tabs)/index.tsx');
  const indexContent = fs.readFileSync(indexPath, 'utf8');
  assert(
    indexContent.includes("params.openDrafts === 'true'"),
    'index.tsx opens drafts modal when openDrafts parameter is set'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Live Backend Verification (http://localhost:5013)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Backend Live APIs & Trip Status Verification ---');

  // Health check
  const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
  assert(healthResp.ok, 'Backend DB health check OK');

  // Authenticate Normal User
  const user1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const user1Auth = await user1Resp.json();
  const user1Token = user1Auth.access_token;
  assert(!!user1Token, 'Normal User authenticated with Supabase');
  const user1Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: user1Headers });

  // Authenticate Travel Agent / Second User
  const agentResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'test-non-owner@tria.app', password: 'Password123!' }),
  });
  const agentAuth = await agentResp.json();
  const agentToken = agentAuth.access_token;
  assert(!!agentToken, 'Travel Agent / User 2 authenticated with Supabase');
  const agentHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: agentHeaders });

  // 2a. Normal User DIRECT "Add to My Trips" (POST /api/trips with status: "Saved")
  const directSavedResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `Direct Saved Vacation ${Date.now()}`,
      destination: 'Shimla',
      category: 'MY TRIP',
      status: 'Saved',
      startDate: '2026-10-01',
      endDate: '2026-10-05',
      totalDays: 5,
    }),
  });
  assert(directSavedResp.ok, `Normal User direct trip creation returned HTTP ${directSavedResp.status}`);
  const directSavedTrip = await directSavedResp.json();
  assert(directSavedTrip.status === 'Saved', `Direct trip has status "Saved" (was: ${directSavedTrip.status})`);
  assert(!directSavedTrip.joinCode, `Direct Saved trip has no JoinCode (private to user)`);

  // 2b. Travel Agent DIRECT "Add to My Trips" (POST /api/trips with status: "Published")
  const directPubResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: agentHeaders,
    body: JSON.stringify({
      title: `Direct Published Package ${Date.now()}`,
      destination: 'Kerala',
      category: 'TOUR PACKAGE',
      status: 'Published',
      startDate: '2026-11-10',
      endDate: '2026-11-15',
      totalDays: 6,
      price: '₹45,000',
    }),
  });
  assert(directPubResp.ok, `Travel Agent direct trip creation returned HTTP ${directPubResp.status}`);
  const directPubTrip = await directPubResp.json();
  assert(directPubTrip.status === 'Published', `Direct agent trip has status "Published" (was: ${directPubTrip.status})`);
  assert(
    typeof directPubTrip.joinCode === 'string' && directPubTrip.joinCode.length === 6,
    `Direct Published trip automatically assigned 6-digit JoinCode: ${directPubTrip.joinCode}`
  );

  // 2c. Conversational AI Flow: Initial in-flight trip (Status = "Draft") updated via "Add to My Trips" (Status -> "Saved")
  const aiTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `AI Generation In-Flight ${Date.now()}`,
      destination: 'Manali',
      category: 'AI ITINERARY',
      totalDays: 3,
    }),
  });
  const aiTrip = await aiTripResp.json();
  assert(aiTrip.status === 'Draft', `Initial in-flight AI trip is Draft (Status: ${aiTrip.status})`);

  // User taps "Add to My Trips" -> updates to "Saved"
  const finalizeSavedResp = await fetch(`${API_BASE_URL}/api/trips/${aiTrip.id}`, {
    method: 'PUT',
    headers: user1Headers,
    body: JSON.stringify({
      title: 'Manali Completed AI Trip',
      destination: 'Manali',
      category: 'MY TRIP',
      status: 'Saved',
      startDate: '2026-10-10',
      endDate: '2026-10-13',
      totalDays: 3,
    }),
  });
  assert(finalizeSavedResp.ok, `Finalize to My Trips returned HTTP ${finalizeSavedResp.status}`);
  const finalizedSavedTrip = await finalizeSavedResp.json();
  assert(
    finalizedSavedTrip.status === 'Saved',
    `Finalized trip successfully updated to "Saved" (was: ${finalizedSavedTrip.status})`
  );
  assert(!finalizedSavedTrip.joinCode, `Saved trip has no JoinCode`);

  // Verify it is NOT in Drafts on backend
  const userTripsResp = await fetch(`${API_BASE_URL}/api/trips`, { headers: user1Headers });
  const userTrips = await userTripsResp.json();
  const fetched = userTrips.find((t) => t.id === aiTrip.id);
  assert(fetched && fetched.status === 'Saved', 'Trip in user trip list has status "Saved", NOT "Draft"');

  // 2d. Conversational AI Flow: Travel Agent taps "Add to My Trips" (Status -> "Published")
  const agentAiTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: agentHeaders,
    body: JSON.stringify({
      title: `Agent AI Generation In-Flight ${Date.now()}`,
      destination: 'Goa',
      category: 'AI ITINERARY',
      totalDays: 4,
    }),
  });
  const agentAiTrip = await agentAiTripResp.json();

  // Agent taps "Add to My Trips" -> updates to "Published"
  const finalizeAgentResp = await fetch(`${API_BASE_URL}/api/trips/${agentAiTrip.id}`, {
    method: 'PUT',
    headers: agentHeaders,
    body: JSON.stringify({
      title: 'Goa Luxury Tour Package',
      destination: 'Goa',
      category: 'TOUR PACKAGE',
      status: 'Published',
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      totalDays: 4,
      price: '₹35,000',
    }),
  });
  assert(finalizeAgentResp.ok, `Agent Add to My Trips returned HTTP ${finalizeAgentResp.status}`);
  const finalizedAgentTrip = await finalizeAgentResp.json();
  assert(
    finalizedAgentTrip.status === 'Published',
    `Finalized agent trip successfully updated to "Published" (was: ${finalizedAgentTrip.status})`
  );
  assert(
    typeof finalizedAgentTrip.joinCode === 'string' && finalizedAgentTrip.joinCode.length === 6,
    `Finalized agent package assigned JoinCode: ${finalizedAgentTrip.joinCode}`
  );

  // 2e. "Save as Draft" flow remains unchanged (Status -> "Draft")
  const draftFlowResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: user1Headers,
    body: JSON.stringify({
      title: `Explicit Draft Flow ${Date.now()}`,
      destination: 'Ooty',
      category: 'AI ITINERARY',
      status: 'Draft',
      totalDays: 3,
    }),
  });
  const explicitDraft = await draftFlowResp.json();
  assert(explicitDraft.status === 'Draft', 'Explicit Save as Draft preserves status "Draft"');

  console.log('\n==================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
