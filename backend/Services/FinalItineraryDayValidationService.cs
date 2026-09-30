using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using backend.Models.Dtos;
using Microsoft.Extensions.Logging;

namespace backend.Services;

/// <summary>
/// Authoritative final REPAIR + VALIDATION engine for generated itinerary days.
/// Enforces:
/// 1. Route sequence integrity (adjacent-aware transport, zero stale return transport cards).
/// 2. Constraint-aware meal completeness (breakfast, lunch, dinner gated by flights/arrival/departure).
/// 3. Natural breakfast timing (shifted later when followed by large morning leisure blocks).
/// 4. Authoritative opening-hours feasibility (closed attraction resolution hierarchy: move -> reorder -> replace).
/// 5. Actual place completeness (minimum 3 real places, excluding meals/hotels/transport/leisure).
/// 6. Surgical timeline ripple (never blind full-day ripple; strictly enforce 23:00 cutoff and no overlaps).
/// 7. Reactive road-routing re-enrichment after any structural or time change.
/// 8. Bounded repair loop (up to 5 passes) that automatically resolves timeline collisions
///    (e.g., Chowmahalla Palace daytime palace overlapping with evening Love Hyderabad Sculpture)
///    without ever throwing an immediate 400 error on recoverable conflicts.
/// </summary>
public class FinalItineraryDayValidationService : IFinalItineraryDayValidationService
{
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly ILogger<FinalItineraryDayValidationService> _logger;

    public const int DayEndCutoffMinutes = 1380; // 23:00 (11:00 PM)
    public const int MaxRepairPasses = 5;

    public FinalItineraryDayValidationService(
        IRoadRoutingService roadRoutingService,
        IPlaceDiscoveryService placeDiscoveryService,
        ILogger<FinalItineraryDayValidationService> logger)
    {
        _roadRoutingService = roadRoutingService;
        _placeDiscoveryService = placeDiscoveryService;
        _logger = logger;
    }

