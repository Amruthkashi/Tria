import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

let totalAssertions = 0;
let passedAssertions = 0;

function assert(condition, message) {
  totalAssertions++;
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedAssertions++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

function parseTimeToMinutes(time) {
  if (!time) return 540;
  const upper = time.trim().toUpperCase();
  const isPM = upper.includes('PM');
  const isAM = upper.includes('AM');
  const cleaned = upper.replace(/[APM\s]/g, '');
  const parts = cleaned.split(':');
  let hours = parseInt(parts[0], 10) || 9;
  const minutes = parts.length > 1 ? parseInt(parts[1], 10) || 0 : 0;
  if (isPM && hours !== 12) hours += 12;
  if (isAM && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

async function run() {
  console.log('==================================================================');
  console.log('TIMELINE CORRUPTION REGRESSION VERIFICATION SUITE');
  console.log('==================================================================\n');

  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // Test 1: Generate 4-day Bengaluru Itinerary (where 15,599m and 23:59 corruption occurred)
  console.log('[1] Testing Bengaluru Itinerary Generation Timeline Realism...');
  const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Bengaluru Timeline Regression Trip',
      destination: 'Bengaluru',
      category: 'Semi-AI',
      totalDays: 4,
    }),
  });
  const trip = await createTripResp.json();

  const placesResp = await fetch(`${API_BASE_URL}/api/trips/places/discover?destination=Bengaluru&days=4`, { headers });
  const places = await placesResp.json();
  const selectedPlaces = places.slice(0, 8);

  const semiAiPayload = {
    trip: {
      destination: 'Bengaluru',
      totalDays: 4,
    },
    flights: [],
    hotel: null,
    bookings: [],
    selectedPlaces,
  };

  const genResp = await fetch(`${API_BASE_URL}/api/trips/${trip.id}/semi-ai/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(semiAiPayload),
  });

  assert(genResp.ok, 'Semi-AI generation succeeded');
  const itinerary = await genResp.json();

  assert(itinerary.days && itinerary.days.length === 4, 'Itinerary has 4 days');

  for (const day of itinerary.days) {
    console.log(`\nVerifying Day ${day.dayNumber}: ${day.title}`);
    const acts = day.activities || [];
    assert(acts.length >= 3, `Day ${day.dayNumber} has at least 3 activities`);

    for (let i = 0; i < acts.length; i++) {
      const act = acts[i];
      const startMin = parseTimeToMinutes(act.startTime);
      const endMin = parseTimeToMinutes(act.endTime);
      const dur = act.durationMinutes;
      const travel = act.travelTimeMinutes;

      // 1. Travel time sanity
      assert(travel >= 0 && travel <= 120, `Activity "${act.title}" travel time is realistic (got: ${travel}m, must be <= 120m)`);

      // 2. No 23:59 stretching
      if (dur < 200 && act.category !== 'Nightlife') {
        assert(act.endTime !== '23:59' && act.endTime !== '11:59 PM', `Activity "${act.title}" (${dur}m) is not stretched to 23:59 (endTime: ${act.endTime})`);
      }

      // 3. Duration match: endMin must equal startMin + dur
      const expectedEnd = startMin + dur;
      assert(Math.abs(endMin - expectedEnd) <= 2, `Activity "${act.title}" duration matches times: ${act.startTime} -> ${act.endTime} (${dur}m)`);

      // 4. Chronological continuity: each activity starts after previous activity end + travel
      if (i > 0) {
        const prev = acts[i - 1];
        const prevEndMin = parseTimeToMinutes(prev.endTime);
        assert(startMin >= prevEndMin + travel - 2, `Chronological continuity: "${act.title}" starts (${act.startTime}) >= previous end (${prev.endTime}) + travel (${travel}m)`);
      }

      // 5. No Null Island coordinates
      if (act.latitude !== null && act.latitude !== undefined) {
        assert(Math.abs(act.latitude) > 0.001 || Math.abs(act.longitude) > 0.001, `Activity "${act.title}" does not have Null Island coordinates (0,0)`);
      }

      // 6. Breakfast check
      if (act.title.toLowerCase().includes('breakfast')) {
        assert(!act.title.toLowerCase().includes('local cafe'), 'Breakfast is not at a local cafe');
        assert(act.title !== 'Breakfast at Hotel', 'Breakfast is not synthetic "Breakfast at Hotel"');
        assert(act.category === 'Hotel', 'Breakfast category is strictly Hotel');
      }
    }
  }

  // Test 2: Contextual AI Recalculate Timeline (Move / Swap / Delete)
  console.log('\n[2] Testing RecalculateDayTimelineAsync under mutations...');
  const day1Acts = itinerary.days[0].activities;
  const targetId = day1Acts[1].id;

  const moveReq = {
    destination: 'Bengaluru',
    dayNumber: 1,
    targetActivityId: targetId,
    targetPosition: 2,
    actionType: 'move_same_day',
    confirmed: true,
    dayActivities: day1Acts,
  };

  const moveRes = await fetch(`${API_BASE_URL}/api/trips/contextual-ai/replace-activity`, {
    method: 'POST',
    headers,
    body: JSON.stringify(moveReq),
  }).then((r) => r.json());

  assert(moveRes.success === true, 'Move same day succeeded with recalculation');
  for (const act of moveRes.updatedDayActivities) {
    assert(act.travelTimeMinutes >= 0 && act.travelTimeMinutes <= 120, `Moved day activity "${act.title}" travel time is realistic (${act.travelTimeMinutes}m)`);
    assert(act.endTime !== '23:59', `Moved day activity "${act.title}" is not stretched to 23:59`);
  }

  console.log('\n==================================================================');
  console.log(`REGRESSION TEST RESULT: ${passedAssertions}/${totalAssertions} PASSED`);
  console.log('==================================================================\n');
}

run().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
