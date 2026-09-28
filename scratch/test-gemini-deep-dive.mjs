// scratch/test-gemini-deep-dive.mjs
// Gemini Latency Optimization Investigation & Comparison
import https from 'https';

const GEMINI_API_KEY = 'AQ.Ab8RN6IssVyio9GOLMKazpePLLkSmNbMk7mYvXnKq0bz-Lp7EQ';
const MODEL = 'gemini-2.5-flash';

// Verified candidate places pool for Chitradurga (from Phase 2/4 discovery)
const candidatePlaces = [
  {
    id: "g_ChIJUQ6A11t0ujsRHIx_-Q12Dso",
    name: "Chitradurga Fort",
    category: "Attractions",
    lat: 14.2215,
    lng: 76.398,
    rating: 4.6,
    estMinutes: 180,
    open: "06:00",
    close: "17:30",
    isDayTrip: false,
    distKm: 0.6,
    subLocation: "Chitradurga",
    shortDesc: "Chitradurga Fort or Chitaldoorg is a fortification that straddles several pict..."
  },
  {
    id: "wiki_16232280",
    name: "Chandravalli",
    category: "Attractions",
    lat: 14.2085,
    lng: 76.3882,
    rating: 4.4,
    estMinutes: 90,
    open: "09:00",
    close: "18:00",
    isDayTrip: false,
    distKm: 2.4,
    subLocation: "Chitradurga",
    shortDesc: "Chandravalli is an archaeological site located in the Chitradurga district..."
  },
  {
    id: "g_ChIJI-2tvJp0ujsRNJN4hjq2c3Q",
    name: "Historical Dhavalihonda",
    category: "Attractions",
    lat: 14.2384,
    lng: 76.4172,
    rating: 4.5,
    estMinutes: 60,
    open: "06:00",
    close: "18:00",
    isDayTrip: false,
    distKm: 2.3,
    subLocation: "Chitradurga",
    shortDesc: "Historical water reservoir and heritage step pond in Chitradurga."
  },
  {
    id: "wiki_43819925",
    name: "Jogimatti",
    category: "Attractions",
    lat: 14.1506,
    lng: 76.3931,
    rating: 4.3,
    estMinutes: 120,
    open: "08:00",
    close: "17:00",
    isDayTrip: false,
    distKm: 8.5,
    subLocation: "Chitradurga",
    shortDesc: "Jogimatti is a hill station and forest reserve in Chitradurga district..."
  },
  {
    id: "wiki_20960441",
    name: "Matadakurubarahatti",
    category: "Culture",
    lat: 14.2333,
    lng: 76.45,
    rating: 4.0,
    estMinutes: 60,
    open: null,
    close: null,
    isDayTrip: false,
    distKm: 5.4,
    subLocation: "Chitradurga",
    shortDesc: "Village in Chitradurga district known for local rural heritage."
  },
  {
    id: "wiki_20960387",
    name: "Bharamasagara",
    category: "Culture",
    lat: 14.1833,
    lng: 76.1667,
    rating: 4.1,
    estMinutes: 90,
    open: null,
    close: null,
    isDayTrip: true,
    distKm: 25.7,
    subLocation: "Chitradurga Region",
    shortDesc: "Historical town and large scenic water body in Chitradurga taluk."
  },
  {
    id: "wiki_20960446",
    name: "Medehally",
    category: "Attractions",
    lat: 14.2167,
    lng: 76.4167,
    rating: 4.0,
    estMinutes: 60,
    open: null,
    close: null,
    isDayTrip: false,
    distKm: 2.1,
    subLocation: "Chitradurga",
    shortDesc: "Scenic suburb and countryside area in Chitradurga."
  },
  {
    id: "wiki_20960432",
    name: "Kogunde",
    category: "Attractions",
    lat: 14.1167,
    lng: 76.35,
    rating: 4.0,
    estMinutes: 60,
    open: null,
    close: null,
    isDayTrip: false,
    distKm: 13.4,
    subLocation: "Chitradurga",
    shortDesc: "Rural settlement near scenic granite boulder terrain."
  },
  {
    id: "h_ChIJNTPdSbt1ujsRyW9QSSuuHTA",
    name: "Sai comforts (Hotel & A/C Lodge)",
    category: "Hotel",
    lat: 14.2269,
    lng: 76.4022,
    rating: 4.0,
    estMinutes: 60,
    open: "00:00",
    close: "24:00",
    isDayTrip: false,
    distKm: 0.2,
    subLocation: "Chitradurga",
    shortDesc: "Comfortable budget-to-moderate hotel accommodation in Chitradurga."
  },
  {
    id: "r_ChIJ3z9ERG11ujsR6dNbRtDB8eo",
    name: "Paakashala @ Chitradurga",
    category: "Food",
    lat: 14.225,
    lng: 76.401,
    rating: 4.2,
    estMinutes: 60,
    open: "07:00",
    close: "22:30",
    isDayTrip: false,
    distKm: 0.3,
    subLocation: "Chitradurga",
    shortDesc: "Popular vegetarian restaurant offering authentic Karnataka cuisine."
  },
  {
    id: "r_ChIJV1FV9Dl1ujsR7QO6RA6IfI8",
    name: "A.R. Reddy Family Restaurant",
    category: "Food",
    lat: 14.223,
    lng: 76.405,
    rating: 4.1,
    estMinutes: 60,
    open: "11:00",
    close: "23:00",
    isDayTrip: false,
    distKm: 0.6,
    subLocation: "Chitradurga",
    shortDesc: "Family-friendly multi-cuisine restaurant specializing in South Indian food."
  },
  {
    id: "r_ChIJucAz1nR1ujsRjxFfKuwQPsQ",
    name: "Ruchi's Family Restaurant",
    category: "Food",
    lat: 14.22,
    lng: 76.408,
    rating: 4.0,
    estMinutes: 60,
    open: "11:00",
    close: "22:00",
    isDayTrip: false,
    distKm: 1.0,
    subLocation: "Chitradurga",
    shortDesc: "Local dining destination with traditional regional thalis."
  },
  {
    id: "r_ChIJ-03Fci91ujsRTIVXxdXtiwg",
    name: "Masala Hut",
    category: "Food",
    lat: 14.228,
    lng: 76.403,
    rating: 4.0,
    estMinutes: 60,
    open: "12:00",
    close: "23:00",
    isDayTrip: false,
    distKm: 0.3,
    subLocation: "Chitradurga",
    shortDesc: "Fast-casual restaurant offering spicy Karnataka delicacies."
  },
  {
    id: "r_ChIJSfykw0x1ujsRbLkD1zbQFT0",
    name: "HOTEL BAMBOO TREE - Best restaurant in Chitradurga",
    category: "Food",
    lat: 14.215,
    lng: 76.402,
    rating: 4.3,
    estMinutes: 60,
    open: "11:30",
    close: "22:30",
    isDayTrip: false,
    distKm: 1.3,
    subLocation: "Chitradurga",
    shortDesc: "Highly rated restaurant known for tandoori, curries, and regional dishes."
  },
  {
    id: "r_ChIJd01RAPILujsRiCKDIYBCxMc",
    name: "SUKHASAGAR VEG",
    category: "Food",
    lat: 14.23,
    lng: 76.406,
    rating: 4.1,
    estMinutes: 60,
    open: "06:30",
    close: "22:00",
    isDayTrip: false,
    distKm: 0.7,
    subLocation: "Chitradurga",
    shortDesc: "Vegetarian breakfast and lunch joint with quick service."
  }
];