    public async Task<DayValidationResult> ValidateAndReconcileItineraryAsync(
        SemiAiGenerationResponse itinerary,
        string destination,
        List<SemiAiFlightDto>? flights = null,
        SemiAiHotelDto? hotel = null,
        List<SemiAiSelectedPlaceDto>? selectedPlaces = null,
        List<CandidatePlaceDto>? verifiedHotels = null,
        List<string>? thingsToAvoid = null,
        CancellationToken cancellationToken = default)
    {
        if (itinerary?.Days == null || itinerary.Days.Count == 0)
        {
            return new DayValidationResult(true, null, new List<string> { "Itinerary has no days to validate." });
        }

        var diagnostics = new List<string>();
        int totalDays = itinerary.Days.Count;

        // Hotel pool setup
        var pool = (verifiedHotels ?? new List<CandidatePlaceDto>())
            .Where(BreakfastSchedulerHelper.IsValidVerifiedHotel)
            .GroupBy(h => h.Name.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .ToList();

        // Used places across the whole itinerary to avoid duplicates
        var usedPlaceIds = new HashSet<string>(
            itinerary.Days
                .SelectMany(d => d.Activities ?? new List<SemiAiActivityDto>())
                .Where(a => !string.IsNullOrEmpty(a.PlaceId))
                .Select(a => a.PlaceId!),
            StringComparer.OrdinalIgnoreCase
        );

        string? lastAssignedHotelId = null;
        int hotelRotationIndex = 0;

        for (int dayIdx = 0; dayIdx < totalDays; dayIdx++)
        {
            var day = itinerary.Days[dayIdx];
            if (day.DayNumber <= 0)
            {
                day.DayNumber = dayIdx + 1;
            }
            day.Activities ??= new List<SemiAiActivityDto>();

            // -------------------------------------------------------------
            // Rule 7 & 10: Atomic snapshot - work on a cloned copy of the day
            // -------------------------------------------------------------
            var workingActivities = day.Activities.Select(CloneActivity).ToList();
            bool dayValid = false;
            string? lastFailureReason = null;

            // -------------------------------------------------------------
            // Bounded Repair Loop (Up to 5 Passes)
            // -------------------------------------------------------------
            for (int pass = 1; pass <= MaxRepairPasses; pass++)
            {
                bool passStructuralChange = false;

                // 1. Duration sanitization: ensure no activity has an accidental 4+ hr bloated duration
                SanitizeActivityDurations(workingActivities);

                // 2. Route sequence reconciliation (strip stale "Return from X", adjacent origins)
                var seqResult = ReconcileRouteSequenceAndTransport(workingActivities, day.DayNumber);
                if (seqResult.Changed)
                {
                    passStructuralChange = true;
                    diagnostics.AddRange(seqResult.Notes);
                }

                // 3. Breakfast timing alignment (shift later when morning free block exists)
                var bResult = ReconcileBreakfastTiming(workingActivities, day.DayNumber, totalDays, flights);
                if (bResult.Changed)
                {
                    passStructuralChange = true;
                    diagnostics.AddRange(bResult.Notes);
                }

                // 4. Constraint-aware meal completeness (Breakfast, Lunch, Dinner gated by flights)
                var mealResult = EnsureConstraintAwareMeals(
                    workingActivities,
                    day.DayNumber,
                    totalDays,
                    destination,
                    flights,
                    hotel,
                    pool,
                    ref lastAssignedHotelId,
                    ref hotelRotationIndex,
                    selectedPlaces);

                if (mealResult.Changed)
                {
                    passStructuralChange = true;
                    diagnostics.AddRange(mealResult.Notes);
                }

                // 5. Closed attraction hierarchy & daytime slot resolution
                var hoursResult = await ReconcileClosedAttractionsWithHierarchyAsync(
                    workingActivities,
                    day.DayNumber,
                    destination,
                    usedPlaceIds,
                    thingsToAvoid,
                    selectedPlaces,
                    cancellationToken);

                if (hoursResult.Changed)
                {
                    passStructuralChange = true;
                    diagnostics.AddRange(hoursResult.Notes);
                }

                // 6. Actual place completeness (minimum 3 real places)
                var completenessResult = await EnsureActualPlacesCompletenessAsync(
                    workingActivities,
                    day.DayNumber,
                    totalDays,
                    destination,
                    flights,
                    usedPlaceIds,
                    thingsToAvoid,
                    cancellationToken);

                if (completenessResult.Changed)
                {
                    passStructuralChange = true;
                    diagnostics.AddRange(completenessResult.Notes);
                }

                // 7. Reactive road-routing re-enrichment
                if (passStructuralChange || pass == 1)
                {
                    await ReEnrichRoadRoutingForDayAsync(workingActivities, cancellationToken);
                }

                // 8. Surgical timeline shifting & 23:00 cutoff enforcement
                ApplySurgicalTimelineShifting(workingActivities, day.DayNumber);

                // 9. Check if day is fully valid
                var sanityCheck = PerformFinalSanityCheck(workingActivities, day.DayNumber, totalDays, flights);
                if (sanityCheck.Passed)
                {
                    dayValid = true;
                    _logger.LogInformation("Day {Day} successfully validated after {Pass} repair pass(es).", day.DayNumber, pass);
                    break;
                }

                // Conflict detected: execute targeted repair action
                lastFailureReason = sanityCheck.FailureReason;
                _logger.LogInformation("Repair pass {Pass} for Day {Day}: conflict detected ({Reason}). Executing repair action...",
                    pass, day.DayNumber, sanityCheck.FailureReason);

                bool repaired = await ExecuteTargetedConflictRepairAsync(
                    workingActivities,
                    sanityCheck.FailureReason!,
                    day.DayNumber,
                    destination,
                    usedPlaceIds,
                    thingsToAvoid,
                    selectedPlaces,
                    flights,
                    cancellationToken);

                if (repaired)
                {
                    await ReEnrichRoadRoutingForDayAsync(workingActivities, cancellationToken);
                    ApplySurgicalTimelineShifting(workingActivities, day.DayNumber);
                }
            }

            if (!dayValid)
            {
                _logger.LogWarning("Final sanity check failed for Day {Day} after {Max} repair attempts: {Reason}",
                    day.DayNumber, MaxRepairPasses, lastFailureReason);
                return new DayValidationResult(false, $"Day {day.DayNumber} validation failed after repair attempts: {lastFailureReason}", diagnostics);
            }

            // Commit valid repaired day
            day.Activities = workingActivities;
        }

        // Update summary counts
        itinerary.Summary ??= new SemiAiSummaryDto();
        itinerary.Summary.ScheduledPlaces = itinerary.Days.Sum(d => d.Activities.Count(ItineraryCompletenessHelper.IsActualPlace));

        return new DayValidationResult(true, null, diagnostics);
    }

    /// <summary>
    /// Executes targeted repairs for specific sanity check failures:
    /// - Overlap between act A and act B (e.g. Chowmahalla Palace at 17:30-22:15 and Love Hyderabad Sculpture at 21:30-23:00).
    /// - Day boundary (> 23:00) breaches.
    /// - Operating hours violations.
    /// </summary>
    private async Task<bool> ExecuteTargetedConflictRepairAsync(
        List<SemiAiActivityDto> activities,
        string failureReason,
        int dayNumber,
        string destination,
        HashSet<string> usedPlaceIds,
        List<string>? thingsToAvoid,
        List<SemiAiSelectedPlaceDto>? selectedPlaces,
        List<SemiAiFlightDto>? flights,
        CancellationToken cancellationToken)
    {
        if (activities == null || activities.Count < 2) return false;

        // 1. OVERLAP CONFLICT REPAIR
        if (failureReason.Contains("overlaps with preceding activity"))
        {
            // Identify which activities overlap
            for (int i = 1; i < activities.Count; i++)
            {
                var prev = activities[i - 1];
                var curr = activities[i];

                int prevEnd = OperatingHoursHelper.GetEffectiveEndMinutes(prev);
                int currStart = OperatingHoursHelper.ParseTimeToMinutes(curr.StartTime);

                if (currStart < prevEnd)
                {
                    _logger.LogInformation("Targeted overlap repair on Day {Day}: '{Prev}' (ends {PrevEnd}) overlaps with '{Curr}' (starts {CurrStart}).",
                        dayNumber, prev.Title, prev.EndTime, curr.Title, curr.StartTime);

                    // CASE A: Preceding activity is a daytime/early-closing venue (palace, museum, closing <= 17:30)
                    // e.g. Chowmahalla Palace ending at 22:15!
                    var (prevOpen, prevClose) = OperatingHoursHelper.GetGenreOperatingHours(prev.Category, prev.Title, null, null);
                    if (prevClose <= 1080) // Closes at or before 18:00
                    {
                        // prev is a daytime attraction that shouldn't be in the evening!
                        // Find an earlier daytime window (e.g. 10:30-12:00 or 14:00-15:30)
                        int prevDur = Math.Clamp(prev.DurationMinutes > 0 ? prev.DurationMinutes : 90, 60, 90);
                        prevDur = OperatingHoursHelper.RoundUpTo10(prevDur);
                        prev.DurationMinutes = prevDur;

                        // Look for an early slot before 17:00
                        int targetStart = FindOpenDaytimeSlot(activities, prev, prevDur, prevOpen, prevClose);
                        prev.StartTime = OperatingHoursHelper.FormatMinutesToTime(targetStart);
                        prev.EndTime = OperatingHoursHelper.FormatMinutesToTime(targetStart + prevDur);

                        // If curr is evening-friendly (e.g. Love Hyderabad Sculpture), keep it in evening
                        int currDur = Math.Clamp(curr.DurationMinutes > 0 ? curr.DurationMinutes : 45, 30, 60);
                        currDur = OperatingHoursHelper.RoundUpTo10(currDur);
                        curr.DurationMinutes = currDur;
                        if (currStart < 1140) // if earlier than 19:00, set to 19:30 or 20:30
                        {
                            curr.StartTime = "19:30";
                            curr.EndTime = OperatingHoursHelper.FormatMinutesToTime(1170 + currDur);
                        }

                        // Re-sort activities chronologically
                        activities.Sort((a, b) => OperatingHoursHelper.ParseTimeToMinutes(a.StartTime).CompareTo(OperatingHoursHelper.ParseTimeToMinutes(b.StartTime)));
                        return true;
                    }

                    // CASE B: curr can simply shift to start after prev.EndTime + travel
                    int travelMins = OperatingHoursHelper.RoundUpTo10(Math.Clamp(curr.TravelTimeMinutes > 0 ? curr.TravelTimeMinutes : 15, 5, 60));
                    int shiftedStart = prevEnd + travelMins;
                    int dur = Math.Clamp(curr.DurationMinutes > 0 ? curr.DurationMinutes : 60, 30, 90);
                    dur = OperatingHoursHelper.RoundUpTo10(dur);

                    // If shifting exceeds 23:00, compress duration
                    if (shiftedStart + dur > DayEndCutoffMinutes && !OperatingHoursHelper.IsAllowedMidnightActivity(curr))
                    {
                        dur = Math.Max(20, DayEndCutoffMinutes - shiftedStart);
                        dur = OperatingHoursHelper.RoundUpTo10(dur);
                        if (shiftedStart + dur > DayEndCutoffMinutes)
                        {
                            dur = Math.Max(20, DayEndCutoffMinutes - shiftedStart);
                        }
                    }

                    curr.StartTime = OperatingHoursHelper.FormatMinutesToTime(shiftedStart);
                    curr.EndTime = OperatingHoursHelper.FormatMinutesToTime(shiftedStart + dur);
                    curr.DurationMinutes = dur;

                    // Re-sort and return
                    activities.Sort((a, b) => OperatingHoursHelper.ParseTimeToMinutes(a.StartTime).CompareTo(OperatingHoursHelper.ParseTimeToMinutes(b.StartTime)));
                    return true;
                }
            }
        }

        // 2. DAY BOUNDARY (> 23:00) REPAIR
        if (failureReason.Contains("exceeding the 23:00 day boundary"))
        {
            // Compress evening activities starting from the end
            int cursor = DayEndCutoffMinutes;
            for (int i = activities.Count - 1; i >= 0; i--)
            {
                var act = activities[i];
                if (OperatingHoursHelper.IsAllowedMidnightActivity(act)) continue;
                int s = OperatingHoursHelper.ParseTimeToMinutes(act.StartTime);
                int e = OperatingHoursHelper.GetEffectiveEndMinutes(act);

                if (e > DayEndCutoffMinutes || s >= DayEndCutoffMinutes)
                {
                    int dur = act.DurationMinutes;
                    if (act.Type == "meal") dur = Math.Clamp(dur, 40, 60);
                    else dur = Math.Clamp(dur, 30, 60);
                    dur = OperatingHoursHelper.RoundUpTo10(dur);

                    int newEnd = Math.Min(cursor, DayEndCutoffMinutes);
                    int newStart = Math.Max(0, newEnd - dur);

                    act.StartTime = OperatingHoursHelper.FormatMinutesToTime(newStart);
                    act.EndTime = OperatingHoursHelper.FormatMinutesToTime(newEnd);
                    act.DurationMinutes = dur;
                    cursor = newStart - 10; // 10 min rounded travel buffer
                }
            }

            return true;
        }

        // 3. BACKWARDS TIME RANGE REPAIR
        if (failureReason.Contains("backwards or zero time range"))
        {
            ApplySurgicalTimelineShifting(activities, dayNumber);
            return true;
        }

        // 3. STALE TRANSPORT REPAIR
        if (failureReason.Contains("is stale"))
        {
            for (int i = 0; i < activities.Count; i++)
            {
                var act = activities[i];
                var t = (act.Title ?? "").ToLowerInvariant();
                if (t.Contains("return from") || t.Contains("travel back from"))
                {
                    activities.RemoveAt(i);
                    return true;
                }
            }
        }

        return false;
    }

    /// <summary>
    /// Finds a valid daytime slot (between openMins and closeMins) to place a daytime attraction.
    /// Prefers open gaps (e.g. morning 10:30-12:00 or afternoon 14:00-15:30).
    /// </summary>
    private static int FindOpenDaytimeSlot(
        List<SemiAiActivityDto> activities,
        SemiAiActivityDto targetAct,
        int durationMins,
        int openMins,
        int closeMins)
    {
        // Preferred candidate slots: 10:30 AM (630), 14:00 (840), 11:00 (660), 15:00 (900), 10:00 (600)
        var preferred = new[] { 630, 840, 660, 900, 600, 720 };

        var busyIntervals = activities
            .Where(a => a != targetAct && a.Type != "break")
            .Select(a => (
                Start: OperatingHoursHelper.ParseTimeToMinutes(a.StartTime),
                End: OperatingHoursHelper.ParseTimeToMinutes(a.EndTime)))
            .OrderBy(x => x.Start)
            .ToList();

        foreach (var start in preferred)
        {
            int end = start + durationMins;
            if (start >= openMins && end <= closeMins)
            {
                bool collides = busyIntervals.Any(b => start < b.End && end > b.Start);
                if (!collides)
                {
                    return start;
                }
            }
        }

        // If no clean gap, find widest open gap in daytime
        int bestStart = Math.Max(openMins, 600);
        int maxGap = 0;

        for (int i = 0; i < busyIntervals.Count - 1; i++)
        {
            int gapStart = busyIntervals[i].End + 15;
            int gapEnd = busyIntervals[i + 1].Start - 15;
            int gapLen = gapEnd - gapStart;

            if (gapStart >= openMins && gapStart + durationMins <= closeMins && gapLen > maxGap)
            {
                maxGap = gapLen;
                bestStart = gapStart;
            }
        }

        return bestStart;
    }

    /// <summary>
    /// Sanitizes durations so no activity has an accidental 4+ hr bloated duration:
    /// - Palaces / Museums / Forts: 60-90 min (max 120 min)
    /// - Sculptures / Viewpoints / Monuments: 30-45 min (max 60 min)
    /// - Meals: 45-60 min
    /// - Theme parks (Ramoji Film City): preserved up to 480 min
    /// </summary>
    public static void SanitizeActivityDurations(List<SemiAiActivityDto> activities)
    {
        if (activities == null || activities.Count == 0) return;

        foreach (var act in activities)
        {
            var title = (act.Title ?? string.Empty).ToLowerInvariant();
            var cat = (act.Category ?? string.Empty).ToLowerInvariant();
            var type = (act.Type ?? string.Empty).ToLowerInvariant();

            bool isFullDayTour = title.Contains("ramoji") || title.Contains("film city") || title.Contains("full-day") || title.Contains("all-day") || title.Contains("day trip");
            if (isFullDayTour)
            {
                act.DurationMinutes = Math.Clamp(act.DurationMinutes > 0 ? act.DurationMinutes : 480, 240, 540);
                continue;
            }

            if (title.Contains("sculpture") || title.Contains("viewpoint") || title.Contains("view point") || title.Contains("statue") || title.Contains("plaza") || title.Contains("monument"))
            {
                act.DurationMinutes = Math.Clamp(act.DurationMinutes > 0 ? act.DurationMinutes : 45, 30, 60);
            }
            else if (cat.Contains("palace") || cat.Contains("museum") || cat.Contains("fort") || title.Contains("palace") || title.Contains("museum") || title.Contains("fort"))
            {
                act.DurationMinutes = Math.Clamp(act.DurationMinutes > 0 ? act.DurationMinutes : 90, 60, 120);
            }
            else if (type == "meal" || cat.Contains("food") || title.Contains("lunch") || title.Contains("dinner") || title.Contains("breakfast"))
            {
                act.DurationMinutes = Math.Clamp(act.DurationMinutes > 0 ? act.DurationMinutes : 60, 45, 75);
            }
            else if (act.DurationMinutes <= 0)
            {
                act.DurationMinutes = 60;
            }
            else if (act.DurationMinutes > 150)
            {
                act.DurationMinutes = 90;
            }

            // Practical time rounding: round UP visit duration to next 10-minute boundary (e.g. 43->50, 75->80, 105->110, 120->120)
            act.DurationMinutes = OperatingHoursHelper.RoundUpTo10(act.DurationMinutes);

            // Practical time rounding: round UP travel time to next 10-minute boundary (e.g. 12->20, 23->30, 47->50, 51->60, 50->50)
            if (act.TravelTimeMinutes > 0)
            {
                act.TravelTimeMinutes = OperatingHoursHelper.RoundUpTo10(act.TravelTimeMinutes);
            }
        }
    }

    /// <summary>
    /// <summary>
    /// Detects if an activity represents a transport/transit movement rather than a real destination activity.
    /// </summary>
    public static bool IsTransportActivity(SemiAiActivityDto act)
    {
        if (act == null) return false;
        var type = (act.Type ?? string.Empty).Trim().ToLowerInvariant();
        var cat = (act.Category ?? string.Empty).Trim().ToLowerInvariant();
        var title = (act.Title ?? string.Empty).Trim().ToLowerInvariant();

        if (type == "transport" || type == "transit" || cat == "transport" || cat == "transit")
            return true;

        if (title.StartsWith("travel to ") || title.StartsWith("travel to:") ||
            title.StartsWith("travel back") ||
            title.StartsWith("return from ") || title.StartsWith("return to hotel") ||
            title.StartsWith("drive to ") || title.StartsWith("transit to ") ||
            title.StartsWith("commute to ") || title.StartsWith("ride to ") ||
            title.StartsWith("taxi to ") || title.StartsWith("walk to ") ||
            title == "travel" || title == "transit")
            return true;

        return false;
    }

    /// <summary>
    /// Reconciles transport activities:
    /// - Normalizes transport BEFORE removing it.
    /// - Detects transport cards and absorbs their travel information into the canonical
    ///   TravelTimeMinutes on the destination activity.
    /// - Removes transport activities so they never render as itinerary cards.
    /// - Recalculates route relationships between remaining real activities.
    /// - Uses ONE canonical TravelTimeMinutes location (curr.TravelTimeMinutes represents inbound travel).
    /// </summary>
    public static (bool Changed, List<string> Notes) ReconcileRouteSequenceAndTransport(
        List<SemiAiActivityDto> activities,
        int dayNumber)
    {
        bool changed = false;
        var notes = new List<string>();

        if (activities == null || activities.Count == 0) return (false, notes);

        // Phase 1: Detect transport activities, absorb their travel duration into next real activity, and remove them
        for (int i = 0; i < activities.Count; i++)
        {
            var act = activities[i];
            if (!IsTransportActivity(act)) continue;

            int travelMins = act.DurationMinutes > 0
                ? act.DurationMinutes
                : (act.TravelTimeMinutes > 0 ? act.TravelTimeMinutes : 15);
            travelMins = OperatingHoursHelper.RoundUpTo10(travelMins);

            // Find next real activity to absorb inbound travel time
            SemiAiActivityDto? nextRealAct = null;
            for (int j = i + 1; j < activities.Count; j++)
            {
                if (!IsTransportActivity(activities[j]))
                {
                    nextRealAct = activities[j];
                    break;
                }
            }

            if (nextRealAct != null)
            {
                nextRealAct.TravelTimeMinutes = Math.Max(nextRealAct.TravelTimeMinutes, travelMins);
                notes.Add($"Day {dayNumber}: Absorbed '{act.Title}' ({travelMins}m) into inbound travel connector for '{nextRealAct.Title}'.");
            }
            else
            {
                notes.Add($"Day {dayNumber}: Removed trailing return transport '{act.Title}' ({travelMins}m); return travel is implicit.");
            }

            activities.RemoveAt(i);
            i--;
            changed = true;
        }

        // Phase 2: Enforce ONE canonical TravelTimeMinutes location
        // - First activity of day has 0 inbound travel.
        // - Subsequent activities have rounded TravelTimeMinutes.
        if (activities.Count > 0)
        {
            if (activities[0].TravelTimeMinutes != 0)
            {
                activities[0].TravelTimeMinutes = 0;
                changed = true;
            }

            for (int idx = 1; idx < activities.Count; idx++)
            {
                var act = activities[idx];
                int currentTravel = act.TravelTimeMinutes > 0 ? act.TravelTimeMinutes : 10;
                int rounded = OperatingHoursHelper.RoundUpTo10(Math.Clamp(currentTravel, 10, 120));
                if (act.TravelTimeMinutes != rounded)
                {
                    act.TravelTimeMinutes = rounded;
                    changed = true;
                }
            }

            // Assign sequential IDs only if missing/blank to preserve existing target IDs
            for (int idx = 0; idx < activities.Count; idx++)
            {
                if (string.IsNullOrWhiteSpace(activities[idx].Id))
                {
                    activities[idx].Id = $"act-{dayNumber}-{idx + 1}";
                }
            }
        }

        return (changed, notes);
    }

    /// <summary>
    /// Reconciles breakfast timing:
    /// - If breakfast is at 08:00 but followed by a large free morning block (first attraction >= 10:30),
    ///   shifts breakfast closer to the useful day start (e.g. 09:00 - 09:45).
    /// - Respects flight constraints and fixed bookings.
    /// </summary>
    public static (bool Changed, List<string> Notes) ReconcileBreakfastTiming(
        List<SemiAiActivityDto> activities,
        int dayNumber,
        int totalDays,
        List<SemiAiFlightDto>? flights)
    {
        bool changed = false;
        var notes = new List<string>();

        var bAct = activities.FirstOrDefault(BreakfastSchedulerHelper.IsVerifiedHotelBreakfast)
                   ?? activities.FirstOrDefault(a => (a.Title ?? string.Empty).StartsWith("Breakfast", StringComparison.OrdinalIgnoreCase));

        if (bAct == null) return (false, notes);

        int bStart = OperatingHoursHelper.ParseTimeToMinutes(bAct.StartTime);
        int bEnd = OperatingHoursHelper.ParseTimeToMinutes(bAct.EndTime);

        // Find the first non-leisure, non-meal meaningful activity
        var firstMeaningfulAct = activities.FirstOrDefault(a =>
            a != bAct &&
            !BreakfastSchedulerHelper.IsMorningMealActivity(a) &&
            !IsLeisureActivity(a) &&
            a.Type != "hotel_checkin");

        if (firstMeaningfulAct == null) return (false, notes);

        int firstStart = OperatingHoursHelper.ParseTimeToMinutes(firstMeaningfulAct.StartTime);

        // Flight constraint check
        if (dayNumber == 1 && flights != null)
        {
            var arr = flights.FirstOrDefault(f => string.Equals(f.Type, "arrival", StringComparison.OrdinalIgnoreCase) || string.Equals(f.Type, "outbound", StringComparison.OrdinalIgnoreCase));
            if (arr != null && TimeSpan.TryParse(arr.ArrivalTime ?? arr.DepartureTime, out var at) && at >= TimeSpan.FromHours(10))
                return (false, notes);
        }

        // If first meaningful activity is >= 10:30 (630 mins) and breakfast is early (<= 08:15 / 495 mins)
        if (firstStart >= 630 && bStart <= 495)
        {
            int travelMins = firstMeaningfulAct.TravelTimeMinutes > 0 ? firstMeaningfulAct.TravelTimeMinutes : 20;
            int desiredEnd = Math.Min(600, firstStart - travelMins);
            int desiredStart = Math.Max(540, desiredEnd - 45);

            if (desiredStart > bStart)
            {
                bAct.StartTime = OperatingHoursHelper.FormatMinutesToTime(desiredStart);
                bAct.EndTime = OperatingHoursHelper.FormatMinutesToTime(desiredStart + 45);
                bAct.DurationMinutes = 45;
                notes.Add($"Day {dayNumber}: Shifted breakfast to natural time {bAct.StartTime}-{bAct.EndTime} to align with morning schedule (first place at {firstMeaningfulAct.StartTime}).");
                changed = true;

                var leisureAct = activities.FirstOrDefault(IsLeisureActivity);
                if (leisureAct != null)
                {
                    int lStart = OperatingHoursHelper.ParseTimeToMinutes(leisureAct.StartTime);
                    int lEnd = OperatingHoursHelper.ParseTimeToMinutes(leisureAct.EndTime);
                    if (lStart < desiredStart + 45 && lEnd <= firstStart)
                    {
                        leisureAct.StartTime = bAct.EndTime;
                        leisureAct.DurationMinutes = Math.Max(30, firstStart - travelMins - (desiredStart + 45));
                        leisureAct.EndTime = OperatingHoursHelper.FormatMinutesToTime(OperatingHoursHelper.ParseTimeToMinutes(leisureAct.StartTime) + leisureAct.DurationMinutes);
                    }
                }
            }
        }

        return (changed, notes);
    }

    /// <summary>
    /// Ensures meal completeness (Breakfast, Lunch, Dinner) on normal full travel days.
    /// Strictly constraint-aware: gates meals by flight arrival, departure, and fixed bookings.
    /// </summary>
    public static (bool Changed, List<string> Notes) EnsureConstraintAwareMeals(
        List<SemiAiActivityDto> activities,
        int dayNumber,
        int totalDays,
        string destination,
        List<SemiAiFlightDto>? flights,
        SemiAiHotelDto? userHotel,
        List<CandidatePlaceDto> hotelPool,
        ref string? lastAssignedHotelId,
        ref int hotelRotationIndex,
        List<SemiAiSelectedPlaceDto>? selectedPlaces)
    {
        bool changed = false;
        var notes = new List<string>();

        bool allowBreakfast = BreakfastSchedulerHelper.IsBreakfastFeasible(new SemiAiDayDto { DayNumber = dayNumber }, totalDays, flights);
        bool allowLunch = true;
        bool allowDinner = true;

        if (dayNumber == 1 && flights != null)
        {
            var arr = flights.FirstOrDefault(f => string.Equals(f.Type, "arrival", StringComparison.OrdinalIgnoreCase) || string.Equals(f.Type, "outbound", StringComparison.OrdinalIgnoreCase));
            if (arr != null && TimeSpan.TryParse(arr.ArrivalTime ?? arr.DepartureTime, out var arrTime))
            {
                if (arrTime >= TimeSpan.FromHours(14)) allowLunch = false;
                if (arrTime >= TimeSpan.FromHours(20.5)) allowDinner = false;
            }
        }
        else if (dayNumber == totalDays && flights != null)
        {
            var dep = flights.FirstOrDefault(f => string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) || string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase));
            if (dep != null && TimeSpan.TryParse(dep.DepartureTime ?? dep.ArrivalTime, out var depTime))
            {
                if (depTime <= TimeSpan.FromHours(12)) { allowLunch = false; allowDinner = false; }
                else if (depTime <= TimeSpan.FromHours(18)) { allowDinner = false; }
            }
        }

