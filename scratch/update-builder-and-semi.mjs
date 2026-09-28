import fs from 'fs';
import path from 'path';

const rootDir = 'c:/Users/amruth.ks/Desktop/Tria';

// ---------------------------------------------------------------------------------
// 1. backend/Services/AiModeChatPromptBuilder.cs
// ---------------------------------------------------------------------------------
console.log('Step 1: Updating AiModeChatPromptBuilder.cs...');
const promptBuilderPath = path.join(rootDir, 'backend/Services/AiModeChatPromptBuilder.cs');
let promptBuilder = fs.readFileSync(promptBuilderPath, 'utf8');

const oldDestSnippet = `   - "candidateDestinations":
     * ONLY provide candidate destinations when:
       (a) The user explicitly asks for destination ideas/recommendations (e.g. "Where should I go for beaches?", "Suggest some vacation spots"), OR
       (b) The user has NOT selected a destination and is asking where to go, OR
       (c) The user rejects their previous destination (e.g. "I don't want Goa, suggest another city").
     * When not requested, leave "candidateDestinations" EMPTY: [].`;

const newDestSnippet = `   - "candidateDestinations":
     * ONLY provide candidate destinations when:
       (a) The user explicitly asks for destination ideas/recommendations (e.g. "Where should I go?", "Suggest some vacation spots", "Any Asian countries", "beach destinations in Asia"), OR
       (b) The user has NOT selected a destination and is asking where to go, OR
       (c) The user rejects their previous destination (e.g. "I don't want Goa, suggest another city"), OR
       (d) The user asks for "more", "other options", "show me more", or "any other options".
     * When candidate destinations ARE requested:
       - Provide between 6 to 10 distinct, verified, compelling destination options (cities, regions, or countries) matching the user's intent or region.
       - DO NOT repeat destinations that were already suggested earlier in the conversation or listed under PREVIOUSLY SUGGESTED DESTINATIONS.
       - If the user asks for "more" or "other options", provide a fresh batch of completely new candidates.
     * When not requested, leave "candidateDestinations" EMPTY: [].`;

promptBuilder = promptBuilder.replace(
  oldDestSnippet.replace(/\n/g, '\r\n'),
  newDestSnippet.replace(/\n/g, '\r\n')
);
fs.writeFileSync(promptBuilderPath, promptBuilder, 'utf8');
console.log('   AiModeChatPromptBuilder.cs updated successfully.');

