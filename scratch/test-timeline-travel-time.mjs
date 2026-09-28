import { formatTravelTime, validateDayTimeline } from '../../../../../Desktop/Tria/src/services/timelineValidator.ts';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';

const API_BASE_URL = 'http://localhost:5013';

async function runTests() {
  console.log('====================================================');
  console.log('🧪 RUNNING MANUAL MODE TRAVEL TIME & TIMELINE TESTS');
  console.log('====================================================\n');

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

  // --- UNIT TEST 1: formatTravelTime ---
  console.log('--- Test Suite 1: formatTravelTime Helper ---');
  assert(formatTravelTime(15) === '15 min', '15 min format');
  assert(formatTravelTime(45) === '45 min', '45 min format');
  assert(formatTravelTime(60) === '1 hr', '60 min format');
  assert(formatTravelTime(90) === '1.5 hr', '90 min format');
  assert(formatTravelTime(120) === '2 hr', '120 min format');
  assert(formatTravelTime(150) === '2.5 hr', '150 min format');
  assert(formatTravelTime(undefined) === '', 'undefined returns empty');
  assert(formatTravelTime(0) === '', '0 returns empty');

  // --- UNIT TEST 2: Insufficient Travel Time Detection ---
  console.log('\n--- Test Suite 2: Insufficient Travel Time Conflict ---');
  // Activity A: 10:00 AM – 11:00 AM (600 - 660), travelTimeMinutes: 120 (2 hr)
  // Activity B: 11:30 AM – 12:30 PM (690 - 750)
  // Gap is only 30 min (690 - 660), but 120 min required!
  const itemsWithConflict = [
    {
      id: 'act-1',
      place: {
        id: 'place-1',
        name: 'Anjuna Beach',
        genre: 'Summer & Beach',
        durationMinutes: 60,
        openMinutes: 480, // 8:00 AM
        closeMinutes: 1200, // 8:00 PM
      },
      scheduledTime: '10:00 AM',
      endTime: '11:00 AM',
      startMinutes: 600,
      endMinutes: 660,
      travelTimeMinutes: 120, // 2 hr travel to next
    },
    {
      id: 'act-2',
      place: {
        id: 'place-2',
        name: 'Aguada Fort',
        genre: 'Culture & History',
        durationMinutes: 60,
        openMinutes: 480,
        closeMinutes: 1200,
      },
      scheduledTime: '11:30 AM',
      endTime: '12:30 PM',
      startMinutes: 690,
      endMinutes: 750,
    }
  ];

  const report1 = validateDayTimeline(itemsWithConflict);
  const act2Conflicts = report1.conflicts['act-2'] || [];
  const travelConflictFound = act2Conflicts.some(c => c.includes('Insufficient travel time: 2 hr travel required from "Anjuna Beach"'));
  assert(travelConflictFound, 'Flags Insufficient Travel Time: 2 hr required from Anjuna Beach (30 min gap)');
  assert(report1.hasErrors === true, 'Report hasErrors is true');

  // --- UNIT TEST 3: Resolved Travel Time ---
  console.log('\n--- Test Suite 3: Resolved Travel Time (Agent moves Fort to 1:00 PM) ---');
  // Activity A: 10:00 AM – 11:00 AM (600 - 660), travelTimeMinutes: 120
  // Activity B: 1:00 PM – 2:00 PM (780 - 840)
  // Gap is 120 min (780 - 660), exactly equals 120 min required!
  const itemsResolved = [
    {
      ...itemsWithConflict[0],
    },
    {
      ...itemsWithConflict[1],
      scheduledTime: '1:00 PM',
      endTime: '2:00 PM',
      startMinutes: 780,
      endMinutes: 840,
    }
  ];

  const report2 = validateDayTimeline(itemsResolved);
  const act2ResolvedConflicts = report2.conflicts['act-2'] || [];
  assert(act2ResolvedConflicts.length === 0, 'No travel conflicts when Fort starts at 1:00 PM');
  assert(report2.hasErrors === false, 'Report hasErrors is false');

  // --- UNIT TEST 4: No Arbitrary Commute Buffer When Travel Time Is Undefined ---
  console.log('\n--- Test Suite 4: No Invented Travel Time When Unspecified ---');
  // Activity A: 10:00 AM – 11:00 AM (600 - 660), travelTimeMinutes: undefined
  // Activity B: 11:10 AM – 12:10 PM (670 - 730) -> 10m gap
  // Engine should NOT invent a 30m warning!
  const itemsWithoutTravelTime = [
    {
      ...itemsWithConflict[0],
      travelTimeMinutes: undefined,
    },
    {
      ...itemsWithConflict[1],
      scheduledTime: '11:10 AM',
      endTime: '12:10 PM',
      startMinutes: 670,
      endMinutes: 730,
    }
  ];
  const report3 = validateDayTimeline(itemsWithoutTravelTime);
  const act2NoTravelConflicts = report3.conflicts['act-2'] || [];
  const hadInventedCommuteWarning = act2NoTravelConflicts.some(c => c.toLowerCase().includes('commute') || c.toLowerCase().includes('travel'));
  assert(!hadInventedCommuteWarning, 'Does not invent travel/commute warning when agent has not entered travel time');

  // --- UNIT TEST 5: Chronological Order Check ---
  console.log('\n--- Test Suite 5: Chronological Order Check ---');
  const itemsOutOfOrder = [
    {
      ...itemsWithConflict[0],
      scheduledTime: '2:00 PM',
      endTime: '3:00 PM',
      startMinutes: 840,
      endMinutes: 900,
    },
    {
      ...itemsWithConflict[1],
      scheduledTime: '10:00 AM',
      endTime: '11:00 AM',
      startMinutes: 600,
      endMinutes: 660,
    }
  ];
  const report4 = validateDayTimeline(itemsOutOfOrder);
  const orderConflict = (report4.conflicts['act-2'] || []).some(c => c.includes('Scheduled out of chronological order'));
  assert(orderConflict, 'Flags scheduled out of chronological order');

  // --- UNIT TEST 6: Overloaded Day Check (> 6 places) ---
  console.log('\n--- Test Suite 6: Overloaded Day Check (> 6 places) ---');
  const itemsOverloaded = [];
  for (let i = 0; i < 7; i++) {
    itemsOverloaded.push({
      id: `act-${i}`,
      place: {
        id: `place-${i}`,
        name: `Place ${i + 1}`,
        genre: 'General',
        durationMinutes: 45,
        openMinutes: 480,
        closeMinutes: 1320,
      },
      scheduledTime: `${9 + i}:00 AM`,
      endTime: `${9 + i}:45 AM`,
      startMinutes: 540 + (i * 60),
      endMinutes: 585 + (i * 60),
    });
  }
  const report5 = validateDayTimeline(itemsOverloaded);
  let overloadedFound = false;
  for (const cList of Object.values(report5.conflicts)) {
    if (cList.some(c => c.includes('Overloaded day: 7 activities scheduled'))) {
      overloadedFound = true;
      break;
    }
  }
  assert(overloadedFound, 'Flags Overloaded day: 7 activities scheduled (recommend max 4-6)');

  // --- INTEGRATION TEST: Backend Gemini AI Validation with TravelTimeMinutes ---
  console.log('\n--- Test Suite 7: Backend Gemini AI Validation API with Travel Time ---');
  try {
    const authResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
    });

    const authData = await authResp.json();
    const token = authData.access_token || authData.session?.access_token;
    if (!token) {
      console.error('Failed to get auth token for backend integration test');
      failed++;
    } else {
      console.log('  Authenticated with Supabase.');

      const payload = {
        destination: 'Goa',
        startDate: '2026-10-01',
        endDate: '2026-10-02',
        days: [
          {
            dayNumber: 1,
            date: '2026-10-01',
            title: 'North Goa Exploration',
            activities: [
              {
                title: 'Baga Beach',
                startTime: '10:00 AM',
                endTime: '11:00 AM',
                durationMinutes: 60,
                travelTimeMinutes: 120, // 2 hr travel specified by agent!
                category: 'Beach',
              },
              {
                title: 'Aguada Fort',
                startTime: '11:30 AM', // Only 30m after Baga Beach ends
                endTime: '12:30 PM',
                durationMinutes: 60,
                category: 'History',
              }
            ]
          }
        ]
      };

      console.log('  Sending POST /api/manual-mode/validate with travelTimeMinutes: 120...');
      const startTime = Date.now();
      const valResp = await fetch(`${API_BASE_URL}/api/manual-mode/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`  Response received in ${elapsed}s (Status: ${valResp.status})`);

      assert(valResp.status === 200, 'POST /api/manual-mode/validate returns 200 OK');

      const valData = await valResp.json();
      console.log('  Validation isValid:', valData.isValid);
      console.log('  Issues count:', (valData.issues || []).length);
      if (valData.issues && valData.issues.length > 0) {
        valData.issues.forEach((iss, idx) => {
          const dayNum = iss.day !== undefined ? iss.day : iss.dayNumber;
          const msg = iss.message || iss.description || '';
          console.log(`    [${idx + 1}] Day ${dayNum} - ${iss.type} (${iss.severity}): ${msg}`);
        });
      }

      // Look for travel time / commute issue reported by Gemini
      const hasTravelIssue = (valData.issues || []).some(iss => {
        const text = `${iss.type || ''} ${iss.message || ''} ${iss.description || ''}`.toLowerCase();
        return (
          text.includes('travel') ||
          text.includes('commute') ||
          text.includes('time') ||
          text.includes('baga') ||
          text.includes('aguada')
        );
      });
      assert(hasTravelIssue, 'Gemini AI detected travel/commute/timing conflict based on travelTimeMinutes');
    }
  } catch (err) {
    console.error('Integration test error:', err);
    failed++;
  }

  console.log('\n====================================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('====================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