const tripProfile = {
  destination: "Chitradurga, Karnataka",
  numberOfDays: 7,
  travelerType: "Couple",
  travelStyle: ["Culture", "History", "Relaxed"],
  pace: "Balanced",
  budgetTier: "Moderate",
  targetPlacesPerDay: 3,
  interests: ["Forts", "Ancient Architecture", "Scenic Views", "Local Food"],
  specialRequirements: "Avoid high-intensity climbs in midday heat; group day trips logically."
};

// 1. Current System Prompt (Verbose Schema)
const currentSystemPrompt = `You are the TRIA Senior AI Travel Itinerary & Experience Curator.
Your responsibility is to take a traveler's profile, preferences, and hard travel constraints, intelligently select the best places from a pre-screened verified candidate places pool, and schedule them into a coherent, realistic day-by-day itinerary.

CORE OPERATING PRINCIPLES:
1. SELECT PLACES EXCLUSIVELY FROM THE VERIFIED CANDIDATE POOL (ZERO INVENTED PLACES):
   - You MUST choose places ONLY from the provided "candidatePlaces" list.
   - For every scheduled place activity, "placeId" MUST EXACTLY match the "id" of a candidate place.
   - You MUST NEVER invent places, fabricate attraction/hotel/restaurant names, or hallucinate coordinates.
   - ABSOLUTE UNIQUENESS RULE: Every candidate place MUST appear AT MOST ONCE in the entire itinerary. DO NOT schedule the same place (or same placeId) multiple times or on multiple days.
   - MEAL & REST BREAKS: When scheduling meal stops, you may select each verified restaurant from candidatePlaces AT MOST ONCE. For all other meal stops across the trip (breakfast, lunch, dinner) or downtime breaks, set type to "meal" or "break" with placeId: null. NEVER repeat a restaurant, and NEVER create an activity with type: "place" and a fake placeId like "lunch" or "dinner".

2. GROUNDED ACCOMMODATION & DINING:
   - ACCOMMODATION: When accommodation is needed (hotel == null) and candidatePlaces includes spots with category "Hotel", choose a verified hotel matching their budget tier for Day 1 check-in. On departure day, schedule checkout with type: "break" or "transport" with placeId: null.
   - DINING: Schedule authentic verified restaurants from candidatePlaces for meal stops without repeating any restaurant. When candidate restaurants are exhausted, use type: "meal" with placeId: null.

3. HARD CONSTRAINTS & OPENING HOURS:
   - When candidatePlaces provide "open" and "close", you MUST NOT schedule the visit outside those hours.

4. PACING & GEOGRAPHY:
   - Flexible pacing: 2-4 quality activities per day. Group day trips logically.
   - Activities must be contiguous and chronological.

5. TRAVEL TIMES:
   - Do NOT calculate travel times (set travelTimeMinutes to 0). Backend computes them.

SCHEMA:
{
  "success": true,
  "summary": { "totalDays": 7, "scheduledPlaces": 12, "unscheduledPlaces": 0 },
  "days": [
    {
      "dayNumber": 1,
      "date": "YYYY-MM-DD",
      "title": "Theme for Day",
      "activities": [
        {
          "id": "act-1",
          "type": "place",
          "placeId": "exact id",
          "title": "Name",
          "category": "Attractions | Food | Hotel",
          "startTime": "10:00",
          "endTime": "12:00",
          "durationMinutes": 120,
          "travelTimeMinutes": 0,
          "location": "Area",
          "latitude": 14.22,
          "longitude": 76.40,
          "description": "Why this fits",
          "isFixed": false,
          "bookingId": null,
          "notes": "Tip"
        }
      ],
      "aiInsight": "Why this day was sequenced"
    }
  ],
  "unscheduledPlaces": [],
  "warnings": [],
  "optimizationNotes": ["Notes"]
}`;

