import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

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
  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // 1. Create a 4-day Bengaluru Trip
  console.log('Creating 4-day Bengaluru trip...');
  const createTripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Bengaluru 4-Day Trip',
      destination: 'Bengaluru',
      category: 'Semi-AI',
      totalDays: 4,
    }),
  });
  const trip = await createTripResp.json();
  console.log('Created trip ID:', trip.id);

  // 2. Discover places in Bengaluru
  const placesResp = await fetch(`${API_BASE_URL}/api/trips/places/discover?destination=Bengaluru&days=4`, { headers });
  if (!placesResp.ok) {
    console.error('Discover places failed:', placesResp.status, await placesResp.text());
    return;
  }
  const places = await placesResp.json();
  console.log(`Discovered ${places.length} places in Bengaluru:`);
  for (const p of places.slice(0, 10)) {
    console.log(` - ${p.id}: ${p.name} (${p.category}) [${p.latitude}, ${p.longitude}]`);
  }

  // Pick 6-8 places including palace, temple, etc.
  const selectedPlaces = places.slice(0, 8);

  // 3. Call Semi-AI generation
  console.log('\nCalling Semi-AI Generate...');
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

  console.log('Semi-AI response status:', genResp.status);
  const result = await genResp.json();
  if (!genResp.ok) {
    console.error('Error generating:', result);
    return;
  }

  console.log('\n=== GENERATED ITINERARY ===');
  for (const day of result.days || []) {
    console.log(`\nDay ${day.dayNumber}: ${day.title}`);
    for (const act of day.activities || []) {
      console.log(`  - [${act.startTime} - ${act.endTime}] (${act.durationMinutes}m) ${act.title} [travel: ${act.travelTimeMinutes}m, lat: ${act.latitude}, lon: ${act.longitude}]`);
    }
  }
}

run().catch(console.error);