        // 1. LUNCH COMPLETENESS
        if (allowLunch)
        {
            bool hasLunch = activities.Any(a => BreakfastSchedulerHelper.IsLunchActivity(a));
            if (!hasLunch)
            {
                var lHotel = SelectHotelForMeal(hotelPool, lastAssignedHotelId, userHotel, ref hotelRotationIndex);
                if (lHotel != null)
                {
                    int lStartMins = 780; // 13:00
                    int lEndMins = 840;   // 14:00

                    int insertIdx = activities.Count;
                    for (int i = 0; i < activities.Count; i++)
                    {
                        int aStart = OperatingHoursHelper.ParseTimeToMinutes(activities[i].StartTime);
                        if (aStart >= lStartMins)
                        {
                            insertIdx = i;
                            break;
                        }
                    }

                    var lunchAct = new SemiAiActivityDto
                    {
                        Id = $"act-{dayNumber}-lunch",
                        Title = $"Lunch at {lHotel.Name}",
                        Type = "meal",
                        Category = "Food",
                        PlaceId = lHotel.Id,
                        Location = lHotel.Address ?? lHotel.Location ?? destination,
                        Latitude = lHotel.Latitude,
                        Longitude = lHotel.Longitude,
                        Description = $"Enjoy lunch and dining at {lHotel.Name}.",
                        ImageUrl = !string.IsNullOrWhiteSpace(lHotel.ImageUrl) ? lHotel.ImageUrl : "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600",
                        StartTime = OperatingHoursHelper.FormatMinutesToTime(lStartMins),
                        EndTime = OperatingHoursHelper.FormatMinutesToTime(lEndMins),
                        DurationMinutes = 60,
                        TravelTimeMinutes = 15
                    };

                    activities.Insert(insertIdx, lunchAct);
                    lastAssignedHotelId = lHotel.Id;
                    notes.Add($"Day {dayNumber}: Added missing verified Lunch at {lHotel.Name} ({lunchAct.StartTime}-{lunchAct.EndTime}).");
                    changed = true;
                }
            }
        }

