using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Authoritative helper for itinerary post-generation validation and completeness:
/// 1. Strips unbooked hotel check-in/out milestones when user did not provide lodging.
/// 2. Intelligently schedules unassigned nightlife places (e.g. Toit Brewpub) with cross-midnight handling and next-day delayed start.
/// 3. Ensures day completeness: never leaves a whole day empty when verified places are available.
/// </summary>
public static class ItineraryCompletenessHelper
{
    /// <summary>
    /// Strips hotel check-in, check-out, and luggage storage activities if the user did NOT provide or select lodging.
    /// A discovered hotel used for breakfast recommendation does NOT mean the user is staying there.
    /// </summary>
    public static void StripUnbookedHotelMilestones(SemiAiGenerationResponse response, bool userProvidedHotel)
    {
        if (response?.Days == null || userProvidedHotel) return;

        foreach (var day in response.Days)
        {
            if (day.Activities == null || day.Activities.Count == 0) continue;

            day.Activities.RemoveAll(a =>
            {
                // Never remove valid hotel breakfast or hotel meal
                if (BreakfastSchedulerHelper.IsVerifiedHotelBreakfast(a) || BreakfastSchedulerHelper.IsVerifiedHotelMeal(a)) return false;

                var type = (a.Type ?? string.Empty).ToLowerInvariant();
                var cat = (a.Category ?? string.Empty).ToLowerInvariant();
                var title = (a.Title ?? string.Empty).ToLowerInvariant();

                if (type == "hotel" || (cat == "hotel" && !title.Contains("breakfast") && !title.Contains("lunch") && !title.Contains("dinner")))
                    return true;

                if (title.Contains("check-in") || title.Contains("check in") ||
                    title.Contains("check-out") || title.Contains("check out") ||
                    title.Contains("luggage storage") || title.Contains("drop luggage"))
                {
                    return true;
                }

                return false;
            });

            // Re-index activity IDs
            for (int idx = 0; idx < day.Activities.Count; idx++)
            {
                day.Activities[idx].Id = $"act-{day.DayNumber}-{idx + 1}";
            }
        }
    }

    /// <summary>
    /// Checks whether an unscheduled place represents a nightlife venue (brewpub, bar, club, lounge, etc.).
    /// </summary>
    public static bool IsNightlifePlace(string name, string? category, string? reason)
    {
        var text = $"{name} {category} {reason}".ToLowerInvariant();
        return text.Contains("nightlife") || text.Contains("brewpub") || text.Contains("brewery") ||
               text.Contains("pub") || text.Contains("bar") || text.Contains("lounge") || text.Contains("club") ||
               (text.Contains("evening") && (text.Contains("drinks") || text.Contains("beer") || text.Contains("cocktail")));
    }

    /// <summary>
    /// Intelligently schedules unassigned nightlife venues into suitable evening/night slots.
    /// When crossing midnight: preserves as single activity on originating day and delays next day's start by ~1 hr.
    /// </summary>
    public static void HandleUnscheduledNightlife(
        SemiAiGenerationResponse response,
        List<SemiAiFlightDto>? flights,
        List<string>? thingsToAvoid,
        Dictionary<string, CandidatePlaceDto>? candidateMap = null,
        List<SemiAiSelectedPlaceDto>? selectedPlaces = null)
    {
        if (response?.Days == null || response.Days.Count == 0) return;
        if (response.UnscheduledPlaces == null || response.UnscheduledPlaces.Count == 0) return;

        // Check exclusions
        if (thingsToAvoid != null && thingsToAvoid.Any(t =>
            t.Contains("nightlife", StringComparison.OrdinalIgnoreCase) ||
            t.Contains("alcohol", StringComparison.OrdinalIgnoreCase) ||
            t.Contains("bar", StringComparison.OrdinalIgnoreCase) ||
            t.Contains("club", StringComparison.OrdinalIgnoreCase)))
        {
            return;
        }

        var unscheduledCopy = response.UnscheduledPlaces.ToList();
        foreach (var unscheduled in unscheduledCopy)
        {
            if (!IsNightlifePlace(unscheduled.Name, null, unscheduled.Reason))
            {
                continue;
            }

            // Find best candidate day (prefer earlier day without early morning flight next day)
            SemiAiDayDto? chosenDay = null;
            int chosenDayIdx = -1;

            for (int i = 0; i < response.Days.Count; i++)
            {
                var day = response.Days[i];

                // If final day has early morning return flight, avoid
                if (i == response.Days.Count - 1)
                {
                    var depFlight = flights?.FirstOrDefault(f =>
                        string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase));
                    if (depFlight != null && TimeSpan.TryParse(depFlight.DepartureTime ?? depFlight.ArrivalTime, out var depTime) && depTime <= TimeSpan.FromHours(14))
                    {
                        continue;
                    }
                }

                // Check if next day has early flight
                if (i + 1 < response.Days.Count)
                {
                    var nextDayFlight = flights?.FirstOrDefault(f =>
                        (string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase)) &&
                        response.Days[i + 1].DayNumber == response.Days.Count);
                    if (nextDayFlight != null && TimeSpan.TryParse(nextDayFlight.DepartureTime ?? nextDayFlight.ArrivalTime, out var ndDep) && ndDep <= TimeSpan.FromHours(11))
                    {
                        continue;
                    }
                }

                chosenDay = day;
                chosenDayIdx = i;
                break;
            }