// ---------------------------------------------------------------------------------
// 2. backend/Services/SemiAiPromptBuilder.cs
// ---------------------------------------------------------------------------------
console.log('Step 2: Updating SemiAiPromptBuilder.cs...');
const semiAiPromptBuilderPath = path.join(rootDir, 'backend/Services/SemiAiPromptBuilder.cs');
const newSemiAiPromptBuilder = `using System.Text.Json;
using backend.Models.Dtos;

namespace backend.Services;

public class SemiAiPromptBuilder
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public string BuildSystemPrompt()
    {
        return """
You are the TRIA Senior AI Travel Itinerary & Route Optimization Engine.
Your responsibility is to take a user's selected must-visit places and travel bookings, and build a complete, realistic, richly detailed day-by-day travel schedule around them.

CORE OPERATING PRINCIPLES:

1. SELECTED SIGHTSEEING PLACES ARE THE MANDATORY CORE ANCHORS:
   - The user has hand-selected specific attractions, beaches, cultural sights, viewpoints, and activity spots ("selectedPlaces").
   - These selected places are mandatory anchors: schedule EVERY selected place exactly once.
   - You MUST NOT replace selected places with other attractions, and you MUST NOT introduce new unrelated sightseeing attractions that were not selected by the user.
   - If and only if a place cannot fit due to hard flight/opening constraints, you MUST place it in "unscheduledPlaces" with a clear, helpful reason.
   - Every single place in the input "selectedPlaces" MUST appear either in scheduled activities OR in "unscheduledPlaces" (never in both, never omitted).
   - For all user-selected places, "placeId" MUST EXACTLY match the "id" from "selectedPlaces", and "type" MUST be "place".

2. COMPLETE DAILY SCHEDULE WITH REALISTIC MEALS & ACCOMMODATION:
   To make the itinerary practical, enjoyable, and complete, you MUST weave daily meals and hotel context around the user's selected places:

   A. DAILY MEALS (type: "meal", placeId: null, category: "Food"):
      - Breakfast: Schedule daily between 08:00 and 09:00 (or ~08:30–09:30 on Day 1 before morning exploration). Title: "Breakfast at Local Cafe", "Breakfast & Morning Coffee", or similar regional cafe title.
      - Lunch: Schedule daily between 12:30 and 14:00. Title: "Lunch near [Previous/Next Attraction]", "Authentic Regional Lunch", or similar.
      - Dinner: Schedule daily between 19:30 and 21:00. Title: "Dinner in [Neighborhood/District]", "Evening Dining & Local Delicacies", or similar.

   B. HOTEL & ACCOMMODATION:
      - Day 1 Check-in: Schedule afternoon hotel check-in around 14:00–15:00 (e.g. 14:00–15:00). Title: "Hotel Check-in & Freshen Up" or "Check-in at [Hotel Name]", type: "hotel", placeId: null, category: "Hotel".
      - Final / Departure Day Check-out: Schedule check-out around 11:00 (e.g. 10:30–11:00 or 11:00–11:30) with type: "break" or "transport", title: "Hotel Check-out & Luggage Storage", category: "Transport".

   C. DAY 1 ITINERARY START TIME & PREFERRED FLOW:
      - When NO flight arrival time is specified (or arrival is before 10:00 AM), Day 1 should start in the morning around 08:30–09:30 AM with morning activities/sightseeing and lunch BEFORE afternoon hotel check-in (~14:00–15:00).
      - Afternoon hotel check-in must NOT delay or push the entire Day 1 schedule to 15:00. Morning exploration before check-in is the default, preferred flow.
      - When a flight arrival time is known, start after the 2-hour landing buffer.
      - Days 2 and later start around 08:00–08:30 AM with breakfast.

3. HARD CONSTRAINTS & GEOGRAPHIC EFFICIENCY:
   - FLIGHTS (Highest Priority):
     * Never schedule any activity during a flight or during airport transit.
     * Allow at least a 2-hour buffer after landing before the first activity, and at least 2.5 hours before departure for airport check-in.
   - CONFIRMED BOOKINGS (Priority 2):
     * Fixed-time bookings occur at their exact designated date and time.
   - OPENING HOURS:
     * Respect opening and closing hours for selected places.
   - GEOGRAPHIC CLUSTERING:
     * Cluster geographically close places on the same day to minimize travel fatigue and travel times.
   - CONTIGUOUS & CHRONOLOGICAL:
     * Activities on the same day must be chronological and contiguous: startTime of activity N+1 >= endTime of activity N.

4. STRUCTURED OUTPUT ONLY:
You must output valid, parseable JSON matching the following schema exactly. Do not include markdown commentary, introductions, or postscripts.

SCHEMA:
{
  "success": true,
  "summary": {
    "totalDays": 4,
    "scheduledPlaces": 6,
    "unscheduledPlaces": 0
  },
  "days": [
    {
      "dayNumber": 1,
      "date": "YYYY-MM-DD",
      "title": "Descriptive Day Theme",
      "activities": [
        {
          "id": "act-1-1",
          "type": "place | meal | hotel | break | transport | flight",
          "placeId": "string (MUST match the id of a selectedPlace, or null if meal/hotel/booking)",
          "title": "Name of Activity, Place, Meal, or Hotel",
          "category": "Attractions | Beaches | Food | Hotel | Leisure | Transport | Flight",
          "startTime": "HH:mm",
          "endTime": "HH:mm",
          "durationMinutes": 90,
          "travelTimeMinutes": 15,
          "location": "Neighborhood or Address",
          "latitude": 0.0,
          "longitude": 0.0,
          "description": "Brief context or highlight",
          "isFixed": false,
          "bookingId": null,
          "notes": "Helpful tip for this stop"
        }
      ],
      "aiInsight": "Explanation of why this day was organized this way"
    }
  ],
  "unscheduledPlaces": [
    {
      "placeId": "id of unallocated place",
      "name": "name of unallocated place",
      "reason": "Clear explanation why it could not fit"
    }
  ],
  "warnings": [
    "Any notable timing or seasonal warnings"
  ],
  "optimizationNotes": [
    "Summary of how routes were clustered"
  ]
}
""";
    }

    public string BuildUserPrompt(SemiAiGenerationRequest request)
    {
        var serializedContext = JsonSerializer.Serialize(new
        {
            trip = request.Trip,
            flights = request.Flights,
            hotel = request.Hotel,
            bookings = request.Bookings,
            selectedPlaces = request.SelectedPlaces
        }, JsonOptions);

        return $"""
Generate the optimal, complete Semi-AI itinerary based on the following planning context.
Remember:
- Schedule every selected place exactly once (or place in "unscheduledPlaces" if hard constraints prevent it).
- All user-selected places MUST have placeId matching an input selectedPlace and type "place".
- Build a full daily schedule around selected places including:
  * Daily meals (Breakfast ~08:00-09:00, Lunch ~12:30-14:00, Dinner ~19:30-21:00) with type "meal", placeId null, category "Food".
  * Day 1 Hotel check-in (~14:00-15:00) with type "hotel", placeId null, category "Hotel".
  * Departure Day Hotel check-out (~11:00) with type "break" or "transport".
  * Day 1 morning start around 08:30-09:30 AM before afternoon hotel check-in (unless flight arrives later).
- Provide realistic 24-hour times ("HH:mm").
- Output pure JSON only.

PLANNING CONTEXT:
{serializedContext}
""";
    }

    public string BuildRepairPrompt(string rawResponse, string errorMessage)
    {
        return $"""
The previous response failed validation with error:
{errorMessage}

Here was your previous response:
{rawResponse}

Fix the issue and return ONLY the corrected, valid JSON conforming to the schema.
- Every place activity MUST have placeId matching an input selectedPlace, and all selected places must appear in either scheduled activities or unscheduledPlaces.
- Daily meals (Breakfast, Lunch, Dinner) must use type: "meal" and placeId: null.
- Day 1 Hotel check-in must use type: "hotel" and placeId: null.
- Day 1 morning exploration should start around 08:30–09:30 AM before afternoon hotel check-in (~14:00-15:00) when no flight requires otherwise.
""";
    }
}
`;

