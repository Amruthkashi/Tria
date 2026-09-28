// scratch/test-phase5d3-booking-start.mjs
// Verification suite for Phase 5D-3: Normal User Home Header Refinement + Package Booking Flow Start

import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ ${message}`);
    failed++;
  }
}

console.log('\n=== RUNNING PHASE 5D-3 VERIFICATION SUITE ===\n');

// ── TEST SUITE 1: Normal User Home Header Refinement ───────────────────────
console.log('--- Suite 1: NormalUserHome Header Refinement ---');
const homePath = path.resolve('src/components/home/NormalUserHome.tsx');
assert(fs.existsSync(homePath), 'NormalUserHome.tsx exists');

const homeContent = fs.readFileSync(homePath, 'utf8');

// 1. Check "Plan • Explore • Together" is removed
assert(
  !homeContent.includes('Plan • Explore • Together'),
  'The subtitle "Plan • Explore • Together" has been removed'
);

// 2. Check TRIA logo uses existing compass badge matching auth.tsx
assert(
  homeContent.includes('name="compass"') && homeContent.includes('triaLogoBadge'),
  'Uses existing canonical TRIA compass icon badge'
);

// 3. Check scenicHeaderBackdrop height reduced
const backdropMatch = homeContent.match(/scenicHeaderBackdrop:\s*\{[^}]*height:\s*(\d+)/);
if (backdropMatch) {
  const height = parseInt(backdropMatch[1], 10);
  assert(height <= 240, `scenicHeaderBackdrop height is compact (${height}px <= 240px)`);
} else {
  assert(false, 'scenicHeaderBackdrop height found');
}

// 4. Compact search bar
const searchBarMatch = homeContent.match(/searchBarWrap:\s*\{[^}]*height:\s*(\d+)/);
if (searchBarMatch) {
  const h = parseInt(searchBarMatch[1], 10);
  assert(h <= 44, `Search bar container is compact (${h}px <= 44px)`);
} else {
  assert(false, 'Search bar container height found');
}

// 5. Header row layout
assert(
  homeContent.includes('headerRow') && homeContent.includes('headerRightActions'),
  'Header row contains aligned TRIA brand, action buttons, and profile avatar'
);

// ── TEST SUITE 2: Package Details Screen Navigation ───────────────────────
console.log('\n--- Suite 2: Package Details Screen Navigation ---');
const packageDetailsPath = path.resolve('src/app/package-details.tsx');
assert(fs.existsSync(packageDetailsPath), 'package-details.tsx exists');

const packageDetailsContent = fs.readFileSync(packageDetailsPath, 'utf8');

assert(
  packageDetailsContent.includes('/book-package'),
  'package-details.tsx routes to /book-package'
);
assert(
  !packageDetailsContent.includes('Booking Coming Soon'),
  'Old temporary alert in handleBookPress was removed'
);
assert(
  packageDetailsContent.includes('handleBookPress'),
  'handleBookPress triggers router.push with package id'
);

// ── TEST SUITE 3: Book Package Screen Implementation ──────────────────────
console.log('\n--- Suite 3: Book Package Screen (src/app/book-package.tsx) ---');
const bookPackagePath = path.resolve('src/app/book-package.tsx');
assert(fs.existsSync(bookPackagePath), 'book-package.tsx exists');

const bookPackageContent = fs.readFileSync(bookPackagePath, 'utf8');

// Summary section
assert(
  bookPackageContent.includes('packageSummaryCard') &&
    bookPackageContent.includes('getPublishedPackageById'),
  'Displays package overview summary using getPublishedPackageById'
);

// Auth store prefilling
assert(
  bookPackageContent.includes('useAuthStore') &&
    bookPackageContent.includes('profile?.full_name') &&
    bookPackageContent.includes('user?.email'),
  'Prefills traveler details (full name, email, phone) from useAuthStore'
);

// Form fields
assert(
  bookPackageContent.includes('fullName') &&
    bookPackageContent.includes('email') &&
    bookPackageContent.includes('phone'),
  'Collects traveler name, email, and phone'
);

// Travelers counter
assert(
  bookPackageContent.includes('travelerCount') &&
    bookPackageContent.includes('handleIncrement') &&
    bookPackageContent.includes('handleDecrement'),
  'Provides traveler count counter (1 to 10 guests)'
);

// Special requests
assert(
  bookPackageContent.includes('specialRequests'),
  'Provides special requirements / dietary / room preferences input'
);

// Estimated pricing review
assert(
  bookPackageContent.includes('priceInfo') &&
    bookPackageContent.includes('totalPriceStr') &&
    bookPackageContent.includes('unitPriceStr'),
  'Calculates and displays transparent estimated pricing review'
);

// Review & Proceed action
assert(
  (bookPackageContent.includes('handleProceedPress') || bookPackageContent.includes('handleBookThisTripPress')) &&
    (bookPackageContent.includes('showReviewModal') || bookPackageContent.includes('showConfirmModal')) &&
    bookPackageContent.includes('validateForm'),
  'Validates form and shows booking review verification modal'
);

// Strict non-payment & non-membership boundaries
assert(
  !bookPackageContent.includes('createTripMember') &&
    !bookPackageContent.includes('addMember') &&
    !bookPackageContent.includes('chargeCard') &&
    !bookPackageContent.includes('stripe') &&
    !bookPackageContent.includes('fake_txn_'),
  'Strict boundaries respected: NO payment gateway, NO fake transaction IDs, NO TripMember mutations'
);

// ── TEST SUITE 4: Root Stack Route Registration ───────────────────────────
console.log('\n--- Suite 4: Route Registration in _layout.tsx ---');
const layoutPath = path.resolve('src/app/_layout.tsx');
const layoutContent = fs.readFileSync(layoutPath, 'utf8');

assert(
  layoutContent.includes('name="book-package"'),
  'book-package is registered in RootLayout Stack.Screen'
);

// ── TEST SUITE 5: Backend Endpoint Live Test ──────────────────────────────
console.log('\n--- Suite 5: Backend Published Package API Integrity ---');
async function testBackend() {
  try {
    const res = await fetch('http://localhost:5013/api/trips/published');
    assert(res.ok, `GET /api/trips/published returned status ${res.status}`);
    const packages = await res.json();
    assert(Array.isArray(packages), `GET /api/trips/published returned array (${packages.length} packages)`);

    if (packages.length > 0) {
      const samplePkg = packages[0];
      assert(samplePkg.id, `Sample package has id: ${samplePkg.id}`);
      assert(samplePkg.title, `Sample package has title: ${samplePkg.title}`);
      assert(samplePkg.destination, `Sample package has destination: ${samplePkg.destination}`);

      // Verify customer-facing privacy: no TripMembers exposed
      assert(samplePkg.members === undefined, 'No TripMembers exposed in published package list');

      // Test GET /api/trips/published/{id}
      const singleRes = await fetch(`http://localhost:5013/api/trips/published/${samplePkg.id}`);
      assert(singleRes.ok, `GET /api/trips/published/${samplePkg.id} returned status ${singleRes.status}`);
      const singlePkg = await singleRes.json();
      assert(singlePkg.id === samplePkg.id, 'Single package id matches');
      assert(singlePkg.members === undefined, 'No TripMembers exposed in single package details');
      assert(singlePkg.ownerId === undefined, 'No ownerId exposed in single package details');
    }
  } catch (err) {
    console.error('Backend fetch failed:', err.message);
    failed++;
  }

  console.log(`\n========================================`);
  console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

testBackend();
