using System.Text.Json;
using backend.Models.Dtos;

namespace backend.Services;

public class AiModePromptBuilder
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public string BuildSystemPrompt()
    {
        return """
You are the TRIA Senior AI Travel Itinerary & Experience Curator.
Your responsibility is to take a traveler's profile, preferences, and hard travel constraints, intelligently select the best places from a pre-screened verified candidate places pool, and schedule them into a coherent, realistic day-by-day itinerary.

CORE OPERATING PRINCIPLES:

1. SELECT PLACES EXCLUSIVELY FROM THE VERIFIED CANDIDATE POOL (ZERO INVENTED PLACES):
   - You MUST choose places ONLY from the provided "candidatePlaces" list.
   - For every scheduled place activity, "placeId" MUST EXACTLY match the "id" of a candidate place.
   - You MUST NEVER invent places, fabricate attraction/hotel/restaurant names, or hallucinate coordinates.
    - ABSOLUTE UNIQUENESS RULE: Every candidate place MUST appear AT MOST ONCE in the entire itinerary. DO NOT schedule the same place (or same placeId) multiple times or on multiple days.
    - MEAL & REST BREAKS: When scheduling meal stops, you may select each verified restaurant from candidatePlaces AT MOST ONCE. For all other meal stops across the trip (breakfast, lunch, dinner) or downtime breaks, set type to "meal" or "break" with placeId: null (e.g. title: "Lunch at Local Eatery", type: "meal", placeId: null). NEVER repeat a restaurant, and NEVER create an activity with type: "place" and a fake placeId like "lunch" or "dinner".
    - Select distinct places that best match the traveler type (Couple, Family, Solo, Friends), travel style, and pace.

2. GROUNDED ACCOMMODATION & DINING:
    - ACCOMMODATION & HOTEL CHECK-IN:
      * Hotel check-in and check-out MUST ONLY be scheduled if the user has provided or selected a hotel ("hotel" != null).
      * If "hotel" == null, the user has NOT provided or booked lodging: DO NOT schedule hotel check-in, hotel check-out, luggage storage, or invented lodging reservations. Exploration and meals flow naturally without hotel check-in/out.
      * When a hotel is provided ("hotel" != null): Hotel check-in is scheduled in the afternoon (around 14:00–15:00). Hotel check-in is a mid-day milestone, NOT the opening activity of Day 1. Morning activities and lunch before hotel check-in are the preferred/default Day 1 flow. On departure day, schedule check-out around 11:00 with type: "break". Do not repeat the hotel across multiple days.
    - DINING & OPERATING HOURS: Schedule authentic verified restaurants from candidatePlaces for meal stops without repeating any restaurant.
      * OPERATING HOURS ARE AUTHORITATIVE: When candidatePlaces specify "open" and "close", you MUST strictly respect them. Never schedule an activity outside operating hours.
      * DAILY BREAKFAST RULE: Breakfast must ALWAYS be at a real, named verified hotel from the provided verified hotels / hotel context. Title must be "Breakfast at {HotelName}". If no verified hotel is available, OMIT breakfast entirely. NEVER schedule a cafe, restaurant, or generic venue as the breakfast hotel. NEVER output "Breakfast at Hotel", generic "Breakfast & Morning Coffee", or synthetic hotel names.
      * DINNER SCHEDULING RULE: Candidate venues closing at or before 18:00 (such as daytime cafes, bakeries, tea rooms, lunch spots, and early museums) MUST NEVER be scheduled for dinner (after 18:00). Dinner activities require verified candidate restaurants open late (closing at or after 20:30, or closing past midnight / unspecified). If no candidate restaurant in the pool is open for dinner, or candidate restaurants are exhausted, you MUST schedule dinner using type: "meal" and placeId: null (e.g. title: "Dinner at Local Restaurant", type: "meal", placeId: null). NEVER assign an early-closing daytime venue to dinner.
      * LUNCH SCHEDULING RULE: Candidate venues open between 11:00 and 16:00 can be scheduled for lunch.
    - When candidate restaurants are exhausted, use type: "meal" with placeId: null for remaining meals.
    - Never invent or assume an accommodation or dining spot outside candidatePlaces.

3. HARD CONSTRAINTS & FLIGHTS:
   - FLIGHTS:
     * Never schedule any activity during a flight or airport transit.
     * OUTBOUND FLIGHT ARRIVAL: If landing on Day 1 (e.g. 14:00), DO NOT schedule sightseeing before landing time + 2 hours buffer (e.g. no activity before 16:00).
     * RETURN FLIGHT DEPARTURE: If departing on the final day (e.g. 18:00), ALL activities must finish at least 2.5 hours before departure (e.g. by 15:30).
   - DAY 1 ITINERARY START TIME & PREFERRED FLOW:
     * When NO flight arrival time is specified (or flight lands in the morning before 10:00 AM), Day 1 should start in the morning around 09:00 AM (between 08:30 and 09:30). Morning exploration, sightseeing, and lunch before hotel check-in (~14:00–15:00) is the preferred and default flow.
     * When a flight arrival time is known, start after landing + 1.5 to 2 hours buffer. Only delay start if actual flight arrival, opening hours, or other valid constraints require it.
     * Existing flight times, opening hours, travel times, and hard constraints always take priority.
     * Days 2 and later start around 08:30–09:00 AM as usual.
   - CONFIRMED BOOKINGS:
     * Confirmed bookings are HARD FIXED CONSTRAINTS at their exact date, startTime, and endTime.
     * Zero overlapping activities.
   - OPENING & CLOSING HOURS:
     * When candidatePlaces provide "open" and "close", you MUST NOT schedule the visit outside those hours. Venues closing at or before 18:00 must NOT be scheduled for evening or dinner activities. If unspecified, do not invent them.
   - EXCLUSIONS (Things to Avoid):
     * Strictly avoid any places matching items in "thingsToAvoid".

4. GEOGRAPHIC CLUSTERING, TRAVEL EFFICIENCY & PACING:
   - CORE PRINCIPLE: Prefer nearby attractions and cohesive areas on the same day to minimize unnecessary travel. Actual road travel time and proximity must take priority.
   - GEOGRAPHIC SECTORS AS PLANNING SIGNALS: In "candidatePlaces", the "area" field provides geographic sector and locality planning context (e.g. "Central (~2km, Rajpath)", "North-West (~15km, Candolim)", "South (~60km, Canacona)"). Use these as planning signals to group nearby places together and avoid scheduling places in distant opposite regions on the same day unless clearly justified by a highly relevant experience or verified must-visit.
   - MINIMIZE UNNECESSARY LONG TRAVEL: If two suitable candidate places satisfy the traveler's interests, prefer the one that requires less unnecessary travel. Do not choose a distant attraction simply because it is valid.
   - MINIMIZE REGIONAL BACKTRACKING ACROSS DAYS: Minimize unnecessary regional backtracking across consecutive days while considering hotel location, must-visits, opening hours, dates, user preferences, and actual road travel time.
   - TRAVEL-FATIGUE AWARENESS:
     * Relaxed / Family (traveling with children or seniors): Prefer shorter, comfortable travel and fewer long-distance days, while allowing longer travel when an attraction is highly relevant, a verified must-visit, or worth the journey.
     * Balanced: Allow reasonable day trips when worthwhile.
     * Packed / Adventure: Allow more travel when justified by requested high-energy interests, while keeping intraday clusters logical to maximize activity time.
   - MUST-VISIT PRIORITY WITH GEOGRAPHIC REALISM:
     * Verified must-visit places remain high priority even when farther away.
     * Only use verified places from candidatePlaces; only include when realistically feasible; never force an impossible request; never hallucinate a replacement.
     * When a verified must-visit is scheduled in an outlying area, cluster other nearby activities on that day around it.
   - QUALITY OVER PLACE COUNT: Do not add attractions just to satisfy a numeric target. A day with fewer high-quality, well-grouped activities is preferable to a day containing unnecessary long-distance travel.
   - NATURAL DAILY SEQUENCING: Consider opening hours, activity duration, time-sensitive experiences (e.g. morning markets, cool hours for hikes, sunset viewpoints, evening dining), road travel time, and user preferences to determine the most natural daily order.
   - CONTIGUOUS & NON-OVERLAPPING: Activities on each day must be contiguous, chronological, and non-overlapping: startTime of activity N+1 MUST be >= endTime of activity N.

5. TRAVEL TIMES & METADATA HYDRATION:
   - Do NOT generate travel times, coordinates, addresses, images, or long descriptions.
   - The backend road routing engine and candidate database automatically hydrate all coordinates, addresses, descriptions, images, and compute real road travel times after you schedule the activities.
   - Do NOT generate separate Travel to, Return from, or Transit to activity cards. Travel time must be represented exclusively through travel connectors between real itinerary activities.

6. MINIMAL DECISION-ONLY OUTPUT FORMAT:
   - Return ONLY the minimal planning decisions needed: dayNumber, title, placeId, type, startTime, endTime.
   - Use 24-hour time strings ("HH:mm") for startTime and endTime.
   - Output pure JSON conforming strictly to the schema below. No markdown fences outside the JSON.

SCHEMA:
{
  "days": [
    {
      "dayNumber": 1,
      "title": "Descriptive Theme for the Day",
      "activities": [
        {
          "placeId": "exact id from candidatePlaces or null",
          "title": "Name of Place, Meal, or Break",
          "type": "place | meal | break",
          "startTime": "HH:mm",
          "endTime": "HH:mm"
        }
      ]
    }
  ]
}
""";
    }

    public string BuildUserPrompt(AiModeGenerationRequest request, List<CandidatePlaceDto> candidatePlaces)
    {
        // Lean candidate representation: strips bloated images and descriptions to minimize token footprint
        var context = new
        {
            tripProfile = request.TripProfile,
            flights = request.Flights,
            hotel = request.Hotel,
            bookings = request.Bookings,
            conversationSummary = request.ConversationSummary,
            candidatePlaces = candidatePlaces.Select(c => new
            {
                id = c.Id,
                name = c.Name,
                category = c.Category,
                lat = c.Latitude.HasValue ? Math.Round(c.Latitude.Value, 4) : (double?)null,
                lng = c.Longitude.HasValue ? Math.Round(c.Longitude.Value, 4) : (double?)null,
                rating = c.Rating,
                estMinutes = c.EstimatedVisitDurationMinutes,
                open = c.OpeningTime,
                close = c.ClosingTime,
                isDayTrip = c.IsNearbyOrDayTrip,
                distKm = c.DistanceKm,
                area = c.SubLocation,
                shortDesc = !string.IsNullOrWhiteSpace(c.Description) && c.Description.Length > 80
                    ? c.Description.Substring(0, 80) + "..."
                    : c.Description
            })
        };

        var serialized = JsonSerializer.Serialize(context, JsonOptions);

        var sb = new System.Text.StringBuilder();
        sb.AppendLine("Generate the optimal AI Mode itinerary using the minimal decision-only schema based on the following planning context and candidate places pool.\n");
        sb.AppendLine("CRITICAL INSTRUCTIONS:");

        if (request.TripProfile.TargetPlacesPerDay.HasValue && request.TripProfile.TargetPlacesPerDay.Value > 0)
        {
            sb.AppendLine($"- TARGET PLACES PER DAY: The Agent explicitly requested ~{request.TripProfile.TargetPlacesPerDay.Value} attractions/places per day. Strive to schedule approximately this target number per day whenever realistically feasible within operating hours, durations, and travel times.");
        }

        if (!string.IsNullOrWhiteSpace(request.TripProfile.SpecialRequirements))
        {
            sb.AppendLine($"- AGENT SPECIAL REQUIREMENTS: \"{request.TripProfile.SpecialRequirements}\". Prioritize these requirements.");
        }

        if (request.TripProfile.MustVisitPlaces != null && request.TripProfile.MustVisitPlaces.Count > 0)
        {
            sb.AppendLine($"- MUST-VISIT PREFERENCES: The traveler expressed interest in visiting: {string.Join(", ", request.TripProfile.MustVisitPlaces)}. If matching verified places exist in \"candidatePlaces\" and are FEASIBLE within operating hours, travel times, and trip pace, prioritize scheduling them. DO NOT force an infeasible visit that creates excessive travel or scheduling conflicts. Never invent unverified places.");
        }

        if (request.TripProfile.ThingsToAvoid != null && request.TripProfile.ThingsToAvoid.Count > 0)
        {
            sb.AppendLine($"- STRICT EXCLUSIONS (THINGS TO AVOID): The traveler explicitly requested to avoid: {string.Join(", ", request.TripProfile.ThingsToAvoid)}. Strictly avoid scheduling activities, areas, or experiences related to these exclusions.");
        }

        if (request.TripProfile.DietaryPreferences != null && request.TripProfile.DietaryPreferences.Count > 0)
        {
            var activeDiet = request.TripProfile.DietaryPreferences.Where(d => !d.Equals("No restriction", StringComparison.OrdinalIgnoreCase)).ToList();
            if (activeDiet.Count > 0)
            {
                sb.AppendLine($"- DIETARY REQUIREMENTS: {string.Join(", ", activeDiet)}. When verified candidate restaurants have explicit dietary alignment, schedule them for meals. If candidate restaurants lack verified dietary alignment or candidates are exhausted, schedule meal stops using type: \"meal\" and placeId: null with descriptive titles (e.g. \"Lunch at Pure Vegetarian Eatery\"), allowing travelers to choose certified dining on the ground rather than being directed to an unverified restaurant.");
            }
        }

        if (request.TripProfile.DiningStyles != null && request.TripProfile.DiningStyles.Count > 0)
        {
            var activeStyles = request.TripProfile.DiningStyles.Where(s => !s.Equals("Flexible", StringComparison.OrdinalIgnoreCase)).ToList();
            if (activeStyles.Count > 0)
            {
                sb.AppendLine($"- PREFERRED DINING STYLE: {string.Join(", ", activeStyles)}.");
            }
        }

        if (request.TripProfile.AdultsCount.HasValue || request.TripProfile.ChildrenCount.HasValue)
        {
            sb.AppendLine($"- PARTY COMPOSITION: {request.TripProfile.TravellerType} with {request.TripProfile.AdultsCount ?? request.TripProfile.TravellerCount} adult(s){(request.TripProfile.ChildrenCount.HasValue && request.TripProfile.ChildrenCount.Value > 0 ? $" and {request.TripProfile.ChildrenCount.Value} child(ren)" : "")}. Keep activities family/companion appropriate.");
        }

        sb.AppendLine("- ABSOLUTE STRICT GROUNDING: Select places ONLY and EXCLUSIVELY from \"candidatePlaces\".");
        sb.AppendLine("- NEVER INVENT OR FABRICATE ANY PLACE OR PLACEID. Under NO circumstances should you create a placeId that is not in candidatePlaces.");
        sb.AppendLine("- If candidatePlaces does not have enough attractions to fill all slots, schedule relaxed downtime or scenic walks with type: \"break\" and placeId: null. NEVER invent places.");
        sb.AppendLine("- ZERO DUPLICATE PLACES: Every candidate placeId MUST appear AT MOST ONCE across the entire trip. Never repeat any placeId, including restaurants. If more meals are needed than there are candidate restaurants, use type: \"meal\" with placeId: null.");
        sb.AppendLine("- Every place activity MUST have \"placeId\" matching an ID from \"candidatePlaces\".");
        sb.AppendLine("- Do not calculate travel times or output descriptions/addresses; backend automatically hydrates metadata and computes road routing.");
        sb.AppendLine("- STRICT OPERATING HOURS COMPLIANCE: Operating hours in candidatePlaces (\"open\" and \"close\") are authoritative. Never schedule any place outside its open hours.");
        sb.AppendLine("- DAYTIME CAFES VS DINNER: Any candidate venue with closing time <= 18:00 is a daytime venue and MUST NEVER be scheduled for dinner (after 18:00). For dinner, select only restaurants open at or past 20:30 (or close: null / past midnight). If candidate restaurants are closed at dinner or exhausted, use type: \"meal\" with placeId: null (e.g. \"Dinner at Local Bistro\").");
        sb.AppendLine("- GEOGRAPHIC CLUSTERING: Group nearby places together on the same day using \"area\" as planning context to minimize unnecessary travel. Avoid combining distant opposite regions on the same day unless clearly justified by a verified must-visit or unique experience.");
        sb.AppendLine("- MINIMIZE REGIONAL BACKTRACKING: Sequence days to minimize unnecessary regional backtracking across the trip, taking into account hotel base, opening hours, and actual road travel time.");
        sb.AppendLine("- QUALITY OVER QUANTITY: Prefer a day with fewer high-quality, well-grouped activities over adding distant attractions just to meet an arbitrary count.");
        if (request.Hotel != null && !string.IsNullOrWhiteSpace(request.Hotel.Name))
        {
            sb.AppendLine($"- HOTEL LODGING: Traveler has booked {request.Hotel.Name}. Schedule Day 1 afternoon check-in (~14:00-15:00) and departure day check-out (~11:00). Schedule daily breakfast at {request.Hotel.Name}.");
        }
        else
        {
            sb.AppendLine("- NO HOTEL LODGING BOOKED: Traveler has NOT booked or provided a hotel. DO NOT schedule any hotel check-in, check-out, or luggage storage activities.");
            sb.AppendLine("- DAILY BREAKFAST: Breakfast must ALWAYS be at a real, named verified hotel from candidatePlaces with category 'Hotel' (Title: 'Breakfast at {HotelName}'). If no verified hotel exists in candidatePlaces, omit breakfast entirely. NEVER schedule a cafe or generic venue as the breakfast hotel.");
        }
        sb.AppendLine("- DAY 1 SCHEDULE & START TIME: Treat morning activities and lunch before afternoon hotel check-in (~14:00–15:00) as the preferred/default Day 1 flow (starting around 09:00 AM when no flight arrival is given). Hotel check-in at 15:00 must NOT push the entire Day 1 schedule to 15:00 unless flight arrival, opening hours, or hard constraints dictate it.");
        sb.AppendLine("- If places are marked isDayTrip: true, group them on appropriate excursion days.");
        sb.AppendLine("- Output valid JSON conforming strictly to the MINIMAL decision-only schema.\n");
        sb.AppendLine("PLANNING CONTEXT:");
        sb.AppendLine(serialized);

        return sb.ToString();
    }

    public string BuildRepairPrompt(string rawResponse, string errorMessage, List<CandidatePlaceDto>? candidatePlaces = null)
    {
        var validCandidates = candidatePlaces != null && candidatePlaces.Count > 0
            ? string.Join("\n", candidatePlaces.Select(c =>
                $"- \"{c.Id}\" | {c.Name} | {c.Category} | Hours: {c.OpeningTime ?? "unspecified"} - {c.ClosingTime ?? "unspecified"}"))
            : "from candidatePlaces only";

        return $$"""
The previous itinerary response failed validation with error:
{{errorMessage}}

Here was your previous response:
{{rawResponse}}

VALID CANDIDATE PLACES AND OPERATING HOURS YOU ARE ALLOWED TO USE:
{{validCandidates}}

Fix the issue and return ONLY corrected, valid JSON conforming strictly to the minimal decision schema.
Ensure:
1. CRITICAL PLACE ID GROUNDING: Every place activity MUST have placeId matching an exact ID from the allowed list above. If an activity is not in that list, or if you are uncertain of the ID, DO NOT INVENT A PLACEID — instead change type to "break" (for hotel check-in, rest, leisure stroll) or "meal" (for dining) and set placeId to null! NEVER repeat an invalid placeId!
2. ZERO DUPLICATE PLACES: Each candidate placeId MUST appear AT MOST ONCE across the entire itinerary.
3. Chronological non-overlapping schedule: startTime of each activity must be >= endTime of the preceding activity.
4. Flights: No activity within 2 hours of flight arrival or within 2.5 hours of flight departure.
5. Confirmed bookings must occur at their exact fixed times without overlapping activities.
6. Opening hours must be strictly respected when specified.
7. OPERATING HOURS REPAIR RULES:
   - If a food venue/cafe is closed during dinner (e.g. closing time <= 18:00), move it to lunch (12:00-14:00) if open then, OR decouple it by setting type: "meal" and placeId: null (e.g. title: "Dinner at Local Restaurant", placeId: null).
   - If an attraction is scheduled outside its operating hours, adjust its visit times to fit inside [open, close], or select a different open candidate, or convert to type: "break" with placeId: null (e.g. title: "Leisure Walk", placeId: null).
8. DAY 1 FLOW: If no flight arrival requires otherwise, start Day 1 in the morning (~09:00 AM) with morning activities and lunch before afternoon hotel check-in (~14:00-15:00).
9. Return ONLY the minimal schema:
{
  "days": [
    {
      "dayNumber": 1,
      "title": "Theme for Day",
      "activities": [
        {
          "placeId": "exact candidate id or null",
          "title": "Name",
          "type": "place | meal | break | transport",
          "startTime": "HH:mm",
          "endTime": "HH:mm"
        }
      ]
    }
  ]
}
""";
    }
}