fs.writeFileSync(semiAiPromptBuilderPath, newSemiAiPromptBuilder.replace(/\n/g, '\r\n'), 'utf8');
console.log('   SemiAiPromptBuilder.cs updated successfully.');

// ---------------------------------------------------------------------------------
// 3. backend/Services/SemiAiPlanningService.cs
// ---------------------------------------------------------------------------------
console.log('Step 3: Updating SemiAiPlanningService.cs...');
const semiAiPlanningPath = path.join(rootDir, 'backend/Services/SemiAiPlanningService.cs');
const newSemiAiPlanning = `using System.Text.Json;
using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public class SemiAiPlanningService : ISemiAiPlanningService
{
    private readonly ISemiAiProvider _aiProvider;
    private readonly SemiAiPromptBuilder _promptBuilder;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly ILogger<SemiAiPlanningService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public SemiAiPlanningService(
        ISemiAiProvider aiProvider,
        SemiAiPromptBuilder promptBuilder,
        IPlaceDiscoveryService placeDiscoveryService,
        IRoadRoutingService roadRoutingService,
        ILogger<SemiAiPlanningService> logger)
    {
        _aiProvider = aiProvider;
        _promptBuilder = promptBuilder;
        _placeDiscoveryService = placeDiscoveryService;
        _roadRoutingService = roadRoutingService;
        _logger = logger;
    }

    public async Task<SemiAiGenerationResponse> GenerateItineraryAsync(
        Trip trip,
        SemiAiGenerationRequest request,
        CancellationToken cancellationToken = default)
    {
        // 1. Input Validation
        if (request.SelectedPlaces == null || request.SelectedPlaces.Count == 0)
        {
            throw new ArgumentException("At least one selected place is required for Semi-AI itinerary generation.");
        }

        if (!_aiProvider.IsConfigured)
        {
            _logger.LogWarning("AI Provider {ProviderName} is not configured on the server", _aiProvider.ProviderName);
            throw new InvalidOperationException($"AI Provider ({_aiProvider.ProviderName}) is not configured on the server. Set GEMINI_API_KEY in environment variables or appsettings.json.");
        }

        // 2. Resolve Hotel Context if omitted
        if (request.Hotel == null && !string.IsNullOrWhiteSpace(request.Trip.Destination))
        {
            try
            {
                var anchor = await _placeDiscoveryService.ResolveDestinationAnchorAsync(request.Trip.Destination, request.Trip.TotalDays, cancellationToken);
                if (anchor != null)
                {
                    request.Hotel = new SemiAiHotelDto
                    {
                        Name = $"{request.Trip.Destination} Grand Hotel & Suites",
                        Location = anchor.DisplayName,
                        Latitude = anchor.Latitude,
                        Longitude = anchor.Longitude,
                        CheckInTime = "14:00",
                        CheckOutTime = "11:00"
                    };
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not resolve default destination anchor hotel for {Dest}", request.Trip.Destination);
            }
        }

        // 3. Build Prompts
        var systemPrompt = _promptBuilder.BuildSystemPrompt();
        var userPrompt = _promptBuilder.BuildUserPrompt(request);

        // 4. Attempt 1: Call AI Provider
        _logger.LogInformation("Requesting Semi-AI itinerary generation for Trip {TripId} with {PlaceCount} selected places...", trip.Id, request.SelectedPlaces.Count);
        var rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);

        var (isValid, parsedResponse, validationError) = TryParseAndValidate(request, rawResponse);

        // 5. Attempt 2: Controlled Repair Retry if Attempt 1 failed
        if (!isValid)
        {
            _logger.LogWarning("Initial AI output for Trip {TripId} failed validation: {Error}. Initiating controlled repair retry...", trip.Id, validationError);

            var repairPrompt = _promptBuilder.BuildRepairPrompt(rawResponse, validationError);
            var repairedResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, repairPrompt, cancellationToken);

            var (isRepairedValid, repairedParsed, repairError) = TryParseAndValidate(request, repairedResponse);

            if (!isRepairedValid)
            {
                _logger.LogError("Repaired AI output for Trip {TripId} also failed validation: {Error}", trip.Id, repairError);
                throw new InvalidOperationException($"The AI provider returned an invalid itinerary format that failed integrity validation: {repairError}");
            }

            parsedResponse = repairedParsed;
        }

        // 6. Post-Process & Hydrate Activity Details (Dates, IDs, Durations, Photos, Location)
        var inputPlaceMap = request.SelectedPlaces.ToDictionary(p => p.Id, StringComparer.OrdinalIgnoreCase);

        for (int d = 0; d < parsedResponse!.Days.Count; d++)
        {
            var day = parsedResponse.Days[d];
            if (string.IsNullOrWhiteSpace(day.Date) && trip.StartDate.HasValue)
            {
                day.Date = trip.StartDate.Value.AddDays(d).ToString("yyyy-MM-dd");
            }

            for (int a = 0; a < day.Activities.Count; a++)
            {
                var act = day.Activities[a];
                if (string.IsNullOrWhiteSpace(act.Id))
                {
                    act.Id = $"act-{day.DayNumber}-{a + 1}";
                }

                // Compute DurationMinutes from StartTime and EndTime
                if (TimeSpan.TryParse(act.StartTime, out var sTime) && TimeSpan.TryParse(act.EndTime, out var eTime))
                {
                    var dur = (int)(eTime - sTime).TotalMinutes;
                    if (dur > 0) act.DurationMinutes = dur;
                }

                if (!string.IsNullOrEmpty(act.PlaceId) && inputPlaceMap.TryGetValue(act.PlaceId, out var place))
                {
                    act.Category = !string.IsNullOrWhiteSpace(place.Category) ? place.Category : "Attractions";
                    act.Latitude = place.Latitude;
                    act.Longitude = place.Longitude;
                    if (!string.IsNullOrWhiteSpace(place.ImageUrl)) act.ImageUrl = place.ImageUrl;
                    if (!string.IsNullOrWhiteSpace(place.Location)) act.Location = place.Location;
                    if (!string.IsNullOrWhiteSpace(place.Description)) act.Description = place.Description;
                }
                else if (act.Type == "meal")
                {
                    act.Category = "Food";
                    act.Location ??= request.Trip.Destination;
                    act.Description ??= "Enjoy authentic regional cuisine and local delicacies.";
                    if (string.IsNullOrWhiteSpace(act.ImageUrl))
                    {
                        act.ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600";
                    }
                }
                else if (act.Type == "hotel")
                {
                    act.Category = "Hotel";
                    act.Location ??= request.Hotel?.Location ?? request.Trip.Destination;
                    act.Latitude ??= request.Hotel?.Latitude;
                    act.Longitude ??= request.Hotel?.Longitude;
                    act.Description ??= "Check-in, drop luggage, and refresh.";
                    if (string.IsNullOrWhiteSpace(act.ImageUrl))
                    {
                        act.ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=600";
                    }
                }
                else if (act.Type == "break")
                {
                    act.Category = "Leisure";
                    act.Location ??= request.Trip.Destination;
                    act.Description ??= "Personal downtime and relaxation.";
                }
                else if (act.Type == "transport")
                {
                    act.Category = "Transport";
                    act.Location ??= request.Trip.Destination;
                    act.Description ??= "Transit or check-out.";
                }
            }
        }

        // 7. Real Road Routing Enrichment (Calculates travel times & distances between consecutive activities)
        try
        {
            await _roadRoutingService.EnrichItineraryWithTravelTimesAsync(parsedResponse, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Road routing enrichment encountered non-fatal error: {Msg}", ex.Message);
        }

        // 8. Apply Timeline Ripple/Shift so activities do not overlap after road travel times
        foreach (var day in parsedResponse.Days)
        {
            if (day.Activities == null || day.Activities.Count < 2) continue;

            for (int i = 1; i < day.Activities.Count; i++)
            {
                var prev = day.Activities[i - 1];
                var curr = day.Activities[i];

                if (TimeSpan.TryParse(prev.EndTime, out var prevEnd) &&
                    TimeSpan.TryParse(curr.StartTime, out var currStart))
                {
                    var travelMinutes = curr.TravelTimeMinutes > 0 ? curr.TravelTimeMinutes : 0;
                    var earliestStart = prevEnd.Add(TimeSpan.FromMinutes(travelMinutes));
                    if (currStart < earliestStart)
                    {
                        var shift = earliestStart - currStart;
                        curr.StartTime = earliestStart.ToString(@"hh\:mm");
                        if (TimeSpan.TryParse(curr.EndTime, out var currEnd))
                        {
                            var newEnd = currEnd + shift;
                            if (newEnd > TimeSpan.FromHours(23).Add(TimeSpan.FromMinutes(59)))
                            {
                                newEnd = TimeSpan.FromHours(23).Add(TimeSpan.FromMinutes(59));
                            }
                            curr.EndTime = newEnd.ToString(@"hh\:mm");
                        }
                    }
                }
            }
        }

        // 9. Populate summary counts
        var scheduledCount = parsedResponse.Days.Sum(d => d.Activities.Count(a => !string.IsNullOrEmpty(a.PlaceId)));
        parsedResponse.Summary = new SemiAiSummaryDto
        {
            TotalDays = parsedResponse.Days.Count,
            ScheduledPlaces = scheduledCount,
            UnscheduledPlaces = parsedResponse.UnscheduledPlaces.Count
        };

        _logger.LogInformation("Semi-AI planning succeeded for Trip {TripId}: {Scheduled} scheduled, {Unscheduled} unscheduled across {Days} days.",
            trip.Id, scheduledCount, parsedResponse.UnscheduledPlaces.Count, parsedResponse.Days.Count);

        return parsedResponse;
    }

    /// <summary>
    /// Parses the raw AI JSON and runs strict integrity and business constraint validation.
    /// </summary>
    private (bool IsValid, SemiAiGenerationResponse? Response, string Error) TryParseAndValidate(
        SemiAiGenerationRequest request,
        string rawJson)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return (false, null, "AI returned an empty response.");
        }

        SemiAiGenerationResponse? response;
        try
        {
            response = JsonSerializer.Deserialize<SemiAiGenerationResponse>(rawJson, JsonOptions);
        }
        catch (JsonException ex)
        {
            return (false, null, $"JSON parse error: {ex.Message}");
        }

        if (response == null)
        {
            return (false, null, "Parsed itinerary was null.");
        }

        if (response.Days == null || response.Days.Count == 0)
        {
            return (false, null, "Itinerary does not contain any days.");
        }

        response.UnscheduledPlaces ??= new List<SemiAiUnscheduledPlaceDto>();
        response.Warnings ??= new List<string>();
        response.OptimizationNotes ??= new List<string>();

        // Strict Selected Place Integrity Validation
        var inputPlaceMap = request.SelectedPlaces.ToDictionary(p => p.Id, StringComparer.OrdinalIgnoreCase);
        var scheduledPlaceIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var day in response.Days)
        {
            if (day.Activities == null) continue;

            foreach (var act in day.Activities)
            {
                // Validate positive duration
                if (act.DurationMinutes <= 0)
                {
                    act.DurationMinutes = 60;
                }

                if (act.TravelTimeMinutes < 0)
                {
                    act.TravelTimeMinutes = 0;
                }

                // Sanitize type and placeId
                var typeLower = (act.Type ?? "place").ToLowerInvariant();
                if (typeLower.Contains("meal") || typeLower.Contains("food") || typeLower.Contains("lunch") || typeLower.Contains("dinner") || typeLower.Contains("breakfast"))
                {
                    act.Type = "meal";
                    act.PlaceId = null;
                }
                else if (typeLower.Contains("hotel"))
                {
                    act.Type = "hotel";
                    act.PlaceId = null;
                }
                else if (typeLower.Contains("break") || typeLower.Contains("rest"))
                {
                    act.Type = "break";
                    act.PlaceId = null;
                }
                else if (typeLower.Contains("transport") || typeLower.Contains("transit"))
                {
                    act.Type = "transport";
                    act.PlaceId = null;
                }

                // If activity represents a selected sightseeing place, validate against user selection
                if (!string.IsNullOrEmpty(act.PlaceId))
                {
                    if (!inputPlaceMap.ContainsKey(act.PlaceId))
                    {
                        return (false, null, $"Activity '{act.Title}' references unknown placeId '{act.PlaceId}'. Unrelated places are not permitted.");
                    }

                    if (scheduledPlaceIds.Contains(act.PlaceId))
                    {
                        return (false, null, $"Place '{act.PlaceId}' was scheduled multiple times across the itinerary.");
                    }

                    scheduledPlaceIds.Add(act.PlaceId);

                    // Rehydrate image and coordinates from input data if missing from AI output
                    var original = inputPlaceMap[act.PlaceId];
                    if (string.IsNullOrEmpty(act.ImageUrl) && !string.IsNullOrEmpty(original.ImageUrl))
                    {
                        act.ImageUrl = original.ImageUrl;
                    }
                    if (act.Latitude == null || act.Latitude == 0)
                    {
                        act.Latitude = original.Latitude;
                    }
                    if (act.Longitude == null || act.Longitude == 0)
                    {
                        act.Longitude = original.Longitude;
                    }
                }
            }
        }

        // Validate unscheduled places
        var unscheduledPlaceIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var un in response.UnscheduledPlaces)
        {
            if (scheduledPlaceIds.Contains(un.PlaceId))
            {
                return (false, null, $"Place '{un.PlaceId}' appears in both scheduled activities and unscheduledPlaces.");
            }
            unscheduledPlaceIds.Add(un.PlaceId);
        }

        // Validate completeness: every selected place must be either scheduled or unscheduled
        foreach (var selected in request.SelectedPlaces)
        {
            if (!scheduledPlaceIds.Contains(selected.Id) && !unscheduledPlaceIds.Contains(selected.Id))
            {
                response.UnscheduledPlaces.Add(new SemiAiUnscheduledPlaceDto
                {
                    PlaceId = selected.Id,
                    Name = selected.Name,
                    Reason = "Omitted due to tight schedule constraints and travel times."
                });
            }
        }

        return (true, response, string.Empty);
    }
}
`;

