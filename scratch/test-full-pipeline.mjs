// scratch/test-full-pipeline.mjs
import { execSync } from 'child_process';

const secretsRaw = execSync('"C:\\Program Files\\dotnet\\dotnet.exe" user-secrets list', {
  cwd: 'c:\\Users\\amruth.ks\\Desktop\\Tria\\backend',
  encoding: 'utf8'
});

let apiKey = '';
for (const line of secretsRaw.split('\n')) {
  if (line.startsWith('GEMINI_API_KEY =')) {
    apiKey = line.replace('GEMINI_API_KEY =', '').trim();
  }
}

console.log('=== TRACING COMPLETE SEMI-AI GENERATION PIPELINE ===\n');

// 1. Mock Request Payload (Goa Vacation - 4 Days, 7 Selected Places matching user screenshot)
const requestPayload = {
  trip: {
    title: 'Goa Vacation',
    destination: 'Goa',
    startDate: '2026-12-14',
    endDate: '2026-12-17',
    totalDays: 4,
    budget: '₹50,000',
    travelers: 1
  },
  flights: [],
  hotel: null,
  bookings: [],
  selectedPlaces: [
    { id: 'goa-candolim-beach', name: 'Candolim Beach', category: 'Beaches', location: 'Candolim Beach Rd, Candolim', latitude: 15.5175, longitude: 73.7627, estimatedVisitDurationMinutes: 120, rating: 4.5 },
    { id: 'goa-sinquerim-fort', name: 'Sinquerim Fort', category: 'Attractions', location: 'FQX8+9HJ, Candolim', latitude: 15.4989, longitude: 73.7675, estimatedVisitDurationMinutes: 90, rating: 4.6 },
    { id: 'goa-calangute-beach', name: 'Calangute Beach', category: 'Beaches', location: 'Calangute, Goa', latitude: 15.5439, longitude: 73.7553, estimatedVisitDurationMinutes: 120, rating: 4.4 },
    { id: 'goa-baga-beach', name: 'Baga Beach', category: 'Beaches', location: 'Baga, Goa', latitude: 15.5553, longitude: 73.7517, estimatedVisitDurationMinutes: 120, rating: 4.5 },
    { id: 'goa-aguada-fort', name: 'Aguada Fort', category: 'Attractions', location: 'Aguada Road, Candolim', latitude: 15.4925, longitude: 73.7736, estimatedVisitDurationMinutes: 90, rating: 4.7 },
    { id: 'goa-anjuna-flea-market', name: 'Anjuna Flea Market', category: 'Attractions', location: 'Anjuna Beach, Goa', latitude: 15.5733, longitude: 73.7411, estimatedVisitDurationMinutes: 90, rating: 4.3 },
    { id: 'goa-chapora-fort', name: 'Chapora Fort', category: 'Attractions', location: 'Chapora, Vagator, Goa', latitude: 15.6059, longitude: 73.7364, estimatedVisitDurationMinutes: 90, rating: 4.6 }
  ]
};

console.log('1. Prepared Request Context:');
console.log(`   Destination: ${requestPayload.trip.destination}`);
console.log(`   Duration: ${requestPayload.trip.totalDays} Days (${requestPayload.trip.startDate} to ${requestPayload.trip.endDate})`);
console.log(`   Selected Places Count: ${requestPayload.selectedPlaces.length}`);

// 2. Build System Prompt & User Prompt
const systemPrompt = `You are the TRIA Senior AI Travel Itinerary & Route Optimization Engine.
Your responsibility is to take a user's selected must-visit places and travel bookings, and organize them into an optimal, realistic day-by-day travel schedule.

CORE OPERATING PRINCIPLES:
1. THE TRAVEL AGENT (USER) CHOOSES WHAT:
   - The user has hand-selected specific attractions, beaches, dining, and activity spots.
   - The selected places are NOT suggestions. You must attempt to schedule EVERY selected place exactly once.
   - You MUST NOT replace selected places with other attractions.
   - You MUST NOT introduce new, unrelated attractions that were not selected by the user.
   - If and only if a place cannot fit due to time/flight/opening constraints, you MUST place it in "unscheduledPlaces" with a clear, helpful reason.
   - Every single place in the input "selectedPlaces" MUST appear either in scheduled activities OR in "unscheduledPlaces" (never in both, never omitted).

2. TRIA AI CHOOSES HOW, WHEN, WHICH DAY, ORDER, DURATION, AND TRAVEL TIME:
   - Determine the best day for each activity based on geography, opening hours, and flights.
   - Cluster geographically close places on the same day to minimize travel fatigue.
   - Allocate realistic visit durations and realistic travel times between consecutive stops.

3. STRUCTURED OUTPUT ONLY:
Output valid, parseable JSON matching the schema. Do not include markdown code fences or conversational text.`;

