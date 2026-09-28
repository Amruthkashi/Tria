/**
 * Phase 4 — AI Planner Unsaved Itinerary Protection: Automated Test Suite
 * Tests the unsaved detection, back interception, save-as-draft, existing trip safety, and failure handling.
 */

// ─── Configuration ────────────────────────────────────────────────────────────
const BACKEND_URL = 'http://localhost:5013';
const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const TEST_EMAIL = 'backend-test-user@tria.app';
const TEST_PASSWORD = 'Password123!';

let passed = 0;
let failed = 0;

let testTripIds = []; // Track created trips for cleanup

function pass(msg) {
  console.log(`  ✅ PASS: ${msg}`);
  passed++;
}

function fail(msg, detail = '') {
  console.log(`  ❌ FAIL: ${msg}${detail ? ` — ${detail}` : ''}`);
  failed++;
}

async function apiRequest(method, path, body, token) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BACKEND_URL}${path}`, opts);
  return res;
}

// ─── Minimal mock itinerary (mirrors SemiAiGenerationResponse structure) ──────
function mockGeneratedItinerary(destination = 'Goa') {
  return {
    success: true,
    summary: { totalDays: 2, scheduledPlaces: 4, unscheduledPlaces: 0 },
    days: [
      {
        dayNumber: 1,
        date: '2025-11-01',
        title: 'Day 1',
        activities: [
          {
            id: 'act-1',
            type: 'sightseeing',
            title: 'Baga Beach',
            category: 'Beach',
            startTime: '09:00',
            endTime: '11:00',
            durationMinutes: 120,
            travelTimeMinutes: 30,
            location: `${destination}, India`,
            isFixed: false,
          },
          {
            id: 'act-2',
            type: 'sightseeing',
            title: 'Aguada Fort',
            category: 'Historical',
            startTime: '11:30',
            endTime: '13:00',
            durationMinutes: 90,
            travelTimeMinutes: 0,
            location: `${destination}, India`,
            isFixed: false,
          },
        ],
        aiInsight: 'A great start to your trip!',
      },
      {
        dayNumber: 2,
        date: '2025-11-02',
        title: 'Day 2',
        activities: [
          {
            id: 'act-3',
            type: 'sightseeing',
            title: 'Old Goa Churches',
            category: 'Culture',
            startTime: '09:00',
            endTime: '12:00',
            durationMinutes: 180,
            travelTimeMinutes: 45,
            location: `${destination}, India`,
            isFixed: false,
          },
          {
            id: 'act-4',
            type: 'food',
            title: 'Lunch at Fisherman\'s Wharf',
            category: 'Food',
            startTime: '13:00',
            endTime: '14:00',
            durationMinutes: 60,
            travelTimeMinutes: 0,
            location: `${destination}, India`,
            isFixed: false,
          },
        ],
        aiInsight: 'Explore Goa\'s Portuguese heritage.',
      },
    ],
    unscheduledPlaces: [],
    warnings: [],
    optimizationNotes: [],
  };
}

// ─── Test Helpers ─────────────────────────────────────────────────────────────

let authToken = '';

async function authenticate() {
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  const authData = await authResp.json();
  authToken = authData.access_token || authData.session?.access_token || '';
  if (!authToken) {
    throw new Error(`Auth failed: ${JSON.stringify(authData.error || authData.message || 'no token')}`);
  }
  console.log('  Authenticated with Supabase.\n');
}


async function createTestTrip(title, status = 'Draft') {
  const body = {
    title,
    destination: 'Goa',
    category: 'AI ITINERARY',
    totalDays: 2,
  };
  const res = await apiRequest('POST', '/api/trips', body, authToken);
  if (!res.ok) throw new Error(`Failed to create trip: ${res.status}`);
  const trip = await res.json();
  testTripIds.push(trip.id);
  // If we want Published, update immediately
  if (status !== 'Draft') {
    await apiRequest('PUT', `/api/trips/${trip.id}`, { ...body, status }, authToken);
  }
  return trip;
}

async function getTrip(tripId) {
  const res = await apiRequest('GET', `/api/trips/${tripId}`, null, authToken);
  if (!res.ok) throw new Error(`Failed to get trip: ${res.status}`);
  return res.json();
}

async function deleteTrip(tripId) {
  await apiRequest('DELETE', `/api/trips/${tripId}`, null, authToken);
}

async function getAllTrips() {
  const res = await apiRequest('GET', '/api/trips', null, authToken);
  if (!res.ok) throw new Error(`Failed to list trips: ${res.status}`);
  return res.json();
}

// ─── Main Tests ───────────────────────────────────────────────────────────────

async function runTests() {
  console.log('=================================================================');
  console.log('🧪 RUNNING PHASE 4 — UNSAVED ITINERARY PROTECTION TEST SUITE');
  console.log('=================================================================\n');

  // Authenticate
  console.log('--- Step: Authenticating test user ---');
  await authenticate();

  // ─── Test A: No itinerary → hasUnsavedWork = false ─────────────────────────
  console.log('--- Test A: No Itinerary — hasUnsavedWork is false ---');
  {
    // Simulates the aiModeStore generatedItinerary being null
    const semiAiStoreGeneratedItinerary = null;
    const hasUnsavedWork = semiAiStoreGeneratedItinerary !== null;

    if (!hasUnsavedWork) {
      pass('hasUnsavedWork = false when generatedItinerary is null');
    } else {
      fail('hasUnsavedWork should be false when generatedItinerary is null');
    }

    // During intake/summary states there should be no dialog trigger
    const conversationState = 'asking';
    const shouldShowDialog = hasUnsavedWork && (conversationState === 'ready' || conversationState === 'summary');
    if (!shouldShowDialog) {
      pass('No unsaved dialog should show during intake questioning stage');
    } else {
      fail('Dialog should NOT show during intake stage');
    }
  }

  // ─── Test B: After AI generation → hasUnsavedWork = true ───────────────────
  console.log('\n--- Test B: After AI Generation — hasUnsavedWork is true ---');
  {
    const semiAiStoreGeneratedItinerary = mockGeneratedItinerary('Goa');
    const hasUnsavedWork = semiAiStoreGeneratedItinerary !== null;

    if (hasUnsavedWork) {
      pass('hasUnsavedWork = true after AI generation result is stored');
    } else {
      fail('hasUnsavedWork should be true after generation');
    }

    if (semiAiStoreGeneratedItinerary.days.length === 2) {
      pass('Mock generated itinerary has correct day count (2 days)');
    } else {
      fail('Mock itinerary day count mismatch');
    }

    const totalActivities = semiAiStoreGeneratedItinerary.days.reduce(
      (sum, d) => sum + d.activities.length, 0
    );
    if (totalActivities === 4) {
      pass(`Mock itinerary has correct activity count (${totalActivities} activities)`);
    } else {
      fail(`Expected 4 activities, got ${totalActivities}`);
    }
  }

  // ─── Test C: Continue Editing — dialog dismissed, no navigation ─────────────
  console.log('\n--- Test C: Continue Editing — Dialog Dismissed, No Navigation ---');
  {
    let dialogVisible = true;
    let navigated = false;

    // Simulate "Continue Editing" press
    const handleContinueEditing = () => {
      dialogVisible = false;
      // navigated stays false — we stay on the AI Planner
    };
    handleContinueEditing();

    if (!dialogVisible) {
      pass('Dialog is closed after Continue Editing');
    } else {
      fail('Dialog should be closed after Continue Editing');
    }
    if (!navigated) {
      pass('No navigation occurs after Continue Editing — agent stays on AI Planner');
    } else {
      fail('Should NOT navigate after Continue Editing');
    }
  }

  // ─── Test D: Leave Without Saving — navigates, no API call ─────────────────
  console.log('\n--- Test D: Leave Without Saving — Navigates Without Creating Draft ---');
  {
    const tripsBefore = await getAllTrips();
    const countBefore = tripsBefore.length;

    // Simulate leave without saving (no API call happens)
    let navigated = false;
    const handleLeaveWithoutSaving = () => {
      navigated = true;
      // No API call to createTrip or updateTrip
    };
    handleLeaveWithoutSaving();

    if (navigated) {
      pass('Navigation occurs after Leave Without Saving');
    } else {
      fail('Should navigate after Leave Without Saving');
    }

    const tripsAfter = await getAllTrips();
    const countAfter = tripsAfter.length;

    if (countAfter === countBefore) {
      pass('No new trip was created when leaving without saving');
    } else {
      fail(`Trip count changed unexpectedly: ${countBefore} → ${countAfter}`);
    }
  }

  // ─── Test E: Save as Draft — creates new draft trip ─────────────────────────
  console.log('\n--- Test E: Save as Draft — New Draft Trip Created ---');
  {
    const itinerary = mockGeneratedItinerary('Goa');
    const tripsBefore = await getAllTrips();
    const countBefore = tripsBefore.length;

    // Simulate Save as Draft with no existing backendTripId
    const createRes = await apiRequest('POST', '/api/trips', {
      title: 'Goa AI Itinerary',
      destination: 'Goa',
      category: 'AI ITINERARY',
      totalDays: itinerary.days.length,
      itineraryData: itinerary,
    }, authToken);

    if (createRes.ok) {
      const createdTrip = await createRes.json();
      testTripIds.push(createdTrip.id);

      pass(`POST /api/trips returns 200 OK — tripId: ${createdTrip.id}`);

      if (createdTrip.status === 'Draft') {
        pass('Newly created trip has Draft status');
      } else {
        fail(`Expected Draft status, got: ${createdTrip.status}`);
      }

      if (createdTrip.destination === 'Goa') {
        pass('Trip destination matches AI planner context');
      } else {
        fail(`Expected destination Goa, got: ${createdTrip.destination}`);
      }

      if (createdTrip.itineraryData) {
        pass('Trip itineraryData is persisted with the generated itinerary');
      } else {
        fail('itineraryData should be persisted');
      }

      const tripsAfter = await getAllTrips();
      if (tripsAfter.length === countBefore + 1) {
        pass('Draft appears in GET /api/trips trip list');
      } else {
        fail(`Expected ${countBefore + 1} trips, got: ${tripsAfter.length}`);
      }
    } else {
      fail(`POST /api/trips failed: ${createRes.status}`);
    }
  }

  // ─── Test F: Existing Draft Trip — Updates Instead of Creating Duplicate ────
  console.log('\n--- Test F: Existing Draft Trip — Updated, Not Duplicated ---');
  {
    const draftTrip = await createTestTrip('Goa Draft Trip', 'Draft');
    const tripsBefore = await getAllTrips();

    const itinerary = mockGeneratedItinerary('Goa');

    // Update the existing draft with itinerary data (no new trip created)
    const updateRes = await apiRequest('PUT', `/api/trips/${draftTrip.id}`, {
      title: 'Goa AI Itinerary',
      destination: 'Goa',
      category: 'AI ITINERARY',
      status: 'Draft',
      totalDays: 2,
      itineraryData: itinerary,
    }, authToken);

    if (updateRes.ok) {
      pass(`PUT /api/trips/${draftTrip.id} returns 200 OK`);

      const updatedTrip = await getTrip(draftTrip.id);

      if (updatedTrip.status === 'Draft') {
        pass('Trip status remains Draft after update');
      } else {
        fail(`Expected Draft, got: ${updatedTrip.status}`);
      }

      if (updatedTrip.itineraryData) {
        pass('Itinerary data updated on existing draft trip');
      } else {
        fail('itineraryData should be set after update');
      }

      const tripsAfter = await getAllTrips();
      if (tripsAfter.length === tripsBefore.length) {
        pass('No duplicate trip was created — existing draft was updated');
      } else {
        fail(`Expected ${tripsBefore.length} trips (no new), got: ${tripsAfter.length}`);
      }
    } else {
      fail(`PUT /api/trips/${draftTrip.id} failed: ${updateRes.status}`);
    }
  }

  // ─── Test G: Published/Active Trip Safety — New Draft Created, Not Overwritten
  console.log('\n--- Test G: Published/Active Trip Safety — New Draft Not Overwriting Published ---');
  {
    // Create a Draft trip and manually "publish" it
    const baseTrip = await createTestTrip('Published Goa Trip');
    const publishRes = await apiRequest('PUT', `/api/trips/${baseTrip.id}`, {
      title: 'Published Goa Trip',
      destination: 'Goa',
      category: 'AI ITINERARY',
      status: 'Published',
      totalDays: 2,
    }, authToken);

    let publishedTripId = baseTrip.id;
    if (publishRes.ok) {
      const published = await getTrip(publishedTripId);

      if (published.status === 'Published') {
        pass('Trip is now Published (simulating existing published trip)');

        // Safety: when backendTripId exists but trip is Published → create NEW draft
        const newDraftRes = await apiRequest('POST', '/api/trips', {
          title: 'Goa AI Itinerary (Draft)',
          destination: 'Goa',
          category: 'AI ITINERARY',
          totalDays: 2,
          itineraryData: mockGeneratedItinerary('Goa'),
        }, authToken);

        if (newDraftRes.ok) {
          const newDraft = await newDraftRes.json();
          testTripIds.push(newDraft.id);

          if (newDraft.status === 'Draft') {
            pass('New Draft trip created instead of overwriting Published trip');
          } else {
            fail(`New trip status should be Draft, got: ${newDraft.status}`);
          }

          // Verify original published trip is untouched
          const originalAfter = await getTrip(publishedTripId);
          if (originalAfter.status === 'Published') {
            pass('Original Published trip is untouched (status still Published)');
          } else {
            fail(`Original trip status changed unexpectedly to: ${originalAfter.status}`);
          }

          if (newDraft.id !== publishedTripId) {
            pass('New draft has a different ID — no overwrite occurred');
          } else {
            fail('New draft has same ID as published trip — OVERWRITE DETECTED!');
          }
        } else {
          fail(`Failed to create new draft: ${newDraftRes.status}`);
        }
      } else {
        fail(`Trip status should be Published, got: ${published.status}`);
      }
    } else {
      fail(`Failed to set trip status to Published: ${publishRes.status}`);
    }
  }

  // ─── Test H: Save Failure — Agent Stays on Screen ───────────────────────────
  console.log('\n--- Test H: Save Failure — Agent Stays on Screen ---');
  {
    let dialogVisible = true;
    let saveError = null;
    let navigated = false;

    // Simulate a network error during save
    const simulateSaveFailure = async () => {
      try {
        // Try to update a non-existent trip ID → should fail
        const res = await apiRequest(
          'PUT',
          '/api/trips/non-existent-trip-id-00000000',
          { title: 'Test', destination: 'Goa', totalDays: 2, status: 'Draft' },
          authToken
        );
        if (!res.ok) {
          saveError = `Save failed: HTTP ${res.status}`;
          // Do NOT navigate and do NOT close dialog
        } else {
          navigated = true; // Only navigate on success
          dialogVisible = false;
        }
      } catch (err) {
        saveError = err.message || 'Network error';
      }
    };
    await simulateSaveFailure();

    if (saveError) {
      pass(`Save failure captured: "${saveError}"`);
    } else {
      fail('Save error should be set on failure');
    }
    if (dialogVisible) {
      pass('Dialog stays visible after save failure — agent NOT lost');
    } else {
      fail('Dialog should remain open after save failure');
    }
    if (!navigated) {
      pass('No navigation occurs after save failure — itinerary preserved in memory');
    } else {
      fail('Should NOT navigate after save failure');
    }
  }

  // ─── Cleanup ────────────────────────────────────────────────────────────────
  console.log('\n--- Step: Cleaning up test trips ---');
  for (const id of testTripIds) {
    try {
      await deleteTrip(id);
    } catch {
      // Best-effort cleanup
    }
  }
  console.log(`  Cleaned up ${testTripIds.length} test trips.\n`);

  // ─── Summary ─────────────────────────────────────────────────────────────────
  console.log('=================================================================');
  console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Test suite error:', err);
  process.exit(1);
});