// 2. Minimal / Lean Output Schema (Only Planning Decisions)
const minimalSystemPrompt = `You are the TRIA Senior AI Travel Itinerary & Experience Curator.
Your responsibility is to take a traveler's profile, intelligently select places from verified candidate places, and schedule them into a realistic day-by-day plan.

CORE OPERATING PRINCIPLES:
1. SELECT PLACES EXCLUSIVELY FROM "candidatePlaces":
   - For activities of type "place", "placeId" MUST exactly match an "id" from candidatePlaces.
   - ZERO INVENTED PLACES. Zero repeated placeIds (each placeId appears AT MOST ONCE).
   - For meals or breaks that are not candidate places, set type: "meal" or "break" with placeId: null.
2. HOTELS & RESTAURANTS:
   - Day 1 check-in can use candidate Hotel. Check-out on Day 7 is type: "break" with placeId: null.
   - Each candidate restaurant may be used AT MOST ONCE. For other meals, use type: "meal" with placeId: null.
3. OPENING HOURS & TIMING:
   - Respect opening hours (open, close) from candidatePlaces.
   - Activities on each day must be chronological and non-overlapping.
4. DO NOT generate descriptions, coordinates, notes, addresses, or travel times. The backend automatically hydrates all metadata and computes road routing.

MINIMAL OUTPUT SCHEMA:
{
  "days": [
    {
      "dayNumber": 1,
      "title": "Theme for Day",
      "activities": [
        {
          "placeId": "exact candidate id or null",
          "title": "Name of Place or Meal",
          "type": "place | meal | break | transport",
          "startTime": "HH:mm",
          "endTime": "HH:mm"
        }
      ]
    }
  ]
}`;

const userPromptPayload = JSON.stringify({
  tripProfile,
  candidatePlaces
}, null, 2);

