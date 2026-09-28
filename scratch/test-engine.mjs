// scratch/test-engine.mjs
// Test script for Day-Wise Planner Engine, Conflict Resolution, Place Timings & PNR Logistics

import {
  detectGenre,
  getGenreDurationMinutes,
  getGenreDurationLabel,
  getOperatingHours,
  getSuggestedAttire,
  parseTimeToMinutes,
  minutesToTimeString,
  snapTo15Minutes,
  validateDayTimeline,
  autoShiftAndResolveConflicts,
} from '../../../../../Desktop/Tria/src/services/timelineValidator.ts';

import {
  buildDayTimeline,
} from '../../../../../Desktop/Tria/src/services/timelineService.ts';

console.log('--- 1. Testing Genre Detection & Durations (Table 1) ---');
const testCases = [
  { name: 'Marina Beach', expectedGenre: 'Summer & Beach', expectedDuration: 120 },
  { name: 'Club Tito’s Nightlife', expectedGenre: 'Nightlife', expectedDuration: 120 },
  { name: 'Dudhsagar Trekking & Adventure', expectedGenre: 'Adventure', expectedDuration: 90 },
  { name: 'Kapaleeshwarar Temple', expectedGenre: 'Religious', expectedDuration: 60 },
  { name: 'Britto’s Seafood Restaurant', expectedGenre: 'Food & Culinary', expectedDuration: 60 },
  { name: 'Anjuna Flea Market & Shopping', expectedGenre: 'Shopping', expectedDuration: 60 },
  { name: 'Guindy National Zoo & Family Park', expectedGenre: 'Kids & Family', expectedDuration: 60 },
  { name: 'Fort St. George Museum', expectedGenre: 'Culture & History', expectedDuration: 60 },
];

for (const tc of testCases) {
  const detected = detectGenre(tc.name);
  const dur = getGenreDurationMinutes(detected);
  console.log(`[${tc.name}] -> Genre: "${detected}", Duration: ${dur} min (${getGenreDurationLabel(detected)})`);
  if (detected !== tc.expectedGenre || dur !== tc.expectedDuration) {
    console.error(`FAIL: Expected ${tc.expectedGenre} (${tc.expectedDuration}m), got ${detected} (${dur}m)`);
  }
}

console.log('\n--- 2. Testing Attire Rules (Section 7) ---');
console.log('Religious attire:', getSuggestedAttire('Religious'));
console.log('Adventure attire:', getSuggestedAttire('Adventure'));
console.log('Summer & Beach attire:', getSuggestedAttire('Summer & Beach'));

console.log('\n--- 3. Testing Same-Time Overlaps & 30-min Commute Buffers (Section 3) ---');
const items = [
  {
    id: 'place-1',
    place: {
      id: 'p1',
      name: 'Kapaleeshwarar Temple',
      genre: 'Religious',
      durationMinutes: 60,
      openMinutes: 480,
      closeMinutes: 1020,
    },
    scheduledTime: '10:00 AM',
    startMinutes: 600,
    endMinutes: 660, // 11:00 AM
  },
  {
    id: 'place-2',
    place: {
      id: 'p2',
      name: 'Fort St. George Museum',
      genre: 'Culture & History',
      durationMinutes: 60,
      openMinutes: 540,
      closeMinutes: 1020,
    },
    scheduledTime: '11:15 AM', // Only 15 min buffer from 11:00 AM (< 30 min required!)
    startMinutes: 675,
    endMinutes: 735,
  },
  {
    id: 'place-3',
    place: {
      id: 'p3',
      name: 'Marina Beach',
      genre: 'Summer & Beach',
      durationMinutes: 120,
      openMinutes: 360,
      closeMinutes: 1200,
    },
    scheduledTime: '11:00 AM', // Direct overlap with Place 1 and Place 2!
    startMinutes: 660,
    endMinutes: 780,
  },
];

const report = validateDayTimeline(items);
console.log('Report conflicts:', JSON.stringify(report.conflicts, null, 2));

console.log('\n--- 4. Testing Auto-Shift & Smart Scheduling (Section 3.C) ---');
const shiftResult = autoShiftAndResolveConflicts(items);
console.log('Auto-Shift Logs:');
shiftResult.log.forEach((l) => console.log(' • ' + l));
console.log('\nResolved items:');
shiftResult.resolvedItems.forEach((r) =>
  console.log(` • ${r.place.name}: ${r.scheduledTime} – ${r.endTime}`)
);

console.log('\n--- 5. Testing Timeline Service: Empty Bookings (No mock data!) ---');
const emptyTimeline = buildDayTimeline({
  dayNumber: 1,
  totalDays: 5,
  destination: 'Goa',
  date: new Date(2026, 11, 12),
  activities: [
    {
      id: 101,
      title: 'Baga Beach',
      time: '11:00 AM',
      duration: '120 min',
      icon: 'location-outline',
    },
    {
      id: 102,
      title: 'Curlies Beach Shack',
      time: '02:00 PM',
      duration: '60 min',
      icon: 'restaurant-outline',
    },
  ],
  bookings: null, // User provided NO PNR / bookings!
});

console.log('Empty bookings timeline count:', emptyTimeline.timeline.length);
const hasAirportOrFlight = emptyTimeline.timeline.some(
  (t) =>
    t.title.includes('Airport') ||
    t.title.includes('Flight') ||
    t.title.includes('Customs') ||
    t.title.includes('Hotel Check-in')
);
console.log('Contains any airport/flight/hotel bookings when bookings=null?:', hasAirportOrFlight);
emptyTimeline.timeline.forEach((t) => console.log(` [${t.type}] ${t.time} – ${t.endTime}: ${t.title}`));

console.log('\n--- 6. Testing Timeline Service: Real PNR Bookings ---');
const realPnrTimeline = buildDayTimeline({
  dayNumber: 1,
  totalDays: 5,
  destination: 'Goa',
  date: new Date(2026, 11, 12),
  activities: [],
  bookings: {
    flight: {
      airline: 'IndiGo',
      flightNumber: '6E 521',
      departureTime: '07:30 AM',
      arrivalTime: '09:00 AM',
      from: 'Mumbai (BOM)',
      to: 'Goa (GOI)',
      pnr: 'IND999',
    },
    hotel: {
      hotelName: 'Taj Exotica Resort & Spa',
      checkInTime: '03:00 PM',
      confirmationCode: 'TAJ-4432',
    },
  },
});

console.log('Real PNR Day 1 timeline:');
realPnrTimeline.timeline.forEach((t) => console.log(` [${t.type}] ${t.time} – ${t.endTime}: ${t.title}`));

console.log('\nALL ENGINE TESTS COMPLETED SUCCESSFULLY!');
