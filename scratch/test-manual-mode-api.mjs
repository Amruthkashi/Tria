const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function testManualModeEndpoints() {
  console.log('=== Manual Mode AI Validation & Fix API Tests ===\n');

  // 1. Unauthenticated test (expect 401)
  console.log('Test 1: Unauthenticated POST /api/manual-mode/validate (expect 401)...');
  const unauthResp = await fetch(`${API_BASE_URL}/api/manual-mode/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination: 'Goa', numberOfDays: 2, days: [] })
  });
  console.log(`Result: HTTP ${unauthResp.status} ${unauthResp.status === 401 ? '✅ PASS' : '❌ FAIL'}`);

  // 2. Authenticate with Supabase
  console.log('\nAuthenticating with Supabase...');
  const testEmail = 'backend-test-user@tria.app';
  const testPassword = 'Password123!';

  let authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });

  let authData = await authResp.json();
  const token = authData.access_token || authData.session?.access_token;
  if (!token) {
    console.error('Failed to get auth token:', authData);
    process.exit(1);
  }
  console.log('Authentication successful!');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  // 3. Invalid payload test (empty days, expect 400)
  console.log('\nTest 2: Authenticated POST /api/manual-mode/validate with empty days (expect 400)...');
  const invalidResp = await fetch(`${API_BASE_URL}/api/manual-mode/validate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ destination: 'Goa', numberOfDays: 1, days: [] })
  });
  console.log(`Result: HTTP ${invalidResp.status} ${invalidResp.status === 400 ? '✅ PASS' : '❌ FAIL'}`);

  // 4. Valid payload test with a conflict (expect 200 with issues)
  console.log('\nTest 3: Authenticated POST /api/manual-mode/validate with overlapping activities (expect 200)...');
  const validPayload = {
    destination: 'Goa',
    numberOfDays: 2,
    startDate: '2026-10-01',
    endDate: '2026-10-02',
    days: [
      {
        dayNumber: 1,
        date: '2026-10-01',
        activities: [
          {
            title: 'Calangute Beach',
            startTime: '10:00',
            endTime: '12:00',
            durationMinutes: 120,
            category: 'Beach'
          },
          {
            title: 'Fort Aguada',
            startTime: '11:30', // Overlaps with Calangute Beach!
            endTime: '13:00',
            durationMinutes: 90,
            category: 'History'
          }
        ]
      },
      {
        dayNumber: 2,
        date: '2026-10-02',
        activities: [
          {
            title: 'Anjuna Flea Market',
            startTime: '10:00',
            endTime: '13:00',
            durationMinutes: 180,
            category: 'Shopping'
          }
        ]
      }
    ]
  };

  const validateResp = await fetch(`${API_BASE_URL}/api/manual-mode/validate`, {
    method: 'POST',
    headers,
    body: JSON.stringify(validPayload)
  });
  console.log(`Validation HTTP Status: ${validateResp.status}`);
  const validateResult = await validateResp.json();
  console.log('Validation Result:', JSON.stringify(validateResult, null, 2));

  if (validateResp.status === 200 && validateResult.issues) {
    console.log('✅ Validation endpoint PASS!');
  } else {
    console.log('❌ Validation endpoint FAIL');
  }

  // 5. Test AI fix endpoint (expect 200 with resolved days)
  console.log('\nTest 4: Authenticated POST /api/manual-mode/fix with issues (expect 200)...');
  const fixPayload = {
    ...validPayload,
    issues: validateResult.issues || [
      {
        day: 1,
        severity: 'Error',
        activity: 'Calangute Beach',
        nextActivity: 'Fort Aguada',
        type: 'overlapping_activities',
        message: 'Calangute Beach overlaps with Fort Aguada on Day 1.'
      }
    ]
  };

  const fixResp = await fetch(`${API_BASE_URL}/api/manual-mode/fix`, {
    method: 'POST',
    headers,
    body: JSON.stringify(fixPayload)
  });
  console.log(`Fix HTTP Status: ${fixResp.status}`);
  const fixResult = await fixResp.json();
  console.log('Fix Result:', JSON.stringify(fixResult, null, 2));

  if (fixResp.status === 200 && fixResult.days && fixResult.days.length > 0) {
    console.log('✅ Fix endpoint PASS!');
  } else {
    console.log('❌ Fix endpoint FAIL');
  }
}

testManualModeEndpoints().catch(console.error);
