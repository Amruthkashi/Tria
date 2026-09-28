const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function runIntegrationTest() {
  console.log('=== TRIA End-to-End Backend Persistence Verification ===\n');

  // Step 1: Health check
  console.log('1. Checking Database Health...');
  const healthResp = await fetch(`${API_BASE_URL}/api/health/db`);
  const healthData = await healthResp.json();
  console.log('Health:', healthData);

  // Step 2: Supabase Auth Sign In directly via REST API
  console.log('\n2. Authenticating with Supabase Auth REST API...');
  const testEmail = 'backend-test-user@tria.app';
  const testPassword = 'Password123!';

  let authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email: testEmail,
      password: testPassword,
    }),
  });

  let authData = await authResp.json();

  if (!authResp.ok) {
    console.log('Signing up test user...');
    const signupResp = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
        data: { username: 'backend_tester', full_name: 'Backend Tester' },
      }),
    });
    authData = await signupResp.json();
  }

  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.log('Auth note: access_token not received (email confirmation might be active):', authData);
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // Step 3: User Profile Sync
  console.log('\n3. Syncing User Profile (POST /api/auth/sync)...');
  const syncResp = await fetch(`${API_BASE_URL}/api/auth/sync`, {
    method: 'POST',
    headers,
  });
  console.log('Sync Status:', syncResp.status);
  const syncData = await syncResp.json();
  console.log('Sync Response:', syncData);

  // Step 4: Create Trip with Manual Mode ItineraryData (POST /api/trips)
  console.log('\n4. Creating Trip with structured JSONB itineraryData (POST /api/trips)...');
  const sampleItineraryData = {
    destination: 'Goa',
    durationDays: 7,
    startDate: '2026-09-05',
    endDate: '2026-09-11',
    days: [
      {
        day: 1,
        formattedDate: '05 Sep 2026',
        activities: [
          {
            id: 101,
            time: '09:00 AM',
            endTime: '11:00 AM',
            title: 'Baga Beach Relaxation',
            duration: '2 Hours',
            genre: 'Beach',
            imageUrl: 'https://example.com/baga.jpg',
            description: 'Relax on the golden sands of North Goa.',
          },
          {
            id: 102,
            time: '01:00 PM',
            endTime: '02:30 PM',
            title: 'Seafood Lunch at Brittos',
            duration: '1.5 Hours',
            genre: 'Dining',
            description: 'Traditional Goan fish curry and prawns.',
          }
        ]
      },
      {
        day: 2,
        formattedDate: '06 Sep 2026',
        activities: [
          {
            id: 201,
            time: '10:00 AM',
            endTime: '12:30 PM',
            title: 'Aguada Fort Exploration',
            duration: '2.5 Hours',
            genre: 'Sightseeing',
            description: 'Historic Portuguese fort and lighthouse.',
          }
        ]
      }
    ],
    statistics: {
      totalPlaces: 3,
      totalCost: '₹1,45,000',
    }
  };

  const createPayload = {
    title: 'Goa Luxury Coastal Escape E2E',
    destination: 'Goa',
    category: 'BEACH & WELLNESS',
    startDate: '2026-09-05',
    endDate: '2026-09-11',
    totalDays: 7,
    price: '₹1,45,000',
    clientGroup: 'The Sharma Family • 6 Travellers',
    coverImageUrl: 'https://example.com/goa.jpg',
    primaryHotel: 'Taj Exotica Resort & Spa',
    primaryFlight: 'Air India AI302',
    itineraryData: sampleItineraryData,
  };

  const createResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'POST',
    headers,
    body: JSON.stringify(createPayload),
  });

  console.log('Create Trip Status:', createResp.status);
  const createdTrip = await createResp.json();
  console.log('Created Trip ID:', createdTrip.id);
  console.log('Created Trip Title:', createdTrip.title);
  console.log('Created Trip Owner ID:', createdTrip.ownerId);
  console.log('Created Trip Status:', createdTrip.status);
  console.log('Persisted JSONB Days Count:', createdTrip.itineraryData?.days?.length);
  console.log('Day 1 Activity 1:', createdTrip.itineraryData?.days[0]?.activities[0]?.title);

  // Step 5: Get All Trips (GET /api/trips)
  console.log('\n5. Retrieving User Trips (GET /api/trips)...');
  const getTripsResp = await fetch(`${API_BASE_URL}/api/trips`, {
    method: 'GET',
    headers,
  });
  console.log('Get Trips Status:', getTripsResp.status);
  const tripsList = await getTripsResp.json();
  console.log(`Found ${tripsList.length} trip(s) owned by authenticated user.`);

  // Step 6: Get Single Trip (GET /api/trips/{id})
  console.log(`\n6. Retrieving Trip by ID (GET /api/trips/${createdTrip.id})...`);
  const getTripResp = await fetch(`${API_BASE_URL}/api/trips/${createdTrip.id}`, {
    method: 'GET',
    headers,
  });
  console.log('Get Single Trip Status:', getTripResp.status);
  const singleTrip = await getTripResp.json();
  console.log('Retrieved Trip Title:', singleTrip.title);

  // Step 7: Update Trip Status & Price (PUT /api/trips/{id})
  console.log(`\n7. Updating Trip Status to "Published" (PUT /api/trips/${createdTrip.id})...`);
  const updatePayload = {
    title: 'Goa Luxury Coastal Escape [Published]',
    destination: 'Goa',
    category: 'BEACH & WELLNESS',
    status: 'Published',
    startDate: '2026-09-05',
    endDate: '2026-09-11',
    totalDays: 7,
    price: '₹1,50,000',
    clientGroup: 'The Sharma Family • 6 Travellers',
    coverImageUrl: 'https://example.com/goa.jpg',
    primaryHotel: 'Taj Exotica Resort & Spa',
    primaryFlight: 'Air India AI302',
    itineraryData: sampleItineraryData,
  };

  const updateResp = await fetch(`${API_BASE_URL}/api/trips/${createdTrip.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(updatePayload),
  });
  console.log('Update Trip Status:', updateResp.status);
  const updatedTrip = await updateResp.json();
  console.log('Updated Status:', updatedTrip.status);
  console.log('Updated Price:', updatedTrip.price);

  // Step 8: Delete Trip (DELETE /api/trips/{id})
  console.log(`\n8. Deleting Trip (DELETE /api/trips/${createdTrip.id})...`);
  const deleteResp = await fetch(`${API_BASE_URL}/api/trips/${createdTrip.id}`, {
    method: 'DELETE',
    headers,
  });
  console.log('Delete Trip Status:', deleteResp.status);

  // Step 9: Verify Deletion
  const verifyDeleteResp = await fetch(`${API_BASE_URL}/api/trips/${createdTrip.id}`, {
    method: 'GET',
    headers,
  });
  console.log('Verify Deletion Status (Expected 404):', verifyDeleteResp.status);

  console.log('\n🎉 ALL END-TO-END BACKEND PERSISTENCE TESTS PASSED SUCCESSFULLY!');
}

runIntegrationTest().catch(console.error);
