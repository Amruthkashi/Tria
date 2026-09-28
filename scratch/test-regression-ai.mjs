const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

async function testSemiAiRegression() {
  console.log('=== Regression Test: Semi-AI Planning Endpoint ===\n');

  // 1. Auth
  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.error('Failed to auth');
    process.exit(1);
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  // 2. Create or get trip
  const tripsResp = await fetch(`${API_BASE_URL}/api/trips`, { headers });
  const trips = await tripsResp.json();
  let tripId = trips[0]?.id;

  if (!tripId) {
    const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: 'Semi-AI Regression Trip',
        destination: 'Goa',
        category: 'Leisure',
        totalDays: 3,
        price: '₹25,000',
        clientGroup: 'Family'
      })
    });
    const newTrip = await createResp.json();
    tripId = newTrip.id;
  }

  console.log(`Using Trip ID: ${tripId}`);

  // 3. Call Semi-AI generate
  console.log('Calling POST /api/trips/{id}/semi-ai/generate with 3 selected places...');
  const semiAiPayload = {
    destination: 'Goa',
    numberOfDays: 3,
    selectedPlaces: [
      {
        id: 'calangute-beach',
        name: 'Calangute Beach',
        category: 'Beach',
        latitude: 15.54,
        longitude: 73.75,
        rating: 4.5,
        estimatedDurationMinutes: 120,
        address: 'Calangute, Goa'
      },
      {
        id: 'fort-aguada',
        name: 'Fort Aguada',
        category: 'History',
        latitude: 15.49,
        longitude: 73.77,
        rating: 4.6,
        estimatedDurationMinutes: 90,
        address: 'Candolim, Goa'
      },
      {
        id: 'baga-beach',
        name: 'Baga Beach',
        category: 'Beach',
        latitude: 15.55,
        longitude: 73.75,
        rating: 4.4,
        estimatedDurationMinutes: 120,
        address: 'Baga, Goa'
      }
    ]
  };

  const startTime = Date.now();
  const generateResp = await fetch(`${API_BASE_URL}/api/trips/${tripId}/semi-ai/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(semiAiPayload)
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`Semi-AI response received in ${elapsed}s! Status: ${generateResp.status}`);

  if (generateResp.status === 200) {
    const result = await generateResp.json();
    console.log(`Summary: ${result.summary?.totalDays} days, ${result.summary?.scheduledPlaces} scheduled places`);
    console.log('✅ Semi-AI Regression Test PASS!');
  } else {
    const err = await generateResp.text();
    console.error('❌ Semi-AI failed:', err);
    process.exit(1);
  }
}

testSemiAiRegression();
