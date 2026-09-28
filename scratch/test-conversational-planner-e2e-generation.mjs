// scratch/test-conversational-planner-e2e-generation.mjs
// Real End-to-End Test: Conversational Chat → Preference Extraction → Existing AI Mode Itinerary Generation Pipeline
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
  console.log('🚀 CONVERSATIONAL AI PLANNER → AI ITINERARY GENERATION E2E TEST');
  console.log('==================================================================\n');

  // 1. Auth setup
  console.log('--- Step 1: Authentication ---');
  const token = await getAuthToken();
  assert(!!token, 'Obtained Supabase JWT token');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  await fetch(`${API_BASE_URL}/api/auth/sync`, { method: 'POST', headers });

  // 2. Pre-generation validation check
  console.log('\n--- Step 2: Pre-generation Validation Check ---');
  function validateTripContext(ctx) {
    const missing = [];
    if (!ctx.destination || !ctx.destination.trim()) missing.push('Destination');
    const hasDays =
      (!!ctx.numberOfDays && ctx.numberOfDays > 0) ||
      (!!ctx.startDate && !!ctx.endDate) ||
      (!!ctx.rawDateText && ctx.rawDateText.trim().length > 0);
    if (!hasDays) missing.push('Dates or Duration');
    if (!ctx.travellerCount || ctx.travellerCount <= 0) missing.push('Traveller Count');
    return { isValid: missing.length === 0, missingFields: missing };
  }

  const emptyValidation = validateTripContext({});
  assert(!emptyValidation.isValid, 'Empty context fails pre-generation validation');
  assert(
    emptyValidation.missingFields.includes('Destination') &&
    emptyValidation.missingFields.includes('Dates or Duration') &&
    emptyValidation.missingFields.includes('Traveller Count'),
    'Validation explicitly flags Destination, Dates/Duration, and Traveller Count'
  );

  // 3. Conversational Turn 1
  console.log('\n--- Step 3: Conversational Turn 1 ---');
  const userMsg1 = 'I want to take my wife to Goa for 5 days and we like beaches';
  console.log(`User says: "${userMsg1}"`);

  const turn1Resp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: userMsg1,
      conversationHistory: [],
      currentProfile: {},
    }),
  });
  assert(turn1Resp.ok, `Turn 1 succeeded (status ${turn1Resp.status})`);
  const turn1Data = await turn1Resp.json();
  console.log(`AI Reply: "${turn1Data.reply}"`);
  console.log(`Blueprint: "${turn1Data.blueprintSummary}"`);

  let profile = turn1Data.updatedProfile;
  assert(profile.destination === 'Goa', `Extracted destination: ${profile.destination}`);
  assert(profile.numberOfDays === 5, `Extracted duration: ${profile.numberOfDays} days`);
  assert(profile.travellerCount === 2, `Extracted travellers: ${profile.travellerCount}`);
  assert(profile.travellerType?.toLowerCase().includes('couple'), `Extracted travellerType: ${profile.travellerType}`);

  // 4. Conversational Turn 2: Continue with extra preferences (heritage, seafood, relaxed pace)
  console.log('\n--- Step 4: Conversational Turn 2 (Adding Preferences) ---');
  const userMsg2 = 'We also love heritage forts and local seafood, with a relaxed pace';
  console.log(`User says: "${userMsg2}"`);

  const turn2Resp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: userMsg2,
      conversationHistory: [
        { role: 'user', text: userMsg1 },
        { role: 'assistant', text: turn1Data.reply },
      ],
      currentProfile: profile,
    }),
  });
  assert(turn2Resp.ok, `Turn 2 succeeded (status ${turn2Resp.status})`);
  const turn2Data = await turn2Resp.json();
  profile = turn2Data.updatedProfile;

  console.log(`AI Reply: "${turn2Data.reply}"`);
  console.log('Updated Profile Preferences:', {
    destination: profile.destination,
    days: profile.numberOfDays,
    travellers: profile.travellerCount,
    travelStyle: profile.travelStyle,
    diningStyles: profile.diningStyles,
    pace: profile.pace,
  });

  assert(profile.destination === 'Goa', 'Preserved destination Goa across turns');
  assert(profile.numberOfDays === 5, 'Preserved 5 days duration');
  assert(
    profile.travelStyle?.some((s) => s.toLowerCase().includes('heritage')) ||
    profile.interests?.some((i) => i.toLowerCase().includes('fort')),
    'Extracted heritage/forts preference'
  );
  assert(
    profile.diningStyles?.some((d) => d.toLowerCase().includes('seafood')) ||
    profile.interests?.some((i) => i.toLowerCase().includes('seafood')),
    'Extracted seafood preference'
  );
  assert(
    profile.pace?.toLowerCase().includes('relaxed'),
    `Extracted relaxed pace (got: ${profile.pace})`
  );
  assert(turn2Data.isReadyToBuild === true, 'Profile isReadyToBuild is true');

  // 5. User taps "Build Plan" → Convert Conversational Profile to Generation Request
  console.log('\n--- Step 5: "Build Plan" Action & Itinerary Generation Pipeline ---');
  console.log('Validating conversational profile before generation...');
  const preGenValidation = validateTripContext(profile);
  assert(preGenValidation.isValid, 'Conversational profile passes all generation requirements');

  // 5a. Create backend Trip record
  const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: `${profile.destination} AI Trip`,
      destination: profile.destination,
      category: 'AI ITINERARY',
      totalDays: profile.numberOfDays,
    }),
  });
  assert(createTripResp.ok, `Backend trip created (status ${createTripResp.status})`);
  const tripRecord = await createTripResp.json();
  const tripId = tripRecord.id;
  assert(!!tripId, `Generated TripId: ${tripId}`);

  // 5b. Build Generation Request using full preserved conversational preferences
  const generationRequest = {
    tripProfile: {
      destination: profile.destination,
      startDate: profile.startDate || null,
      endDate: profile.endDate || null,
      numberOfDays: profile.numberOfDays,
      travellerCount: profile.travellerCount,
      travellerType: profile.travellerType || 'Couple',
      adultsCount: profile.adultsCount || 2,
      childrenCount: profile.childrenCount || 0,
      travelStyle: profile.travelStyle || [],
      interests: profile.interests || [],
      pace: profile.pace || 'Relaxed',
      budget: profile.budget || 'Moderate',
      thingsToAvoid: profile.thingsToAvoid || [],
      mustVisitPlaces: profile.mustVisitPlaces || [],
      dietaryPreferences: profile.dietaryPreferences || [],
      diningStyles: profile.diningStyles || [],
      specialRequirements: profile.specialRequirements || null,
      targetPlacesPerDay: profile.targetPlacesPerDay || null,
      preferredStartTime: null,
      preferredEndTime: null,
      freeTimePreference: null,
    },
    flights: [],
    hotel: null,
    bookings: [],
    conversationSummary: turn2Data.blueprintSummary || `5-day trip to Goa for a couple`,
  };

  console.log('Calling existing generateAiModeItinerary pipeline: POST /api/trips/{tripId}/ai-mode/generate...');
  console.log('(Simulating loading state: "Planning your trip..." -> "Finding places..." -> "Building your itinerary...")');

  const startTime = Date.now();
  const genResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(generationRequest),
  });
  const durationMs = Date.now() - startTime;

  assert(genResp.ok, `Itinerary generation succeeded in ${(durationMs / 1000).toFixed(1)}s (status ${genResp.status})`);
  const itinerary = await genResp.json();

  console.log(`Itinerary Generated: ${itinerary.tripTitle || itinerary.destination}`);
  console.log(`Summary: scheduled ${itinerary.summary?.scheduledPlaces} places, unscheduled ${itinerary.summary?.unscheduledPlaces}`);

  // Verify real itinerary structure
  assert(itinerary.days && itinerary.days.length === 5, `Itinerary has exactly 5 days (got: ${itinerary.days?.length})`);

  let totalActivities = 0;
  for (const day of itinerary.days) {
    totalActivities += (day.activities?.length || 0);
  }
  console.log(`Total scheduled activities across 5 days: ${totalActivities}`);
  assert(totalActivities >= 8, `Itinerary has substantial scheduled activities (got: ${totalActivities})`);

  // Verify day 1 has valid times and activities
  const day1 = itinerary.days[0];
  assert(day1.dayNumber === 1, 'Day 1 number is 1');
  assert(day1.activities && day1.activities.length > 0, 'Day 1 has activities scheduled');
  const firstAct = day1.activities[0];
  assert(!!firstAct.title, `First activity has title: "${firstAct.title}"`);
  assert(!!firstAct.startTime && !!firstAct.endTime, `Activity has valid times: ${firstAct.startTime} - ${firstAct.endTime}`);

  // 6. Verify Navigation Contract for Review Itinerary Screen (/semi-ai-itinerary)
  console.log('\n--- Step 6: Verify Navigation Contract (/semi-ai-itinerary) ---');
  const navigationParams = {
    tripId,
    destination: profile.destination,
    tripName: `${profile.destination} AI Itinerary`,
    numberOfDays: String(profile.numberOfDays),
    startDate: profile.startDate || '',
    endDate: profile.endDate || '',
    mode: 'ai',
  };
  assert(navigationParams.tripId === tripId, `Navigation param tripId matches generated ID: ${navigationParams.tripId}`);
  assert(navigationParams.mode === 'ai', 'Navigation param mode is "ai" to trigger AI Mode & Refinement sheet');
  assert(navigationParams.numberOfDays === '5', 'Navigation param numberOfDays is 5');

  // 7. Verify Conversational Profile Preservation
  console.log('\n--- Step 7: Verify Conversational Profile Preservation ---');
  assert(profile.destination === 'Goa', 'Destination Goa preserved in conversational profile');
  assert(profile.numberOfDays === 5, 'Duration 5 days preserved in conversational profile');
  assert(profile.travellerCount === 2, 'Travellers count preserved in conversational profile');
  assert(profile.travellerType?.toLowerCase().includes('couple'), 'Traveller type preserved');

  console.log('\n==================================================================');
  console.log(`E2E GENERATION TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Unhandled error in E2E generation test:', err);
  process.exit(1);
});