            if (chosenDay == null)
            {
                chosenDay = response.Days[0];
                chosenDayIdx = 0;
            }

            // Determine schedule window: 22:00 to 00:30 (crosses midnight) or 21:30 to 23:45
            TimeSpan nightStart = TimeSpan.FromHours(22); // 22:00
            TimeSpan nightEnd = TimeSpan.FromHours(24.5); // 00:30 next morning (represented as 24:30 or 00:30)

            if (chosenDay.Activities != null && chosenDay.Activities.Count > 0)
            {
                var lastAct = chosenDay.Activities.Last();
                if (TimeSpan.TryParse(lastAct.EndTime, out var lastEnd) && lastEnd > TimeSpan.FromHours(21.5))
                {
                    nightStart = lastEnd.Add(TimeSpan.FromMinutes(20));
                    nightEnd = nightStart.Add(TimeSpan.FromMinutes(120));
                }
            }

            // Hydrate place details
            double? lat = null;
            double? lon = null;
            string? loc = null;
            string? img = null;
            string? desc = unscheduled.Reason;

            if (candidateMap != null && !string.IsNullOrWhiteSpace(unscheduled.PlaceId) && candidateMap.TryGetValue(unscheduled.PlaceId, out var cand))
            {
                lat = cand.Latitude;
                lon = cand.Longitude;
                loc = cand.Location;
                img = cand.ImageUrl;
                desc = cand.Description ?? desc;
            }
            else if (selectedPlaces != null)
            {
                var sel = selectedPlaces.FirstOrDefault(p => string.Equals(p.Id, unscheduled.PlaceId, StringComparison.OrdinalIgnoreCase));
                if (sel != null)
                {
                    lat = sel.Latitude;
                    lon = sel.Longitude;
                    loc = sel.Location;
                    img = sel.ImageUrl;
                    desc = sel.Description ?? desc;
                }
            }

            string endTimeFormatted = (nightEnd >= TimeSpan.FromHours(24))
                ? TimeSpan.FromMinutes(nightEnd.TotalMinutes % 1440).ToString(@"hh\:mm")
                : nightEnd.ToString(@"hh\:mm");

            var nightlifeAct = new SemiAiActivityDto
            {
                Id = $"act-{chosenDay.DayNumber}-nightlife",
                Title = unscheduled.Name,
                Type = "place",
                PlaceId = unscheduled.PlaceId,
                Category = "Nightlife",
                Location = loc ?? chosenDay.Activities?.FirstOrDefault()?.Location ?? "City Center",
                Latitude = lat,
                Longitude = lon,
                Description = !string.IsNullOrWhiteSpace(desc) ? desc : $"Experience vibrant evening atmosphere and craft beverages at {unscheduled.Name}.",
                ImageUrl = !string.IsNullOrWhiteSpace(img) ? img : "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600",
                StartTime = nightStart.ToString(@"hh\:mm"),
                EndTime = endTimeFormatted,
                DurationMinutes = (int)(nightEnd - nightStart).TotalMinutes,
                TravelTimeMinutes = 15
            };

            chosenDay.Activities ??= new List<SemiAiActivityDto>();
            chosenDay.Activities.Add(nightlifeAct);

            // Re-index activity IDs
            for (int idx = 0; idx < chosenDay.Activities.Count; idx++)
            {
                chosenDay.Activities[idx].Id = $"act-{chosenDay.DayNumber}-{idx + 1}";
            }