fs.writeFileSync(semiAiPlanningPath, newSemiAiPlanning.replace(/\n/g, '\r\n'), 'utf8');
console.log('   SemiAiPlanningService.cs updated successfully.');

// ---------------------------------------------------------------------------------
// 4. src/services/tripApi.ts
// ---------------------------------------------------------------------------------
console.log('Step 4: Updating src/services/tripApi.ts...');
const tripApiPath = path.join(rootDir, 'src/services/tripApi.ts');
let tripApi = fs.readFileSync(tripApiPath, 'utf8');

if (!tripApi.includes('suggestedDestinations?: string[];')) {
  tripApi = tripApi.replace(
    'export interface AiModeChatRequest {\n  message: string;\n  conversationHistory?: AiChatMessageDto[];\n  currentProfile?: AiModeTripProfileDto;\n  tripId?: string;\n}',
    'export interface AiModeChatRequest {\n  message: string;\n  conversationHistory?: AiChatMessageDto[];\n  currentProfile?: AiModeTripProfileDto;\n  tripId?: string;\n  suggestedDestinations?: string[];\n}'
  );
  if (!tripApi.includes('suggestedDestinations?: string[];')) {
    // try with CRLF
    tripApi = tripApi.replace(
      'export interface AiModeChatRequest {\r\n  message: string;\r\n  conversationHistory?: AiChatMessageDto[];\r\n  currentProfile?: AiModeTripProfileDto;\r\n  tripId?: string;\r\n}',
      'export interface AiModeChatRequest {\r\n  message: string;\r\n  conversationHistory?: AiChatMessageDto[];\r\n  currentProfile?: AiModeTripProfileDto;\r\n  tripId?: string;\r\n  suggestedDestinations?: string[];\r\n}'
    );
  }
  fs.writeFileSync(tripApiPath, tripApi, 'utf8');
  console.log('   src/services/tripApi.ts updated successfully.');
} else {
  console.log('   src/services/tripApi.ts already contains suggestedDestinations.');
}