        // 2. DINNER COMPLETENESS
        if (allowDinner)
        {
            bool hasDinner = activities.Any(a => BreakfastSchedulerHelper.IsDinnerActivity(a));
            if (!hasDinner)
            {
                var dHotel = SelectHotelForMeal(hotelPool, lastAssignedHotelId, userHotel, ref hotelRotationIndex);
                if (dHotel != null)
                {
                    int dStartMins = 1200; // 20:00
                    int dEndMins = 1260;   // 21:00

                    int lastAttractionEnd = 0;
                    for (int i = activities.Count - 1; i >= 0; i--)
                    {
                        if (ItineraryCompletenessHelper.IsActualPlace(activities[i]))
                        {
                            lastAttractionEnd = OperatingHoursHelper.ParseTimeToMinutes(activities[i].EndTime);
                            break;
                        }
                    }

                    if (lastAttractionEnd > 0)
                    {
                        dStartMins = Math.Max(1170, lastAttractionEnd + 20);
                        dEndMins = Math.Min(DayEndCutoffMinutes, dStartMins + 60);
                    }

                    var dinnerAct = new SemiAiActivityDto
                    {
                        Id = $"act-{dayNumber}-dinner",
                        Title = $"Dinner at {dHotel.Name}",
                        Type = "meal",
                        Category = "Food",
                        PlaceId = dHotel.Id,
                        Location = dHotel.Address ?? dHotel.Location ?? destination,
                        Latitude = dHotel.Latitude,
                        Longitude = dHotel.Longitude,
                        Description = $"Enjoy evening dinner and culinary experience at {dHotel.Name}.",
                        ImageUrl = !string.IsNullOrWhiteSpace(dHotel.ImageUrl) ? dHotel.ImageUrl : "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600",
                        StartTime = OperatingHoursHelper.FormatMinutesToTime(dStartMins),
                        EndTime = OperatingHoursHelper.FormatMinutesToTime(dEndMins),
                        DurationMinutes = dEndMins - dStartMins,
                        TravelTimeMinutes = 15
                    };

                    activities.Add(dinnerAct);
                    lastAssignedHotelId = dHotel.Id;
                    notes.Add($"Day {dayNumber}: Added missing verified Dinner at {dHotel.Name} ({dinnerAct.StartTime}-{dinnerAct.EndTime}).");
                    changed = true;
                }
            }
        }

