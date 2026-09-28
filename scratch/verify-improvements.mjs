// scratch/verify-improvements.mjs
// Test Conversational AI Destination Suggestions & Semi-AI Rich Itinerary Generation

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const BASE_URL = 'http://localhost:5013';

async function getAuthHeaders() {
  const userResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  if (!userResp.ok) {
    throw new Error(`Failed to login with Supabase: ${await userResp.text()}`);
  }
  const userAuth = await userResp.json();
  const token = userAuth.access_token;
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  await fetch(`${BASE_URL}/api/auth/sync`, { method: 'POST', headers });
  return headers;
}

async function testConversationalAiDestinations(authHeaders) {
  console.log('\n======================================================');
  console.log('TEST 1: Conversational AI Destination Suggestions');
  console.log('======================================================');

  // Turn 1: "Any Asian countries"
  console.log('\n--- Turn 1: Asking "Any Asian countries" ---');
  const res1 = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      message: 'Any Asian countries',
      currentProfile: {
        destination: '',
        numberOfDays: 0,
        travellerCount: 1
      },
      conversationHistory: []
    })
  });

  if (!res1.ok) {
    throw new Error(`Turn 1 failed with status ${res1.status}: ${await res1.text()}`);
  }

  const data1 = await res1.json();
  console.log(`Reply: "${data1.reply}"`);
  console.log(`Total suggestions returned: ${data1.suggestions?.length || 0}`);

  const destinationCards1 = (data1.suggestions || []).filter(s => s.category === 'destination' && s.type === 'card');
  console.log(`Destination cards count: ${destinationCards1.length}`);
  console.log('Suggested destinations:');
  for (const card of destinationCards1) {
    console.log(`  - [${card.value}] ImageUrl: ${card.imageUrl ? card.imageUrl.substring(0, 60) + '...' : 'NONE'}`);
  }

  if (destinationCards1.length < 5) {
    throw new Error(`Expected > 4 destination cards for "Any Asian countries", but got ${destinationCards1.length}`);
  }

  const cardsWithoutPhotos = destinationCards1.filter(c => !c.imageUrl || c.imageUrl.includes('placeholder'));
  if (cardsWithoutPhotos.length > 0) {
    throw new Error(`${cardsWithoutPhotos.length} destination cards are missing real photo URLs!`);
  }
  console.log('✔ Turn 1 passed: Returned >4 verified destination cards, all with real photo URLs.');

  // Turn 2: "more" / "show me more"
  console.log('\n--- Turn 2: Asking "show me more options" with previously suggested destinations ---');
  const suggestedNames1 = destinationCards1.map(c => c.value);
  const res2 = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      message: 'show me more options',
      currentProfile: {
        destination: '',
        numberOfDays: 0,
        travellerCount: 1
      },
      suggestedDestinations: suggestedNames1,
      conversationHistory: [
        { role: 'user', text: 'Any Asian countries' },
        { role: 'assistant', text: data1.reply, suggestions: data1.suggestions }
      ]
    })
  });

  if (!res2.ok) {
    throw new Error(`Turn 2 failed with status ${res2.status}: ${await res2.text()}`);
  }

  const data2 = await res2.json();
  const destinationCards2 = (data2.suggestions || []).filter(s => s.category === 'destination' && s.type === 'card');
  console.log(`Turn 2 Destination cards count: ${destinationCards2.length}`);
  console.log('New suggested destinations:');
  for (const card of destinationCards2) {
    console.log(`  - [${card.value}] ImageUrl: ${card.imageUrl ? card.imageUrl.substring(0, 60) + '...' : 'NONE'}`);
  }

  // Verify deduplication
  const duplicates = destinationCards2.filter(c => suggestedNames1.some(prev => prev.toLowerCase() === c.value.toLowerCase()));
  if (duplicates.length > 0) {
    throw new Error(`Deduplication failed! The following were repeated: ${duplicates.map(d => d.value).join(', ')}`);
  }

  if (destinationCards2.length === 0) {
    throw new Error('Expected new destination cards on "more" request, but got none.');
  }

  console.log('✔ Turn 2 passed: Successfully returned new, unique destination suggestions with 0 duplicates.');
}

