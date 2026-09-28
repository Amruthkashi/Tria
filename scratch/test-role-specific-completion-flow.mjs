// scratch/test-role-specific-completion-flow.mjs
// Comprehensive test suite for Role-Specific Completion Flow
import { readFileSync } from 'fs';
import { resolve } from 'path';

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

console.log('\n==================================================================');
console.log('🚀 ROLE-SPECIFIC COMPLETION FLOW: NORMAL USER vs TRAVEL AGENT');
console.log('==================================================================\n');

// ── Part 1: Static Code Contract Verification ─────────────────────────────────
console.log('--- Part 1: UI & Contract Verification in draft-preview.tsx & tripApi.ts ---');

const draftPreviewSrc = readFileSync(
  resolve(process.cwd(), 'src/app/draft-preview.tsx'),
  'utf-8'
);

const tripApiSrc = readFileSync(
  resolve(process.cwd(), 'src/services/tripApi.ts'),
  'utf-8'
);

// 1. Normal User Buttons & Behavior
assert(
  draftPreviewSrc.includes("isNormalUser ? handleNormalUserAddToMyTrips : handleOpenPublishModal"),
  "draft-preview.tsx routes Normal User to handleNormalUserAddToMyTrips and Travel Agent to handleOpenPublishModal"
);

assert(
  draftPreviewSrc.includes("isNormalUser ? 'Add to My Trips' : 'Publish Package'"),
  "draft-preview.tsx labels button as 'Add to My Trips' for Normal User and 'Publish Package' for Travel Agent"
);

assert(
  !draftPreviewSrc.includes("planningMode === 'ai' ? 'Add to My Trips' : 'Accept & Publish'"),
  "Travel Agent is never shown 'Add to My Trips' in AI mode"
);

// 2. Normal User Date Check & Date Picker Modal
assert(
  draftPreviewSrc.includes("const handleNormalUserAddToMyTrips = () => {"),
  "handleNormalUserAddToMyTrips is defined"
);

assert(
  draftPreviewSrc.includes("setNormalUserDatePickerVisible(true)"),
  "handleNormalUserAddToMyTrips opens date picker modal when dates are missing"
);

assert(
  draftPreviewSrc.includes("executeNormalUserAddToMyTrips(publishStartDate, publishEndDate)"),
  "handleNormalUserAddToMyTrips directly saves to My Trips when dates already exist"
);

assert(
  draftPreviewSrc.includes("<CalendarPickerModal\n        visible={normalUserDatePickerVisible}"),
  "Normal User date picker modal is rendered when dates are missing"
);

assert(
  draftPreviewSrc.includes("executeNormalUserAddToMyTrips(s, e)"),
  "Normal User date selection saves directly to My Trips once dates are confirmed"
);

// 3. Normal User Does NOT Ask for Category or Price
const executeAddToMyTripsMatch = draftPreviewSrc.match(
  /const executeNormalUserAddToMyTrips = async[\s\S]*?const handleNormalUserAddToMyTrips/
);
assert(
  executeAddToMyTripsMatch &&
  executeAddToMyTripsMatch[0].includes("status: 'Saved'") &&
  executeAddToMyTripsMatch[0].includes("category: 'MY TRIP'") &&
  !executeAddToMyTripsMatch[0].includes("selectedCategoryIds") &&
  executeAddToMyTripsMatch[0].includes("price: ''"),
  "executeNormalUserAddToMyTrips sets status: 'Saved', category: 'MY TRIP', and does not require package category or price"
);

// 4. Travel Agent Publishing Details & Requirements
assert(
  draftPreviewSrc.includes("const handleOpenPublishModal = () => {"),
  "handleOpenPublishModal is retained for Travel Agent"
);

assert(
  draftPreviewSrc.includes("const handleConfirmPublish = async () => {"),
  "handleConfirmPublish is retained for Travel Agent"
);

assert(
  draftPreviewSrc.includes("selectedCategoryIds.length >= 1"),
  "Travel Agent publishing strictly requires at least 1 package category"
);

assert(
  draftPreviewSrc.includes("isPriceValid") && draftPreviewSrc.includes("areDatesValid"),
  "Travel Agent publishing strictly requires valid price and dates"
);

assert(
  draftPreviewSrc.includes("status: 'Published'"),
  "Travel Agent publishing saves trip with status: 'Published'"
);