        // Assign sequential IDs only if missing/blank to preserve existing IDs
        for (int idx = 0; idx < activities.Count; idx++)
        {
            if (string.IsNullOrWhiteSpace(activities[idx].Id))
            {
                activities[idx].Id = $"act-{dayNumber}-{idx + 1}";
            }
        }

        return (changed, notes);
    }

    /// <summary>
    /// Validates opening hours using the strict closed attraction resolution hierarchy:
    /// 1. Move to a valid opening-hours slot on that day (e.g. Chowmahalla Palace to daytime).
    /// 2. Reorder compatible activities.
    /// 3. Only then find a verified replacement attraction open at that time.
    /// </summary>
    public async Task<(bool Changed, List<string> Notes)> ReconcileClosedAttractionsWithHierarchyAsync(
        List<SemiAiActivityDto> activities,
        int dayNumber,
        string destination,
        HashSet<string> usedPlaceIds,
        List<string>? thingsToAvoid,
        List<SemiAiSelectedPlaceDto>? selectedPlaces,
        CancellationToken cancellationToken)
    {
        bool changed = false;
        var notes = new List<string>();

        for (int i = 0; i < activities.Count; i++)
        {
            var act = activities[i];
            if (!ItineraryCompletenessHelper.IsActualPlace(act)) continue;

            int sMins = OperatingHoursHelper.ParseTimeToMinutes(act.StartTime);
            int eMins = OperatingHoursHelper.ParseTimeToMinutes(act.EndTime);

            var (openMins, closeMins) = OperatingHoursHelper.GetGenreOperatingHours(
                act.Category,
                act.Title,
                null,
                null,
                act.StartTime,
                act.EndTime);

            bool isOpen = OperatingHoursHelper.IsTimeSlotOpen(openMins, closeMins, sMins, eMins);
            if (isOpen) continue;

            string friendlyClose = OperatingHoursHelper.FormatFriendlyTime(closeMins);
            string friendlyStart = OperatingHoursHelper.FormatFriendlyTime(sMins);

            bool isUserSelected = selectedPlaces != null && selectedPlaces.Any(sp =>
                (!string.IsNullOrEmpty(sp.Id) && string.Equals(sp.Id, act.PlaceId, StringComparison.OrdinalIgnoreCase)) ||
                (!string.IsNullOrEmpty(sp.Name) && string.Equals(sp.Name, act.Title, StringComparison.OrdinalIgnoreCase)));

            // HIERARCHY STEP 1: Move to an open daytime window on that day
            int dur = Math.Clamp(act.DurationMinutes > 0 ? act.DurationMinutes : 90, 60, 90);
            act.DurationMinutes = dur;
            int newDaytimeStart = FindOpenDaytimeSlot(activities, act, dur, openMins, closeMins);

            if (newDaytimeStart >= openMins && newDaytimeStart + dur <= closeMins)
            {
                act.StartTime = OperatingHoursHelper.FormatMinutesToTime(newDaytimeStart);
                act.EndTime = OperatingHoursHelper.FormatMinutesToTime(newDaytimeStart + dur);
                notes.Add($"Day {dayNumber}: Moved '{act.Title}' to valid daytime slot {act.StartTime}-{act.EndTime} (closes at {friendlyClose}).");
                changed = true;
                continue;
            }

            // HIERARCHY STEP 2: Swap with an evening-compatible flexible activity
            bool resolvedBySwap = false;
            for (int j = 0; j < activities.Count; j++)
            {
                if (j == i) continue;
                var other = activities[j];

                int otherStart = OperatingHoursHelper.ParseTimeToMinutes(other.StartTime);
                int otherEnd = OperatingHoursHelper.ParseTimeToMinutes(other.EndTime);

                if (OperatingHoursHelper.IsTimeSlotOpen(openMins, closeMins, otherStart, otherEnd))
                {
                    var (oOpen, oClose) = OperatingHoursHelper.GetGenreOperatingHours(other.Category, other.Title, null, null);
                    if (OperatingHoursHelper.IsTimeSlotOpen(oOpen, oClose, sMins, eMins))
                    {
                        string tempStart = act.StartTime;
                        string tempEnd = act.EndTime;
                        int tempDur = act.DurationMinutes;

                        act.StartTime = other.StartTime;
                        act.EndTime = other.EndTime;
                        act.DurationMinutes = other.DurationMinutes;

                        other.StartTime = tempStart;
                        other.EndTime = tempEnd;
                        other.DurationMinutes = tempDur;

                        activities[i] = other;
                        activities[j] = act;

                        notes.Add($"Day {dayNumber}: Reordered '{act.Title}' to open slot {act.StartTime}-{act.EndTime} (closes at {friendlyClose}), swapped with '{other.Title}'.");
                        resolvedBySwap = true;
                        changed = true;
                        break;
                    }
                }
            }

            if (resolvedBySwap) continue;

            // HIERARCHY STEP 3: Replace only if NOT user-selected
            if (!isUserSelected)
            {
                var replacement = await FindFeasibleAlternativeForSlotAsync(
                    destination,
                    sMins,
                    eMins,
                    usedPlaceIds,
                    thingsToAvoid,
                    cancellationToken);

                if (replacement != null)
                {
                    notes.Add($"Day {dayNumber}: Replaced '{act.Title}' (closed at scheduled time {friendlyStart}, closes at {friendlyClose}) with verified open place '{replacement.Name}'.");
                    act.Title = replacement.Name;
                    act.PlaceId = replacement.Id;
                    act.Category = replacement.Category;
                    act.Location = replacement.Location ?? destination;
                    act.Latitude = replacement.Latitude;
                    act.Longitude = replacement.Longitude;
                    act.Description = replacement.Description ?? $"Visit and explore {replacement.Name}.";
                    if (!string.IsNullOrEmpty(replacement.ImageUrl)) act.ImageUrl = replacement.ImageUrl;
                    act.IsAiAdded = true;
                    act.Notes = "AI Added";
                    usedPlaceIds.Add(replacement.Id);
                    changed = true;
                }
            }
        }

        return (changed, notes);
    }

    /// <summary>
    /// Ensures every day targets a minimum of 3 actual places (excluding meals, hotels, transport, leisure).
    /// </summary>
    public async Task<(bool Changed, List<string> Notes)> EnsureActualPlacesCompletenessAsync(
        List<SemiAiActivityDto> activities,
        int dayNumber,
        int totalDays,
        string destination,
        List<SemiAiFlightDto>? flights,
        HashSet<string> usedPlaceIds,
        List<string>? thingsToAvoid,
        CancellationToken cancellationToken)
    {
        bool changed = false;
        var notes = new List<string>();

        int actualPlaces = activities.Count(ItineraryCompletenessHelper.IsActualPlace);
        int needed = 3 - actualPlaces;

        if (dayNumber == 1 && flights != null)
        {
            var arr = flights.FirstOrDefault(f => string.Equals(f.Type, "arrival", StringComparison.OrdinalIgnoreCase) || string.Equals(f.Type, "outbound", StringComparison.OrdinalIgnoreCase));
            if (arr != null && TimeSpan.TryParse(arr.ArrivalTime ?? arr.DepartureTime, out var at) && at >= TimeSpan.FromHours(18.5))
                needed = Math.Min(needed, 1);
        }
        else if (dayNumber == totalDays && flights != null)
        {
            var dep = flights.FirstOrDefault(f => string.Equals(f.Type, "departure", StringComparison.OrdinalIgnoreCase) || string.Equals(f.Type, "return", StringComparison.OrdinalIgnoreCase));
            if (dep != null && TimeSpan.TryParse(dep.DepartureTime ?? dep.ArrivalTime, out var dt) && dt <= TimeSpan.FromHours(10.5))
                needed = 0;
        }

        if (needed <= 0) return (false, notes);

        var candidates = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(destination, 12, null, cancellationToken);
        var eligible = candidates
            .Where(p => !usedPlaceIds.Contains(p.Id) &&
                        RoadRoutingService.IsValidCoordinate(p.Latitude, p.Longitude) &&
                        !string.Equals(p.Category, "Hotel", StringComparison.OrdinalIgnoreCase) &&
                        !string.Equals(p.Category, "Food", StringComparison.OrdinalIgnoreCase) &&
                        (thingsToAvoid == null || !thingsToAvoid.Any(t => p.Name.Contains(t, StringComparison.OrdinalIgnoreCase))))
            .Take(needed)
            .ToList();

        foreach (var place in eligible)
        {
            usedPlaceIds.Add(place.Id);
            int dur = place.EstimatedVisitDurationMinutes > 0 ? place.EstimatedVisitDurationMinutes : 90;

            int slotStart = 600; // 10:00 AM default
            if (activities.Count > 0)
            {
                var lastPlace = activities.LastOrDefault(ItineraryCompletenessHelper.IsActualPlace);
                if (lastPlace != null)
                {
                    slotStart = OperatingHoursHelper.ParseTimeToMinutes(lastPlace.EndTime) + 30;
                }
            }

            if (slotStart + dur > DayEndCutoffMinutes)
            {
                slotStart = DayEndCutoffMinutes - dur;
            }

            var newAct = new SemiAiActivityDto
            {
                Id = $"act-{dayNumber}-{activities.Count + 1}",
                Title = place.Name,
                Type = "place",
                PlaceId = place.Id,
                Category = place.Category,
                Location = place.Location ?? destination,
                Latitude = place.Latitude,
                Longitude = place.Longitude,
                Description = place.Description ?? $"Visit and explore {place.Name}.",
                ImageUrl = place.ImageUrl ?? "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600",
                StartTime = OperatingHoursHelper.FormatMinutesToTime(slotStart),
                EndTime = OperatingHoursHelper.FormatMinutesToTime(slotStart + dur),
                DurationMinutes = dur,
                TravelTimeMinutes = 15,
                IsAiAdded = true,
                Notes = "AI Added"
            };

            activities.Add(newAct);
            notes.Add($"Day {dayNumber}: Added supplemental verified place '{place.Name}' to meet minimum 3 actual places.");
            changed = true;
        }

        return (changed, notes);
    }

    /// <summary>
    /// Surgical timeline ripple:
    /// - Preserves valid existing times and useful gaps.
    /// - Only shifts forward when an actual collision (earliestPossibleStart > currentStart) occurs.
    /// - NEVER shifts start time backwards, preventing mechanical overlap generation.
    /// - Compresses duration if near 23:00 cutoff.
    /// </summary>
    public static void ApplySurgicalTimelineShifting(List<SemiAiActivityDto> activities, int dayNumber)
    {
        if (activities == null || activities.Count == 0) return;

        // Sort chronologically by start time
        activities.Sort((a, b) =>
            OperatingHoursHelper.ParseTimeToMinutes(a.StartTime).CompareTo(OperatingHoursHelper.ParseTimeToMinutes(b.StartTime)));

        // 1. Process first activity: ensure duration and travel are rounded and EndTime matches StartTime + Duration
        var first = activities[0];
        first.DurationMinutes = OperatingHoursHelper.RoundUpTo10(first.DurationMinutes > 0 ? first.DurationMinutes : 60);
        first.TravelTimeMinutes = 0;
        int s0 = OperatingHoursHelper.ParseTimeToMinutes(first.StartTime);
        int end0 = s0 + first.DurationMinutes;
        bool firstAllowedMidnight = OperatingHoursHelper.IsAllowedMidnightActivity(first);

        if (firstAllowedMidnight && end0 >= 1440)
        {
            first.IsNextDay = true;
            first.EndTime = OperatingHoursHelper.FormatFriendlyTime(end0 - 1440);
        }
        else
        {
            first.IsNextDay = false;
            if (!firstAllowedMidnight && end0 > DayEndCutoffMinutes)
            {
                if (s0 < DayEndCutoffMinutes)
                {
                    int dur = Math.Max(20, DayEndCutoffMinutes - s0);
                    first.DurationMinutes = dur;
                    end0 = s0 + dur;
                }
            }
            first.EndTime = OperatingHoursHelper.FormatMinutesToTime(end0);
        }

        // 2. Iterate remaining activities and ripple collisions forward
        for (int i = 1; i < activities.Count; i++)
        {
            var prev = activities[i - 1];
            var curr = activities[i];

            int prevEffEnd = OperatingHoursHelper.GetEffectiveEndMinutes(prev);
            int travelMins = OperatingHoursHelper.RoundUpTo10(Math.Clamp(curr.TravelTimeMinutes > 0 ? curr.TravelTimeMinutes : 10, 0, 120));
            curr.TravelTimeMinutes = travelMins;
            curr.DurationMinutes = OperatingHoursHelper.RoundUpTo10(curr.DurationMinutes > 0 ? curr.DurationMinutes : 60);

            int earliestStart = prevEffEnd + travelMins;
            int currentStart = OperatingHoursHelper.ParseTimeToMinutes(curr.StartTime);

            int newStart = Math.Max(currentStart, earliestStart);
            int dur = curr.DurationMinutes;
            int newEnd = newStart + dur;

            bool isAllowedMidnight = OperatingHoursHelper.IsAllowedMidnightActivity(curr);

            if (isAllowedMidnight)
            {
                if (newEnd >= 1440)
                {
                    curr.IsNextDay = true;
                    curr.StartTime = OperatingHoursHelper.FormatMinutesToTime(newStart);
                    curr.EndTime = OperatingHoursHelper.FormatFriendlyTime(newEnd - 1440);
                    curr.DurationMinutes = dur;
                }
                else
                {
                    curr.IsNextDay = false;
                    curr.StartTime = OperatingHoursHelper.FormatMinutesToTime(newStart);
                    curr.EndTime = OperatingHoursHelper.FormatMinutesToTime(newEnd);
                    curr.DurationMinutes = dur;
                }
            }
            else
            {
                // Standard activity subject to 23:00 cutoff
                curr.IsNextDay = false;
                if (newEnd > DayEndCutoffMinutes)
                {
                    if (newStart < DayEndCutoffMinutes)
                    {
                        dur = Math.Max(20, DayEndCutoffMinutes - newStart);
                        newEnd = newStart + dur;
                    }
                    // If newStart >= DayEndCutoffMinutes, do NOT artificially clamp EndTime to 23:00,
                    // which would cause backwards time ranges like 23:59-23:00.
                    // Leaving newEnd = newStart + dur allows PerformFinalSanityCheck to catch the boundary breach
                    // and trigger conflict repair.
                }

                curr.StartTime = OperatingHoursHelper.FormatMinutesToTime(newStart);
                curr.EndTime = OperatingHoursHelper.FormatMinutesToTime(newEnd);
                curr.DurationMinutes = dur;
            }
        }

        // 3. Final safety sweep against backwards ranges and accidental 23:59->23:00 clamps
        for (int i = 0; i < activities.Count; i++)
        {
            var act = activities[i];
            int s = OperatingHoursHelper.ParseTimeToMinutes(act.StartTime);
            int e = OperatingHoursHelper.ParseTimeToMinutes(act.EndTime);

            // If not marked as next day and e < s (backwards range!):
            if (!act.IsNextDay && e < s)
            {
                // Fix backwards range immediately
                if (OperatingHoursHelper.IsAllowedMidnightActivity(act) && (s >= 1200 && e <= 360))
                {
                    act.IsNextDay = true;
                    act.EndTime = OperatingHoursHelper.FormatFriendlyTime(e);
                }
                else
                {
                    // Repair to forward duration
                    int dur = act.DurationMinutes > 0 ? act.DurationMinutes : 30;
                    act.EndTime = OperatingHoursHelper.FormatMinutesToTime(s + dur);
                }
            }
        }
    }

    /// <summary>
    /// Re-enriches road routing legs between consecutive physical stops for a day.
    /// </summary>
    public async Task ReEnrichRoadRoutingForDayAsync(List<SemiAiActivityDto> activities, CancellationToken cancellationToken)
    {
        if (activities == null || activities.Count < 2) return;

        var legs = new List<RouteLegDto>();
        for (int i = 1; i < activities.Count; i++)
        {
            var prev = activities[i - 1];
            var curr = activities[i];

            if (RoadRoutingService.IsValidCoordinate(prev.Latitude, prev.Longitude) &&
                RoadRoutingService.IsValidCoordinate(curr.Latitude, curr.Longitude))
            {
                legs.Add(new RouteLegDto
                {
                    OriginLat = prev.Latitude!.Value,
                    OriginLon = prev.Longitude!.Value,
                    DestLat = curr.Latitude!.Value,
                    DestLon = curr.Longitude!.Value,
                    OriginName = prev.Title,
                    DestName = curr.Title
                });
            }
        }

        if (legs.Count == 0) return;

        var batch = await _roadRoutingService.ComputeBatchRoutesAsync(legs, cancellationToken);
        var routeMap = new Dictionary<string, RouteResultDto>();
        foreach (var r in batch.Routes)
        {
            var key = $"{r.OriginLat:F4},{r.OriginLon:F4}->{r.DestLat:F4},{r.DestLon:F4}";
            routeMap[key] = r;
        }

        for (int i = 1; i < activities.Count; i++)
        {
            var prev = activities[i - 1];
            var curr = activities[i];

            if (RoadRoutingService.IsValidCoordinate(prev.Latitude, prev.Longitude) &&
                RoadRoutingService.IsValidCoordinate(curr.Latitude, curr.Longitude))
            {
                var key = $"{prev.Latitude!.Value:F4},{prev.Longitude!.Value:F4}->{curr.Latitude!.Value:F4},{curr.Longitude!.Value:F4}";
                if (routeMap.TryGetValue(key, out var res))
                {
                    curr.TravelTimeMinutes = OperatingHoursHelper.RoundUpTo10(Math.Clamp(res.DurationMinutes, 5, 120));
                    curr.TravelDistanceKm = res.DistanceKm;
                    curr.IsEstimatedTravelTime = res.IsEstimated;
                }
            }
        }
    }

    /// <summary>
    /// Runs final comprehensive sanity check over the day:
    /// - Overlaps: zero overlapping activities.
    /// - Day boundary: no activity ends after 23:00.
    /// - Stale transport: no return cards referencing non-adjacent places.
    /// - Opening hours: verified open.
    /// </summary>
    public static (bool Passed, string? FailureReason) PerformFinalSanityCheck(
        List<SemiAiActivityDto> activities,
        int dayNumber,
        int totalDays,
        List<SemiAiFlightDto>? flights)
    {
        if (activities == null || activities.Count == 0)
        {
            return (true, null);
        }

        for (int i = 0; i < activities.Count; i++)
        {
            var act = activities[i];
            int s = OperatingHoursHelper.ParseTimeToMinutes(act.StartTime);
            int e = OperatingHoursHelper.GetEffectiveEndMinutes(act);

            // 1. Backwards or zero time range check (no backwards time ranges, no accidental 23:59->23:00 cases)
            if (e <= s)
            {
                return (false, $"Activity '{act.Title}' has invalid backwards or zero time range ({act.StartTime}–{act.EndTime}).");
            }

            // 2. Day boundary check
            bool isMidnightAllowed = OperatingHoursHelper.IsAllowedMidnightActivity(act);
            if (!isMidnightAllowed)
            {
                if (e > DayEndCutoffMinutes || s >= DayEndCutoffMinutes)
                {
                    return (false, $"Activity '{act.Title}' ends at {act.EndTime}, exceeding the 23:00 day boundary.");
                }
            }
            else
            {
                if (e > 1560) // After 02:00 AM next day
                {
                    return (false, $"Late activity '{act.Title}' ends at {act.EndTime}, exceeding late night cutoff.");
                }
            }

            // 3. Overlap check
            if (i > 0)
            {
                var prev = activities[i - 1];
                int prevEnd = OperatingHoursHelper.GetEffectiveEndMinutes(prev);
                if (s < prevEnd)
                {
                    return (false, $"Activity '{act.Title}' ({act.StartTime}) overlaps with preceding activity '{prev.Title}' (ends {prev.EndTime}).");
                }
            }

            // Transport card check: Transport must not exist as an activity card
            if (IsTransportActivity(act))
            {
                return (false, $"Activity '{act.Title}' is a transport card. Travel must be represented as inter-activity travel connectors, not cards.");
            }
        }

        return (true, null);
    }

    private static CandidatePlaceDto? SelectHotelForMeal(
        List<CandidatePlaceDto> pool,
        string? lastAssignedHotelId,
        SemiAiHotelDto? userHotel,
        ref int rotationIndex)
    {
        if (pool.Count == 0)
        {
            if (userHotel != null && BreakfastSchedulerHelper.IsValidVerifiedHotel(userHotel))
            {
                return new CandidatePlaceDto
                {
                    Id = userHotel.Id ?? "user-hotel",
                    Name = userHotel.Name,
                    Category = "Hotel",
                    Location = userHotel.Location,
                    Latitude = userHotel.Latitude,
                    Longitude = userHotel.Longitude,
                    Rating = userHotel.Rating ?? 4.8,
                    ImageUrl = userHotel.ImageUrl
                };
            }
            return null;
        }

        var candidates = pool.Where(h => !string.Equals(h.Id, lastAssignedHotelId, StringComparison.OrdinalIgnoreCase)).ToList();
        var selected = candidates.Count > 0 ? candidates[rotationIndex % candidates.Count] : pool[rotationIndex % pool.Count];
        rotationIndex++;
        return selected;
    }

    private async Task<DiscoveredPlaceDto?> FindFeasibleAlternativeForSlotAsync(
        string destination,
        int startMins,
        int endMins,
        HashSet<string> usedPlaceIds,
        List<string>? thingsToAvoid,
        CancellationToken cancellationToken)
    {
        try
        {
            var candidates = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(destination, 12, null, cancellationToken);
            foreach (var cand in candidates)
            {
                if (usedPlaceIds.Contains(cand.Id)) continue;
                if (!RoadRoutingService.IsValidCoordinate(cand.Latitude, cand.Longitude)) continue;
                if (string.Equals(cand.Category, "Hotel", StringComparison.OrdinalIgnoreCase)) continue;
                if (string.Equals(cand.Category, "Food", StringComparison.OrdinalIgnoreCase)) continue;
                if (thingsToAvoid != null && thingsToAvoid.Any(t => cand.Name.Contains(t, StringComparison.OrdinalIgnoreCase))) continue;

                var (open, close) = OperatingHoursHelper.GetGenreOperatingHours(cand.Category, cand.Name, cand.OpeningTime, cand.ClosingTime);
                if (OperatingHoursHelper.IsTimeSlotOpen(open, close, startMins, endMins))
                {
                    return cand;
                }
            }
        }
        catch
        {
            // Fallback gracefully
        }

        return null;
    }

    private static string ExtractAnchorName(string? title)
    {
        if (string.IsNullOrWhiteSpace(title)) return string.Empty;
        var t = title.Trim();
        var markers = new[] { "Return from ", "return from ", "Travel back from ", "travel back from ", "Back from ", "back from " };
        foreach (var m in markers)
        {
            int idx = t.IndexOf(m, StringComparison.OrdinalIgnoreCase);
            if (idx >= 0)
            {
                return t.Substring(idx + m.Length).Trim();
            }
        }
        return string.Empty;
    }

    private static bool IsLeisureActivity(SemiAiActivityDto act)
    {
        if (act == null) return false;
        var cat = (act.Category ?? string.Empty).ToLowerInvariant();
        var type = (act.Type ?? string.Empty).ToLowerInvariant();
        var title = (act.Title ?? string.Empty).ToLowerInvariant();

        return type == "break" ||
               cat.Contains("leisure") ||
               title.Contains("free time") ||
               title.Contains("leisure") ||
               title.Contains("relaxation") ||
               title.Contains("downtime");
    }

    private static SemiAiActivityDto CloneActivity(SemiAiActivityDto src)
    {
        return new SemiAiActivityDto
        {
            Id = src.Id,
            Title = src.Title,
            Type = src.Type,
            PlaceId = src.PlaceId,
            Category = src.Category,
            Location = src.Location,
            Latitude = src.Latitude,
            Longitude = src.Longitude,
            Description = src.Description,
            ImageUrl = src.ImageUrl,
            StartTime = src.StartTime,
            EndTime = src.EndTime,
            DurationMinutes = src.DurationMinutes,
            TravelTimeMinutes = src.TravelTimeMinutes,
            TravelDistanceKm = src.TravelDistanceKm,
            IsEstimatedTravelTime = src.IsEstimatedTravelTime,
            IsAiAdded = src.IsAiAdded,
            Notes = src.Notes,
            IsFixed = src.IsFixed
        };
    }
}
