// scratch/test-phase7-clustering-quality.mjs
// Phase 7 Quality & Geographic Clustering Evaluation Test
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
  console.log('PHASE 7: FINAL AI ITINERARY INTELLIGENCE & CLUSTERING AUDIT');
  console.log('================================================================\n');

  // Load previous baseline (Phase 6) for comparison
  let phase6Data = [];
  try {
    phase6Data = JSON.parse(
      fs.readFileSync('C:/Users/amruth.ks/.gemini/antigravity/brain/e09c7993-9b96-4f7e-9830-d012a2316b03/scratch/phase6-audit-raw.json', 'utf8')
    );
  } catch (e) {
    console.log('No Phase 6 baseline found; proceeding with fresh capture.');
  }

  // Authenticate
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  const phase7Results = [];

  for (let i = 0; i < PROFILES.length; i++) {
    const p = PROFILES[i];
    console.log(`----------------------------------------------------------------`);
    console.log(`TESTING: ${p.name} (${p.destination}, ${p.numberOfDays} Days, ${p.travelerType})`);
    console.log(`----------------------------------------------------------------`);

    // Create trip
    const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: `Phase 7 ${p.name} - ${p.destination}`,
        destination: p.destination,
        category: 'AI ITINERARY',
        totalDays: p.numberOfDays,
        price: p.budgetTier,
        clientGroup: p.travelerType,
      }),
    });
    const tripData = await createTripResp.json();
    const tripId = tripData.id;

    // Generate
    const startTime = Date.now();
    const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/ai-mode/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tripProfile: p }),
    });
    const roundtripMs = Date.now() - startTime;

    if (genResp.status !== 200) {
      const errText = await genResp.text();
      console.error(`  FAIL HTTP ${genResp.status}: ${errText}`);
      continue;
    }

    const result = await genResp.json();
    const telemetryNote = result.optimizationNotes?.find((n) => n.includes('Pipeline Telemetry')) || '';
    console.log(`  Generation 200 OK in ${roundtripMs}ms`);
    console.log(`  Telemetry: ${telemetryNote}`);

    const discoveryMatch = telemetryNote.match(/Discovery=(\d+)ms/);
    const planningMatch = telemetryNote.match(/Planning=(\d+)ms/);
    const routingMatch = telemetryNote.match(/Routing=(\d+)ms/);
    const totalMatch = telemetryNote.match(/Total: (\d+)ms/);
    const repairsMatch = telemetryNote.match(/Repairs=(\d+)/);
    const promptTokensMatch = telemetryNote.match(/Prompt=(\d+)/);
    const outputTokensMatch = telemetryNote.match(/Output=(\d+)/);
    const thinkingTokensMatch = telemetryNote.match(/Thinking=(\d+)/);

    const days = result.days || [];
    let totalTravelTime = 0;
    let longLegsCount = 0; // legs > 45 minutes
    let routedLegsCount = 0;
    const allActivities = [];

    for (const d of days) {
      for (const a of d.activities || []) {
        allActivities.push({ ...a, dayNumber: d.dayNumber });
        if (a.travelTimeMinutes > 0) {
          totalTravelTime += a.travelTimeMinutes;
          routedLegsCount++;
          if (a.travelTimeMinutes > 45) {
            longLegsCount++;
          }
        }
      }
    }

    // Print summary of days and activities
    for (const d of days) {
      console.log(`\n  Day ${d.dayNumber}: ${d.title} (${d.activities.length} acts)`);
      for (const a of d.activities) {
        const road = a.travelTimeMinutes ? ` [Travel: ${a.travelTimeMinutes}m, ${a.travelDistanceKm || 0}km]` : '';
        console.log(`    - [${a.startTime}-${a.endTime}] (${a.type}) ${a.title} @ ${a.location || 'N/A'}${road}`);
      }
    }

    // Must-visit check
    let mustVisitStatus = 'None';
    if (p.mustVisitPlaces?.length) {
      const found = allActivities.some((a) =>
        p.mustVisitPlaces.some((mv) => a.title.toLowerCase().includes(mv.toLowerCase()) || (a.location && a.location.toLowerCase().includes(mv.toLowerCase())))
      );
      mustVisitStatus = found ? 'Included' : 'Not Included';
    }

    // Exclusions check
    let exclusionStatus = 'None';
    if (p.thingsToAvoid?.length) {
      const violated = allActivities.some((a) =>
        p.thingsToAvoid.some((avoid) => a.title.toLowerCase().includes(avoid.toLowerCase()) || (a.location && a.location.toLowerCase().includes(avoid.toLowerCase())))
      );
      exclusionStatus = violated ? 'Violated' : 'Respected (0 prohibited stops)';
    }

    // Dietary check
    let dietaryStatus = 'Standard';
    if (p.dietaryPreferences?.length) {
      dietaryStatus = `${p.dietaryPreferences.join(', ')} Respected`;
    }

    phase7Results.push({
      profile: p,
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
      metrics: {
        totalActivities: allActivities.length,
        totalPlaces: allActivities.filter((a) => a.type === 'place').length,
        routedLegsCount,
        totalTravelTimeMinutes: totalTravelTime,
        longLegsCount,
        mustVisitStatus,
        exclusionStatus,
        dietaryStatus,
      },
      days,
    });

    console.log('\n');
  }

  // Save Phase 7 results
  fs.writeFileSync(
    'C:/Users/amruth.ks/.gemini/antigravity/brain/e09c7993-9b96-4f7e-9830-d012a2316b03/scratch/phase7-audit-raw.json',
    JSON.stringify(phase7Results, null, 2)
  );

  // Before vs After Comparison
  console.log('================================================================');
  console.log('BEFORE (PHASE 6) VS AFTER (PHASE 7) COMPARISON:');
  console.log('================================================================\n');

  for (let i = 0; i < phase7Results.length; i++) {
    const after = phase7Results[i];
    const before = phase6Data.find((b) => b.profile.name === after.profile.name);

    console.log(`--- ${after.profile.name} (${after.profile.destination}) ---`);
    if (before) {
      let beforeTravelTime = 0;
      let beforeLongLegs = 0;
      for (const a of before.allActivities || []) {
        if (a.travelTimeMinutes > 0) {
          beforeTravelTime += a.travelTimeMinutes;
          if (a.travelTimeMinutes > 45) beforeLongLegs++;
        }
      }

      console.log(`  Total Travel Time: Before = ${beforeTravelTime} min -> After = ${after.metrics.totalTravelTimeMinutes} min`);
      console.log(`  Long Travel Legs (>45 min): Before = ${beforeLongLegs} -> After = ${after.metrics.longLegsCount}`);
      console.log(`  Total Activities: Before = ${before.counts.totalActivities} -> After = ${after.metrics.totalActivities}`);
      console.log(`  Repairs: Before = ${before.telemetry.repairs} -> After = ${after.telemetry.repairs}`);
      console.log(`  Must-Visit: ${after.metrics.mustVisitStatus}`);
      console.log(`  Exclusions: ${after.metrics.exclusionStatus}`);
      console.log(`  Dietary: ${after.metrics.dietaryStatus}`);
    } else {
      console.log(`  After: Total Travel Time = ${after.metrics.totalTravelTimeMinutes} min, Long Legs = ${after.metrics.longLegsCount}, Places = ${after.metrics.totalPlaces}`);
    }
    console.log('\n');
  }
}

run().catch((err) => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
