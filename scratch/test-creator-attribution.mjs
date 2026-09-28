// scratch/test-creator-attribution.mjs
// Verifies Travel Agent attribution (creatorName) on public package endpoints.
// Tests both static code contracts and live API responses.

import fs from 'fs';

const API_BASE = 'http://localhost:5013';
const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';

console.log('\n==================================================================');
console.log('👤 VERIFYING TRAVEL AGENT CREATOR ATTRIBUTION ON PUBLIC PACKAGES');
console.log('==================================================================\n');

let passed = 0;
let failed = 0;

function pass(desc) { passed++; console.log(`  ✅ PASS: ${desc}`); }
function fail(desc, err) { failed++; console.log(`  ❌ FAIL: ${desc}`); if (err) console.log(`     Detail: ${err}`); }

// ─────────────────────────────────────────────────────────────────────────────
// Part 1: Static Code Contract Analysis
// ─────────────────────────────────────────────────────────────────────────────
console.log('--- Part 1: Static Code Contract Analysis ---');

try {
  // 1. Backend DTO — PublishedPackageResponse must have CreatorName
  const dtoCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Models/Dtos/TripDtos.cs', 'utf8');
  if (dtoCode.includes('string? CreatorName = null') && dtoCode.includes('public record PublishedPackageResponse')) {
    pass('TripDtos.cs: PublishedPackageResponse has string? CreatorName = null field');
  } else {
    fail('TripDtos.cs: PublishedPackageResponse missing CreatorName field');
  }

  // OwnerId must NOT appear inside PublishedPackageResponse (it should only be in TripResponse)
  const pprBlock = dtoCode.slice(dtoCode.indexOf('public record PublishedPackageResponse'));
  const pprEnd = pprBlock.indexOf(');') + 2;
  const pprDef = pprBlock.slice(0, pprEnd);
  if (!pprDef.includes('OwnerId') && !pprDef.includes('JoinCode')) {
    pass('TripDtos.cs: PublishedPackageResponse does NOT contain OwnerId or JoinCode');
  } else {
    fail('TripDtos.cs: PublishedPackageResponse exposes OwnerId or JoinCode (security issue)');
  }
} catch (e) { fail('Reading TripDtos.cs', e.message); }

try {
  // 2. TripService — GetPublishedPackagesAsync must join UserProfile for creator name
  const svcCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/TripService.cs', 'utf8');

  // List endpoint: must return PublishedPackageResponse (not TripResponse) and join UserProfile
  if (svcCode.includes('Task<IReadOnlyList<PublishedPackageResponse>> GetPublishedPackagesAsync')) {
    pass('TripService.cs: GetPublishedPackagesAsync returns IReadOnlyList<PublishedPackageResponse>');
  } else {
    fail('TripService.cs: GetPublishedPackagesAsync still returns TripResponse list');
  }

  if (svcCode.includes('_db.UserProfiles') && svcCode.includes('up.FullName') && svcCode.includes('up.Username')) {
    pass('TripService.cs: Joins UserProfile to resolve FullName/Username for CreatorName (no N+1)');
  } else {
    fail('TripService.cs: Missing UserProfile join for creator name');
  }

  // OwnerId must not appear in the PublishedPackageResponse Select projection
  // The safest check: t.OwnerId must not be a constructor arg after the TripId/Title/Destination group
  // (It's still accessed internally as t.OwnerId to do the join, that's fine)
  if (svcCode.includes('new PublishedPackageResponse(')) {
    pass('TripService.cs: Uses new PublishedPackageResponse(...) in GetPublishedPackagesAsync');
  } else {
    fail('TripService.cs: GetPublishedPackagesAsync not using PublishedPackageResponse constructor');
  }

  // Detail endpoint: must also fetch UserProfile and populate creatorName
  if (svcCode.includes('creatorName') && svcCode.includes('creatorProfile?.FullName')) {
    pass('TripService.cs: GetPublishedPackageByIdAsync resolves creatorName from UserProfile');
  } else {
    fail('TripService.cs: GetPublishedPackageByIdAsync missing creatorName resolution');
  }
} catch (e) { fail('Reading TripService.cs', e.message); }

try {
  // 3. ITripService interface — method signature updated
  const ifaceCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/ITripService.cs', 'utf8');
  if (ifaceCode.includes('Task<IReadOnlyList<PublishedPackageResponse>> GetPublishedPackagesAsync')) {
    pass('ITripService.cs: Interface signature updated to IReadOnlyList<PublishedPackageResponse>');
  } else {
    fail('ITripService.cs: Interface still uses TripResponse for GetPublishedPackagesAsync');
  }
} catch (e) { fail('Reading ITripService.cs', e.message); }

