// scratch/test-phase6-quality-personalization.mjs
// Phase 6: AI Itinerary Quality & Personalization Testing across 4 realistic profiles
import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

const PROFILES = [
  {
    name: 'PROFILE 1 — Family',
    destination: 'Goa',
    numberOfDays: 5,
    travelerType: 'Family',
    adultsCount: 2,
    childrenCount: 1,
    travelStyle: ['Nature & Outdoors', 'Beaches & Coastal'],
    interests: ['Photography', 'Local Food'],
    dietaryPreferences: ['Vegetarian'],
    thingsToAvoid: ['Nightlife', 'Intense hiking'],
    mustVisitPlaces: ['Fort Aguada'],
    pace: 'Balanced',
    budgetTier: 'Moderate',
  },
  {
    name: 'PROFILE 2 — History Traveler',
    destination: 'Delhi',
    numberOfDays: 4,
    travelerType: 'Solo',
    travelStyle: ['Heritage & History'],
    interests: ['Architecture', 'Art & Museums'],
    thingsToAvoid: ['Nightlife', 'Shopping'],
    pace: 'Relaxed',
    budgetTier: 'Moderate',
  },
  {
    name: 'PROFILE 3 — Adventure Traveler',
    destination: 'Bali',
    numberOfDays: 5,
    travelerType: 'Friends',
    travelStyle: ['Adventure & Sports', 'Nature & Outdoors'],
    interests: ['Water Sports', 'Photography'],
    thingsToAvoid: ['Museums', 'Shopping malls'],
    pace: 'Packed',
    budgetTier: 'Premium',
  },
  {
    name: 'PROFILE 4 — Food + Relaxation',
    destination: 'Bengaluru',
    numberOfDays: 3,
    travelerType: 'Couple',
    travelStyle: ['Food & Dining', 'Wellness & Spa'],
    interests: ['Street Food', 'Cafes', 'Scenic Views'],
    thingsToAvoid: ['Nightlife'],
    pace: 'Relaxed',
    budgetTier: 'Premium',
  },
];