// 5. Save as Draft works for both roles
assert(
  draftPreviewSrc.includes("handleOpenDraftModal"),
  "Both roles can tap 'Save as Draft'"
);

assert(
  draftPreviewSrc.includes("router.replace({ pathname: '/(tabs)/wallet', params: { openDrafts: 'true' } }"),
  "Normal User Save as Draft navigates to wallet with openDrafts"
);

assert(
  draftPreviewSrc.includes("router.replace({ pathname: '/(tabs)', params: { openDrafts: 'true' } }"),
  "Travel Agent Save as Draft navigates to agent home with openDrafts"
);

// 6. tripApi.ts validStatus mapping includes Saved
assert(
  tripApiSrc.includes("const validStatus: 'Draft' | 'Published' | 'Active' | 'Saved' ="),
  "tripApi.ts mapTripResponseToSavedTrip properly includes 'Saved' in validStatus"
);

assert(
  tripApiSrc.includes("trip.status === 'Published' || trip.status === 'Active' || trip.status === 'Saved'"),
  "tripApi.ts preserves Saved status from backend without converting to Draft"
);

// ── Part 2: Backend Live APIs & Workflow Verification ─────────────────────────
console.log('\n--- Part 2: Live Backend Workflow & API Verification ---');

const API_BASE = 'http://localhost:5013';