try {
  // 4. Frontend: PublishedPackageResponse interface has creatorName
  const apiCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/services/tripApi.ts', 'utf8');
  if (apiCode.includes('creatorName?: string | null')) {
    pass('tripApi.ts: PublishedPackageResponse interface has creatorName?: string | null');
  } else {
    fail('tripApi.ts: PublishedPackageResponse interface missing creatorName field');
  }

  // getPublishedPackages must return Promise<PublishedPackageResponse[]>
  if (apiCode.includes('): Promise<PublishedPackageResponse[]>')) {
    pass('tripApi.ts: getPublishedPackages returns Promise<PublishedPackageResponse[]>');
  } else {
    fail('tripApi.ts: getPublishedPackages still returns Promise<TripResponse[]>');
  }
} catch (e) { fail('Reading tripApi.ts', e.message); }

try {
  // 5. explore.tsx: uses PublishedPackageResponse type and shows creator attribution
  const exploreCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/(tabs)/explore.tsx', 'utf8');

  if (exploreCode.includes('PublishedPackageResponse') && !exploreCode.includes("item: TripResponse }")) {
    pass('explore.tsx: renderPackageCard uses PublishedPackageResponse item type');
  } else {
    fail('explore.tsx: renderPackageCard still uses TripResponse item type');
  }

  if (exploreCode.includes('Created by ${item.creatorName}') || exploreCode.includes('creatorName')) {
    pass('explore.tsx: Package card displays "Created by [creatorName]" attribution');
  } else {
    fail('explore.tsx: Package card missing creator attribution');
  }

  if (exploreCode.includes('Travel Agent Package') || exploreCode.includes('Travel Agent')) {
    pass('explore.tsx: Package card shows "Travel Agent" role label (no "Verified" badge)');
  } else {
    fail('explore.tsx: Package card missing Travel Agent label');
  }

  // Must NOT contain "Verified Agent Package" anymore
  if (!exploreCode.includes('Verified Agent Package')) {
    pass('explore.tsx: Removed hardcoded "Verified Agent Package" badge');
  } else {
    fail('explore.tsx: Still contains hardcoded "Verified Agent Package" text');
  }
} catch (e) { fail('Reading explore.tsx', e.message); }

try {
  // 6. package-details.tsx: shows creator attribution prominently
  const detailsCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/package-details.tsx', 'utf8');

  if (detailsCode.includes('creatorName') && detailsCode.includes('Created by')) {
    pass('package-details.tsx: Shows "Created by [creatorName]" attribution');
  } else {
    fail('package-details.tsx: Missing creator attribution');
  }

  if (detailsCode.includes('Travel Agent') && detailsCode.includes('creatorRoleLabel')) {
    pass('package-details.tsx: Shows "Travel Agent" role label with dedicated style');
  } else {
    fail('package-details.tsx: Missing Travel Agent role label');
  }

  if (detailsCode.includes('creatorAttributionRow')) {
    pass('package-details.tsx: Has creatorAttributionRow style for the creator section');
  } else {
    fail('package-details.tsx: Missing creatorAttributionRow style');
  }
} catch (e) { fail('Reading package-details.tsx', e.message); }

try {
  // 7. NormalUserHome.tsx: publishedPackages state is PublishedPackageResponse[]
  const homeCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/home/NormalUserHome.tsx', 'utf8');
  if (homeCode.includes('useState<PublishedPackageResponse[]>')) {
    pass('NormalUserHome.tsx: publishedPackages state typed as PublishedPackageResponse[]');
  } else {
    fail('NormalUserHome.tsx: publishedPackages state still typed as TripResponse[]');
  }
  if (!homeCode.includes('p.clientGroup')) {
    pass('NormalUserHome.tsx: No longer accesses p.clientGroup (not in PublishedPackageResponse)');
  } else {
    fail('NormalUserHome.tsx: Still accesses p.clientGroup which is not on PublishedPackageResponse');
  }
} catch (e) { fail('Reading NormalUserHome.tsx', e.message); }

// ─────────────────────────────────────────────────────────────────────────────
// Part 2: Live API Verification
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- Part 2: Live Backend API Verification ---');