            // Cross-Midnight Handling: delay subsequent day's start by ~1 hour
            if (nightEnd >= TimeSpan.FromHours(24) && chosenDayIdx + 1 < response.Days.Count)
            {
                var nextDay = response.Days[chosenDayIdx + 1];
                if (nextDay.Activities != null && nextDay.Activities.Count > 0)
                {
                    var firstNextAct = nextDay.Activities[0];
                    if (TimeSpan.TryParse(firstNextAct.StartTime, out var nextStart) && nextStart < TimeSpan.FromHours(10))
                    {
                        var delay = TimeSpan.FromHours(1);
                        var newNextStart = nextStart.Add(delay);

                        // Only shift if it doesn't conflict with a fixed activity or early flight
                        bool canShift = !firstNextAct.IsFixed;
                        if (canShift)
                        {
                            var shiftMinutes = (int)delay.TotalMinutes;
                            for (int aIdx = 0; aIdx < nextDay.Activities.Count; aIdx++)
                            {
                                var a = nextDay.Activities[aIdx];
                                if (a.IsFixed) break;

                                if (TimeSpan.TryParse(a.StartTime, out var st) && TimeSpan.TryParse(a.EndTime, out var et))
                                {
                                    a.StartTime = st.Add(TimeSpan.FromMinutes(shiftMinutes)).ToString(@"hh\:mm");
                                    a.EndTime = et.Add(TimeSpan.FromMinutes(shiftMinutes)).ToString(@"hh\:mm");
                                }
                            }
                        }
                    }
                }
            }

