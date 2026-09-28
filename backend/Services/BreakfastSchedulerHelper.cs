using System;
using System.Collections.Generic;
using System.Linq;
using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Authoritative helper for meal hotel venues in itineraries:
/// 1. Breakfast strictly and exclusively uses authentic verified hotels (never use a cafe or restaurant as breakfast hotel).
/// 2. Lunch and Dinner suggest verified hotel venues directly in the activity title ("Lunch at Hotel B", "Dinner at Hotel C").
/// 3. Prefers DIFFERENT hotels across meal slots and avoids repeating the same hotel consecutively.
/// 4. Does NOT create separate hotel visits; meal activities remain Food/meal activities (excluded from 3-attraction minimum).
/// 5. Never assigns discovered meal hotels to request.Hotel.
/// </summary>
public static class BreakfastSchedulerHelper
{
    private static readonly TimeSpan MorningCutoff = TimeSpan.FromHours(11); // Breakfast starts before 11:00 AM

    /// <summary>
    /// Checks whether a hotel DTO is an authentic, non-synthetic, verified hotel.
    /// </summary>
    public static bool IsValidVerifiedHotel(SemiAiHotelDto? hotel)
    {
        if (hotel == null) return false;
        if (string.IsNullOrWhiteSpace(hotel.Name)) return false;

        var name = hotel.Name.Trim();
        if (name.Equals("Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Breakfast at Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Grand Hotel & Suites", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Local Cafe", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Morning Coffee", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Near Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Nearby Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Hotel Restaurant", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Restaurant", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        // Must have non-zero authentic coordinates
        if (!hotel.Latitude.HasValue || !hotel.Longitude.HasValue) return false;
        if (hotel.Latitude.Value == 0 && hotel.Longitude.Value == 0) return false;

        return true;
    }

    /// <summary>
    /// Checks whether a candidate place is an authentic, non-synthetic, verified hotel.
    /// </summary>
    public static bool IsValidVerifiedHotel(CandidatePlaceDto? hotel)
    {
        if (hotel == null) return false;
        if (string.IsNullOrWhiteSpace(hotel.Name)) return false;

        var name = hotel.Name.Trim();
        if (name.Equals("Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Breakfast at Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Grand Hotel & Suites", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Local Cafe", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Morning Coffee", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Near Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Nearby Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Hotel Restaurant", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Restaurant", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!hotel.Latitude.HasValue || !hotel.Longitude.HasValue) return false;
        if (hotel.Latitude.Value == 0 && hotel.Longitude.Value == 0) return false;

        return true;
    }

    /// <summary>
    /// Checks whether an activity represents a valid verified hotel breakfast.
    /// </summary>
    public static bool IsVerifiedHotelBreakfast(SemiAiActivityDto act)
    {
        if (act == null || string.IsNullOrWhiteSpace(act.Title)) return false;

        var title = act.Title.Trim();
        if (!title.StartsWith("Breakfast at ", StringComparison.OrdinalIgnoreCase)) return false;

        var hotelName = title.Substring("Breakfast at ".Length).Trim();
        if (string.IsNullOrWhiteSpace(hotelName) ||
            hotelName.Equals("Hotel", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Grand Hotel & Suites", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Local Cafe", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Nearby Hotel", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!act.Latitude.HasValue || !act.Longitude.HasValue) return false;
        if (act.Latitude.Value == 0 && act.Longitude.Value == 0) return false;

        return true;
    }

    /// <summary>
    /// Checks whether an activity represents any verified hotel meal (Breakfast, Lunch, or Dinner).
    /// </summary>
    public static bool IsVerifiedHotelMeal(SemiAiActivityDto act)
    {
        if (act == null || string.IsNullOrWhiteSpace(act.Title)) return false;

        var title = act.Title.Trim();
        bool isHotelMeal = title.StartsWith("Breakfast at ", StringComparison.OrdinalIgnoreCase) ||
                           title.StartsWith("Lunch at ", StringComparison.OrdinalIgnoreCase) ||
                           title.StartsWith("Dinner at ", StringComparison.OrdinalIgnoreCase);

        if (!isHotelMeal) return false;

        string hotelName = string.Empty;
        if (title.StartsWith("Breakfast at ", StringComparison.OrdinalIgnoreCase))
            hotelName = title.Substring("Breakfast at ".Length).Trim();
        else if (title.StartsWith("Lunch at ", StringComparison.OrdinalIgnoreCase))
            hotelName = title.Substring("Lunch at ".Length).Trim();
        else if (title.StartsWith("Dinner at ", StringComparison.OrdinalIgnoreCase))
            hotelName = title.Substring("Dinner at ".Length).Trim();

        if (string.IsNullOrWhiteSpace(hotelName) ||
            hotelName.Equals("Hotel", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Grand Hotel & Suites", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Local Cafe", StringComparison.OrdinalIgnoreCase) ||
            hotelName.Contains("Nearby Hotel", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!act.Latitude.HasValue || !act.Longitude.HasValue) return false;
        if (act.Latitude.Value == 0 && act.Longitude.Value == 0) return false;

        return true;
    }

    /// <summary>
    /// Checks whether an activity represents any morning breakfast or generic meal stop.
    /// </summary>
    public static bool IsMorningMealActivity(SemiAiActivityDto act, Dictionary<string, CandidatePlaceDto>? candidateMap = null)
    {
        if (act == null) return false;

        if (!TimeSpan.TryParse(act.StartTime, out var sTime) || sTime >= MorningCutoff)
            return false;

        var type = (act.Type ?? string.Empty).ToLowerInvariant();
        var cat = (act.Category ?? string.Empty).ToLowerInvariant();
        var title = (act.Title ?? string.Empty).ToLowerInvariant();

        if (title.Contains("breakfast") || title.Contains("morning coffee") || title.Contains("morning tea") || title.Contains("brunch"))
            return true;

        if (type == "meal" && (cat == "food" || cat == "hotel"))
            return true;

        if (title.Contains("cafe") || title.Contains("bakery") || title.Contains("coffee") || title.Contains("bistro"))
            return true;

        if (!string.IsNullOrWhiteSpace(act.PlaceId) && candidateMap != null && candidateMap.TryGetValue(act.PlaceId, out var cand))
        {
            var cCat = (cand.Category ?? string.Empty).ToLowerInvariant();
            var cName = (cand.Name ?? string.Empty).ToLowerInvariant();
            if (cCat == "food" || cCat.Contains("restaurant") || cCat.Contains("cafe") || cName.Contains("cafe") || cName.Contains("bakery"))
                return true;
        }

        return false;
    }

    /// <summary>
    /// Checks whether an activity represents lunch or midday dining.
    /// </summary>
    public static bool IsLunchActivity(SemiAiActivityDto act, Dictionary<string, CandidatePlaceDto>? candidateMap = null)
    {
        if (act == null) return false;

        var title = (act.Title ?? string.Empty).ToLowerInvariant();
        var type = (act.Type ?? string.Empty).ToLowerInvariant();
        var cat = (act.Category ?? string.Empty).ToLowerInvariant();

        if (title.Contains("lunch") || title.Contains("midday meal") || title.Contains("afternoon dining"))
            return true;

        if (TimeSpan.TryParse(act.StartTime, out var sTime) && sTime >= TimeSpan.FromHours(11.5) && sTime < TimeSpan.FromHours(16))
        {
            if (type == "meal" || cat == "food" || cat == "dining" || cat == "restaurant")
                return true;
        }

        return false;
    }

    /// <summary>
    /// Checks whether an activity represents dinner or evening dining.
    /// </summary>
    public static bool IsDinnerActivity(SemiAiActivityDto act, Dictionary<string, CandidatePlaceDto>? candidateMap = null)
    {
        if (act == null) return false;

        var title = (act.Title ?? string.Empty).ToLowerInvariant();
        var type = (act.Type ?? string.Empty).ToLowerInvariant();
        var cat = (act.Category ?? string.Empty).ToLowerInvariant();

        if (title.Contains("dinner") || title.Contains("supper") || title.Contains("evening dining"))
            return true;

        if (TimeSpan.TryParse(act.StartTime, out var sTime) && sTime >= TimeSpan.FromHours(18))
        {
            if (type == "meal" || cat == "food" || cat == "dining" || cat == "restaurant")
                return true;
        }

        return false;
    }

    /// <summary>
    /// Evaluates whether breakfast is feasible on a given day based on flight constraints.
    /// </summary>
    public static bool IsBreakfastFeasible(SemiAiDayDto day, int totalDays, List<SemiAiFlightDto>? flights)
    {
        if (flights == null || flights.Count == 0) return true;

        // Day 1 Outbound Arrival Constraint
        if (day.DayNumber == 1)
        {
            var arrivalFlight = flights.FirstOrDefault(f =>
                string.Equals(f.Type, "arrival", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(f.Type, "outbound", StringComparison.OrdinalIgnoreCase));

            var timeStr = arrivalFlight?.ArrivalTime ?? arrivalFlight?.DepartureTime;
            if (!string.IsNullOrWhiteSpace(timeStr) && TimeSpan.TryParse(timeStr, out var arrTime))
            {
                if (arrTime >= TimeSpan.FromHours(10))
                {
                    return false;
                }
            }
        }

        // Final/Departure Day Return Flight Constraint
        if (day.DayNumber == totalDays || day.DayNumber >= totalDays)
        {
            var departureFlight = flights.FirstOrDefault(f =>
                string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase));

            var timeStr = departureFlight?.DepartureTime ?? departureFlight?.ArrivalTime;
            if (!string.IsNullOrWhiteSpace(timeStr) && TimeSpan.TryParse(timeStr, out var depTime))
            {
                if (depTime <= TimeSpan.FromHours(10))
                {
                    return false;
                }
            }
        }

        return true;
    }

    /// <summary>
    /// Checks if an activity corresponds to an explicit place chosen by the user.
    /// User-selected places must never be removed or overwritten.
    /// </summary>
    private static bool IsUserExplicitSelectedPlace(SemiAiActivityDto act, List<SemiAiSelectedPlaceDto>? userSelectedPlaces)
    {
        if (act == null || userSelectedPlaces == null || userSelectedPlaces.Count == 0) return false;

        return userSelectedPlaces.Any(sp =>
            (!string.IsNullOrWhiteSpace(sp.Id) && string.Equals(sp.Id, act.PlaceId, StringComparison.OrdinalIgnoreCase)) ||
            (!string.IsNullOrWhiteSpace(sp.Name) && string.Equals(sp.Name, act.Title, StringComparison.OrdinalIgnoreCase)));
    }

    /// <summary>
    /// Authoritative method for meal hotel venue suggestions across Breakfast, Lunch, and Dinner:
    /// 1. If user provided a hotel: used as primary breakfast context; lunch & dinner prefer DIFFERENT verified hotels.
    /// 2. If user did not provide hotel: discovers real verified hotels via PlaceDiscoveryService pipeline without synthetic data.
    /// 3. Prefers DIFFERENT hotels across meal slots (Breakfast -> Hotel A, Lunch -> Hotel B, Dinner -> Hotel C).
    /// 4. Avoids repeating same hotel across consecutive meal slots (reuse allowed only when insufficient hotels exist).
    /// 5. Meal activity titles formatted as "Breakfast at Hotel A", "Lunch at Hotel B", "Dinner at Hotel C".
    /// 6. Does NOT create separate hotel sightseeing visits or assign discovered hotels to request.Hotel.
    /// 7. Meal activities remain Food/meal activities and are excluded from the min 3 attractions per day.
    /// 8. Safely omits or retains existing behavior if no verified hotel can be found.
    /// </summary>
    public static void EnsureDailyMealsWithHotels(
        SemiAiGenerationResponse response,
        List<SemiAiFlightDto>? flights,
        Dictionary<string, CandidatePlaceDto>? candidateMap,
        string destination,
        SemiAiHotelDto? userHotel,
        List<CandidatePlaceDto>? verifiedHotels,
        List<SemiAiSelectedPlaceDto>? userSelectedPlaces = null)
    {
        if (response?.Days == null || response.Days.Count == 0) return;

        var totalDays = response.Days.Count;
        bool hasUserHotel = userHotel != null && IsValidVerifiedHotel(userHotel);

        // Filter and deduplicate verified candidate hotels
        var pool = (verifiedHotels ?? new List<CandidatePlaceDto>())
            .Where(IsValidVerifiedHotel)
            .GroupBy(h => h.Name.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .ToList();

        // If user hotel is provided, create candidate representation for reference
        CandidatePlaceDto? userHotelCandidate = null;
        if (hasUserHotel)
        {
            userHotelCandidate = new CandidatePlaceDto
            {
                Id = userHotel!.Id ?? "user-hotel",
                Name = userHotel.Name,
                Category = "Hotel",
                Location = userHotel.Location ?? destination,
                Address = userHotel.Address ?? userHotel.Location,
                Latitude = userHotel.Latitude,
                Longitude = userHotel.Longitude,
                Rating = userHotel.Rating ?? 4.8,
                ImageUrl = userHotel.ImageUrl,
                IsVerified = true
            };
        }

        string? lastAssignedHotelId = null;
        int rotationCounter = 0;

        foreach (var day in response.Days)
        {
            day.Activities ??= new List<SemiAiActivityDto>();

            // =================================================================
            // 1. BREAKFAST VENUE RESOLUTION
            // =================================================================
            CandidatePlaceDto? bHotel = null;
            if (hasUserHotel)
            {
                // Rule 1: Use user-provided hotel as primary breakfast context
                bHotel = userHotelCandidate;
            }
            else if (pool.Count > 0)
            {
                // Prefer hotel different from previous day's dinner
                var bCandidates = pool.Where(h => !string.Equals(h.Id, lastAssignedHotelId, StringComparison.OrdinalIgnoreCase)).ToList();
                bHotel = bCandidates.Count > 0 ? bCandidates[rotationCounter % bCandidates.Count] : pool[rotationCounter % pool.Count];
                rotationCounter++;
            }

            bool hasValidHotel = bHotel != null;
            var primaryHotel = bHotel != null ? new SemiAiHotelDto
            {
                Id = bHotel.Id,
                Name = bHotel.Name,
                Location = bHotel.Address ?? bHotel.Location ?? destination,
                Latitude = bHotel.Latitude,
                Longitude = bHotel.Longitude,
                Rating = bHotel.Rating,
                ImageUrl = bHotel.ImageUrl,
                Address = bHotel.Address
            } : null;

            var existingBreakfastActs = day.Activities
                .Where(a => IsMorningMealActivity(a, candidateMap) && !IsUserExplicitSelectedPlace(a, userSelectedPlaces))
                .ToList();

            if (existingBreakfastActs.Count > 0)
            {
                foreach (var act in existingBreakfastActs)
                {
                    if (hasValidHotel)
                    {
                        act.Title = $"Breakfast at {bHotel!.Name}";
                        act.Type = "meal";
                        act.PlaceId = bHotel.Id;
                        act.Category = "Hotel";
                        act.Location = bHotel.Address ?? bHotel.Location ?? destination;
                        act.Latitude = bHotel.Latitude;
                        act.Longitude = bHotel.Longitude;
                        act.Description = $"Enjoy breakfast buffet and morning refreshments at {bHotel.Name}.";
                        if (!string.IsNullOrWhiteSpace(bHotel.ImageUrl)) act.ImageUrl = bHotel.ImageUrl;
                        lastAssignedHotelId = bHotel.Id;
                    }
                    else
                    {
                        // Safely omit breakfast activity: Never use a cafe or restaurant as the breakfast hotel
                        day.Activities.Remove(act);
                    }
                }
            }
            else if (hasValidHotel && IsBreakfastFeasible(day, totalDays, flights))
            {
                TimeSpan bStart = TimeSpan.FromHours(8);
                TimeSpan bEnd = TimeSpan.FromHours(8.75);

                if (day.Activities.Count > 0 && TimeSpan.TryParse(day.Activities[0].StartTime, out var fStart))
                {
                    if (fStart >= TimeSpan.FromMinutes(570)) { bStart = TimeSpan.FromHours(8.5); bEnd = TimeSpan.FromHours(9.25); }
                    else if (fStart >= TimeSpan.FromHours(9)) { bStart = TimeSpan.FromHours(8); bEnd = TimeSpan.FromHours(8.75); }
                    else if (fStart >= TimeSpan.FromHours(8.5)) { bStart = TimeSpan.FromHours(7.75); bEnd = TimeSpan.FromHours(8.5); }
                    else if (fStart >= TimeSpan.FromHours(8)) { bStart = TimeSpan.FromHours(7.25); bEnd = TimeSpan.FromHours(8); }
                }

                var breakfastAct = new SemiAiActivityDto
                {
                    Id = $"act-{day.DayNumber}-breakfast",
                    Title = $"Breakfast at {bHotel!.Name}",
                    Type = "meal",
                    PlaceId = bHotel.Id,
                    Category = "Hotel",
                    Location = bHotel.Address ?? bHotel.Location ?? destination,
                    Latitude = bHotel.Latitude,
                    Longitude = bHotel.Longitude,
                    Description = $"Enjoy breakfast buffet and morning refreshments at {bHotel.Name}.",
                    ImageUrl = !string.IsNullOrWhiteSpace(bHotel.ImageUrl)
                        ? bHotel.ImageUrl
                        : "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600",
                    StartTime = bStart.ToString(@"hh\:mm"),
                    EndTime = bEnd.ToString(@"hh\:mm"),
                    DurationMinutes = (int)(bEnd - bStart).TotalMinutes,
                    TravelTimeMinutes = 0
                };

                int insertIndex = (day.Activities.Count > 0 && TimeSpan.TryParse(day.Activities[0].EndTime, out var a0End) && a0End <= bStart) ? 1 : 0;
                day.Activities.Insert(insertIndex, breakfastAct);
                lastAssignedHotelId = bHotel.Id;
            }

            // =================================================================
            // 2. LUNCH VENUE RESOLUTION
            // =================================================================
            CandidatePlaceDto? lHotel = null;
            // Rule 1 & 4 & 5: Prefer DIFFERENT verified hotel, avoiding consecutive repetition
            var eligibleLunch = pool
                .Where(h => !string.Equals(h.Id, lastAssignedHotelId, StringComparison.OrdinalIgnoreCase))
                .ToList();

            // If user hotel was provided, lunch should prefer OTHER verified hotels when available
            if (hasUserHotel && eligibleLunch.Any(h => !string.Equals(h.Id, userHotelCandidate?.Id, StringComparison.OrdinalIgnoreCase)))
            {
                eligibleLunch = eligibleLunch.Where(h => !string.Equals(h.Id, userHotelCandidate?.Id, StringComparison.OrdinalIgnoreCase)).ToList();
            }

            if (eligibleLunch.Count > 0)
            {
                lHotel = eligibleLunch[rotationCounter % eligibleLunch.Count];
                rotationCounter++;
            }
            else if (pool.Count > 0)
            {
                // Insufficient hotels: reuse allowed per Rule 5
                lHotel = pool[0];
            }
            else if (hasUserHotel)
            {
                lHotel = userHotelCandidate;
            }

            if (lHotel != null)
            {
                var existingLunch = day.Activities.FirstOrDefault(a => IsLunchActivity(a, candidateMap) && !IsUserExplicitSelectedPlace(a, userSelectedPlaces));
                if (existingLunch != null)
                {
                    existingLunch.Title = $"Lunch at {lHotel.Name}";
                    existingLunch.Type = "meal";
                    existingLunch.Category = "Food";
                    existingLunch.PlaceId = lHotel.Id;
                    existingLunch.Location = lHotel.Address ?? lHotel.Location ?? destination;
                    existingLunch.Latitude = lHotel.Latitude;
                    existingLunch.Longitude = lHotel.Longitude;
                    existingLunch.Description = $"Enjoy lunch and dining at {lHotel.Name}.";
                    if (!string.IsNullOrWhiteSpace(lHotel.ImageUrl)) existingLunch.ImageUrl = lHotel.ImageUrl;
                    lastAssignedHotelId = lHotel.Id;
                }
            }

            // =================================================================
            // 3. DINNER VENUE RESOLUTION
            // =================================================================
            CandidatePlaceDto? dHotel = null;
            // Rule 4 & 5: Prefer DIFFERENT verified hotel, avoiding consecutive repetition
            var eligibleDinner = pool
                .Where(h => !string.Equals(h.Id, lastAssignedHotelId, StringComparison.OrdinalIgnoreCase))
                .ToList();

            // If more than 2 hotels exist, also prefer different from breakfast hotel
            if (eligibleDinner.Count > 1 && bHotel != null)
            {
                var nonBreakfastDinner = eligibleDinner.Where(h => !string.Equals(h.Id, bHotel.Id, StringComparison.OrdinalIgnoreCase)).ToList();
                if (nonBreakfastDinner.Count > 0) eligibleDinner = nonBreakfastDinner;
            }

            if (eligibleDinner.Count > 0)
            {
                dHotel = eligibleDinner[rotationCounter % eligibleDinner.Count];
                rotationCounter++;
            }
            else if (pool.Count > 0)
            {
                // Insufficient hotels: reuse allowed per Rule 5
                dHotel = pool[0];
            }
            else if (hasUserHotel)
            {
                dHotel = userHotelCandidate;
            }

            if (dHotel != null)
            {
                var existingDinner = day.Activities.FirstOrDefault(a => IsDinnerActivity(a, candidateMap) && !IsUserExplicitSelectedPlace(a, userSelectedPlaces));
                if (existingDinner != null)
                {
                    existingDinner.Title = $"Dinner at {dHotel.Name}";
                    existingDinner.Type = "meal";
                    existingDinner.Category = "Food";
                    existingDinner.PlaceId = dHotel.Id;
                    existingDinner.Location = dHotel.Address ?? dHotel.Location ?? destination;
                    existingDinner.Latitude = dHotel.Latitude;
                    existingDinner.Longitude = dHotel.Longitude;
                    existingDinner.Description = $"Enjoy evening dinner and culinary experience at {dHotel.Name}.";
                    if (!string.IsNullOrWhiteSpace(dHotel.ImageUrl)) existingDinner.ImageUrl = dHotel.ImageUrl;
                    lastAssignedHotelId = dHotel.Id;
                }
            }

            // Re-index activity IDs sequentially
            for (int idx = 0; idx < day.Activities.Count; idx++)
            {
                day.Activities[idx].Id = $"act-{day.DayNumber}-{idx + 1}";
            }
        }
    }

    /// <summary>
    /// Legacy wrapper maintaining 100% backward compatibility for breakfast scheduling.
    /// </summary>
    public static void EnsureDailyBreakfast(
        SemiAiGenerationResponse response,
        List<SemiAiFlightDto>? flights,
        Dictionary<string, CandidatePlaceDto>? candidateMap,
        string destination,
        SemiAiHotelDto? primaryHotel = null)
    {
        var hotelsList = primaryHotel != null && IsValidVerifiedHotel(primaryHotel)
            ? new List<CandidatePlaceDto>
            {
                new()
                {
                    Id = primaryHotel.Id ?? "h-1",
                    Name = primaryHotel.Name,
                    Category = "Hotel",
                    Location = primaryHotel.Location ?? destination,
                    Address = primaryHotel.Address ?? primaryHotel.Location,
                    Latitude = primaryHotel.Latitude,
                    Longitude = primaryHotel.Longitude,
                    Rating = primaryHotel.Rating ?? 4.8,
                    ImageUrl = primaryHotel.ImageUrl,
                    IsVerified = true
                }
            }
            : new List<CandidatePlaceDto>();

        EnsureDailyMealsWithHotels(response, flights, candidateMap, destination, primaryHotel, hotelsList);
    }
}