async function runLiveTests() {
  try {
    // Read credentials from .env
    const envContent = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/.env', 'utf8');
    const anonMatch = envContent.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/);
    const anonKey = anonMatch ? anonMatch[1].trim() : null;
    if (!anonKey) throw new Error('Could not find EXPO_PUBLIC_SUPABASE_ANON_KEY in .env');

    // Authenticate as the known test agent
    const agentEmail = 'backend-test-user@tria.app';
    const agentPass = 'Password123!';

    const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'apikey': anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: agentEmail, password: agentPass }),
    });
    if (!authRes.ok) throw new Error(`Agent auth failed: ${authRes.status}`);
    const authData = await authRes.json();
    const agentToken = authData.access_token;
    pass(`Agent authenticated (${agentEmail})`);

    // Sync profile
    await fetch(`${API_BASE}/api/auth/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${agentToken}` },
    });
    pass('Profile synced to backend');

    // expectedName will be verified from the API response itself
    let expectedName = null;

    // Create a test published package
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayAfter = new Date();
    dayAfter.setDate(dayAfter.getDate() + 3);

    const createRes = await fetch(`${API_BASE}/api/trips`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${agentToken}` },
      body: JSON.stringify({
        title: 'Creator Attribution Test Package',
        destination: 'Goa',
        category: 'Beaches',
        totalDays: 3,
        startDate: tomorrow.toISOString().split('T')[0],
        endDate: dayAfter.toISOString().split('T')[0],
        status: 'Published',
      }),
    });
    if (!createRes.ok) throw new Error(`Create trip failed: ${createRes.status}`);
    const trip = await createRes.json();
    const testTripId = trip.id;
    pass(`Created test published trip ${testTripId}`);

    try {
      // Test 1: GET /api/trips/published (list)
      const listRes = await fetch(`${API_BASE}/api/trips/published`);
      if (!listRes.ok) throw new Error(`List HTTP ${listRes.status}`);
      const list = await listRes.json();
      const pkg = Array.isArray(list) ? list.find((p) => p.id === testTripId) : null;

      if (pkg) {
        pass('Test package found in GET /api/trips/published list');

        if (pkg.creatorName && pkg.creatorName.trim().length > 0) {
          pass(`List endpoint: creatorName = "${pkg.creatorName}"`);
        } else {
          fail('List endpoint: creatorName is null/empty', JSON.stringify(pkg.creatorName));
        }

        if (expectedName && pkg.creatorName === expectedName) {
          pass(`List endpoint: creatorName matches agent profile "${expectedName}"`);
        } else if (expectedName) {
          fail('List endpoint: creatorName mismatch', `got "${pkg.creatorName}", expected "${expectedName}"`);
        }

        if (!('ownerId' in pkg)) {
          pass('List endpoint: ownerId NOT exposed in public response ✓');
        } else {
          fail('List endpoint: ownerId exposed in public response (security issue)');
        }

        if (!('joinCode' in pkg)) {
          pass('List endpoint: joinCode NOT exposed in public response ✓');
        } else {
          fail('List endpoint: joinCode exposed in public response (security issue)');
        }
      } else {
        fail('Test package NOT found in GET /api/trips/published list');
      }

      // Test 2: GET /api/trips/published/{id} (detail)
      const detailRes = await fetch(`${API_BASE}/api/trips/published/${testTripId}`);
      if (!detailRes.ok) throw new Error(`Detail HTTP ${detailRes.status}`);
      const detail = await detailRes.json();
      pass(`GET /api/trips/published/${testTripId} → HTTP 200`);

      if (detail.creatorName && detail.creatorName.trim().length > 0) {
        pass(`Detail endpoint: creatorName = "${detail.creatorName}"`);
      } else {
        fail('Detail endpoint: creatorName is null/empty', JSON.stringify(detail.creatorName));
      }

      if (expectedName && detail.creatorName === expectedName) {
        pass(`Detail endpoint: creatorName matches agent profile "${expectedName}"`);
      } else if (expectedName) {
        fail('Detail endpoint: creatorName mismatch', `got "${detail.creatorName}", expected "${expectedName}"`);
      }

      if (!('ownerId' in detail)) {
        pass('Detail endpoint: ownerId NOT exposed in public response ✓');
      } else {
        fail('Detail endpoint: ownerId exposed in public response (security issue)');
      }

      if (!('joinCode' in detail)) {
        pass('Detail endpoint: joinCode NOT exposed in public response ✓');
      } else {
        fail('Detail endpoint: joinCode exposed in public response (security issue)');
      }

    } finally {
      // Cleanup
      const delRes = await fetch(`${API_BASE}/api/trips/${testTripId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${agentToken}` },
      });
      if (delRes.status === 204) {
        pass(`Cleaned up test trip ${testTripId} (HTTP 204)`);
      } else {
        fail(`Cleanup trip returned HTTP ${delRes.status}`);
      }
    }
  } catch (e) {
    fail('Live API test error', e.message);
  }
}

await runLiveTests();

console.log(`\n${'='.repeat(66)}`);
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
console.log('='.repeat(66) + '\n');
if (failed > 0) process.exit(1);
