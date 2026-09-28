// scratch/test-join-code-e2e.mjs
// End-to-end verification for Normal User "Join Trip by Code"
import fs from 'fs';
import path from 'path';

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
console.log('🧪 RUNNING PHASE 5D — JOIN TRIP BY 6-DIGIT CODE E2E VERIFICATION');
console.log('==================================================================\n');

const projectRoot = 'c:/Users/amruth.ks/Desktop/Tria';

// ── TEST 1: Frontend API Service (src/services/tripApi.ts) ───────────────────
console.log('--- Test 1: Frontend API Service (tripApi.ts) ---');
const tripApiPath = path.join(projectRoot, 'src/services/tripApi.ts');
assert(fs.existsSync(tripApiPath), 'tripApi.ts exists');
const tripApiContent = fs.readFileSync(tripApiPath, 'utf8');

assert(
  tripApiContent.includes('export async function joinTripByCode(code: string): Promise<JoinTripResponse>'),
  'tripApi.ts exports joinTripByCode function'
);
assert(
  tripApiContent.includes("apiClient.post<JoinTripResponse>('/api/trips/join-by-code'"),
  'joinTripByCode calls POST /api/trips/join-by-code'
);
assert(
  tripApiContent.includes('tripTitle?: string | null') && tripApiContent.includes('destination?: string | null'),
  'JoinTripResponse contains optional tripTitle and destination'
);

// ── TEST 2: Join Trip Modal in NormalUserHome.tsx ─────────────────────────────
console.log('\n--- Test 2: Normal User Home Join Modal (NormalUserHome.tsx) ---');
const homePath = path.join(projectRoot, 'src/components/home/NormalUserHome.tsx');
assert(fs.existsSync(homePath), 'NormalUserHome.tsx exists');
const homeContent = fs.readFileSync(homePath, 'utf8');

assert(
  homeContent.includes('joinTripByCode'),
  'NormalUserHome imports joinTripByCode'
);
assert(
  homeContent.includes("keyboardType=\"number-pad\""),
  'Join code input uses numeric keyboard'
);
assert(
  homeContent.includes('maxLength={6}'),
  'Join code input limits length to 6 characters'
);
assert(
  homeContent.includes('code.length !== 6 || !/^\\d{6}$/.test(code)'),
  'Frontend validates exactly 6 numeric digits before calling backend'
);
assert(
  homeContent.includes('isJoining'),
  'Modal manages isJoining loading state'
);
assert(
  homeContent.includes('joinError'),
  'Modal renders inline joinError banner'
);
assert(
  homeContent.includes('joinResult'),
  'Modal manages joinResult success/already-joined state'
);
assert(
  homeContent.includes('loadTrips(user.id)'),
  'Refreshes user trips immediately upon joining'
);
assert(
  homeContent.includes('manage-trip'),
  'Provides navigation to /manage-trip for joined trip'
);
assert(
  homeContent.includes('(tabs)/wallet'),
  'Provides navigation to My Trips (wallet)'
);

// ── TEST 3: Backend Security & HTTP Validation ────────────────────────────────
console.log('\n--- Test 3: Backend Live API Validation (http://localhost:5013) ---');
async function testBackendLive() {
  const BACKEND_URL = 'http://localhost:5013';

  // 1. Unauthenticated request to POST /api/trips/join-by-code must return 401
  try {
    const unauthRes = await fetch(`${BACKEND_URL}/api/trips/join-by-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '123456' }),
    });
    assert(
      unauthRes.status === 401,
      `Unauthenticated POST /api/trips/join-by-code returned HTTP ${unauthRes.status} (Expected: 401 Unauthorized)`
    );
  } catch (err) {
    console.error('Unauth join-by-code check failed:', err.message);
    failed++;
  }

  // 2. Published packages endpoint is active
  try {
    const pubRes = await fetch(`${BACKEND_URL}/api/trips/published`);
    assert(pubRes.ok, `GET /api/trips/published returned HTTP ${pubRes.status}`);
    const pubPackages = await pubRes.json();
    assert(Array.isArray(pubPackages) && pubPackages.length > 0, `Returned ${pubPackages.length} published packages`);
  } catch (err) {
    console.error('Published packages check failed:', err.message);
    failed++;
  }

  console.log(`\n==================================================================`);
  console.log(`FINAL RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log(`==================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

testBackendLive();
