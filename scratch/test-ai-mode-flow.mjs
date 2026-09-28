// scratch/test-ai-mode-flow.mjs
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

console.log('===========================================================');
console.log('AI MODE PHASE 3B COMPLETE END-TO-END PIPELINE VERIFICATION');
console.log('===========================================================\n');

// 1. Profile for Goa Test Case
const testProfile = {
  destination: 'Goa',
  startDate: '2026-12-10',
  endDate: '2026-12-16',
  numberOfDays: 7,
  travellerCount: 2,
  travellerType: 'Couple',
  travelStyle: ['Beach', 'Culture'],
  interests: ['Food', 'Sunsets', 'History'],
  pace: 'Balanced',
  budget: 'Moderate',
  thingsToAvoid: ['Nightclubs'],
  specialRequirements: null,
  preferredStartTime: '09:00',
  preferredEndTime: '21:00'
};

console.log('--- 1. Trip Profile ---');
console.log(`Destination: ${testProfile.destination}`);
console.log(`Duration: ${testProfile.numberOfDays} Days (${testProfile.startDate} – ${testProfile.endDate})`);
console.log(`Travellers: ${testProfile.travellerCount} (${testProfile.travellerType})`);
console.log(`Style: ${testProfile.travelStyle.join(' + ')}, Pace: ${testProfile.pace}, Budget: ${testProfile.budget}`);

// 2. Candidate Discovery Pool (matching PlaceDiscoveryService Goa seeds)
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

console.log(`\n--- 2. Discovered Candidate Places: ${candidatePlaces.length} verified spots ---`);

// 3. System Prompt & User Prompt
const systemPrompt = `You are the TRIA Senior AI Travel Itinerary & Experience Curator.
Your responsibility is to take a traveler's profile, preferences, and hard travel constraints, intelligently select the best places from a pre-screened candidate places pool, and schedule them into a coherent, realistic day-by-day itinerary.

CORE OPERATING PRINCIPLES:
1. SELECT PLACES EXCLUSIVELY FROM THE CANDIDATE POOL:
   - You MUST choose places ONLY from the provided "candidatePlaces" list.
   - For every scheduled place activity, "placeId" MUST EXACTLY match the "id" of a candidate place.
   - You MUST NEVER invent places, fabricate names, or hallucinate coordinates.
   - Select places that best match the traveler type (Couple), travel style (Beach, Culture), and pace (Balanced).
   - Avoid redundant experiences.

2. PACING & GEOGRAPHY:
   - Balanced: 2–3 spots per day with comfortable transitions and midday dining.
   - Cluster geographically close places on the same day to minimize transit fatigue.
   - Activities on each day must be contiguous, chronological, and non-overlapping.

3. SCHEMA: Output pure JSON only matching:
{
  "success": true,
  "summary": { "totalDays": 7, "scheduledPlaces": 14, "unscheduledPlaces": 0 },
  "days": [
    {
      "dayNumber": 1,
      "date": "2026-12-10",
      "title": "Title",
      "activities": [
        {
          "id": "act-1",
          "type": "place",
          "placeId": "goa-1",
          "title": "Palolem Beach",
          "category": "Beaches",
          "startTime": "10:00",
          "endTime": "12:30",
          "durationMinutes": 150,
          "travelTimeMinutes": 20,
          "location": "Canacona",
          "latitude": 15.01,
          "longitude": 74.02,
          "description": "Selected for romantic beach walks",
          "imageUrl": "https://..."
        }
      ],
      "aiInsight": "Explanation"
    }
  ],
  "unscheduledPlaces": [],
  "warnings": [],
  "optimizationNotes": []
}`;

const userPrompt = `Generate the optimal 7-day AI Mode itinerary for Goa based on the following profile and candidate pool:
Trip Profile: ${JSON.stringify(testProfile, null, 2)}
Candidate Places: ${JSON.stringify(candidatePlaces.map(c => ({ id: c.Id || c.id, name: c.Name || c.name, category: c.Category || c.category, location: c.Location || c.location, rating: c.Rating || c.rating, description: c.Description || c.description })), null, 2)}`;

console.log('\n--- 3. Calling Gemini AI Provider (gemini-2.5-flash) ---');
const requestBody = {
  systemInstruction: { parts: [{ text: systemPrompt }] },
  contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
  generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
};

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

const res = await fetch(endpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(requestBody)
});

if (!res.ok) {
  const errText = await res.text();
  console.error(`[FAIL] Gemini API error HTTP ${res.status}:`, errText);
  process.exit(1);
}

const data = await res.json();
const candidateParts = data.candidates?.[0]?.content?.parts || [];
let responseText = '';
for (const part of candidateParts) {
  if (!part.thought && part.text) responseText = part.text;
}
if (!responseText && candidateParts[0]?.text) responseText = candidateParts[0].text;

let parsed;
try {
  let clean = responseText.trim();
  if (clean.startsWith('```json')) clean = clean.slice(7);
  if (clean.startsWith('```')) clean = clean.slice(3);
  if (clean.endsWith('```')) clean = clean.slice(0, -3);
  parsed = JSON.parse(clean.trim());
} catch (e) {
  console.error('[FAIL] JSON Parse Error:', e.message);
  console.error('Raw:', responseText);
  process.exit(1);
}

console.log('\n--- 4. Validating Generated AI Mode Itinerary ---');
console.log(`Success: ${parsed.success}`);
console.log(`Total Days: ${parsed.days?.length} (Expected: 7)`);

const candidateIds = new Set(candidatePlaces.map(c => c.id));
let totalScheduled = 0;
let fabricatedPlaces = 0;

parsed.days.forEach(day => {
  console.log(`\n📅 Day ${day.dayNumber} (${day.date}): "${day.title}"`);
  console.log(`   AI Insight: ${day.aiInsight || 'N/A'}`);
  day.activities.forEach(act => {
    const isKnown = candidateIds.has(act.placeId);
    if (!isKnown && act.type === 'place') fabricatedPlaces++;
    totalScheduled++;
    console.log(`   • [${act.startTime} - ${act.endTime}] ${act.title} (${act.category}) [placeId: ${act.placeId}] ${isKnown ? '✅ Valid' : '❌ Fabricated!'}`);
  });
});

console.log('\n===========================================================');
console.log(`Total Places Scheduled: ${totalScheduled}`);
console.log(`Fabricated Places: ${fabricatedPlaces} (MUST BE 0)`);
console.log(`Days Count: ${parsed.days.length} (MUST BE 7)`);

if (fabricatedPlaces === 0 && parsed.days.length === 7) {
  console.log('\n🎉 ALL AI MODE PHASE 3B VALIDATIONS PASSED PERFECTLY!');
} else {
  console.error('\n❌ VALIDATION FAILED!');
  process.exit(1);
}
console.log('===========================================================');