const currentUserPrompt = `Generate the optimal AI Mode itinerary based on the following complete planning context and lean candidate places pool.

CRITICAL INSTRUCTIONS:
- TARGET PLACES PER DAY: ~3 places per day.
- ZERO DUPLICATE PLACES: Every candidate placeId MUST appear AT MOST ONCE across the entire trip. Never repeat any placeId, including restaurants. If more meals are needed than there are candidate restaurants, use type: "meal" with placeId: null.
- Every place activity MUST have "placeId" matching an ID from "candidatePlaces".
- Do not invent places or coordinates.
- Do not calculate travel times (set travelTimeMinutes: 0); backend road routing will compute them.
- Output valid JSON conforming strictly to the schema.

PLANNING CONTEXT:
${userPromptPayload}`;

const minimalUserPrompt = `Generate the optimal AI Mode itinerary for this trip using the minimal schema.
- Select places EXCLUSIVELY from candidatePlaces.
- Each candidate placeId appears at most once across the trip.
- For additional meals or breaks, use type: "meal" or "break" with placeId: null.
- Chronological, non-overlapping schedule.
- Output pure JSON conforming to the MINIMAL schema.

PLANNING CONTEXT:
${userPromptPayload}`;

async function queryGemini(systemPrompt, userPrompt, genConfig) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }]
      }
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
      ...genConfig
    }
  };

  const payload = JSON.stringify(body);
  const start = Date.now();

  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const elapsed = Date.now() - start;
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json, elapsed, rawBytes: data.length });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data, elapsed, rawBytes: data.length });
        }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function analyzeResponse(responseJson, isMinimalSchema) {
  let parsed = null;
  let validationError = null;

  try {
    const candidateText = responseJson?.candidates?.[0]?.content?.parts?.find(p => !p.thought)?.text ||
                          responseJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidateText) {
      return { isValid: false, error: 'No candidate text in response', days: 0, activities: 0, places: 0, violations: [] };
    }

    let cleaned = candidateText.trim();
    if (cleaned.startsWith('```json')) cleaned = cleaned.substring(7);
    if (cleaned.startsWith('```')) cleaned = cleaned.substring(3);
    if (cleaned.endsWith('```')) cleaned = cleaned.substring(0, cleaned.length - 3);

    parsed = JSON.parse(cleaned.trim());
  } catch (e) {
    return { isValid: false, error: `JSON Parse error: ${e.message}`, days: 0, activities: 0, places: 0, violations: [] };
  }

  const days = parsed.days || [];
  let totalActivities = 0;
  let totalPlaces = 0;
  let violations = [];
  const candidateIds = new Set(candidatePlaces.map(c => c.id));
  const seenPlaceIds = new Set();

  for (const day of days) {
    for (const act of (day.activities || [])) {
      totalActivities++;
      if (act.type === 'place' || (act.placeId && candidateIds.has(act.placeId))) {
        totalPlaces++;
        if (!act.placeId || !candidateIds.has(act.placeId)) {
          violations.push(`Invalid placeId: "${act.placeId}" for "${act.title}"`);
        }
        if (seenPlaceIds.has(act.placeId)) {
          violations.push(`Duplicate placeId: "${act.placeId}" for "${act.title}"`);
        }
        seenPlaceIds.add(act.placeId);
      }
    }
  }

  const prohibited = ['akhnoor', 'amber fort', 'golconda', 'kumbhalgarh', 'hampi', 'taj mahal'];
  const textDump = JSON.stringify(parsed).toLowerCase();
  for (const p of prohibited) {
    if (textDump.includes(p)) {
      violations.push(`Prohibited distant place found: "${p}"`);
    }
  }

  return {
    isValid: violations.length === 0 && days.length === 7,
    error: violations.length > 0 ? violations.join('; ') : (days.length !== 7 ? `Expected 7 days, got ${days.length}` : null),
    days: days.length,
    activities: totalActivities,
    places: totalPlaces,
    violations
  };
}

