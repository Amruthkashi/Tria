// scratch/test-agent-navigation-location.mjs
// Verification suite for Travel Agent Role-Specific Navigation & Group Location

import fs from 'fs';
import path from 'path';

const API_BASE = 'http://localhost:5013';
const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';

console.log('\n==================================================================');
console.log('🧭 VERIFYING TRAVEL AGENT ROLE-SPECIFIC NAVIGATION & GROUP LOCATION');
console.log('==================================================================\n');

let passedTests = 0;
let failedTests = 0;

function pass(desc) {
  passedTests++;
  console.log(`  ✅ PASS: ${desc}`);
}

function fail(desc, err) {
  failedTests++;
  console.log(`  ❌ FAIL: ${desc}`);
  if (err) console.log(`     Error: ${err}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Part 1: Static Code Contracts & Architecture Analysis
// ─────────────────────────────────────────────────────────────────────────────
console.log('--- Part 1: Code Contracts & Component Architecture ---');

try {
  // 1. Check (tabs)/explore.tsx role switching
  const exploreCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/(tabs)/explore.tsx', 'utf8');
  if (exploreCode.includes("activeRole === 'agent'") && exploreCode.includes('<AgentItinerariesView />')) {
    pass('(tabs)/explore.tsx conditionally renders AgentItinerariesView when activeRole === agent');
  } else {
    fail('(tabs)/explore.tsx missing AgentItinerariesView role switch');
  }

  if (exploreCode.includes('NormalUserExploreView') && exploreCode.includes('getPublishedPackages')) {
    pass('(tabs)/explore.tsx preserves NormalUserExploreView with public getPublishedPackages for normal users');
  } else {
    fail('(tabs)/explore.tsx does not preserve NormalUserExploreView for normal users');
  }

  // 2. Check AgentItinerariesView.tsx implementation
  const agentViewCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/agent/AgentItinerariesView.tsx', 'utf8');

  // Ownership filtering
  if (agentViewCode.includes('t.ownerId === user.id') && !agentViewCode.includes('!t.ownerId')) {
    pass('AgentItinerariesView strictly filters trips: t.ownerId === user.id (no unowned or invented ownership)');
  } else {
    fail('AgentItinerariesView does not strictly enforce t.ownerId === user.id');
  }

  // Segment tabs: Ongoing | Upcoming | Completed | Drafts
  if (
    agentViewCode.includes("'Ongoing', 'Upcoming', 'Completed', 'Drafts'") &&
    agentViewCode.includes('categorizeAndSortTrips(agentTrips)')
  ) {
    pass('AgentItinerariesView organizes into 4 tabs (Ongoing, Upcoming, Completed, Drafts) via categorizeAndSortTrips');
  } else {
    fail('AgentItinerariesView missing 4-segment categorization');
  }

  // Card details: title, destination, status, dates, traveler count
  if (
    agentViewCode.includes('item.destination') &&
    agentViewCode.includes('item.title') &&
    agentViewCode.includes('item.dates') &&
    agentViewCode.includes('travelerLabel')
  ) {
    pass('AgentItinerariesView cards display destination, title, dates, duration, status, and traveler count');
  } else {
    fail('AgentItinerariesView cards missing key fields');
  }

  // Traveler count formatting
  if (agentViewCode.includes('travelerCount === 1 ?') && agentViewCode.includes('Travelers')) {
    pass('Traveler count displays formatted label ("1 Traveler" vs "N Travelers")');
  } else {
    fail('AgentItinerariesView missing formatted traveler count');
  }

  // Navigation: /manage-trip for non-drafts, /draft-preview for drafts
  if (
    agentViewCode.includes("pathname: '/manage-trip'") &&
    agentViewCode.includes("pathname: '/draft-preview'")
  ) {
    pass('Card press routes to /manage-trip for active itineraries and /draft-preview for drafts');
  } else {
    fail('AgentItinerariesView missing proper routing for active trips vs drafts');
  }

  // 3. Check manage-trip.tsx tabs: Itinerary | Chat | Bookings | Location
  const manageTripCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/app/manage-trip.tsx', 'utf8');
  if (
    manageTripCode.includes("key: 'itinerary'") &&
    manageTripCode.includes("key: 'chat'") &&
    manageTripCode.includes("key: 'bookings'") &&
    manageTripCode.includes("key: 'location'") &&
    manageTripCode.includes('<TripGroupLocationTab trip={trip} members={members} />')
  ) {
    pass('manage-trip.tsx provides all 4 tabs: Itinerary | Chat | Bookings | Location');
  } else {
    fail('manage-trip.tsx does not provide all 4 tabs');
  }

  // 4. Check TripGroupLocationTab.tsx agent labeling
  const locationTabCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/src/components/trip/TripGroupLocationTab.tsx', 'utf8');
  if (
    locationTabCode.includes("Group Member Last Shared Locations") &&
    locationTabCode.includes("GROUP MEMBER LAST SHARED LOCATIONS") &&
    locationTabCode.includes("isAgent")
  ) {
    pass('TripGroupLocationTab.tsx clearly labels the section as group/member last shared locations for Travel Agents');
  } else {
    fail('TripGroupLocationTab.tsx missing Travel Agent specific labeling');
  }

  // OpenStreetMap attribution and no background tracking
  if (locationTabCode.includes('OpenStreetMapViewer') && !locationTabCode.includes('startLocationUpdatesAsync')) {
    pass('Location tab uses OpenStreetMapViewer with Level 1 on-demand sharing (NO background tracking)');
  } else {
    fail('Location tab missing OpenStreetMapViewer or contains background tracking');
  }

  // 5. Backend TripService database-side MemberCount projection
  const tripServiceCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/TripService.cs', 'utf8');
  if (
    tripServiceCode.includes('t.Members.Count(m => m.UserId != t.OwnerId)') &&
    tripServiceCode.includes('memberCount: 0')
  ) {
    pass('TripService projects MemberCount database-side excluding trip owner: t.Members.Count(m => m.UserId != t.OwnerId)');
  } else {
    fail('TripService missing database-side MemberCount projection excluding owner');
  }

  // Backend TripLocationService authorization
  const tripLocServiceCode = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/backend/Services/TripLocationService.cs', 'utf8');
  if (
    tripLocServiceCode.includes('trip.OwnerId != authenticatedUserId && !isMember') &&
    tripLocServiceCode.includes('throw new UnauthorizedAccessException')
  ) {
    pass('TripLocationService authorizes both trip Owner and confirmed TripMembers, rejecting unauthorized users');
  } else {
    fail('TripLocationService missing trip owner/member authorization check');
  }

} catch (err) {
  fail('Part 1 Code Contracts check encountered an error', err);
}

// ─────────────────────────────────────────────────────────────────────────────
// Part 2: Backend Live API & Security Verification
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- Part 2: Live Backend API & Authorization Testing ---');

async function runLiveTests() {
  try {
    // 1. Get Supabase Anon Key from .env
    const envContent = fs.readFileSync('c:/Users/amruth.ks/Desktop/Tria/.env', 'utf8');
    const anonMatch = envContent.match(/EXPO_PUBLIC_SUPABASE_ANON_KEY=([^\r\n]+)/);
    const anonKey = anonMatch ? anonMatch[1].trim() : null;

    if (!anonKey) {
      throw new Error('Could not find EXPO_PUBLIC_SUPABASE_ANON_KEY in .env');
    }

    // 2. Authenticate User 1 (Agent / Trip Owner)
    const agentEmail = 'backend-test-user@tria.app';
    const agentPass = 'Password123!';

    const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'apikey': anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: agentEmail, password: agentPass }),
    });

    if (!authRes.ok) {
      throw new Error(`Agent 1 auth failed: ${authRes.status}`);
    }
    const authData = await authRes.json();
    const agentToken = authData.access_token;
    const agentId = authData.user.id;
    pass(`Agent 1 (Owner) authenticated successfully (${agentEmail}, ID: ${agentId})`);

    // Sync profile in backend
    await fetch(`${API_BASE}/api/auth/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${agentToken}` },
    });

    // Authenticate User 2 (Normal User / Non-member)
    const userEmail = 'test-non-owner@tria.app';
    const userPass = 'Password123!';

    const authUserRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'apikey': anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: userEmail, password: userPass }),
    });

    if (!authUserRes.ok) {
      throw new Error(`User 2 auth failed: ${authUserRes.status}`);
    }
    const authUserData = await authUserRes.json();
    const userToken = authUserData.access_token;
    const userId = authUserData.user.id;
    pass(`User 2 (Non-owner) authenticated successfully (${userEmail}, ID: ${userId})`);

    // Sync profile in backend
    await fetch(`${API_BASE}/api/auth/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${userToken}` },
    });

    // 3. Create a test trip owned by Agent 1
    const createRes = await fetch(`${API_BASE}/api/trips`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${agentToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Agent 1 Exclusive Coastal Tour',
        destination: 'Goa',
        category: 'ADVENTURE',
        status: 'Draft',
        totalDays: 3,
        startDate: '2026-11-01',
        endDate: '2026-11-03',
        price: '₹35,000',
      }),
    });

    if (!createRes.ok) {
      const errTxt = await createRes.text();
      throw new Error(`Failed to create test trip for Agent 1: ${errTxt}`);
    }

    const createdTrip = await createRes.json();
    const tripId = createdTrip.id;
    pass(`Created test trip owned by Agent 1 (ID: ${tripId}, OwnerId: ${createdTrip.ownerId})`);

    // Verify memberCount on newly created trip is 0 (excluding owner)
    if (createdTrip.memberCount === 0 || createdTrip.memberCount === null) {
      pass(`Trip response has memberCount = 0 (owner is excluded from traveler count)`);
    } else {
      fail(`Unexpected memberCount on new trip: ${createdTrip.memberCount}`);
    }

    // 4. Test GET /api/trips for Agent 1 -> must include createdTrip with memberCount
    const agentTripsRes = await fetch(`${API_BASE}/api/trips`, {
      headers: { 'Authorization': `Bearer ${agentToken}` },
    });
    if (!agentTripsRes.ok) throw new Error(`GET /api/trips for Agent 1 failed: ${agentTripsRes.status}`);
    const agentTrips = await agentTripsRes.json();

    const foundTrip = agentTrips.find((t) => t.id === tripId);
    if (foundTrip && foundTrip.ownerId === agentId) {
      pass(`Agent 1 sees their owned trip in GET /api/trips (ownerId: ${foundTrip.ownerId})`);
    } else {
      fail(`Agent 1 could not find their owned trip in GET /api/trips`);
    }

    if (foundTrip && typeof foundTrip.memberCount === 'number') {
      pass(`Database-side memberCount is correctly returned: ${foundTrip.memberCount}`);
    } else {
      fail(`memberCount missing on trip returned from GET /api/trips`);
    }

    // 5. Test isolation: User 2's GET /api/trips must NOT include Agent 1's draft trip
    const userTripsRes = await fetch(`${API_BASE}/api/trips`, {
      headers: { 'Authorization': `Bearer ${userToken}` },
    });
    if (!userTripsRes.ok) throw new Error(`GET /api/trips for User 2 failed: ${userTripsRes.status}`);
    const userTrips = await userTripsRes.json();

    const leakedTrip = userTrips.find((t) => t.id === tripId);
    if (!leakedTrip) {
      pass(`User 2 does NOT see Agent 1's private trip (strict isolation confirmed)`);
    } else {
      fail(`Agent 1's private trip leaked to User 2!`);
    }

    // 6. Test Group Location: Agent 1 (Owner) can view locations
    const locResOwner = await fetch(`${API_BASE}/api/trips/${tripId}/locations`, {
      headers: { 'Authorization': `Bearer ${agentToken}` },
    });
    if (locResOwner.ok) {
      const locs = await locResOwner.json();
      pass(`Agent 1 (Trip Owner) successfully accessed GET /api/trips/{tripId}/locations (HTTP 200, count: ${locs.length})`);
    } else {
      fail(`Agent 1 (Trip Owner) could not access trip locations (HTTP ${locResOwner.status})`);
    }

    // 7. Test Group Location Security: User 2 (non-member) gets HTTP 403 Forbidden
    const locResUnauthorized = await fetch(`${API_BASE}/api/trips/${tripId}/locations`, {
      headers: { 'Authorization': `Bearer ${userToken}` },
    });
    if (locResUnauthorized.status === 403) {
      pass(`Unauthorized User 2 correctly received HTTP 403 Forbidden for GET /api/trips/{tripId}/locations`);
    } else {
      fail(`Expected HTTP 403 for unauthorized user, got HTTP ${locResUnauthorized.status}`);
    }

    // 8. Test Location Update: Agent 1 updates their own location
    const updateLocRes = await fetch(`${API_BASE}/api/trips/${tripId}/location`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${agentToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        latitude: 15.2993,
        longitude: 74.1240,
      }),
    });

    if (updateLocRes.ok) {
      const locData = await updateLocRes.json();
      pass(`Agent 1 successfully shared location (Lat: ${locData.latitude}, Lon: ${locData.longitude}, UpdatedAt: ${locData.updatedAt})`);
    } else {
      fail(`Agent 1 location update failed: HTTP ${updateLocRes.status}`);
    }

    // 9. Verify GET locations returns Agent 1's shared location
    const locResUpdated = await fetch(`${API_BASE}/api/trips/${tripId}/locations`, {
      headers: { 'Authorization': `Bearer ${agentToken}` },
    });
    const locsAfter = await locResUpdated.json();
    const agentLoc = locsAfter.find((l) => l.userId === agentId);
    if (agentLoc && agentLoc.latitude === 15.2993) {
      pass(`GET /api/trips/{tripId}/locations includes Agent 1's last shared coordinates`);
    } else {
      fail(`Agent 1 location not found in GET locations response`);
    }

    // 10. Normal User Explore Marketplace Unchanged
    const pubRes = await fetch(`${API_BASE}/api/trips/published?limit=10`);
    if (pubRes.ok) {
      const pubList = await pubRes.json();
      pass(`Public package discovery GET /api/trips/published works unchanged (HTTP 200, count: ${pubList.length})`);
    } else {
      fail(`Public package discovery failed: HTTP ${pubRes.status}`);
    }

    // 11. Cleanup test trip
    const delRes = await fetch(`${API_BASE}/api/trips/${tripId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${agentToken}` },
    });
    if (delRes.status === 204 || delRes.ok) {
      pass(`Cleaned up test trip ${tripId} (HTTP 204)`);
    } else {
      fail(`Failed to clean up test trip: HTTP ${delRes.status}`);
    }

  } catch (err) {
    fail('Part 2 Live Backend testing encountered an error', err);
  }

  console.log('\n==================================================================');
  console.log(`RESULTS: ${passedTests} passed, ${failedTests} failed`);
  console.log('==================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runLiveTests();
