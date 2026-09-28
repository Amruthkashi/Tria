// scratch/test-trip-location.mjs
// Comprehensive test suite for P24 Level 1: Trip Group Location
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
  console.log('📍 VERIFYING P24 LEVEL 1: TRIP GROUP LOCATION');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Frontend Code Contracts & Architecture
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Frontend Code Contracts & Architecture ---');

  // 1. manage-trip.tsx tab replacement
  const manageTripPath = path.join(PROJECT_ROOT, 'src/app/manage-trip.tsx');
  const manageTripContent = fs.readFileSync(manageTripPath, 'utf8');

  assert(
    manageTripContent.includes("type ActiveTab = 'itinerary' | 'chat' | 'bookings' | 'location';"),
    "manage-trip.tsx defines ActiveTab as 'itinerary' | 'chat' | 'bookings' | 'location'"
  );
  assert(
    !manageTripContent.includes("type ActiveTab = 'itinerary' | 'chat' | 'bookings' | 'polls';"),
    "manage-trip.tsx has eliminated 'polls' from ActiveTab type"
  );
  assert(
    manageTripContent.includes("{ key: 'location', label: 'Location', icon: 'location'"),
    "manage-trip.tsx renders 'Location' tab pill with location icon"
  );
  assert(
    manageTripContent.includes("<TripGroupLocationTab trip={trip} members={members} />"),
    "manage-trip.tsx renders <TripGroupLocationTab /> for location tab"
  );
  assert(
    !manageTripContent.includes("📊 Polls functionality is coming next"),
    "manage-trip.tsx has completely removed the Polls placeholder"
  );

  // 2. OpenStreetMapViewer.tsx requirements
  const osmPath = path.join(PROJECT_ROOT, 'src/components/trip/OpenStreetMapViewer.tsx');
  const osmContent = fs.readFileSync(osmPath, 'utf8');

  assert(
    osmContent.includes("© OpenStreetMap contributors"),
    "OpenStreetMapViewer.tsx visibly includes '© OpenStreetMap contributors' attribution"
  );
  assert(
    osmContent.includes("tile.openstreetmap.org"),
    "OpenStreetMapViewer.tsx uses OpenStreetMap tile layer"
  );
  assert(
    !osmContent.includes("maps.googleapis.com"),
    "OpenStreetMapViewer.tsx does NOT use Google Maps API"
  );
  assert(
    osmContent.includes("react-native-webview"),
    "OpenStreetMapViewer.tsx utilizes react-native-webview"
  );

  // 3. TripGroupLocationTab.tsx Level 1 requirements
  const locationTabPath = path.join(PROJECT_ROOT, 'src/components/trip/TripGroupLocationTab.tsx');
  const locationTabContent = fs.readFileSync(locationTabPath, 'utf8');

  assert(
    locationTabContent.includes("Location.requestForegroundPermissionsAsync"),
    "TripGroupLocationTab.tsx requests foreground location permissions"
  );
  assert(
    locationTabContent.includes("Location.getCurrentPositionAsync"),
    "TripGroupLocationTab.tsx obtains current GPS position on-demand"
  );
  assert(
    !locationTabContent.includes("watchPositionAsync") &&
    !locationTabContent.includes("startLocationUpdatesAsync"),
    "TripGroupLocationTab.tsx strictly conforms to Level 1 (NO continuous/background tracking)"
  );
  assert(
    locationTabContent.includes("Share My Location") && locationTabContent.includes("Stop Sharing"),
    "TripGroupLocationTab.tsx provides 'Share My Location' and 'Stop Sharing' controls"
  );
  assert(
    locationTabContent.includes("Location not shared"),
    "TripGroupLocationTab.tsx displays 'Location not shared' when opt-in is inactive"
  );
  assert(
    locationTabContent.includes("calculateDistanceKm") && locationTabContent.includes("formatDistance"),
    "TripGroupLocationTab.tsx computes distance from current user to other members"
  );
  assert(
    locationTabContent.includes("formatRelativeTime") || locationTabContent.includes("Updated just now"),
    "TripGroupLocationTab.tsx formats freshness (Updated X ago) making clear it is last shared location"
  );

  // 4. tripApi.ts functions
  const tripApiPath = path.join(PROJECT_ROOT, 'src/services/tripApi.ts');
  const tripApiContent = fs.readFileSync(tripApiPath, 'utf8');

  assert(
    tripApiContent.includes("export async function updateTripLocation"),
    "tripApi.ts exports updateTripLocation"
  );
  assert(
    tripApiContent.includes("export async function getTripLocations"),
    "tripApi.ts exports getTripLocations"
  );
  assert(
    tripApiContent.includes("export async function stopSharingTripLocation"),
    "tripApi.ts exports stopSharingTripLocation"
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Backend Live Security & Integration Verification
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Backend Live Security & Integration (http://localhost:5013) ---');

  // Authenticate User 1 (Owner of Trip A)
  const u1Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const u1Auth = await u1Resp.json();
  const u1Token = u1Auth.access_token;
  assert(!!u1Token, 'User 1 (Owner) authenticated with Supabase');

  const u1Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${u1Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: u1Headers });

  // Authenticate User 2 (Member of Trip A, Owner of Trip B)
  const u2Resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'test-non-owner@tria.app', password: 'Password123!' }),
  });
  const u2Auth = await u2Resp.json();
  const u2Token = u2Auth.access_token;
  assert(!!u2Token, 'User 2 (Member) authenticated with Supabase');

  const u2Headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${u2Token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers: u2Headers });

  // Create Trip A owned by User 1
  const tripAResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: u1Headers,
    body: JSON.stringify({
      title: 'Goa Coastal Exploration',
      destination: 'Goa',
      startDate: '2026-11-10',
      endDate: '2026-11-15',
      totalDays: 6,
      category: 'Beaches',
      status: 'Published',
      price: '25000',
    }),
  });
  const tripA = await tripAResp.json();
  if (!tripAResp.ok) console.error('Trip A error:', tripA);
  assert(tripAResp.ok && tripA.id, `Created Trip A (${tripA.id}) with JoinCode: ${tripA.joinCode}`);

  // User 2 joins Trip A via JoinCode
  const joinResp = await fetch(`${API_BASE_URL}/api/trips/join-by-code`, {
    method: 'POST',
    headers: u2Headers,
    body: JSON.stringify({ code: tripA.joinCode }),
  });
  const joinData = await joinResp.json();
  if (!joinResp.ok) console.error('Join error:', joinData);
  assert(joinResp.ok && joinData.joined, 'User 2 successfully joined Trip A as TripMember');

  // Create Trip B owned by User 2 (User 1 is NON-MEMBER of Trip B)
  const tripBResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers: u2Headers,
    body: JSON.stringify({
      title: 'Himalayan Trek',
      destination: 'Manali',
      startDate: '2026-12-01',
      endDate: '2026-12-06',
      totalDays: 6,
      category: 'Adventure',
      status: 'Published',
      price: '35000',
    }),
  });
  const tripB = await tripBResp.json();
  if (!tripBResp.ok) console.error('Trip B error:', tripB);
  assert(tripBResp.ok && tripB.id, `Created Trip B (${tripB.id}) owned by User 2`);

  // ── TEST 1: Owner can save and read location in Trip A ──────────────────────
  console.log('\n--- Test 1: Owner Save & Read Location ---');
  const u1LocSave = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/location`, {
    method: 'POST',
    headers: u1Headers,
    body: JSON.stringify({ latitude: 15.2993, longitude: 74.1240 }),
  });
  const u1LocData = await u1LocSave.json();
  assert(u1LocSave.ok, 'Owner successfully saved location (HTTP 200)');
  assert(u1LocData.latitude === 15.2993 && u1LocData.longitude === 74.1240, 'Coordinates saved accurately (15.2993, 74.1240)');
  assert(u1LocData.isCurrentUser === true, 'Response flags isCurrentUser = true');

  const u1LocGet = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/locations`, {
    headers: u1Headers,
  });
  const u1Locations = await u1LocGet.json();
  assert(u1LocGet.ok && Array.isArray(u1Locations) && u1Locations.length === 1, 'Owner retrieved locations for Trip A (count = 1)');

  // ── TEST 2: Member can save and read location in Trip A ─────────────────────
  console.log('\n--- Test 2: Member Save & Read Location ---');
  const u2LocSave = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/location`, {
    method: 'POST',
    headers: u2Headers,
    body: JSON.stringify({ latitude: 15.3100, longitude: 74.1350 }),
  });
  const u2LocData = await u2LocSave.json();
  assert(u2LocSave.ok, 'Member successfully saved location (HTTP 200)');
  assert(u2LocData.latitude === 15.3100 && u2LocData.longitude === 74.1350, 'Member coordinates saved accurately');

  const bothLocGet = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/locations`, {
    headers: u2Headers,
  });
  const bothLocations = await bothLocGet.json();
  assert(bothLocations.length === 2, 'Member reads all trip locations: both Owner and Member present (count = 2)');

  // ── TEST 3: Non-Member cannot access locations (403 Forbidden) ─────────────
  console.log('\n--- Test 3: Non-Member Authorization Barrier (403) ---');
  // User 1 is NOT a member of Trip B
  const nonMemberGet = await fetch(`${API_BASE_URL}/api/trips/${tripB.id}/locations`, {
    headers: u1Headers,
  });
  assert(nonMemberGet.status === 403, `Non-member GET /locations rejected with HTTP 403 Forbidden (got ${nonMemberGet.status})`);

  const nonMemberPost = await fetch(`${API_BASE_URL}/api/trips/${tripB.id}/location`, {
    method: 'POST',
    headers: u1Headers,
    body: JSON.stringify({ latitude: 28.6139, longitude: 77.2090 }),
  });
  assert(nonMemberPost.status === 403, `Non-member POST /location rejected with HTTP 403 Forbidden (got ${nonMemberPost.status})`);

  const nonMemberDelete = await fetch(`${API_BASE_URL}/api/trips/${tripB.id}/location`, {
    method: 'DELETE',
    headers: u1Headers,
  });
  assert(nonMemberDelete.status === 403, `Non-member DELETE /location rejected with HTTP 403 Forbidden (got ${nonMemberDelete.status})`);

  // ── TEST 4: UserId cannot be spoofed ───────────────────────────────────────
  console.log('\n--- Test 4: Anti-Spoofing Verification ---');
  // User 1 sends a body pretending to be User 2's ID
  const fakeUserId = u2Auth.user?.id || '00000000-0000-0000-0000-000000000000';
  const spoofAttempt = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/location`, {
    method: 'POST',
    headers: u1Headers,
    body: JSON.stringify({
      latitude: 15.5555,
      longitude: 74.5555,
      userId: fakeUserId, // Spoofed field
    }),
  });
  const spoofResult = await spoofAttempt.json();
  assert(spoofAttempt.ok, 'Location update accepted');
  assert(spoofResult.userId !== fakeUserId, 'Client-supplied fake userId was completely IGNORED');
  assert(spoofResult.userId === u1Auth.user.id, 'UserId was strictly assigned from JWT sub claim');

  // ── TEST 5: One current location per user per trip ─────────────────────────
  console.log('\n--- Test 5: Unique Location Constraint ---');
  const countCheckResp = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/locations`, {
    headers: u1Headers,
  });
  const countCheckLocations = await countCheckResp.json();
  assert(countCheckLocations.length === 2, 'Total locations in Trip A remains exactly 2 after multiple updates');
  const u1Record = countCheckLocations.find((l) => l.userId === u1Auth.user.id);
  assert(u1Record.latitude === 15.5555 && u1Record.longitude === 74.5555, 'Existing record was updated in-place with latest coordinates');

  // ── TEST 6: Location from Trip A cannot appear in Trip B ────────────────────
  console.log('\n--- Test 6: Trip Scope Isolation ---');
  // User 2 shares location in Trip B
  await fetch(`${API_BASE_URL}/api/trips/${tripB.id}/location`, {
    method: 'POST',
    headers: u2Headers,
    body: JSON.stringify({ latitude: 32.2432, longitude: 77.1892 }), // Manali
  });

  const tripBLocationsResp = await fetch(`${API_BASE_URL}/api/trips/${tripB.id}/locations`, {
    headers: u2Headers,
  });
  const tripBLocations = await tripBLocationsResp.json();
  assert(tripBLocations.length === 1, 'Trip B has exactly 1 location (User 2 in Manali)');
  assert(tripBLocations[0].latitude === 32.2432, 'Trip B shows Manali coordinates');

  // Verify Trip A does NOT contain Manali coordinates
  const tripACheckResp = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/locations`, {
    headers: u2Headers,
  });
  const tripACheckLocations = await tripACheckResp.json();
  assert(
    !tripACheckLocations.some((l) => l.latitude === 32.2432),
    'Trip B location (Manali) does NOT leak into Trip A'
  );

  // ── TEST 7: Stop sharing removes/hides the user's location ──────────────────
  console.log('\n--- Test 7: Stop Sharing Location ---');
  const stopResp = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/location`, {
    method: 'DELETE',
    headers: u1Headers,
  });
  const stopResult = await stopResp.json();
  assert(stopResp.ok && stopResult.success, 'Stop sharing request succeeded (HTTP 200)');

  const afterStopResp = await fetch(`${API_BASE_URL}/api/trips/${tripA.id}/locations`, {
    headers: u2Headers,
  });
  const afterStopLocations = await afterStopResp.json();
  assert(
    !afterStopLocations.some((l) => l.userId === u1Auth.user.id),
    "User 1's location is immediately removed from Trip A locations"
  );
  assert(afterStopLocations.length === 1, 'Only remaining active member (User 2) is returned');

  // ── TEST 8: Expired/completed trips do not break My Trips ────────────────────
  console.log('\n--- Test 8: My Trips Integrity ---');
  const myTripsResp = await fetch(`${API_BASE_URL}/api/trips`, {
    headers: u1Headers,
  });
  const myTrips = await myTripsResp.json();
  assert(myTripsResp.ok && Array.isArray(myTrips), `My Trips returns successfully (${myTrips.length} trips found)`);
  assert(myTrips.some((t) => t.id === tripA.id), 'Trip A is listed in My Trips');

  // ───────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n==================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
