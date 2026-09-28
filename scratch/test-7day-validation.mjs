const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function test7DayValidation() {
  console.log('=== Testing 7-Day Manual Itinerary Validation Timing ===\n');

  // 1. Authenticate with Supabase
  const testEmail = 'backend-test-user@tria.app';
  const testPassword = 'Password123!';

  const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });

  const authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.error('Failed to get auth token');
    return;
  }

  // 2. Build full 7-day payload typical of Manual Mode
  const days = [];
  const places = [
    'Calangute Beach', 'Fort Aguada', 'Baga Beach', 'Anjuna Flea Market',
    'Chapora Fort', 'Basilica of Bom Jesus', 'Dudhsagar Falls', 'Mangueshi Temple',
    'Vagator Beach', 'Tito\'s Lane', 'Sinquerim Beach', 'Fontainhas Latin Quarter',
    'Church of Our Lady of Immaculate Conception', 'Miramar Beach', 'Dona Paula Viewpoint',
    'Palolem Beach', 'Cabo de Rama Fort', 'Colva Beach', 'Se Cathedral', 'Reis Magos Fort'
  ];

  let pIdx = 0;
  for (let d = 1; d <= 7; d++) {
    const dayActs = [];
    const p1 = places[pIdx++ % places.length];
    const p2 = places[pIdx++ % places.length];
    const p3 = places[pIdx++ % places.length];

    dayActs.push({
      title: p1,
      startTime: '09:30',
      endTime: '11:30',
      durationMinutes: 120,
      latitude: 15.54,
      longitude: 73.75,
      openTime: '08:00',
      closeTime: '20:00',
      category: 'Beach'
    });
    dayActs.push({
      title: p2,
      startTime: '11:45', // tight 15m gap
      endTime: '13:30',
      durationMinutes: 105,
      latitude: 15.49,
      longitude: 73.77,
      openTime: '09:00',
      closeTime: '17:30',
      category: 'History'
    });
    dayActs.push({
      title: p3,
      startTime: '15:00',
      endTime: '18:00',
      durationMinutes: 180,
      latitude: 15.60,
      longitude: 73.74,
      openTime: '06:00',
      closeTime: '22:00',
      category: 'Sightseeing'
    });

    days.push({
      dayNumber: d,
      date: `2026-10-0${d}`,
      activities: dayActs
    });
  }

  const payload = {
    destination: 'Goa',
    numberOfDays: 7,
    startDate: '2026-10-01',
    endDate: '2026-10-07',
    days,
    flights: [
      {
        type: 'Outbound',
        airline: 'IndiGo',
        flightNumber: '6E 521',
        departureAirport: 'BOM',
        arrivalAirport: 'GOI',
        departureTime: '06:30',
        arrivalTime: '07:45'
      },
      {
        type: 'Return',
        airline: 'IndiGo',
        flightNumber: '6E 522',
        departureAirport: 'GOI',
        arrivalAirport: 'BOM',
        departureTime: '20:30',
        arrivalTime: '21:45'
      }
    ],
    hotel: {
      name: 'Taj Holiday Village Resort',
      location: 'Candolim, Goa',
      checkInTime: '14:00',
      checkOutTime: '11:00'
    }
  };

  const payloadJson = JSON.stringify(payload);
  console.log(`Payload size: ${(payloadJson.length / 1024).toFixed(2)} KB`);

  console.log('Sending request to POST /api/manual-mode/validate...');
  const startTime = Date.now();

  try {
    const resp = await fetch(`${API_BASE_URL}/api/manual-mode/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: payloadJson
    });

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`Response received in ${elapsed}s! Status: ${resp.status}`);

    const result = await resp.json();
    console.log('Summary:', result.summary || result);
    console.log('Issues found count:', result.issues?.length ?? 0);
  } catch (err) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    console.error(`Request failed after ${elapsed}s:`, err);
  }
}

test7DayValidation();