async function runLiveTests() {
  try {
    const health = await fetch(`${API_BASE}/api/health/db`).then((r) => r.json());
    assert(health.status === 'Healthy', `Backend DB health check OK (${health.status})`);
  } catch (e) {
    console.error('Backend not reachable:', e.message);
    process.exit(1);
  }

  // Load test credentials from .env
  const envContent = readFileSync(resolve(process.cwd(), '.env'), 'utf-8');
  const getEnv = (key) => {
    const m = envContent.match(new RegExp(`^${key}=(.*)$`, 'm'));
    return m ? m[1].trim() : '';
  };

  const supabaseUrl = getEnv('EXPO_PUBLIC_SUPABASE_URL');
  const supabaseKey = getEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  const user1Email = getEnv('TEST_USER_1_EMAIL') || 'backend-test-user@tria.app';
  const user1Pass = getEnv('TEST_USER_1_PASSWORD') || 'Password123!';
  const user2Email = getEnv('TEST_USER_2_EMAIL') || 'test-non-owner@tria.app';
  const user2Pass = getEnv('TEST_USER_2_PASSWORD') || 'Password123!';

  async function login(email, pass) {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: supabaseKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: pass }),
    });
    const data = await res.json();
    return data.access_token;
  }

  const userToken = await login(user1Email, user1Pass);
  const agentToken = await login(user2Email, user2Pass);
  assert(!!userToken, 'Normal User authenticated with Supabase');
  assert(!!agentToken, 'Travel Agent authenticated with Supabase');

  await fetch(`${API_BASE}/api/auth/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
  });
  await fetch(`${API_BASE}/api/auth/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${agentToken}` },
  });

  // Test 1: Normal User AI Planning with 5 days only (no dates)
  console.log('\n--- Normal User: 5 Days Only AI Trip Intake ---');
  const initialAiTripRes = await fetch(`${API_BASE}/api/trips`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Manali 5-Day Adventure',
      destination: 'Manali',
      totalDays: 5,
      status: 'Draft',
    }),
  });
  assert(initialAiTripRes.status === 201, 'In-flight AI trip created as Draft (HTTP 201)');
  const initialTrip = await initialAiTripRes.json();
  assert(initialTrip.status === 'Draft', 'In-flight trip has initial Status = "Draft"');
  assert(!initialTrip.startDate && !initialTrip.endDate, 'Initial trip has NO calendar dates (5 days only)');

  // Test 2: Normal User Date Picker Confirmation -> Add to My Trips directly with dates
  console.log('\n--- Normal User: Date Selection & Add to My Trips ---');
  const finalizeNormalUserRes = await fetch(`${API_BASE}/api/trips/${initialTrip.id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Manali 5-Day Adventure',
      destination: 'Manali',
      totalDays: 5,
      startDate: '2026-11-01',
      endDate: '2026-11-05',
      category: 'MY TRIP',
      status: 'Saved',
    }),
  });
  assert(finalizeNormalUserRes.status === 200, 'Normal User finalized trip with selected dates (HTTP 200)');
  const finalizedUserTrip = await finalizeNormalUserRes.json();
  assert(finalizedUserTrip.status === 'Saved', 'Trip status is updated directly to "Saved" (NOT Draft)');
  assert(finalizedUserTrip.startDate === '2026-11-01', 'Trip start date correctly saved as 2026-11-01');
  assert(finalizedUserTrip.endDate === '2026-11-05', 'Trip end date correctly saved as 2026-11-05');
  assert(finalizedUserTrip.joinCode === null, 'Normal User Saved trip has NO JoinCode (private)');

  // Test 3: Normal User with exact dates from AI chat -> Add to My Trips directly
  console.log('\n--- Normal User: Pre-Existing Dates Direct Save ---');
  const directUserTripRes = await fetch(`${API_BASE}/api/trips`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Goa Weekend Getaway',
      destination: 'Goa',
      totalDays: 3,
      startDate: '2026-12-10',
      endDate: '2026-12-12',
      category: 'MY TRIP',
      status: 'Saved',
    }),
  });
  assert(directUserTripRes.status === 201, 'Direct Saved trip created (HTTP 201)');
  const directUserTrip = await directUserTripRes.json();
  assert(directUserTrip.status === 'Saved', 'Direct trip has Status = "Saved"');
  assert(directUserTrip.startDate === '2026-12-10', 'Direct trip preserves start date');

  // Test 4: Travel Agent AI Planning with 5 days only -> Publish requires price, category, dates
  console.log('\n--- Travel Agent: 5 Days AI Package Intake & Publishing ---');
  const agentDraftRes = await fetch(`${API_BASE}/api/trips`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${agentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Kerala Explorer AI Draft',
      destination: 'Kerala',
      totalDays: 5,
      status: 'Draft',
    }),
  });
  assert(agentDraftRes.status === 201, 'Travel Agent AI package intake starts as Draft (HTTP 201)');
  const agentDraft = await agentDraftRes.json();
  assert(agentDraft.status === 'Draft', 'Agent package initially has Status = "Draft"');

  // Fetch available categories
  const categoriesRes = await fetch(`${API_BASE}/api/categories`, {
    headers: { Authorization: `Bearer ${agentToken}` },
  });
  const categories = await categoriesRes.json();
  assert(Array.isArray(categories) && categories.length > 0, `Fetched ${categories.length} available package categories`);
  const selectedCatId = categories[0].id;

  // Travel Agent publishes package with required dates, price, category
  const agentPublishRes = await fetch(`${API_BASE}/api/trips/${agentDraft.id}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${agentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Kerala Scenic Backwaters Tour',
      destination: 'Kerala',
      totalDays: 5,
      startDate: '2026-11-15',
      endDate: '2026-11-19',
      price: '₹45,000',
      category: 'TOUR PACKAGE',
      status: 'Published',
      categoryIds: [selectedCatId],
    }),
  });
  assert(agentPublishRes.status === 200, 'Travel Agent published package with details (HTTP 200)');
  const publishedPackage = await agentPublishRes.json();
  assert(publishedPackage.status === 'Published', 'Package status updated to "Published"');
  assert(!!publishedPackage.joinCode && publishedPackage.joinCode.length === 6, `Assigned 6-digit JoinCode: ${publishedPackage.joinCode}`);
  assert(publishedPackage.price === '₹45,000', 'Package price preserved as ₹45,000');

  // Test 5: Save as Draft preserves Draft status for both roles
  console.log('\n--- Save as Draft Action ---');
  const userExplicitDraftRes = await fetch(`${API_BASE}/api/trips`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Ladakh Unfinished Plan',
      destination: 'Ladakh',
      totalDays: 7,
      status: 'Draft',
    }),
  });
  const userDraft = await userExplicitDraftRes.json();
  assert(userDraft.status === 'Draft', 'User Save as Draft preserves Status = "Draft"');

  const agentExplicitDraftRes = await fetch(`${API_BASE}/api/trips`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${agentToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Rajasthan Royal Heritage Draft',
      destination: 'Rajasthan',
      totalDays: 6,
      status: 'Draft',
    }),
  });
  const agentExplicitDraft = await agentExplicitDraftRes.json();
  assert(agentExplicitDraft.status === 'Draft', 'Agent Save as Draft preserves Status = "Draft"');

  console.log('\n==================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runLiveTests().catch((e) => {
  console.error('Test suite execution error:', e);
  process.exit(1);
});