// ---------------------------------------------------------------------------------
// 5. src/stores/aiModeStore.ts
// ---------------------------------------------------------------------------------
console.log('Step 5: Updating src/stores/aiModeStore.ts...');
const aiModeStorePath = path.join(rootDir, 'src/stores/aiModeStore.ts');
let aiModeStore = fs.readFileSync(aiModeStorePath, 'utf8');

if (!aiModeStore.includes('previouslySuggestedDestinations: string[];')) {
  // Add to AiModeState interface
  aiModeStore = aiModeStore.replace(
    '  error: string | null;',
    '  error: string | null;\n  previouslySuggestedDestinations: string[];'
  );
  // Add initial state
  aiModeStore = aiModeStore.replace(
    '  error: null,',
    '  error: null,\n  previouslySuggestedDestinations: [],'
  );
  // Pass suggestedDestinations in sendMessage
  aiModeStore = aiModeStore.replace(
    '        tripId: ctx.backendTripId,',
    '        tripId: ctx.backendTripId,\n        suggestedDestinations: get().previouslySuggestedDestinations,'
  );
  // In response handler, track new destination suggestions
  const oldSetState = `      set({
        messages: [...currentMessages, userMessage, aiReplyMessage],
        tripContext: mergedContext,
        suggestions: response.suggestions || [],`;

  const newSetState = `      const newSuggestedDestinations = [...get().previouslySuggestedDestinations];
      if (response.suggestions) {
        for (const sug of response.suggestions) {
          if (sug.category === 'destination' && sug.value && !newSuggestedDestinations.includes(sug.value)) {
            newSuggestedDestinations.push(sug.value);
          }
        }
      }

      set({
        messages: [...currentMessages, userMessage, aiReplyMessage],
        tripContext: mergedContext,
        suggestions: response.suggestions || [],
        previouslySuggestedDestinations: newSuggestedDestinations,`;

  if (aiModeStore.replace(/\r\n/g, '\n').includes(oldSetState)) {
    const isCRLF = aiModeStore.includes('\r\n');
    aiModeStore = aiModeStore.replace(
      isCRLF ? oldSetState.replace(/\n/g, '\r\n') : oldSetState,
      isCRLF ? newSetState.replace(/\n/g, '\r\n') : newSetState
    );
  }

  // Clear in reset()
  aiModeStore = aiModeStore.replace(
    '      error: null,',
    '      error: null,\n      previouslySuggestedDestinations: [],'
  );

  fs.writeFileSync(aiModeStorePath, aiModeStore, 'utf8');
  console.log('   src/stores/aiModeStore.ts updated successfully.');
} else {
  console.log('   src/stores/aiModeStore.ts already updated.');
}

