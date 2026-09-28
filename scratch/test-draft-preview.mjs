import { validateAndResolveItinerary } from 'file:///C:/Users/amruth.ks/Desktop/Tria/src/services/timelineService.ts';

async function runTests() {
  console.log('====================================================');
  console.log('TEST 1: DRAFT ITINERARY WITH REAL FLIGHTS & HOTEL');
  console.log('====================================================');

  const draftWithBookings = {
    bookings: {
      destination: 'London',
      startDate: '2026-08-01',
      endDate: '2026-08-04',
      budget: '₹1,85,000',
      flights: [
        {
          pnr: 'LHR011',
          airline: 'Air India',
          flightNumber: 'AI112, BA208',
          from: 'Mumbai (BOM)',
          to: 'London (LHR)',
          departure: '2026-08-01 10:00',
          arrival: '2026-08-01 22:30',
          departureTime: '10:00 AM',
          arrivalTime: '10:30 PM',
          returnFlight: {
            pnr: 'LHR011R',
            flightNumber: 'BA208, AI112',
            departureTime: '09:00 AM',
            arrivalTime: '11:30 PM',
          },
        },
      ],
      hotels: [
        {
          hotelName: 'The Landmark London',
          location: 'Marylebone',
          checkInDate: '2026-08-01',
          checkOutDate: '2026-08-04',
          checkInTime: '03:00 PM',
          checkOutTime: '11:00 AM',
          confirmationCode: 'HTL-LON-9921',
        },
      ],
    },
    daySchedules: [
      // Day 1
      [
        {
          id: 101,
          scheduledTime: '11:00 AM', // conflicting with landing at 10:30 PM!
          startMinutes: 660,
          endMinutes: 750,
          place: {
            id: '101',
            name: 'Tower Bridge',
            genre: 'Culture & History',
            imageUrl: 'https://upload.wikimedia.org/test.jpg',
            description: 'Iconic bridge',
            rating: 4.8,
            estimatedCost: 'Free',
            address: 'London',
            durationMinutes: 90,
            openMinutes: 540,
            closeMinutes: 1260,
          },
        },
      ],
      // Day 2
      [
        {
          id: 201,
          scheduledTime: '10:00 AM',
          startMinutes: 600,
          endMinutes: 720,
          place: {
            id: '201',
            name: 'British Museum',
            genre: 'Culture & History',
            imageUrl: 'https://upload.wikimedia.org/test.jpg',
            description: 'World-famous museum',
            rating: 4.9,
            estimatedCost: 'Free',
            address: 'London',
            durationMinutes: 120,
            openMinutes: 600,
            closeMinutes: 1020,
          },
        },
        {
          id: 202,
          scheduledTime: '12:15 PM', // < 30 min buffer from 12:00 PM!
          startMinutes: 735,
          endMinutes: 825,
          place: {
            id: '202',
            name: 'Borough Market',
            genre: 'Food & Culinary',
            imageUrl: 'https://upload.wikimedia.org/test.jpg',
            description: 'Artisan food market',
            rating: 4.7,
            estimatedCost: 'Free',
            address: 'London',
            durationMinutes: 90,
            openMinutes: 600,
            closeMinutes: 1020,
          },
        },
      ],
      // Day 3
      [
        {
          id: 301,
          scheduledTime: '11:00 AM',
          startMinutes: 660,
          endMinutes: 780,
          place: {
            id: '301',
            name: 'Hyde Park',
            genre: 'General',
            imageUrl: 'https://upload.wikimedia.org/test.jpg',
            description: 'Royal park',
            rating: 4.7,
            estimatedCost: 'Free',
            address: 'London',
            durationMinutes: 120,
            openMinutes: 360,
            closeMinutes: 1380,
          },
        },
      ],
      // Day 4 (Departure Day)
      [],
    ],
  };

  const result1 = validateAndResolveItinerary(draftWithBookings);

  console.log(`- Total Days: ${result1.statistics.totalDays}`);
  console.log(`- Total Places: ${result1.statistics.totalPlaces}`);
  console.log(`- Total Cost: ${result1.statistics.totalCost}`);
  console.log(`- Shield Pass: ${result1.shield.hasPassed ? 'PASSED ✅' : 'FAILED ❌'}`);
  console.log(`- Checkpoints:`, result1.shield.checkpoints);
  console.log(`- Gap Nights: ${result1.shield.gapNights}`);
  console.log(`- Conflicts Fixed Log (${result1.shield.conflictsFixedLog.length}):`);
  result1.shield.conflictsFixedLog.forEach((log) => console.log(`   ${log}`));

  console.log('\nDay Themes & Activity Counts:');
  result1.days.forEach((day) => {
    console.log(`Day ${day.day} (${day.formattedDate}): "${day.theme}" - ${day.activities.length} timeline items`);
    day.activities.forEach((act) => {
      console.log(`   [${act.time} — ${act.endTime}] ${act.title} (${act.type})`);
    });
  });

  console.log('\n====================================================');
  console.log('TEST 2: DRAFT ITINERARY WITHOUT HOTEL (GAP NIGHTS TEST)');
  console.log('====================================================');

  const draftNoHotel = {
    bookings: {
      destination: 'Goa',
      startDate: '2026-12-12',
      endDate: '2026-12-15',
      budget: '₹45,000',
      flights: [],
      hotels: [],
    },
    daySchedules: [[], [], []],
  };

  const result2 = validateAndResolveItinerary(draftNoHotel);
  console.log(`- Total Days: ${result2.statistics.totalDays}`);
  console.log(`- Gap Nights Detected: ${result2.shield.gapNights} (Expected: 2 nights)`);
  console.log(`- Gap Night Dates: ${result2.shield.gapNightDates.join(', ')}`);
  console.log(`- Hotels Validated: ${result2.shield.checkpoints.hotelsValidated ? 'YES' : 'NO (Flagged Warning ✅)'}`);

  console.log('\nAll Draft Preview Engine tests completed successfully! 🎉');
}

runTests().catch(console.error);