const userPrompt = `Generate the optimal Semi-AI itinerary based on the following complete planning context.
Remember:
- Schedule every selected place exactly once, or place in "unscheduledPlaces".
- Do not introduce unrelated attractions.
- Every place activity MUST have placeId matching an input selectedPlace.
- Provide realistic 24-hour times ("HH:mm").
- Output pure JSON only.

PLANNING CONTEXT:
${JSON.stringify(requestPayload, null, 2)}`;

// 3. Call Gemini API
const model = 'gemini-2.5-flash';
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

const geminiRequest = {
  systemInstruction: {
    parts: [{ text: systemPrompt }]
  },
  contents: [{
    role: "user",
    parts: [{ text: userPrompt }]
  }],
  generationConfig: {
    responseMimeType: "application/json",
    temperature: 0.2
  }
};

console.log('\n2. Calling Gemini API at:', endpoint.replace(apiKey, 'REDACTED'));
const startTime = Date.now();

let res;
try {
  res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(geminiRequest)
  });
} catch (e) {
  console.error('Fetch to Gemini failed:', e);
  process.exit(1);
}

const elapsedMs = Date.now() - startTime;
console.log(`3. Gemini API HTTP Status: ${res.status} ${res.statusText} (${elapsedMs}ms)`);

const rawBody = await res.text();
if (!res.ok) {
  console.error('Gemini Error Body:', rawBody);
  process.exit(1);
}

// 4. Response Extraction
const doc = JSON.parse(rawBody);
const parts = doc.candidates?.[0]?.content?.parts || [];
console.log(`4. Candidate Parts Count: ${parts.length}`);

let extractedText = '';
for (const part of parts) {
  if (!part.thought && part.text) {
    extractedText = part.text;
  }
}
if (!extractedText && parts.length > 0 && parts[0].text) {
  extractedText = parts[0].text;
}

// Clean markdown if any
let cleaned = extractedText.trim();
if (cleaned.startsWith('```json')) cleaned = cleaned.slice(7);
else if (cleaned.startsWith('```')) cleaned = cleaned.slice(3);
if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3);
cleaned = cleaned.trim();

console.log('5. Extracted Text Length:', cleaned.length);
console.log('   Preview (First 200 chars):', cleaned.slice(0, 200).replace(/\n/g, ' '));

// 5. JSON Deserialization
let parsed;
try {
  parsed = JSON.parse(cleaned);
  console.log('6. JSON Parsing: SUCCESS! Valid JSON structure.');
} catch (e) {
  console.error('6. JSON Parsing: FAILED!', e.message);
  process.exit(1);
}

// 6. Validation / Place Integrity Check
console.log('7. Running Place Integrity Check:');
const inputIds = new Set(requestPayload.selectedPlaces.map(p => p.id));
const scheduledIds = new Set();
const unscheduledIds = new Set();

for (const day of (parsed.days || [])) {
  console.log(`   Day ${day.dayNumber} (${day.date || 'no-date'}): "${day.title}" - ${day.activities?.length || 0} activities`);
  for (const act of (day.activities || [])) {
    if (act.placeId) {
      if (!inputIds.has(act.placeId)) {
        console.error(`   [ERROR] Unknown placeId: ${act.placeId}`);
      }
      if (scheduledIds.has(act.placeId)) {
        console.error(`   [ERROR] Duplicate placeId: ${act.placeId}`);
      }
      scheduledIds.add(act.placeId);
    }
  }
}

for (const un of (parsed.unscheduledPlaces || [])) {
  unscheduledIds.add(un.placeId);
  console.log(`   [Unscheduled] ${un.name || un.placeId}: ${un.reason}`);
}

console.log(`   Scheduled Places: ${scheduledIds.size}/${inputIds.size}`);
console.log(`   Unscheduled Places: ${unscheduledIds.size}`);

const allAccounted = requestPayload.selectedPlaces.every(p => scheduledIds.has(p.id) || unscheduledIds.has(p.id));
console.log(`   All Places Accounted For: ${allAccounted ? 'YES' : 'NO'}`);

console.log('\n=== PIPELINE SIMULATION FINISHED SUCCESSFULLY ===');