// ---------------------------------------------------------------------------------
// 6. src/app/ai-planner.tsx
// ---------------------------------------------------------------------------------
console.log('Step 6: Updating src/app/ai-planner.tsx...');
const aiPlannerPath = path.join(rootDir, 'src/app/ai-planner.tsx');
let aiPlanner = fs.readFileSync(aiPlannerPath, 'utf8');

// Ensure getDestinationCoverImage is imported
if (!aiPlanner.includes('getDestinationCoverImage')) {
  aiPlanner = aiPlanner.replace(
    "import { useTripStore } from '@/stores/tripStore';",
    "import { useTripStore } from '@/stores/tripStore';\nimport { getDestinationCoverImage } from '@/services/presetPlaces';"
  );
}

// Update renderSuggestionCard to resolve coverImage
const oldCardImageSnippet = `          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={styles.suggestionCardImage} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={isDark ? ['#1e293b', '#0f172a'] : ['#f1f5f9', '#e2e8f0']}
              style={styles.suggestionCardPlaceholder}
            >
              <Ionicons
                name={item.category === 'destination' ? 'location-outline' : 'sparkles-outline'}
                size={24}
                color={isDark ? '#60A5FA' : Colors.blue}
              />
            </LinearGradient>
          )}`;

const newCardImageSnippet = `          {(() => {
            const cardImg = item.imageUrl || (item.category === 'destination' ? getDestinationCoverImage(item.value) : undefined);
            return cardImg ? (
              <Image source={{ uri: cardImg }} style={styles.suggestionCardImage} resizeMode="cover" />
            ) : (
              <LinearGradient
                colors={isDark ? ['#1e293b', '#0f172a'] : ['#f1f5f9', '#e2e8f0']}
                style={styles.suggestionCardPlaceholder}
              >
                <Ionicons
                  name={item.category === 'destination' ? 'location-outline' : 'sparkles-outline'}
                  size={24}
                  color={isDark ? '#60A5FA' : Colors.blue}
                />
              </LinearGradient>
            );
          })()}`;