async function testSemiAiRichItinerary(authHeaders) {
  console.log('\n======================================================');
  console.log('TEST 2: Semi-AI Mode Rich Itinerary Generation');
  console.log('======================================================');

  // Create a trip first to get a valid tripId
  const tripRes = await fetch(`${BASE_URL}/api/trips`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Goa Coastal Adventure',
      destination: 'Goa',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      totalDays: 3,
      budget: 'Moderate',
      travelers: 2,
      category: 'AI ITINERARY'
    })
  });

  if (!tripRes.ok) {
    throw new Error(`Failed to create test trip: ${await tripRes.text()}`);
  }

  const trip = await tripRes.json();
  console.log(`Created test trip: ${trip.id} (${trip.destination}, ${trip.totalDays} days)`);

  // Selected places in Goa
  const selectedPlaces = [
    {
      id: 'place-aguada',
      name: 'Fort Aguada & Lighthouse',
      category: 'Attractions',
      location: 'Sinquerim, Candolim',
      latitude: 15.4925,
      longitude: 73.7736,
      estimatedVisitDurationMinutes: 90,
      openingTime: '09:00',
      closingTime: '17:30',
      imageUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=600',
      description: '17th-century Portuguese fort and lighthouse overlooking the Arabian Sea.'
    },
    {
      id: 'place-calangute',
      name: 'Calangute Beach & Watersports',
      category: 'Beaches',
      location: 'North Goa',
      latitude: 15.5439,
      longitude: 73.7553,
      estimatedVisitDurationMinutes: 120,
      openingTime: '06:00',
      closingTime: '20:00',
      imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600',
      description: 'Lively golden sand beach with beach shacks and water sports.'
    },
    {
      id: 'place-basilica',
      name: 'Basilica of Bom Jesus',
      category: 'Attractions',
      location: 'Old Goa',
      latitude: 15.5009,
      longitude: 73.9116,
      estimatedVisitDurationMinutes: 75,
      openingTime: '09:00',
      closingTime: '18:30',
      imageUrl: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=600',
      description: 'UNESCO World Heritage site holding the mortal remains of St. Francis Xavier.'
    },
    {
      id: 'place-anjuna',
      name: 'Anjuna Flea Market & Sunset Point',
      category: 'Attractions',
      location: 'Anjuna, North Goa',
      latitude: 15.5733,
      longitude: 73.7410,
      estimatedVisitDurationMinutes: 90,
      openingTime: '10:00',
      closingTime: '21:00',
      imageUrl: 'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?w=600',
      description: 'Famous coastal market with eclectic handicrafts, music, and sunset cliffs.'
    }
  ];

  console.log('\n--- Calling POST /api/trips/{tripId}/semi-ai/generate ---');
  const genRes = await fetch(`${BASE_URL}/api/trips/${trip.id}/semi-ai/generate`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      trip: {
        title: trip.title,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        totalDays: trip.totalDays,
        budget: trip.budget,
        travelers: trip.travelers
      },
      flights: [],
      bookings: [],
      selectedPlaces
    })
  });

  if (!genRes.ok) {
    throw new Error(`Semi-AI generation failed with status ${genRes.status}: ${await genRes.text()}`);
  }

  const result = await genRes.json();
  console.log(`Generation Success: ${result.success}`);
  console.log(`Summary: TotalDays=${result.summary?.totalDays}, Scheduled=${result.summary?.scheduledPlaces}, Unscheduled=${result.summary?.unscheduledPlaces}`);
  console.log(`Generated Days count: ${result.days?.length || 0}`);

  // Check 1: All selected places must be scheduled
  const allScheduledPlaceIds = [];
  let mealsCount = 0;
  let hotelCheckinFound = false;
  let hotelCheckoutFound = false;
  let travelTimesCount = 0;

  for (const day of result.days) {
    console.log(`\nDay ${day.dayNumber} (${day.date}): "${day.title}"`);
    for (const act of day.activities) {
      console.log(`  - [${act.startTime} - ${act.endTime}] (${act.type}) ${act.title} [cat: ${act.category}] ${act.travelTimeMinutes ? `(🚗 ${act.travelTimeMinutes}m travel)` : ''}`);
      if (act.placeId) {
        allScheduledPlaceIds.push(act.placeId);
      }
      if (act.type === 'meal' || act.category === 'Food') {
        mealsCount++;
      }
      if (act.type === 'hotel' || act.category === 'Hotel' || act.title.toLowerCase().includes('check-in')) {
        hotelCheckinFound = true;
      }
      if (act.title.toLowerCase().includes('check-out') || act.title.toLowerCase().includes('checkout')) {
        hotelCheckoutFound = true;
      }
      if (act.travelTimeMinutes && act.travelTimeMinutes > 0) {
        travelTimesCount++;
      }
    }
  }

  // Verify selected places preserved
  for (const p of selectedPlaces) {
    const isScheduled = allScheduledPlaceIds.includes(p.id);
    const isUnscheduled = (result.unscheduledPlaces || []).some(u => u.placeId === p.id);
    if (!isScheduled && !isUnscheduled) {
      throw new Error(`Selected place "${p.name}" (${p.id}) was lost completely!`);
    }
  }
  console.log(`✔ All ${selectedPlaces.length} selected places accounted for (none silently dropped).`);

  // Verify Meals
  console.log(`Total meals found across trip: ${mealsCount}`);
  if (mealsCount < 3) {
    throw new Error(`Expected at least 3 meals scheduled across a 3-day itinerary, found ${mealsCount}`);
  }
  console.log('✔ Daily meals successfully included.');

  // Verify Hotel Check-in
  if (!hotelCheckinFound) {
    throw new Error('Expected Day 1 Hotel Check-in to be included.');
  }
  console.log('✔ Hotel Check-in successfully included.');

  // Verify Day 1 morning start
  const day1FirstActivity = result.days[0].activities[0];
  console.log(`Day 1 first activity: ${day1FirstActivity.title} starting at ${day1FirstActivity.startTime}`);
  const [d1H, d1M] = day1FirstActivity.startTime.split(':').map(Number);
  const d1StartMinutes = d1H * 60 + d1M;
  if (d1StartMinutes >= 14 * 60) {
    throw new Error(`Day 1 started too late (${day1FirstActivity.startTime}). Should start around morning (~08:30-09:30).`);
  }
  console.log('✔ Day 1 morning start verified.');

  console.log(`Activities with enriched road travel times: ${travelTimesCount}`);
  console.log('\n✔ All Semi-AI Rich Itinerary checks passed!');
}

async function runAll() {
  try {
    console.log('Authenticating with Supabase...');
    const authHeaders = await getAuthHeaders();
    console.log('Authenticated successfully.');

    await testConversationalAiDestinations(authHeaders);
    await testSemiAiRichItinerary(authHeaders);
    console.log('\n======================================================');
    console.log('🎉 ALL INTEGRATION TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('======================================================');
  } catch (err) {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  }
}

runAll();