            // Remove from unscheduled and update summary counts
            response.UnscheduledPlaces.Remove(unscheduled);
            if (response.Summary != null)
            {
                response.Summary.ScheduledPlaces++;
                response.Summary.UnscheduledPlaces = response.UnscheduledPlaces.Count;
            }
        }
    }

    /// <summary>
    /// Checks whether an activity represents an actual sightseeing place/attraction.
    /// Excludes:
    /// - Breakfast, Lunch, Dinner, meal-only / food dining
    /// - Hotel, check-in, check-out, lodging
    /// - Free Time & Leisure
    /// </summary>
    public static bool IsActualPlace(SemiAiActivityDto act)
    {
        if (act == null) return false;

        var type = (act.Type ?? string.Empty).Trim().ToLowerInvariant();
        if (type == "hotel" || type == "hotel_checkin" || type == "flight" || type == "transport" || type == "meal" ||
            FinalItineraryDayValidationService.IsTransportActivity(act))
        {
            return false;
        }

        var cat = (act.Category ?? string.Empty).Trim().ToLowerInvariant();
        var title = (act.Title ?? string.Empty).Trim().ToLowerInvariant();

        // Hotel & lodging
        if (cat == "hotel" || cat == "lodging" || cat == "accommodation" ||
            BreakfastSchedulerHelper.IsVerifiedHotelBreakfast(act) ||
            BreakfastSchedulerHelper.IsVerifiedHotelMeal(act) ||
            title.Contains("check-in") || title.Contains("check in") ||
            title.Contains("check-out") || title.Contains("check out") ||
            title.Contains("luggage storage") || title.Contains("drop luggage") ||
            title.Contains("hotel stay") || title.Contains("resort stay"))
        {
            return false;
        }

        // Food & meals (Breakfast, Lunch, Dinner, Cafe, Restaurant)
        if (cat == "meal" || cat == "dining" || cat == "food" || cat == "restaurant" || cat == "cafe" ||
            BreakfastSchedulerHelper.IsMorningMealActivity(act) ||
            title.StartsWith("breakfast", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("lunch", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("dinner", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("supper", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("morning coffee", StringComparison.OrdinalIgnoreCase) ||
            title.Contains("afternoon tea", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        // Free Time & Leisure
        if (cat == "leisure" ||
            title.Contains("free time") ||
            title.Contains("relaxation") ||
            title.Contains("open window") ||
            title.Contains("leisure time"))
        {
            return false;
        }

        // Otherwise it is an actual sightseeing attraction/place!
        return true;
    }

    /// <summary>
    /// Finds available non-overlapping daytime windows to naturally position supplemental attractions around meals.
    /// </summary>
    private static List<TimeSpan> FindAvailableDaytimeSlots(List<SemiAiActivityDto> existingActivities, int countNeeded)
    {
        var chosenSlots = new List<TimeSpan>();
        if (countNeeded <= 0) return chosenSlots;

        var busyIntervals = new List<(TimeSpan Start, TimeSpan End)>();
        foreach (var act in existingActivities)
        {
            if (TimeSpan.TryParse(act.StartTime, out var s) && TimeSpan.TryParse(act.EndTime, out var e))
            {
                if (e < s) e = e.Add(TimeSpan.FromHours(24));
                busyIntervals.Add((s, e));
            }
        }
        busyIntervals = busyIntervals.OrderBy(x => x.Start).ToList();

        // Preferred candidate daytime slot starts: 10:00 (morning), 14:00 (afternoon), 16:30 (late afternoon), 11:30, 15:00
        var preferredStarts = new List<TimeSpan>
        {
            new TimeSpan(10, 0, 0),
            new TimeSpan(14, 0, 0),
            new TimeSpan(16, 30, 0),
            new TimeSpan(11, 30, 0),
            new TimeSpan(15, 0, 0),
            new TimeSpan(17, 30, 0),
        };

        foreach (var start in preferredStarts)
        {
            if (chosenSlots.Count >= countNeeded) break;

            var end = start.Add(TimeSpan.FromMinutes(90));
            bool collides = busyIntervals.Any(b =>
                (start < b.End.Add(TimeSpan.FromMinutes(15))) &&
                (end.Add(TimeSpan.FromMinutes(15)) > b.Start));

            bool collidesWithChosen = chosenSlots.Any(c =>
                Math.Abs((c - start).TotalMinutes) < 105);

            if (!collides && !collidesWithChosen)
            {
                chosenSlots.Add(start);
            }
        }

        // If more slots needed, search for open gaps between 09:30 and 19:30
        if (chosenSlots.Count < countNeeded)
        {
            TimeSpan cursor = new TimeSpan(9, 30, 0);
            for (int i = 0; i <= busyIntervals.Count; i++)
            {
                if (chosenSlots.Count >= countNeeded) break;

                TimeSpan nextBusyStart = (i < busyIntervals.Count) ? busyIntervals[i].Start : new TimeSpan(19, 30, 0);
                while (cursor.Add(TimeSpan.FromMinutes(90)) <= nextBusyStart && chosenSlots.Count < countNeeded)
                {
                    if (!chosenSlots.Any(c => Math.Abs((c - cursor).TotalMinutes) < 105))
                    {
                        chosenSlots.Add(cursor);
                    }
                    cursor = cursor.Add(TimeSpan.FromMinutes(120));
                }

                if (i < busyIntervals.Count)
                {
                    cursor = busyIntervals[i].End.Add(TimeSpan.FromMinutes(20));
                    if (cursor < new TimeSpan(9, 30, 0)) cursor = new TimeSpan(9, 30, 0);
                }
            }
        }

        // Fallback slots if tight schedule
        TimeSpan fallback = new TimeSpan(14, 0, 0);
        while (chosenSlots.Count < countNeeded && fallback < new TimeSpan(20, 0, 0))
        {
            if (!chosenSlots.Contains(fallback))
            {
                chosenSlots.Add(fallback);
            }
            fallback = fallback.Add(TimeSpan.FromMinutes(120));
        }

        return chosenSlots.OrderBy(t => t).ToList();
    }

    /// <summary>
    /// Guarantees that every itinerary day targets a minimum of 3 actual places/attractions.
    /// Meals (breakfast/lunch/dinner), hotels, and free time do NOT count toward the 3-place minimum.
    /// Preserves all user-selected places and adds verified supplemental places marked 'AI Added'.
    /// </summary>
    public static async Task EnsureDayCompletenessAsync(
        SemiAiGenerationResponse response,
        string destination,
        IPlaceDiscoveryService placeDiscoveryService,
        List<SemiAiFlightDto>? flights = null,
        List<string>? thingsToAvoid = null,
        List<string>? preferences = null,
        CancellationToken cancellationToken = default)
    {
        if (response?.Days == null || response.Days.Count == 0) return;

        // Collect existing used place IDs to prevent duplicate scheduling
        var usedPlaceIds = new HashSet<string>(
            response.Days
                .SelectMany(d => d.Activities ?? new List<SemiAiActivityDto>())
                .Where(a => !string.IsNullOrEmpty(a.PlaceId))
                .Select(a => a.PlaceId!),
            StringComparer.OrdinalIgnoreCase
        );

        List<DiscoveredPlaceDto>? availableExplorePlaces = null;

        for (int i = 0; i < response.Days.Count; i++)
        {
            var day = response.Days[i];
            day.Activities ??= new List<SemiAiActivityDto>();

            // Count actual sightseeing places (excludes breakfast, lunch, dinner, food dining, hotel, free time)
            int actualPlaceCount = day.Activities.Count(IsActualPlace);
            int needed = 3 - actualPlaceCount;

            // Check if day is severely flight-restricted (e.g., arrival after 18:00 on Day 1 or departure before 10:30 on last day)
            if (day.DayNumber == 1 && flights != null)
            {
                var arrFlight = flights.FirstOrDefault(f =>
                    string.Equals(f.Type, "arrival", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(f.Type, "outbound", StringComparison.OrdinalIgnoreCase));
                if (arrFlight != null && TimeSpan.TryParse(arrFlight.ArrivalTime ?? arrFlight.DepartureTime, out var arrTime) && arrTime >= TimeSpan.FromHours(18.5))
                {
                    // Late evening arrival: do not force 3 places past 11 PM
                    needed = Math.Min(needed, 1);
                }
            }
            else if (day.DayNumber == response.Days.Count && flights != null)
            {
                var depFlight = flights.FirstOrDefault(f =>
                    string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase));
                if (depFlight != null && TimeSpan.TryParse(depFlight.DepartureTime ?? depFlight.ArrivalTime, out var depTime) && depTime <= TimeSpan.FromHours(10.5))
                {
                    // Early morning departure: do not force 3 places
                    needed = 0;
                }
            }

            if (needed <= 0) continue;

            // Discover verified places for exploration (query ample candidates so all days have sufficient places)
            if (availableExplorePlaces == null)
            {
                try
                {
                    int queryCount = Math.Max(16, response.Days.Count * 4 + 8);
                    availableExplorePlaces = await placeDiscoveryService.DiscoverPlacesForExploreAsync(
                        destination,
                        queryCount,
                        null,
                        cancellationToken);
                }
                catch
                {
                    availableExplorePlaces = new List<DiscoveredPlaceDto>();
                }
            }

            // Exclude already used IDs, invalid coordinates, hotels, food/dining, and thingsToAvoid
            var candidatesToAdd = availableExplorePlaces
                .Where(p => !usedPlaceIds.Contains(p.Id) &&
                            RoadRoutingService.IsValidCoordinate(p.Latitude, p.Longitude) &&
                            !string.Equals(p.Category, "Hotel", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Lodging", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Accommodation", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Food", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Meal", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Dining", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Restaurant", StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(p.Category, "Cafe", StringComparison.OrdinalIgnoreCase) &&
                            (thingsToAvoid == null || !thingsToAvoid.Any(t =>
                                p.Name.Contains(t, StringComparison.OrdinalIgnoreCase) ||
                                p.Category.Contains(t, StringComparison.OrdinalIgnoreCase))))
                .Take(needed)
                .ToList();

            if (candidatesToAdd.Count == 0) continue;

            // Find non-overlapping daytime slots around existing activities/meals
            var availableSlots = FindAvailableDaytimeSlots(day.Activities, candidatesToAdd.Count);

            for (int cIdx = 0; cIdx < candidatesToAdd.Count; cIdx++)
            {
                var place = candidatesToAdd[cIdx];
                usedPlaceIds.Add(place.Id);

                TimeSpan slotStart = (cIdx < availableSlots.Count)
                    ? availableSlots[cIdx]
                    : new TimeSpan(14, 0, 0).Add(TimeSpan.FromMinutes(cIdx * 120));

                int duration = place.EstimatedVisitDurationMinutes > 0 ? place.EstimatedVisitDurationMinutes : 90;
                var actEnd = slotStart.Add(TimeSpan.FromMinutes(duration));

                // Clamping to avoid exceeding 22:00
                if (actEnd > TimeSpan.FromHours(22))
                {
                    slotStart = TimeSpan.FromHours(22).Subtract(TimeSpan.FromMinutes(duration));
                    actEnd = TimeSpan.FromHours(22);
                }

                var newAct = new SemiAiActivityDto
                {
                    Id = $"act-{day.DayNumber}-{day.Activities.Count + 1}",
                    Title = place.Name,
                    Type = "place",
                    PlaceId = place.Id,
                    Category = place.Category,
                    Location = place.Location ?? destination,
                    Latitude = place.Latitude,
                    Longitude = place.Longitude,
                    Description = place.Description ?? $"Visit and explore {place.Name}.",
                    ImageUrl = place.ImageUrl ?? "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600",
                    StartTime = slotStart.ToString(@"hh\:mm"),
                    EndTime = actEnd.ToString(@"hh\:mm"),
                    DurationMinutes = duration,
                    TravelTimeMinutes = 15,
                    IsAiAdded = true,
                    Notes = "AI Added"
                };

                day.Activities.Add(newAct);
            }

            // Sort activities chronologically by StartTime
            day.Activities = day.Activities.OrderBy(a =>
                TimeSpan.TryParse(a.StartTime, out var t) ? t : TimeSpan.Zero
            ).ToList();

            // Re-index activity IDs cleanly
            for (int idx = 0; idx < day.Activities.Count; idx++)
            {
                day.Activities[idx].Id = $"act-{day.DayNumber}-{idx + 1}";
            }

            if (response.Summary != null)
            {
                response.Summary.ScheduledPlaces = response.Days.Sum(d => d.Activities.Count(a => a.Type == "place"));
            }
        }
    }
}