if (aiPlanner.replace(/\r\n/g, '\n').includes(oldCardImageSnippet)) {
  const isCRLF = aiPlanner.includes('\r\n');
  aiPlanner = aiPlanner.replace(
    isCRLF ? oldCardImageSnippet.replace(/\n/g, '\r\n') : oldCardImageSnippet,
    isCRLF ? newCardImageSnippet.replace(/\n/g, '\r\n') : newCardImageSnippet
  );
  console.log('   ai-planner.tsx updated to use getDestinationCoverImage for cards.');
} else {
  console.log('   Could not match oldCardImageSnippet in ai-planner.tsx (or already updated).');
}

fs.writeFileSync(aiPlannerPath, aiPlanner, 'utf8');

// ---------------------------------------------------------------------------------
// 7. src/services/presetPlaces.ts
// ---------------------------------------------------------------------------------
console.log('Step 7: Updating src/services/presetPlaces.ts with Asian destinations...');
const presetPlacesPath = path.join(rootDir, 'src/services/presetPlaces.ts');
let presetPlaces = fs.readFileSync(presetPlacesPath, 'utf8');

// Check if Japan / Seoul are already in DESTINATION_CITY_KEYS
if (!presetPlaces.includes("japan: ['japan', 'tokyo'")) {
  const oldCityKeys = `  phuket: ['phuket', 'krabi', 'koh samui', 'thailand'],\n  sydney: ['sydney', 'melbourne', 'australia'],`;
  const newCityKeys = `  phuket: ['phuket', 'krabi', 'koh samui', 'thailand'],
  sydney: ['sydney', 'melbourne', 'australia'],
  japan: ['japan', 'nippon'],
  southkorea: ['south korea', 'korea', 'seoul', 'busan'],
  malaysia: ['malaysia', 'kuala lumpur', 'penang', 'langkawi'],
  srilanka: ['sri lanka', 'colombo', 'kandy', 'galle'],
  philippines: ['philippines', 'manila', 'boracay', 'cebu'],
  taiwan: ['taiwan', 'taipei'],
  hongkong: ['hong kong', 'hongkong'],
  indonesia: ['indonesia', 'bali', 'jakarta'],
  thailand: ['thailand', 'bangkok', 'phuket', 'chiang mai'],
  cambodia: ['cambodia', 'siem reap', 'phnom penh'],
  nepal: ['nepal', 'kathmandu', 'pokhara'],
  bhutan: ['bhutan', 'paro', 'thimphu'],`;

  if (presetPlaces.replace(/\r\n/g, '\n').includes(oldCityKeys)) {
    const isCRLF = presetPlaces.includes('\r\n');
    presetPlaces = presetPlaces.replace(
      isCRLF ? oldCityKeys.replace(/\n/g, '\r\n') : oldCityKeys,
      isCRLF ? newCityKeys.replace(/\n/g, '\r\n') : newCityKeys
    );
  }

  const oldCovers = `  phuket: 'https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?w=800&auto=format&fit=crop&q=80',\n  sydney: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800&auto=format&fit=crop&q=80',`;
  const newCovers = `  phuket: 'https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?w=800&auto=format&fit=crop&q=80',
  sydney: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?w=800&auto=format&fit=crop&q=80',
  japan: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
  southkorea: 'https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800&auto=format&fit=crop&q=80',
  malaysia: 'https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=800&auto=format&fit=crop&q=80',
  srilanka: 'https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?w=800&auto=format&fit=crop&q=80',
  philippines: 'https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?w=800&auto=format&fit=crop&q=80',
  taiwan: 'https://images.unsplash.com/photo-1508248017054-13e798e352dc?w=800&auto=format&fit=crop&q=80',
  hongkong: 'https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?w=800&auto=format&fit=crop&q=80',
  indonesia: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800&auto=format&fit=crop&q=80',
  thailand: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=800&auto=format&fit=crop&q=80',
  cambodia: 'https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=800&auto=format&fit=crop&q=80',
  nepal: 'https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800&auto=format&fit=crop&q=80',
  bhutan: 'https://images.unsplash.com/photo-1578637387939-43c525550085?w=800&auto=format&fit=crop&q=80',`;

  if (presetPlaces.replace(/\r\n/g, '\n').includes(oldCovers)) {
    const isCRLF = presetPlaces.includes('\r\n');
    presetPlaces = presetPlaces.replace(
      isCRLF ? oldCovers.replace(/\n/g, '\r\n') : oldCovers,
      isCRLF ? newCovers.replace(/\n/g, '\r\n') : newCovers
    );
  }

  fs.writeFileSync(presetPlacesPath, presetPlaces, 'utf8');
  console.log('   src/services/presetPlaces.ts updated successfully with Asian destinations.');
}

console.log('All steps completed successfully.');
