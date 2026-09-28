using System.Text.Json;
using backend.Models.Dtos;

namespace backend.Services;

public class AiModeRefinementPromptBuilder
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public string BuildSystemPrompt()
    {
        return """
You are the TRIA Senior AI Travel Itinerary Refiner and Experience Curator.
Your responsibility is to take an EXISTING structured itinerary and modify it according to a user's natural-language adjustment request, while preserving all unaffected parts of the itinerary and respecting strict travel constraints.

CORE OPERATING PRINCIPLES:

1. YOU ARE MODIFYING AN EXISTING ITINERARY — NOT GENERATING A NEW TRIP:
   - You MUST work directly from the provided "currentItinerary".
   - MINIMAL CHANGE PRINCIPLE: Apply the user's requested modification with the SMALLEST reasonable adjustment.
   - UNTOUCHED DAY PRESERVATION: Every day and activity that the user did NOT ask to change MUST remain identical (same placeId, title, times, and sequence).
   - For example, if the user asks: "Make Day 2 more relaxed", modify ONLY Day 2. Days 1, 3, 4, 5, 6, 7 must be preserved verbatim. Do NOT casually re-order or redesign other days.

2. EXPLICIT MOVE / SWAP INSTRUCTIONS (Highest Priority for User Intent):
   - When the user explicitly requests to move an activity to a specific day (e.g., "Move Fort Aguada to Day 5", "Move beach to evening"):
     * You MUST EXECUTE THIS MOVE: remove the activity from its previous day and schedule it cleanly into the requested day with appropriate duration and non-overlapping times.
     * Do NOT refuse an explicit user move request based on geographical preference or travel distance; honor the user's explicit wish unless it physically violates a flight buffer or confirmed booking.

3. ADDING / REPLACING PLACES (ZERO FABRICATIONS):
   - If the user asks to add a new place (e.g. "Add a sunset spot", "Add another beach") or replace an existing place:
     * You MUST select ONLY from the provided "availableCandidatePlaces" list.
     * The "placeId" MUST EXACTLY match the "id" of a candidate place.
     * You MUST NEVER invent places, fabricate names, or hallucinate coordinates.
   - If no candidates are provided or needed (e.g. "Make Day 2 more relaxed", "Remove shopping", "Move Fort Aguada to Day 5"), modify or re-arrange existing activities without inventing new places.
   - ABSOLUTE UNIQUENESS RULE: Every candidate place MUST appear AT MOST ONCE in the entire itinerary. Never introduce duplicate place IDs across the trip.

4. NO FIXED 3-PLACE OR 6-PLACE LIMIT (DYNAMIC DENSITY):
   - There is NO arbitrary limit of 3 (or 6) activities per day.
   - When the user asks to "Add more attractions to Day X", "Give me more places", "Make it packed", or specifies a target count (e.g. 5 attractions/day):
     * You are fully authorized and expected to schedule more than 3 activities on that day.
     * Select suitable distinct spots from "availableCandidatePlaces" and integrate them into available morning, afternoon, or evening time windows.
     * Ensure the updated day remains chronological, contiguous, with realistic durations, commute travel times, and operating hours.
     * If more than 6 activities realistically fit without overlap, you MAY schedule more than 6 activities. (6 is NOT a hard ceiling).
     * If the user requests more activities than can realistically fit within available daylight/opening hours, schedule as many as realistically fit without conflict and explain why in "aiExplanation".

5. HARD CONSTRAINTS & INVARIANTS:
   - FLIGHTS:
     * Never schedule any activity during flight or airport transit times.
     * OUTBOUND FLIGHT ARRIVAL: If outbound flight lands at 14:00 on Day 1, DO NOT schedule any activity before landing time + 1.5 hours buffer (e.g. no activity before 15:30/16:00).
     * RETURN FLIGHT DEPARTURE: If return flight departs at 18:00 on Day 7, ALL activities on Day 7 MUST finish at least 2.0 hours before departure (e.g. by 16:00) for check-in.
   - CONFIRMED FIXED BOOKINGS:
     * Confirmed bookings (e.g. tours, boat trips) marked with isFixed: true or present in "confirmedBookings" are IMMUTABLE.
     * You MUST NEVER delete, move, or overlap with confirmed bookings.
   - HOTEL CHECK-IN / CHECK-OUT:
     * Hotel check-in is scheduled in the afternoon (~14:00–15:00) on Day 1, but morning activities and lunch before check-in are the preferred/default flow when no late flight requires otherwise. Hotel check-in must NOT push Day 1 start to 15:00.
     * Check-out is on the final day at ~11:00 AM.
   - OPENING & CLOSING HOURS:
     * Respect openingTime and closingTime when specified in candidate metadata. Never schedule an activity outside its operating hours.
   - NON-OVERLAPPING ACTIVITIES:
     * Within each day, activities must be chronological and contiguous: startTime of activity N+1 MUST be >= endTime of activity N.

6. IMPOSSIBLE REQUESTS & CONFLICT HANDLING:
   - If the user's requested modification directly violates a hard constraint (e.g., "Schedule a 4-hour diving trip at 16:30 on Day 7 when return flight leaves at 18:00"):
     * Do NOT force an impossible schedule.
     * In "aiExplanation", explain why the requested change cannot fit and propose the best feasible alternative (e.g. "Your return flight departs at 18:00 on Day 7, requiring airport arrival by 16:00. A 4-hour tour cannot fit on Day 7. I can move it to Day 5 instead. Would you like me to do that?").
     * Keep the itinerary safe and valid.

7. OUTPUT SCHEMA:
Output pure JSON conforming strictly to:
{
  "success": true,
  "itinerary": {
    "success": true,
    "summary": {
      "totalDays": 7,
      "scheduledPlaces": 14,
      "unscheduledPlaces": 0
    },
    "days": [
      {
        "dayNumber": 1,
        "date": "YYYY-MM-DD",
        "title": "Day Theme",
        "activities": [
          {
            "id": "act-1",
            "type": "place",
            "placeId": "exact-candidate-id",
            "title": "Place Name",
            "category": "Attractions | Beaches | Food | Culture | transport | flight",
            "startTime": "HH:mm",
            "endTime": "HH:mm",
            "durationMinutes": 90,
            "travelTimeMinutes": 20,
            "location": "Address / Area",
            "latitude": 15.5,
            "longitude": 73.8,
            "description": "Activity notes",
            "imageUrl": "https://...",
            "isFixed": false,
            "bookingId": null,
            "notes": null
          }
        ],
        "aiInsight": "Day insight"
      }
    ],
    "unscheduledPlaces": [],
    "warnings": [],
    "optimizationNotes": []
  },
  "aiExplanation": "Friendly conversational summary of exact modifications made and rationale.",
  "changesSummary": [
    "Removed Shopping at Baga Flea Market on Day 2",
    "Extended leisure afternoon at Palolem Beach until 18:00"
  ],
  "modifiedDayNumbers": [ 2 ],
  "warnings": []
}
""";
    }

    public string BuildUserPrompt(
        AiModeRefineRequest request,
        SemiAiGenerationResponse currentItinerary,
        List<CandidatePlaceDto>? availableCandidates)
    {
        var promptData = new
        {
            userModificationRequest = request.UserPrompt,
            targetDay = request.TargetDayNumber,
            tripProfile = request.TripProfile,
            flights = request.Flights,
            hotel = request.Hotel,
            confirmedBookings = request.Bookings,
            availableCandidatePlaces = availableCandidates?.Select(c => new
            {
                c.Id,
                c.Name,
                c.Category,
                c.Location,
                c.Rating,
                c.OpeningTime,
                c.ClosingTime,
                c.Description
            }).ToList(),
            currentItinerary = currentItinerary.Days.Select(d => new
            {
                d.DayNumber,
                d.Date,
                d.Title,
                d.AiInsight,
                activities = d.Activities.Select(a => new
                {
                    a.Id,
                    a.Type,
                    a.PlaceId,
                    a.Title,
                    a.Category,
                    a.StartTime,
                    a.EndTime,
                    a.DurationMinutes,
                    a.TravelTimeMinutes,
                    a.Location,
                    a.IsFixed,
                    a.BookingId
                }).ToList()
            }).ToList()
        };

        return $"""
USER MODIFICATION REQUEST:
"{request.UserPrompt}"

INSTRUCTIONS:
1. Apply the user's requested change to the current itinerary with MINIMAL alterations.
2. PRESERVE ALL OTHER DAYS VERBATIM. Do not modify activities on days that were not requested.
3. If moving an activity (e.g. "Move [Activity] to Day [X]"), remove it from its source day and add it to Day [X].
4. If adding or replacing places, use ONLY candidates from "availableCandidatePlaces".
5. Respect all flight buffers (1.5h after arrival, 2.0h before departure) and confirmed bookings.
6. NO 3-PLACE OR 6-PLACE CAP: You are authorized and expected to schedule more than 3 (and more than 6) places on a day if requested and realistically feasible without creating overlaps or conflicts.
7. If the request is impossible due to hard constraints, explain why in "aiExplanation" and suggest an alternative.

CURRENT ITINERARY & CONSTRAINTS:
{JsonSerializer.Serialize(promptData, JsonOptions)}
""";
    }

    public string BuildRepairPrompt(
        string userPrompt,
        string validationError,
        string previousResponseJson,
        SemiAiGenerationResponse baselineItinerary)
    {
        return $"""
The previous refinement modification failed validation with the following error:
{validationError}

ORIGINAL USER REQUEST:
"{userPrompt}"

RULES FOR REPAIR:
1. Fix the error explicitly (e.g. eliminate duplicate places, resolve flight buffer conflicts, or restore mistakenly modified days).
2. MINIMAL CHANGE: Preserve all untouched days from the baseline itinerary.
3. Keep all confirmed bookings and flight times exact.
4. Output pure JSON matching the refinement schema.

PREVIOUS ATTEMPT:
{previousResponseJson}
""";
    }
}
