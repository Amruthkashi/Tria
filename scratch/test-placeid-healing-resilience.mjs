// scratch/test-placeid-healing-resilience.mjs
// Verifies placeId matching, healing fallback, and zero HTTP 400 crashes on unknown places.
import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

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

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function run() {
  console.log('==================================================================');
  console.log('🧪 PLACEID HEALING & INTEGRITY RESILIENCE TEST');
  console.log('==================================================================\n');

  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // 1. Create a London trip
  console.log('--- Test 1: London Trip Generation with verified seeds ---');
  const tripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'London Resilience Test',
      destination: 'London',
      category: 'AI ITINERARY',
      totalDays: 3,
    }),
  });
  assert(tripResp.ok, `Trip created (status ${tripResp.status})`);
  const trip = await tripResp.json();

  const genPayload = {
    tripProfile: {
      destination: 'London',
      numberOfDays: 3,
      travellerCount: 2,
      travellerType: 'Couple',
      adultsCount: 2,
      childrenCount: 0,
      travelStyle: ['Sightseeing', 'Heritage & History'],
      interests: ['Museums', 'Architecture'],
      pace: 'Balanced',
    },
    flights: [],
    hotel: null,
    bookings: [],
    conversationSummary: 'Trip to London for 3 days exploring top heritage sights and iconic landmarks.',
  };

  const genResp = await fetch(`${API_BASE_URL}/api/trips/${trip.id}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(genPayload),
  });

  assert(genResp.ok, `AI Mode generation returned HTTP ${genResp.status} (expected 200 OK, no 400)`);
  const result = await genResp.json();

  assert(result.success === true, 'Response marked success: true');
  assert(result.days && result.days.length === 3, 'Generated exactly 3 days');

  // Check all activities across all days
  let allActivitiesValid = true;
  let scheduledCount = 0;
  let hasLondonSeeds = false;

  for (const day of result.days) {
    for (const act of day.activities) {
      scheduledCount++;
      if (act.type === 'place') {
        if (!act.placeId) {
          allActivitiesValid = false;
          console.error(`  ❌ Place activity '${act.title}' is missing placeId!`);
        }
        if (act.placeId && act.placeId.startsWith('london-')) {
          hasLondonSeeds = true;
        }
      }
    }
  }

  assert(allActivitiesValid, 'All scheduled place activities have valid non-null placeId');
  assert(scheduledCount >= 9, `Adequate activity density scheduled across 3 days (got ${scheduledCount})`);
  assert(hasLondonSeeds, 'Itinerary scheduled verified London seed places (e.g. Tower Bridge, British Museum)');

  // 2. Verify Day 1 morning start time
  const day1First = result.days[0].activities[0];
  const [h, m] = (day1First.startTime || '00:00').split(':').map(Number);
  const startMins = h * 60 + m;
  assert(startMins <= 10 * 60, `Day 1 starts in morning (got ${day1First.startTime})`);

  console.log(`\nResults: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
