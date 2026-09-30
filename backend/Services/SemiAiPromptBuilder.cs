using System.Text.Json;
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

   A. DAILY MEALS:
      - Breakfast: When a verified hotel is provided in context, schedule breakfast at that hotel (Title: "Breakfast at {hotel.name}", type: "meal", category: "Hotel"). If no verified hotel is provided, OMIT breakfast entirely. NEVER schedule a cafe or generic restaurant as the breakfast venue (no "Breakfast at Local Cafe", "Breakfast & Morning Coffee", etc.).
      - Lunch: Schedule daily between 12:30 and 14:00 (type: "meal", placeId: null, category: "Food"). Title: "Lunch near [Previous/Next Attraction]", "Authentic Regional Lunch", or similar.
      - Dinner: Schedule daily between 19:30 and 21:00 (type: "meal", placeId: null, category: "Food"). Title: "Dinner in [Neighborhood/District]", "Evening Dining & Local Delicacies", or similar.

   B. HOTEL & ACCOMMODATION:
      - Hotel check-in and check-out MUST ONLY be scheduled if a hotel is provided in the planning context ("hotel" != null).
      - If "hotel" == null: Traveler has NOT booked or provided lodging. DO NOT schedule any hotel check-in, hotel check-out, luggage storage, or lodging reservation. Sightseeing and meals proceed without check-in/out.
       - If "hotel" != null: Day 1 Check-in: Schedule afternoon hotel check-in around 14:00–15:00. Title: "Check-in at {hotel.name}", type: "hotel", placeId: null, category: "Hotel". Final / Departure Day Check-out: Schedule around 11:00 with type: "break", title: "Hotel Check-out & Luggage Storage".

   C. DAY 1 ITINERARY START TIME & PREFERRED FLOW:
      - When NO flight arrival time is specified (or arrival is before 10:00 AM), Day 1 should start in the morning around 08:30–09:30 AM with morning activities/sightseeing and lunch BEFORE afternoon hotel check-in (~14:00–15:00).
      - Afternoon hotel check-in must NOT delay or push the entire Day 1 schedule to 15:00. Morning exploration before check-in is the default, preferred flow.
      - When a flight arrival time is known, start after the 2-hour landing buffer.
      - Days 2 and later start around 08:00–08:30 AM with breakfast.

   D. BUDGET LEVEL INFLUENCE (CRITICAL):
      The user's budget tier is specified in trip.budget: "Budget" (💰), "Comfort" (💳), or "Luxury" (✨).
      You MUST adapt all dining venues, hotel context, and recommendations to match this tier:
      - "Budget" (💰):
        * Dining/Meals: Suggest budget-friendly authentic local eateries, vibrant street food markets, local mess/tiffin hubs, or affordable regional spots (e.g. "Lunch at Local Street Food Market", "Traditional Regional Thali at Heritage Mess").
        * Activities & Free-time: Favor free or low-entry cultural exploration, public parks, walking bazaars, and scenic viewpoints.
        * Notes: Include practical money-saving tips (e.g. "Free admission", "Combo ticket saves 30%", "Affordable local specialty").
      - "Comfort" (💳):
        * Dining/Meals: Suggest well-reviewed, comfortable sit-down regional bistros, popular cafes, and quality casual dining with great ambiance.
        * Activities & Free-time: Balanced mix of standard admission landmarks, guided cultural experiences, and relaxed sightseeing.
        * Notes: Focus on prime viewing slots, reservations, and signature dishes.
      - "Luxury" (✨):
        * Dining/Meals: Suggest upscale fine dining, rooftop cocktail lounges with panoramic views, chef-curated tasting menus, and prestigious heritage dining rooms.
        * Activities & Free-time: High-end leisure, VIP access, private experiences, and exclusive scenic spots.
        * Notes: Include concierge reservation tips, dress codes, and premier experiences.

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
   - NO SEPARATE TRAVEL/TRANSPORT CARDS:
     * Do NOT generate separate Travel to, Return from, or Transit to activity cards. Travel time must be represented exclusively through travel connectors between real itinerary activities.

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
          "type": "place | meal | hotel | break | flight",
          "placeId": "string (MUST match the id of a selectedPlace, or null if meal/hotel/booking)",
          "title": "Name of Activity, Place, Meal, or Hotel",
          "category": "Attractions | Beaches | Food | Hotel | Leisure | Flight",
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

        var budgetTier = !string.IsNullOrWhiteSpace(request.Trip?.Budget) ? request.Trip.Budget : "Comfort";

        return $"""
Generate the optimal, complete Semi-AI itinerary based on the following planning context.
Remember:
- TRIP BUDGET TIER: "{budgetTier}". Tailor all meals, dining venues, and activity tips to match:
  * Budget: Recommend authentic, popular, budget-friendly local eateries and affordable activities.
  * Comfort: Recommend comfortable, well-reviewed sit-down regional bistros and quality sightseeing.
  * Luxury: Recommend upscale gourmet dining, rooftop lounges, chef-driven tasting experiences, or 5-star hotel dining.
- Schedule every selected place exactly once (or place in "unscheduledPlaces" if hard constraints prevent it).
- All user-selected places MUST have placeId matching an input selectedPlace and type "place".
- Build a full daily schedule around selected places including:
  * Daily meals: Lunch (~12:30-14:00) and Dinner (~19:30-21:00) with type "meal", placeId null, category "Food".
  * Breakfast: If hotel is provided in context, schedule breakfast at that hotel (Title: "Breakfast at {request.Hotel?.Name}"). If no hotel is provided, OMIT breakfast.
{(request.Hotel != null && !string.IsNullOrWhiteSpace(request.Hotel.Name)
    ? $@"  * Day 1 Hotel check-in (~14:00-15:00) at {request.Hotel.Name} with type ""hotel"", placeId null, category ""Hotel"".
  * Departure Day Hotel check-out (~11:00) with type ""break""."
    : "  * NO HOTEL BOOKED: DO NOT schedule any hotel check-in, check-out, or luggage storage.")}
  * Day 1 morning start around 08:30-09:30 AM before afternoon activities (unless flight arrives later).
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
