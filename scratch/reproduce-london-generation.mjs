// scratch/reproduce-london-generation.mjs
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

  // Create trip
  const tripResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'London Trip',
      destination: 'London',
      category: 'AI ITINERARY',
      totalDays: 3,
    }),
  });
  const trip = await tripResp.json();
  console.log('Created trip ID:', trip.id);

  // Generate itinerary
  const genPayload = {
    tripProfile: {
      destination: 'London',
      numberOfDays: 3,
      travellerCount: 2,
      travellerType: 'Couple',
      adultsCount: 2,
      childrenCount: 0,
      travelStyle: ['Sightseeing'],
      interests: [],
      pace: 'Balanced',
    },
    flights: [],
    hotel: null,
    bookings: [],
    conversationSummary: 'Trip to London for 3 days for a couple.',
  };

  const genResp = await fetch(`${API_BASE_URL}/api/trips/${trip.id}/ai-mode/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(genPayload),
  });

  const resJson = await genResp.json();
  console.log('Status:', genResp.status);
  console.log('Response:', JSON.stringify(resJson, null, 2));
}

run().catch(console.error);