async function run() {
  console.log('================================================================');
  console.log('PHASE 6: AI ITINERARY QUALITY & PERSONALIZATION AUDIT');
  console.log('================================================================\n');

  // 1. Authenticate with Supabase
  console.log('[AUTH] Authenticating test user with Supabase...');
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.error('Failed to get auth token');
    process.exit(1);
  }
  console.log('  Authenticated successfully.\n');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  const auditResults = [];

  // Run each profile sequentially
  for (let i = 0; i < PROFILES.length; i++) {
    const p = PROFILES[i];
    console.log(`----------------------------------------------------------------`);
    console.log(`TESTING: ${p.name}`);
    console.log(`Destination: ${p.destination}, Days: ${p.numberOfDays}, Type: ${p.travelerType}`);
    console.log(`Vibe: ${p.travelStyle.join(', ')} | Interests: ${p.interests?.join(', ') || 'N/A'}`);
    console.log(`Must-Visit: ${p.mustVisitPlaces?.join(', ') || 'None'} | Avoid: ${p.thingsToAvoid?.join(', ') || 'None'}`);
    console.log(`Dietary: ${p.dietaryPreferences?.join(', ') || 'Standard'} | Pace: ${p.pace} | Budget: ${p.budgetTier}`);
    console.log(`----------------------------------------------------------------`);

    // Create a trip record
    const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: `${p.name} - ${p.destination}`,
        destination: p.destination,
        category: 'AI ITINERARY',
        totalDays: p.numberOfDays,
        price: p.budgetTier,
        clientGroup: p.travelerType,
      }),
    });
    const tripData = await createTripResp.json();
    const tripId = tripData.id;

    // Call generate endpoint
    const startTime = Date.now();
    const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/ai-mode/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tripProfile: p }),
    });
    const roundtripMs = Date.now() - startTime;

    if (genResp.status !== 200) {
      const errText = await genResp.text();
      console.error(`  [FAILED] HTTP ${genResp.status}: ${errText}`);
      auditResults.push({ profile: p, success: false, status: genResp.status, error: errText });
      continue;
    }

    const result = await genResp.json();
    const telemetryNote = result.optimizationNotes?.find((n) => n.includes('Pipeline Telemetry')) || '';
    console.log(`  Generation HTTP 200 OK in ${roundtripMs}ms`);
    console.log(`  Telemetry: ${telemetryNote}`);

    // Parse telemetry details
    const discoveryMatch = telemetryNote.match(/Discovery=(\d+)ms/);
    const planningMatch = telemetryNote.match(/Planning=(\d+)ms/);
    const routingMatch = telemetryNote.match(/Routing=(\d+)ms/);
    const totalMatch = telemetryNote.match(/Total: (\d+)ms/);
    const repairsMatch = telemetryNote.match(/Repairs=(\d+)/);
    const promptTokensMatch = telemetryNote.match(/Prompt=(\d+)/);
    const outputTokensMatch = telemetryNote.match(/Output=(\d+)/);
    const thinkingTokensMatch = telemetryNote.match(/Thinking=(\d+)/);

    const days = result.days || [];
    let totalActivities = 0;
    let placeActivities = 0;
    let mealActivities = 0;
    let breakActivities = 0;
    let transportActivities = 0;

    const allActivities = [];
    for (const d of days) {
      const acts = d.activities || [];
      totalActivities += acts.length;
      for (const a of acts) {
        const type = a.activityType || a.type;
        if (type === 'place') placeActivities++;
        else if (type === 'meal') mealActivities++;
        else if (type === 'break') breakActivities++;
        else if (type === 'transport') transportActivities++;
        allActivities.push({ ...a, dayNumber: d.dayNumber });
      }
    }

    console.log(`  Days generated: ${days.length}`);
    console.log(`  Total activities: ${totalActivities} (Places: ${placeActivities}, Meals: ${mealActivities}, Breaks: ${breakActivities}, Transport: ${transportActivities})`);

    // Output activity breakdown per day
    for (const d of days) {
      console.log(`\n  Day ${d.dayNumber} [${d.theme || 'Day Schedule'}]:`);
      for (const a of d.activities || []) {
        const roadInfo = a.travelTimeMinutes ? ` [Travel: ${a.travelTimeMinutes} min, ${a.distanceKm || 0} km]` : '';
        const placeTag = a.placeId ? ` (ID: ${a.placeId})` : ' (Unforced/Free)';
        console.log(`    - ${a.startTime} - ${a.endTime}: [${a.activityType || a.type}] "${a.title}"${placeTag} @ ${a.location || 'N/A'}${roadInfo}`);
      }
    }

    auditResults.push({
      profile: p,
      tripId,
      success: true,
      roundtripMs,
      telemetry: {
        discoveryMs: discoveryMatch ? parseInt(discoveryMatch[1]) : 0,
        planningMs: planningMatch ? parseInt(planningMatch[1]) : 0,
        routingMs: routingMatch ? parseInt(routingMatch[1]) : 0,
        totalBackendMs: totalMatch ? parseInt(totalMatch[1]) : 0,
        repairs: repairsMatch ? parseInt(repairsMatch[1]) : 0,
        promptTokens: promptTokensMatch ? parseInt(promptTokensMatch[1]) : 0,
        outputTokens: outputTokensMatch ? parseInt(outputTokensMatch[1]) : 0,
        thinkingTokens: thinkingTokensMatch ? parseInt(thinkingTokensMatch[1]) : 0,
      },
      counts: {
        totalDays: days.length,
        totalActivities,
        placeActivities,
        mealActivities,
        breakActivities,
        transportActivities,
      },
      days,
      allActivities,
    });
    console.log('\n');
  }

  // Save audit output to scratch file
  fs.writeFileSync(
    'C:/Users/amruth.ks/.gemini/antigravity/brain/e09c7993-9b96-4f7e-9830-d012a2316b03/scratch/phase6-audit-raw.json',
    JSON.stringify(auditResults, null, 2)
  );
  console.log('Saved raw audit results to scratch/phase6-audit-raw.json');
}

run().catch((err) => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