async function runBenchmark() {
  console.log('================================================================');
  console.log('GEMINI LATENCY & THINKING BUDGET DEEP DIVE INVESTIGATION');
  console.log('Destination: Chitradurga, Karnataka (7 Days, 15 Candidate Places)');
  console.log('================================================================\n');

  const testConfigs = [
    {
      name: 'Config A: Current Baseline (Default Thinking, Verbose Schema)',
      sysPrompt: currentSystemPrompt,
      usrPrompt: currentUserPrompt,
      genConfig: {},
      isMinimal: false
    },
    {
      name: 'Config B1: Thinking Budget = 0 (Disabled Thinking, Verbose Schema)',
      sysPrompt: currentSystemPrompt,
      usrPrompt: currentUserPrompt,
      genConfig: { thinkingConfig: { thinkingBudget: 0 } },
      isMinimal: false
    },
    {
      name: 'Config B2: Thinking Budget = 1024 (Constrained Thinking, Verbose Schema)',
      sysPrompt: currentSystemPrompt,
      usrPrompt: currentUserPrompt,
      genConfig: { thinkingConfig: { thinkingBudget: 1024 } },
      isMinimal: false
    },
    {
      name: 'Config C1: Minimal Output Schema + Default Thinking',
      sysPrompt: minimalSystemPrompt,
      usrPrompt: minimalUserPrompt,
      genConfig: {},
      isMinimal: true
    },
    {
      name: 'Config C2: Minimal Output Schema + Thinking Budget = 0 (Optimized Fast Path)',
      sysPrompt: minimalSystemPrompt,
      usrPrompt: minimalUserPrompt,
      genConfig: { thinkingConfig: { thinkingBudget: 0 } },
      isMinimal: true
    },
    {
      name: 'Config C3: Minimal Output Schema + Thinking Budget = 1024 (Optimized Balanced Path)',
      sysPrompt: minimalSystemPrompt,
      usrPrompt: minimalUserPrompt,
      genConfig: { thinkingConfig: { thinkingBudget: 1024 } },
      isMinimal: true
    }
  ];

  const results = [];

  for (let i = 0; i < testConfigs.length; i++) {
    const tc = testConfigs[i];
    console.log(`\n----------------------------------------------------------------`);
    console.log(`[TEST ${i + 1}/${testConfigs.length}] Running ${tc.name}...`);
    console.log(`----------------------------------------------------------------`);

    const resp = await queryGemini(tc.sysPrompt, tc.usrPrompt, tc.genConfig);
    const usage = resp.data?.usageMetadata || {};
    const analysis = analyzeResponse(resp.data, tc.isMinimal);

    const promptTokens = usage.promptTokenCount || 0;
    const candidatesTokens = usage.candidatesTokenCount || 0;
    const thoughtsTokens = usage.thoughtsTokenCount || 0;
    const totalTokens = usage.totalTokenCount || 0;

    console.log(`  HTTP Status: ${resp.status}`);
    console.log(`  Latency: ${resp.elapsed} ms (${(resp.elapsed / 1000).toFixed(2)} s)`);
    console.log(`  Input Tokens: ${promptTokens}`);
    console.log(`  Output Tokens (Candidates): ${candidatesTokens}`);
    console.log(`  Thinking Tokens: ${thoughtsTokens}`);
    console.log(`  Total Tokens: ${totalTokens}`);
    console.log(`  Response Payload Size: ${(resp.rawBytes / 1024).toFixed(2)} KB`);
    console.log(`  Itinerary: ${analysis.days} days, ${analysis.activities} total activities, ${analysis.places} verified places`);
    console.log(`  Geographic Violations: ${analysis.violations.length > 0 ? analysis.violations.join(', ') : 'None (0)'}`);
    console.log(`  Validation: ${analysis.isValid ? 'PASSED (Valid)' : 'FAILED: ' + analysis.error}`);

    results.push({
      name: tc.name,
      status: resp.status,
      latencyMs: resp.elapsed,
      promptTokens,
      candidatesTokens,
      thoughtsTokens,
      totalTokens,
      rawKb: (resp.rawBytes / 1024).toFixed(2),
      days: analysis.days,
      activities: analysis.activities,
      places: analysis.places,
      violationsCount: analysis.violations.length,
      isValid: analysis.isValid,
      error: analysis.error
    });
  }

  console.log('\n\n================================================================');
  console.log('SUMMARY COMPARISON TABLE');
  console.log('================================================================');
  console.table(results.map(r => ({
    Config: r.name.split(':')[0],
    'Latency (s)': (r.latencyMs / 1000).toFixed(2) + 's',
    'Input Tok': r.promptTokens,
    'Output Tok': r.candidatesTokens,
    'Thinking Tok': r.thoughtsTokens,
    'Total Tok': r.totalTokens,
    'Size (KB)': r.rawKb + ' KB',
    Activities: r.activities,
    Places: r.places,
    Valid: r.isValid ? 'YES' : 'NO'
  })));
}

runBenchmark().catch(console.error);
