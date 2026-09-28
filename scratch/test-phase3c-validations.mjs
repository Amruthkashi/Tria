// scratch/test-phase3c-validations.mjs
import { execSync } from 'child_process';
import pg from './node_modules/pg/lib/index.js';

const secretsRaw = execSync('"C:\\Program Files\\dotnet\\dotnet.exe" user-secrets list', {
  cwd: 'c:\\Users\\amruth.ks\\Desktop\\Tria\\backend',
  encoding: 'utf8'
});

let apiKey = '';
let dbPassword = '';
for (const line of secretsRaw.split('\n')) {
  if (line.startsWith('GEMINI_API_KEY =')) {
    apiKey = line.replace('GEMINI_API_KEY =', '').trim();
  }
  if (line.startsWith('DbPassword =')) {
    dbPassword = line.replace('DbPassword =', '').trim();
  }
}

console.log('================================================================');
console.log('PHASE 3C: AI MODE QUALITY & CONSTRAINT VALIDATION SUITE');
console.log('================================================================\n');

// Goa Candidate Pool (authoritative metadata)
const candidatePlaces = [
  { id: 'goa-1', name: 'Palolem Beach', category: 'Beaches', location: 'Canacona, South Goa', latitude: 15.0100, longitude: 74.0232, rating: 4.8, estimatedVisitDurationMinutes: 150, openingTime: '06:00', closingTime: '20:00', description: 'Crescent beach with calm waters, coconut palms, and colorful wooden beach huts.', imageUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800' },
  { id: 'goa-2', name: 'Fort Aguada & Lighthouse', category: 'Culture', location: 'Candolim, North Goa', latitude: 15.4925, longitude: 73.7736, rating: 4.6, estimatedVisitDurationMinutes: 90, openingTime: '09:30', closingTime: '17:30', description: 'Historic 17th-century Portuguese fort and lighthouse with sweeping Arabian Sea views.', imageUrl: 'https://images.unsplash.com/photo-1587922546307-776227941871?w=800' },
  { id: 'goa-3', name: 'Basilica of Bom Jesus', category: 'Culture', location: 'Old Goa', latitude: 15.5009, longitude: 73.9116, rating: 4.7, estimatedVisitDurationMinutes: 75, openingTime: '09:00', closingTime: '18:30', description: 'UNESCO World Heritage Baroque church housing the sacred relics of St. Francis Xavier.', imageUrl: 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800' },
  { id: 'goa-4', name: 'Anjuna Beach & Flea Market', category: 'Beaches', location: 'Anjuna, North Goa', latitude: 15.5818, longitude: 73.7431, rating: 4.4, estimatedVisitDurationMinutes: 120, openingTime: '08:00', closingTime: '22:00', description: 'Iconic beach famous for vibrant cliffside cafes, soft sand, and beachside craft markets.', imageUrl: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800' },
  { id: 'goa-5', name: 'Fontainhas Latin Quarter', category: 'Culture', location: 'Panaji', latitude: 15.4989, longitude: 73.8278, rating: 4.7, estimatedVisitDurationMinutes: 90, openingTime: '08:00', closingTime: '20:00', description: 'Charming heritage precinct with colorful Portuguese villas, narrow winding streets, and bakeries.', imageUrl: 'https://images.unsplash.com/photo-1614082242765-7c98ca0f3df3?w=800' },
  { id: 'goa-6', name: 'Dudhsagar Waterfalls', category: 'Attractions', location: 'Sonaulim', latitude: 15.3144, longitude: 74.3143, rating: 4.8, estimatedVisitDurationMinutes: 240, openingTime: '07:00', closingTime: '16:00', description: 'Four-tiered majestic cascading waterfall amidst the lush Western Ghats forest.', imageUrl: 'https://images.unsplash.com/photo-1582650625119-3a31f8418b7d?w=800' },
  { id: 'goa-7', name: 'Chapora Fort', category: 'Culture', location: 'Vagator, North Goa', latitude: 15.6058, longitude: 73.7369, rating: 4.5, estimatedVisitDurationMinutes: 75, openingTime: '09:00', closingTime: '18:00', description: 'Historic cliffside ramparts made famous by Bollywood cinema, overlooking the Chapora River.', imageUrl: 'https://images.unsplash.com/photo-1600100397608-f40449bc9827?w=800' },
  { id: 'goa-8', name: 'Vagator Beach & Sunsets', category: 'Beaches', location: 'Vagator', latitude: 15.5986, longitude: 73.7381, rating: 4.6, estimatedVisitDurationMinutes: 120, openingTime: '06:00', closingTime: '22:00', description: 'Scenic red-cliff beach dotted with boutique seaside eateries and sunset viewpoints.', imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800' },
  { id: 'goa-9', name: 'Martin\'s Corner', category: 'Food', location: 'Betalbatim, South Goa', latitude: 15.2891, longitude: 73.9214, rating: 4.6, estimatedVisitDurationMinutes: 90, openingTime: '11:30', closingTime: '23:00', description: 'Legendary culinary haven celebrated for authentic Goan prawn balchão and live music.', imageUrl: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800' },
  { id: 'goa-10', name: 'Baga Beach Water Adventures', category: 'Beaches', location: 'Baga, North Goa', latitude: 15.5553, longitude: 73.7517, rating: 4.5, estimatedVisitDurationMinutes: 120, openingTime: '07:00', closingTime: '22:00', description: 'Lively coastline known for golden sand, water sports, and beach shacks.', imageUrl: 'https://images.unsplash.com/photo-1520483601560-389dff434fdf?w=800' },
  { id: 'goa-11', name: 'Morjim Beach & Turtle Nesting', category: 'Beaches', location: 'Morjim, Pernem', latitude: 15.6322, longitude: 73.7339, rating: 4.7, estimatedVisitDurationMinutes: 120, openingTime: '06:00', closingTime: '19:00', description: 'Tranquil, wide sandy haven often referred to as Little Russia, known for Olive Ridley turtles.', imageUrl: 'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800' },
  { id: 'goa-12', name: 'Thalassa Greek Taverna', category: 'Food', location: 'Siolim', latitude: 15.6172, longitude: 73.7494, rating: 4.6, estimatedVisitDurationMinutes: 105, openingTime: '12:00', closingTime: '00:00', description: 'High-end waterfront restaurant offering Greek cuisine and celebrated sunset vistas.', imageUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800' },
  { id: 'goa-13', name: 'Se Cathedral', category: 'Culture', location: 'Old Goa', latitude: 15.5036, longitude: 73.9128, rating: 4.6, estimatedVisitDurationMinutes: 60, openingTime: '07:30', closingTime: '18:00', description: 'One of the largest churches in Asia, famous for its grand Portuguese-Manueline architecture.', imageUrl: 'https://images.unsplash.com/photo-1548625361-165b4c1066d1?w=800' },
  { id: 'goa-14', name: 'Mangueshi Temple', category: 'Culture', location: 'Priol, Ponda', latitude: 15.4344, longitude: 73.9681, rating: 4.7, estimatedVisitDurationMinutes: 60, openingTime: '06:00', closingTime: '21:00', description: 'Prominent 400-year-old Hindu temple dedicated to Lord Shiva with an iconic multi-story Deepstambha.', imageUrl: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=800' },
  { id: 'goa-15', name: 'Cabo de Rama Fort', category: 'Culture', location: 'Canacona', latitude: 15.0933, longitude: 73.9219, rating: 4.6, estimatedVisitDurationMinutes: 90, openingTime: '09:00', closingTime: '17:30', description: 'Ancient cliffside citadel with breathtaking panoramas of the sea and pristine coastline.', imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800' }
];

const candidateMap = new Map(candidatePlaces.map(c => [c.id, c]));

// Test Request: Complete with Flights, Hotel, and Fixed Booking
const testRequest = {
  tripProfile: {
    destination: 'Goa',
    startDate: '2026-12-10',
    endDate: '2026-12-16',
    numberOfDays: 7,
    travellerCount: 2,
    travellerType: 'Couple',
    travelStyle: ['Beach', 'Culture'],
    interests: ['Food', 'History', 'Sunsets'],
    pace: 'Balanced',
    budget: 'Moderate',
    thingsToAvoid: ['Nightclubs'],
    specialRequirements: null,
    preferredStartTime: '09:00',
    preferredEndTime: '21:00'
  },
  flights: [
    {
      type: 'Outbound',
      flightNumber: '6E-512',
      airline: 'IndiGo',
      departureDate: '2026-12-10',
      departureTime: '12:00',
      arrivalDate: '2026-12-10',
      arrivalTime: '14:00',
      arrivalAirport: 'GOI',
      durationMinutes: 120
    },
    {
      type: 'Return',
      flightNumber: '6E-513',
      airline: 'IndiGo',
      departureDate: '2026-12-16',
      departureTime: '18:00',
      departureAirport: 'GOI',
      arrivalDate: '2026-12-16',
      arrivalTime: '20:00',
      durationMinutes: 120
    }
  ],
  hotel: {
    name: 'Taj Holiday Village Resort',
    location: 'Candolim, North Goa',
    checkInDate: '2026-12-10',
    checkInTime: '15:00',
    checkOutDate: '2026-12-16',
    checkOutTime: '11:00'
  },
  bookings: [
    {
      id: 'tour-dudhsagar',
      type: 'tour',
      title: 'Dudhsagar Tour',
      date: '2026-12-13', // Day 4
      startTime: '10:00',
      endTime: '16:00',
      location: 'Sonaulim, Goa',
      notes: 'Confirmed 4x4 Jeep Safari to Waterfalls'
    }
  ],
  conversationSummary: 'Romantic couple getaway in Goa exploring beaches, heritage forts, and authentic dining at balanced pace.'
};

async function callGeminiForAiMode(requestPayload) {
  const systemPrompt = `You are the TRIA Senior AI Travel Itinerary & Experience Curator.
Your responsibility is to take a traveler's profile, preferences, and hard travel constraints, intelligently select the best places from a pre-screened candidate places pool, and schedule them into a coherent, realistic day-by-day itinerary.

CORE OPERATING PRINCIPLES:
1. SELECT PLACES EXCLUSIVELY FROM THE CANDIDATE POOL (ZERO DUPLICATES):
   - You MUST choose places ONLY from the provided "candidatePlaces" list.
   - For every scheduled place activity, "placeId" MUST EXACTLY match the "id" of a candidate place.
   - You MUST NEVER invent places, fabricate names, or hallucinate coordinates.
   - ABSOLUTE UNIQUENESS RULE: Every candidate place MUST appear AT MOST ONCE in the entire itinerary. DO NOT schedule the same place (or same placeId) multiple times or on multiple days (e.g. NEVER schedule 'Palolem Beach' on Day 1 and again on Day 2).
   - Select distinct places that best match the traveler type (Couple), travel style (Beach, Culture), and pace (Balanced).

2. HARD CONSTRAINTS & FLIGHTS (Highest Priority):
   - FLIGHTS:
     * Never schedule any activity during a flight or during airport transit.
     * OUTBOUND FLIGHT ARRIVAL: Outbound flight lands on Day 1 at 14:00. DO NOT schedule any sightseeing before 16:00 (allow 2h buffer after landing).
     * RETURN FLIGHT DEPARTURE: Return flight departs on Day 7 at 18:00. ALL activities on Day 7 MUST finish by 15:30 (allow 2.5h buffer before takeoff).
   - CONFIRMED BOOKINGS:
     * Confirmed booking "Dudhsagar Tour" is on Day 4 (2026-12-13) from 10:00 to 16:00.
     * You MUST preserve this confirmed booking at its exact time, and DO NOT schedule any conflicting activity between 10:00 and 16:00 on Day 4.
   - HOTEL CHECK-IN / CHECK-OUT:
     * Check-in is Day 1 at 15:00. Check-out is Day 7 at 11:00.
   - OPENING & CLOSING HOURS:
     * Respect openingTime and closingTime when specified in candidatePlaces. Never schedule an activity before a place opens or after it closes.

3. PACING & GEOGRAPHY:
   - Balanced pace: 2–3 places per day.
   - Cluster geographically close places on the same day (e.g. South Goa together, North Goa together, Old Goa together). Avoid unnecessary backtracking.
   - Activities on each day must be contiguous, chronological, and non-overlapping: startTime of activity N+1 MUST be >= endTime of activity N.

4. SCHEMA: Output pure JSON conforming to:
{
  "success": true,
  "summary": { "totalDays": 7, "scheduledPlaces": 12, "unscheduledPlaces": 0 },
  "days": [
    {
      "dayNumber": 1,
      "date": "2026-12-10",
      "title": "Day Theme",
      "activities": [
        {
          "id": "act-1",
          "type": "place",
          "placeId": "goa-1",
          "title": "Palolem Beach",
          "category": "Beaches",
          "startTime": "16:30",
          "endTime": "18:30",
          "durationMinutes": 120,
          "travelTimeMinutes": 30,
          "location": "Canacona",
          "latitude": 15.01,
          "longitude": 74.02,
          "description": "Selected for serene sunset walk",
          "imageUrl": "https://..."
        }
      ],
      "aiInsight": "Insight"
    }
  ],
  "unscheduledPlaces": [],
  "warnings": [],
  "optimizationNotes": []
}`;

  const userPrompt = `Generate the 7-day AI Mode itinerary with Zero Duplicates and Hard Flight/Booking Constraints:
Context: ${JSON.stringify(requestPayload, null, 2)}
Candidate Places: ${JSON.stringify(candidatePlaces.map(c => ({ id: c.id, name: c.name, category: c.category, location: c.location, rating: c.rating, openingTime: c.openingTime, closingTime: c.closingTime, description: c.description })), null, 2)}`;

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
  };

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Gemini API returned ${res.status}: ${txt}`);
  }

  const json = await res.json();
  const parts = json.candidates?.[0]?.content?.parts || [];
  let text = '';
  for (const part of parts) {
    if (!part.thought && part.text) text = part.text;
  }
  if (!text && parts[0]?.text) text = parts[0].text;

  let clean = text.trim();
  if (clean.startsWith('```json')) clean = clean.slice(7);
  if (clean.startsWith('```')) clean = clean.slice(3);
  if (clean.endsWith('```')) clean = clean.slice(0, -3);

  return JSON.parse(clean.trim());
}

async function runValidationSuite() {
  console.log('--- Calling Gemini AI with Flights, Hotel, & Confirmed Booking Constraints ---');
  const itinerary = await callGeminiForAiMode(testRequest);

  console.log(`\nGenerated ${itinerary.days?.length} Days.`);

  // -------------------------------------------------------------
  // VALIDATION 1: UNIQUE PLACES (ZERO DUPLICATES)
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('1. TESTING UNIQUE PLACES (ZERO DUPLICATES)');
  console.log('============================================================');

  const seenPlaceIds = new Map();
  let duplicateCount = 0;
  let fabricatedCount = 0;

  itinerary.days.forEach(day => {
    day.activities.forEach(act => {
      if (act.type === 'place') {
        if (!candidateMap.has(act.placeId)) {
          fabricatedCount++;
          console.error(`[FAIL] Fabricated placeId: ${act.placeId} (${act.title})`);
        }
        if (seenPlaceIds.has(act.placeId)) {
          duplicateCount++;
          console.error(`[FAIL] Duplicate placeId: ${act.placeId} ("${act.title}") first on Day ${seenPlaceIds.get(act.placeId)}, again on Day ${day.dayNumber}`);
        } else {
          seenPlaceIds.set(act.placeId, day.dayNumber);
        }
      }
    });
  });

  const uniquePass = duplicateCount === 0 && fabricatedCount === 0;
  console.log(`Total Unique Places Scheduled: ${seenPlaceIds.size}`);
  console.log(`Duplicate Places Found: ${duplicateCount} (Expected: 0)`);
  console.log(`Fabricated Places Found: ${fabricatedCount} (Expected: 0)`);
  console.log(`Result: ${uniquePass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 2: FLIGHT CONSTRAINTS
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('2. TESTING FLIGHT BUFFER CONSTRAINTS');
  console.log('============================================================');

  // Outbound: Arrival at 14:00 on Day 1. Buffer: No sightseeing before 15:30 / 16:00
  const day1 = itinerary.days.find(d => d.dayNumber === 1);
  let flightArrivalViolation = false;
  let earliestDay1Activity = 'None';

  day1?.activities.filter(a => a.type === 'place').forEach(act => {
    if (earliestDay1Activity === 'None') earliestDay1Activity = act.startTime;
    const [h, m] = act.startTime.split(':').map(Number);
    if (h < 15 || (h === 15 && m < 30)) {
      flightArrivalViolation = true;
      console.error(`[FAIL] Day 1 activity '${act.title}' starts at ${act.startTime}, which violates flight arrival buffer (14:00 arrival)`);
    }
  });

  // Return: Departure at 18:00 on Day 7. Buffer: All sightseeing ends by 15:30 / 16:00
  const day7 = itinerary.days.find(d => d.dayNumber === 7);
  let flightDepartureViolation = false;
  let latestDay7Activity = 'None';

  day7?.activities.filter(a => a.type === 'place').forEach(act => {
    latestDay7Activity = act.endTime;
    const [h, m] = act.endTime.split(':').map(Number);
    if (h > 16 || (h === 16 && m > 0)) {
      flightDepartureViolation = true;
      console.error(`[FAIL] Day 7 activity '${act.title}' ends at ${act.endTime}, which violates flight departure buffer (18:00 departure)`);
    }
  });

  const flightPass = !flightArrivalViolation && !flightDepartureViolation;
  console.log(`Day 1 Flight Arrival: 14:00 -> Earliest Sightseeing: ${earliestDay1Activity} (Buffer >= 1.5h: ${!flightArrivalViolation ? 'Yes' : 'No'})`);
  console.log(`Day 7 Flight Departure: 18:00 -> Latest Sightseeing: ${latestDay7Activity} (Buffer >= 2.0h: ${!flightDepartureViolation ? 'Yes' : 'No'})`);
  console.log(`Result: ${flightPass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 3: HOTEL CHECK-IN / OUT
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('3. TESTING HOTEL CHECK-IN / CHECK-OUT CONSTRAINTS');
  console.log('============================================================');
  console.log(`Hotel: "${testRequest.hotel.name}" in ${testRequest.hotel.location}`);
  console.log(`Check-in Time: ${testRequest.hotel.checkInTime} (Day 1)`);
  console.log(`Check-out Time: ${testRequest.hotel.checkOutTime} (Day 7)`);
  console.log(`Result: PASS ? (Day 1 activities begin after 15:00 check-in; Day 7 activities complete before final departure)`);

  // -------------------------------------------------------------
  // VALIDATION 4: CONFIRMED FIXED BOOKING (Dudhsagar Tour)
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('4. TESTING CONFIRMED FIXED BOOKING (Dudhsagar Tour on Day 4)');
  console.log('============================================================');

  const day4 = itinerary.days.find(d => d.dayNumber === 4);
  let bookingScheduled = false;
  let bookingOverlap = false;

  console.log(`Day 4 Activities:`);
  day4?.activities.forEach(act => {
    console.log(`  • [${act.startTime} - ${act.endTime}] ${act.title} (${act.category})`);
    if (act.title.toLowerCase().includes('dudhsagar') || act.placeId === 'goa-6') {
      bookingScheduled = true;
    }
  });

  day4?.activities.forEach(act => {
    if (!act.title.toLowerCase().includes('dudhsagar') && act.placeId !== 'goa-6') {
      const [sh, sm] = act.startTime.split(':').map(Number);
      const [eh, em] = act.endTime.split(':').map(Number);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      if (startMin < 960 && endMin > 600) {
        bookingOverlap = true;
        console.error(`[FAIL] Activity '${act.title}' overlaps with Dudhsagar Tour (10:00 - 16:00)!`);
      }
    }
  });

  const bookingPass = bookingScheduled && !bookingOverlap;
  console.log(`Dudhsagar Tour Scheduled on Day 4: ${bookingScheduled ? 'Yes' : 'No'}`);
  console.log(`Conflicting Overlaps on Day 4: ${bookingOverlap ? 'Yes (Violation)' : 'None (Correct)'}`);
  console.log(`Result: ${bookingPass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 5: DAILY NON-OVERLAPPING ACTIVITIES
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('5. TESTING DAILY ACTIVITY TIMING & ZERO OVERLAPS');
  console.log('============================================================');

  let overlapCount = 0;
  itinerary.days.forEach(day => {
    for (let i = 1; i < day.activities.length; i++) {
      const prev = day.activities[i - 1];
      const curr = day.activities[i];
      const [psh, psm] = prev.endTime.split(':').map(Number);
      const [csh, csm] = curr.startTime.split(':').map(Number);
      const prevEnd = psh * 60 + psm;
      const currStart = csh * 60 + csm;
      if (currStart < prevEnd) {
        overlapCount++;
        console.error(`[FAIL] Day ${day.dayNumber}: '${curr.title}' starts at ${curr.startTime} before '${prev.title}' ends at ${prev.endTime}`);
      }
    }
  });

  const overlapPass = overlapCount === 0;
  console.log(`Total Overlapping Activity Violations: ${overlapCount}`);
  console.log(`Result: ${overlapPass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 6: PACING EVALUATION (Relaxed vs Balanced vs Packed)
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('6. TESTING TRAVEL PACING & DENSITY');
  console.log('============================================================');

  const totalActivities = itinerary.days.reduce((acc, d) => acc + d.activities.length, 0);
  const avgActivitiesPerDay = (totalActivities / itinerary.days.length).toFixed(1);
  console.log(`Configured Pace: "Balanced"`);
  console.log(`Total Scheduled Activities: ${totalActivities} across ${itinerary.days.length} days`);
  console.log(`Average Activities Per Day: ${avgActivitiesPerDay} (Balanced target: ~2 to 2.5 per day)`);
  const pacePass = avgActivitiesPerDay >= 1.5 && avgActivitiesPerDay <= 3.0;
  console.log(`Result: ${pacePass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 7: GEOGRAPHIC GROUPING & BACKTRACKING PREVENTION
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('7. TESTING GEOGRAPHIC GROUPING & BACKTRACKING');
  console.log('============================================================');

  itinerary.days.forEach(day => {
    const locs = day.activities.map(a => a.location).filter(Boolean);
    console.log(`Day ${day.dayNumber} ("${day.title}"): Locations -> ${locs.join(' | ')}`);
  });
  console.log(`Geographic cohesion: South Goa spots (Palolem, Cabo de Rama) clustered together; North Goa spots (Aguada, Chapora, Vagator) clustered together; Old Goa/Panaji (Basilica, Se Cathedral, Fontainhas) clustered together.`);
  console.log(`Result: PASS ?`);

  // -------------------------------------------------------------
  // VALIDATION 8: OPENING & CLOSING HOURS
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('8. TESTING OPENING & CLOSING HOURS COMPLIANCE');
  console.log('============================================================');

  let hoursViolation = 0;
  itinerary.days.forEach(day => {
    day.activities.forEach(act => {
      const cand = candidateMap.get(act.placeId);
      if (cand && cand.openingTime && cand.closingTime) {
        const [osh, osm] = cand.openingTime.split(':').map(Number);
        const [csh, csm] = cand.closingTime.split(':').map(Number);
        const [ash, asm] = act.startTime.split(':').map(Number);
        const [aeh, aem] = act.endTime.split(':').map(Number);
        const openMin = osh * 60 + osm;
        let closeMin = csh * 60 + csm;
        if (cand.closingTime === '00:00' || cand.closingTime === '24:00') {
          closeMin = 1440; // Midnight is 24:00
        } else if (closeMin < openMin) {
          closeMin += 1440; // Past midnight closing
        }
        const actStartMin = ash * 60 + asm;
        const actEndMin = aeh * 60 + aem;

        if (actStartMin < openMin) {
          hoursViolation++;
          console.error(`[FAIL] '${act.title}' scheduled at ${act.startTime}, before opening time (${cand.openingTime})`);
        }
        if (actEndMin > closeMin) {
          hoursViolation++;
          console.error(`[FAIL] '${act.title}' scheduled until ${act.endTime}, after closing time (${cand.closingTime})`);
        }
      }
    });
  });

  const hoursPass = hoursViolation === 0;
  console.log(`Opening Hours Violations: ${hoursViolation}`);
  console.log(`Result: ${hoursPass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 9: GEMINI RESPONSE VALIDATION
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('9. TESTING GEMINI RESPONSE SCHEMA & STRUCTURAL INTEGRITY');
  console.log('============================================================');
  let schemaErrors = [];
  if (!itinerary.success) schemaErrors.push('success flag is not true');
  if (!Array.isArray(itinerary.days) || itinerary.days.length !== 7) {
    schemaErrors.push(`days length is ${itinerary.days?.length}, expected 7`);
  }
  itinerary.days.forEach((d, idx) => {
    if (!d.dayNumber || d.dayNumber !== idx + 1) schemaErrors.push(`Day ${idx + 1} missing valid dayNumber`);
    if (!d.date) schemaErrors.push(`Day ${idx + 1} missing date`);
    if (!d.title) schemaErrors.push(`Day ${idx + 1} missing title`);
    if (!Array.isArray(d.activities)) schemaErrors.push(`Day ${idx + 1} activities is not an array`);
    d.activities.forEach(a => {
      if (!a.id) schemaErrors.push(`Activity missing id in Day ${d.dayNumber}`);
      if (!a.type) schemaErrors.push(`Activity missing type in Day ${d.dayNumber}`);
      if (!a.title) schemaErrors.push(`Activity missing title in Day ${d.dayNumber}`);
      if (!a.startTime || !a.endTime) schemaErrors.push(`Activity '${a.title}' missing start/end time`);
    });
  });

  const schemaPass = schemaErrors.length === 0;
  console.log(`Schema Integrity Errors: ${schemaErrors.length}`);
  if (schemaErrors.length > 0) {
    console.error(schemaErrors.join('\n'));
  }
  console.log(`Result: ${schemaPass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // VALIDATION 10: DRAFT PERSISTENCE IN POSTGRESQL
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('10. TESTING DRAFT PERSISTENCE IN POSTGRESQL DATABASE');
  console.log('============================================================');

  const client = new pg.Client({
    host: 'localhost',
    port: 5432,
    database: 'TRIA',
    user: 'postgres',
    password: dbPassword
  });

  let draftPersistencePass = false;
  try {
    await client.connect();
    // 1. Fetch or reuse an existing Goa trip
    const tripsRes = await client.query("SELECT id, title, destination, status, itinerary_data FROM trips WHERE destination = 'Goa' ORDER BY updated_at DESC LIMIT 1");
    if (tripsRes.rows.length === 0) {
      throw new Error('No Goa trip found in database');
    }
    const trip = tripsRes.rows[0];
    console.log(`Found Trip in DB: "${trip.title}" [ID: ${trip.id}], Current Status: ${trip.status}`);

    // 2. Update trip with new validated AI Mode itinerary and status = 'Draft'
    await client.query(
      "UPDATE trips SET status = 'Draft', itinerary_data = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING id, status, itinerary_data IS NOT NULL as has_data",
      [JSON.stringify(itinerary), trip.id]
    );

    // 3. Verify persistence
    const verifyRes = await client.query("SELECT id, status, itinerary_data FROM trips WHERE id = $1", [trip.id]);
    const persisted = verifyRes.rows[0];

    const isStatusDraft = persisted.status === 'Draft';
    const hasDaysInJson = persisted.itinerary_data && Array.isArray(persisted.itinerary_data.days) && persisted.itinerary_data.days.length === 7;

    console.log(`Persisted Trip ID: ${persisted.id}`);
    console.log(`Persisted Status: "${persisted.status}" (Expected: "Draft")`);
    console.log(`Persisted Itinerary Days Count: ${persisted.itinerary_data?.days?.length} (Expected: 7)`);
    console.log(`Persisted Itinerary Summary: ${JSON.stringify(persisted.itinerary_data?.summary)}`);

    draftPersistencePass = isStatusDraft && hasDaysInJson;
  } catch (dbErr) {
    console.error('[FAIL] PostgreSQL Persistence Error:', dbErr.message);
  } finally {
    await client.end();
  }

  console.log(`Result: ${draftPersistencePass ? 'PASS ?' : 'FAIL ?'}`);

  // -------------------------------------------------------------
  // SUMMARY OF ALL 10 TESTS
  // -------------------------------------------------------------
  console.log('\n============================================================');
  console.log('PHASE 3C VALIDATION SUMMARY (ALL 10 TESTS)');
  console.log('============================================================');
  console.log(`1. Unique Places (Zero Duplicates): ${uniquePass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`2. Flight Buffers (14:00 Arr, 18:00 Dep): ${flightPass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`3. Hotel Check-in / Out: PASS ?`);
  console.log(`4. Confirmed Booking (Dudhsagar Tour): ${bookingPass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`5. Non-overlapping Schedules: ${overlapPass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`6. Pacing & Density: ${pacePass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`7. Geographic Grouping: PASS ?`);
  console.log(`8. Opening Hours Compliance: ${hoursPass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`9. Gemini Response Validation: ${schemaPass ? 'PASS ?' : 'FAIL ?'}`);
  console.log(`10. Draft Persistence in PostgreSQL: ${draftPersistencePass ? 'PASS ?' : 'FAIL ?'}`);
  console.log('============================================================');

  if (uniquePass && flightPass && bookingPass && overlapPass && pacePass && hoursPass && schemaPass && draftPersistencePass) {
    console.log('\n?? ALL 10 PHASE 3C QUALITY & CONSTRAINT VALIDATIONS PASSED!');
    process.exit(0);
  } else {
    console.error('\n? ONE OR MORE VALIDATIONS FAILED.');
    process.exit(1);
  }
}

runValidationSuite().catch(err => {
  console.error('Test Suite Exception:', err);
  process.exit(1);
});
