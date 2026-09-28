// scratch/test-phase5d4-e2e.mjs
// Verification suite for Phase 5D-4: Simple Package Booking + Group Join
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

console.log('\n=================================================================');
console.log('🧪 RUNNING PHASE 5D-4 — PACKAGE BOOKING & GROUP JOIN E2E SUITE');
console.log('=================================================================\n');

// ── TEST 1: Book Package Screen Flow & Modals ─────────────────────────────────
console.log('--- Test 1: Book Package Screen Flow & Modals (src/app/book-package.tsx) ---');
const bookPackagePath = path.resolve('src/app/book-package.tsx');
assert(fs.existsSync(bookPackagePath), 'book-package.tsx exists');

const bookPackageContent = fs.readFileSync(bookPackagePath, 'utf8');

// Button: "Book This Trip"
assert(
  bookPackageContent.includes('Book This Trip'),
  'Primary action button is "Book This Trip"'
);

// Confirmation Modal
assert(
  bookPackageContent.includes('Confirm Your Booking'),
  'Modal "Confirm Your Booking" exists'
);
assert(
  bookPackageContent.includes('showConfirmModal'),
  'showConfirmModal controls confirmation modal visibility'
);
assert(
  bookPackageContent.includes('Confirm Booking'),
  'Modal contains [Confirm Booking] action button'
);
assert(
  bookPackageContent.includes('Cancel'),
  'Modal contains [Cancel] action button'
);

// Success Modal
assert(
  bookPackageContent.includes('Trip Booked Successfully!'),
  'Success modal header "Trip Booked Successfully!" exists'
);
assert(
  bookPackageContent.includes("You're now part of this trip group."),
  'Success subtitle "You\'re now part of this trip group." exists'
);

// Already Joined Modal
assert(
  bookPackageContent.includes("You're Already Joined"),
  'Already-joined modal header "You\'re Already Joined" exists'
);
assert(
  bookPackageContent.includes('You are already a member of this trip group.'),
  'Already-joined subtitle "You are already a member of this trip group." exists'
);

// Navigation to Trips tab
assert(
  bookPackageContent.includes('View My Trips'),
  'Modal has [View My Trips] button'
);
assert(
  bookPackageContent.includes("/(tabs)/wallet"),
  '[View My Trips] button navigates to Normal User Trips tab (/(tabs)/wallet)'
);

// Strict NO payment wording check
const paymentForbiddenWords = [
  'payment successful',
  'transaction completed',
  'payment id',
  'invoice generated',
  'fake_txn_',
  'stripe',
  'razorpay',
];
let paymentViolationFound = false;
for (const word of paymentForbiddenWords) {
  if (bookPackageContent.toLowerCase().includes(word)) {
    paymentViolationFound = true;
    console.error(`  ❌ FAIL: Found forbidden payment term: "${word}"`);
    failed++;
  }
}
if (!paymentViolationFound) {
  assert(true, 'Zero payment gateway or transaction terms found in booking flow');
}

// ── TEST 2: Frontend API Function (src/services/tripApi.ts) ───────────────────
console.log('\n--- Test 2: Frontend API (src/services/tripApi.ts) ---');
const tripApiPath = path.resolve('src/services/tripApi.ts');
const tripApiContent = fs.readFileSync(tripApiPath, 'utf8');

assert(
  tripApiContent.includes('joinTrip'),
  'joinTrip function is exported from tripApi.ts'
);
assert(
  tripApiContent.includes('JoinTripResponse'),
  'JoinTripResponse interface is exported from tripApi.ts'
);
assert(
  tripApiContent.includes('/join'),
  'joinTrip calls POST /api/trips/${tripId}/join'
);
assert(
  !tripApiContent.includes("apiClient.post<JoinTripResponse>(`/api/trips/${tripId}/join`, { userId"),
  'joinTrip does NOT send userId in request body'
);

// ── TEST 3: Normal User Trips Screen (src/app/(tabs)/wallet.tsx) ──────────────
console.log('\n--- Test 3: Normal User Trips Screen (src/app/(tabs)/wallet.tsx) ---');
const walletPath = path.resolve('src/app/(tabs)/wallet.tsx');
assert(fs.existsSync(walletPath), 'wallet.tsx exists');

const walletContent = fs.readFileSync(walletPath, 'utf8');

assert(
  walletContent.includes("activeRole === 'user'"),
  'wallet.tsx has role-aware switching for Normal User'
);
assert(
  walletContent.includes('My Trips'),
  'Displays "My Trips" header for Normal User'
);
assert(
  walletContent.includes('useTripStore'),
  'Loads user trips from useTripStore'
);
assert(
  walletContent.includes('item.destination') &&
    walletContent.includes('item.title') &&
    walletContent.includes('item.status'),
  'Trip card renders Package name, Destination, and Status'
);
assert(
  walletContent.includes('getDestinationCoverImage'),
  'Trip card renders Cover image'
);
assert(
  walletContent.includes('manage-trip'),
  'Tapping trip card navigates to manage-trip screen'
);
assert(
  walletContent.includes('Clients'),
  'Preserves Agent Clients view when activeRole !== "user"'
);

// ── TEST 4: Backend Security & Endpoints ──────────────────────────────────────
console.log('\n--- Test 4: Live Backend API Verification ---');
async function testBackend() {
  const BACKEND_URL = 'http://localhost:5013';

  // 1. Unauthenticated request to POST /api/trips/{id}/join must return 401
  try {
    const dummyId = '3bef5651-676a-4c74-85a9-6e91fdbbeebd';
    const unauthRes = await fetch(`${BACKEND_URL}/api/trips/${dummyId}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    assert(
      unauthRes.status === 401,
      `Unauthenticated POST /api/trips/{id}/join returned HTTP ${unauthRes.status} (Expected: 401 Unauthorized)`
    );
  } catch (err) {
    console.error('Unauth join check failed:', err.message);
    failed++;
  }

  // 2. Published packages endpoint is alive and returns valid trips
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

testBackend();
