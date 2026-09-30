using System.Text.Json;
using System.Text.RegularExpressions;
using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public class AiModeRefinementService : IAiModeRefinementService
{
    private readonly IAiCompletionProvider _aiProvider;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly AiModeRefinementPromptBuilder _promptBuilder;
    private readonly AppDbContext _db;
    private readonly ILogger<AiModeRefinementService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public AiModeRefinementService(
        IAiCompletionProvider aiProvider,
        IPlaceDiscoveryService placeDiscoveryService,
        AiModeRefinementPromptBuilder promptBuilder,
        AppDbContext db,
        ILogger<AiModeRefinementService> logger)
    {
        _aiProvider = aiProvider;
        _placeDiscoveryService = placeDiscoveryService;
        _promptBuilder = promptBuilder;
        _db = db;
        _logger = logger;
    }

    public async Task<AiModeRefineResponse> RefineItineraryAsync(
        Trip trip,
        AiModeRefineRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.UserPrompt))
        {
            throw new ArgumentException("Refinement prompt cannot be empty.");
        }

        // 1. Resolve Baseline Itinerary & Protect against Stale State
        var baselineItinerary = ResolveBaselineItinerary(trip, request);
        if (baselineItinerary == null || baselineItinerary.Days == null || baselineItinerary.Days.Count == 0)
        {
            throw new InvalidOperationException($"Cannot refine trip {trip.Id} because it does not have an existing draft itinerary.");
        }

        // Ensure TripProfile destination is populated
        if (string.IsNullOrWhiteSpace(request.TripProfile.Destination))
        {
            request.TripProfile.Destination = trip.Destination;
        }
        if (request.TripProfile.NumberOfDays <= 0)
        {
            request.TripProfile.NumberOfDays = baselineItinerary.Days.Count;
        }

        // 2. Intent Detection for Candidate Place Discovery
        List<CandidatePlaceDto>? availableCandidates = null;
        if (RequiresPlaceDiscovery(request.UserPrompt))
        {
            _logger.LogInformation("Refinement prompt '{Prompt}' indicates addition/replacement of places. Discovering candidates for {Destination}...",
                request.UserPrompt, request.TripProfile.Destination);

            var rawCandidates = await _placeDiscoveryService.DiscoverCandidatePlacesAsync(request.TripProfile, cancellationToken);

            // Exclude places already present in baseline itinerary to prevent duplicate scheduling
            var existingPlaceIds = new HashSet<string>(
                baselineItinerary.Days.SelectMany(d => d.Activities)
                    .Where(a => !string.IsNullOrEmpty(a.PlaceId))
                    .Select(a => a.PlaceId!),
                StringComparer.OrdinalIgnoreCase
            );

            availableCandidates = rawCandidates.Where(c => !existingPlaceIds.Contains(c.Id)).ToList();
        }

        var candidateMap = (availableCandidates ?? new List<CandidatePlaceDto>())
            .ToDictionary(c => c.Id, StringComparer.OrdinalIgnoreCase);

        // 3. Build Prompts & Call Gemini
        var systemPrompt = _promptBuilder.BuildSystemPrompt();
        var userPrompt = _promptBuilder.BuildUserPrompt(request, baselineItinerary, availableCandidates);

        _logger.LogInformation("Submitting refinement request for Trip {TripId} to Gemini...", trip.Id);
        var rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);

        var (isValid, parsedResponse, validationError) = TryParseAndValidate(
            request,
            rawResponse,
            baselineItinerary,
            candidateMap);

        // 4. Controlled Repair Loop (Up to 2 Retries)
        int repairAttempts = 0;
        const int maxRepairAttempts = 2;
        var currentRaw = rawResponse;

        while (!isValid && repairAttempts < maxRepairAttempts)
        {
            repairAttempts++;
            _logger.LogWarning("Refinement output attempt {Attempt} for Trip {TripId} failed validation: {Error}. Retrying repair...",
                repairAttempts, trip.Id, validationError);

            var repairPrompt = _promptBuilder.BuildRepairPrompt(request.UserPrompt, validationError, currentRaw, baselineItinerary);
            currentRaw = await _aiProvider.GenerateCompletionAsync(systemPrompt, repairPrompt, cancellationToken);

            (isValid, parsedResponse, validationError) = TryParseAndValidate(
                request,
                currentRaw,
                baselineItinerary,
                candidateMap);
        }

        if (!isValid || parsedResponse == null)
        {
            _logger.LogError("Refinement for Trip {TripId} failed after {Attempts} repair attempts: {Error}", trip.Id, repairAttempts, validationError);
            throw new InvalidOperationException($"The AI was unable to produce a valid itinerary meeting travel constraints: {validationError}");
        }

        // 5. If AI flagged impossible request (e.g. flight buffer conflict), return explanation safely without updating DB
        if (!parsedResponse.Success || parsedResponse.Itinerary == null)
        {
            _logger.LogInformation("Refinement request for Trip {TripId} identified an unresolvable conflict: {Explanation}",
                trip.Id, parsedResponse.AiExplanation);
            return parsedResponse;
        }

        // 6. Ground newly added places with authoritative candidate data
        foreach (var day in parsedResponse.Itinerary.Days)
        {
            foreach (var act in day.Activities)
            {
                if (act.Type == "place" && !string.IsNullOrEmpty(act.PlaceId) && candidateMap.TryGetValue(act.PlaceId, out var candidate))
                {
                    act.Latitude = candidate.Latitude;
                    act.Longitude = candidate.Longitude;
                    if (!string.IsNullOrWhiteSpace(candidate.ImageUrl)) act.ImageUrl = candidate.ImageUrl;
                    if (!string.IsNullOrWhiteSpace(candidate.Location)) act.Location = candidate.Location;
                    if (string.IsNullOrWhiteSpace(act.Description) && !string.IsNullOrWhiteSpace(candidate.Description)) act.Description = candidate.Description;
                }
            }
        }

        bool userProvidedHotel = request.Hotel != null && !string.IsNullOrWhiteSpace(request.Hotel.Name);
        ItineraryCompletenessHelper.StripUnbookedHotelMilestones(parsedResponse.Itinerary, userProvidedHotel);
        await ItineraryCompletenessHelper.EnsureDayCompletenessAsync(
            parsedResponse.Itinerary,
            request.TripProfile.Destination,
            _placeDiscoveryService,
            null,
            request.TripProfile.ThingsToAvoid,
            null,
            cancellationToken);
        BreakfastSchedulerHelper.EnsureDailyBreakfast(parsedResponse.Itinerary, null, candidateMap, request.TripProfile.Destination, request.Hotel);

        // 7. Update Itinerary Summary
        var scheduledPlacesCount = parsedResponse.Itinerary.Days.Sum(d => d.Activities.Count(a => a.Type == "place"));
        parsedResponse.Itinerary.Summary = new SemiAiSummaryDto
        {
            TotalDays = parsedResponse.Itinerary.Days.Count,
            ScheduledPlaces = scheduledPlacesCount,
            UnscheduledPlaces = parsedResponse.Itinerary.UnscheduledPlaces.Count
        };

        // 8. Persist to PostgreSQL Database as Draft
        trip.ItineraryData = JsonDocument.Parse(JsonSerializer.Serialize(parsedResponse.Itinerary, JsonOptions));
        trip.Status = "Draft";
        trip.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Successfully persisted refined AI Mode itinerary for Trip {TripId}", trip.Id);

        return parsedResponse;
    }

    private static SemiAiGenerationResponse? ResolveBaselineItinerary(Trip trip, AiModeRefineRequest request)
    {
        // Client sends current in-memory state (incorporating any recent manual edits)
        if (request.CurrentItinerary?.Days != null && request.CurrentItinerary.Days.Count > 0)
        {
            return request.CurrentItinerary;
        }

        // Fallback: Read persisted itinerary from DB
        if (trip.ItineraryData != null)
        {
            try
            {
                return JsonSerializer.Deserialize<SemiAiGenerationResponse>(trip.ItineraryData.RootElement.GetRawText(), JsonOptions);
            }
            catch
            {
                // ignore parsing error here
            }
        }

        return null;
    }

    private static bool RequiresPlaceDiscovery(string prompt)
    {
        var p = prompt.ToLowerInvariant();
        var keywords = new[]
        {
            "add", "include", "new place", "another place", "replace", "sunset spot", "beach",
            "temple", "museum", "cafe", "restaurant", "dinner", "lunch", "sightseeing", "waterfall",
            "fort", "experience", "attraction", "more", "extra", "pack", "packed", "places", "attractions", "dense"
        };

        return keywords.Any(k => p.Contains(k));
    }

    private (bool IsValid, AiModeRefineResponse? Response, string Error) TryParseAndValidate(
        AiModeRefineRequest request,
        string rawJson,
        SemiAiGenerationResponse baseline,
        Dictionary<string, CandidatePlaceDto> candidateMap)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return (false, null, "AI returned an empty response.");
        }

        // Strip markdown backticks if present
        var clean = rawJson.Trim();
        if (clean.StartsWith("```json", StringComparison.OrdinalIgnoreCase)) clean = clean[7..];
        if (clean.StartsWith("```", StringComparison.OrdinalIgnoreCase)) clean = clean[3..];
        if (clean.EndsWith("```", StringComparison.OrdinalIgnoreCase)) clean = clean[..^3];
        clean = clean.Trim();

        AiModeRefineResponse? response;
        try
        {
            response = JsonSerializer.Deserialize<AiModeRefineResponse>(clean, JsonOptions);
        }
        catch (JsonException ex)
        {
            return (false, null, $"JSON parse error: {ex.Message}");
        }

        if (response == null)
        {
            return (false, null, "Unable to deserialize AI refinement response.");
        }

        // If AI reported an impossible conflict (e.g. flight buffer conflict), accept it as valid conflict communication
        if (!response.Success && !string.IsNullOrWhiteSpace(response.AiExplanation))
        {
            return (true, response, string.Empty);
        }

        if (response.Itinerary == null || response.Itinerary.Days == null || response.Itinerary.Days.Count == 0)
        {
            return (false, null, "Itinerary or days array is missing in response.");
        }

        // Validation 1: Day Count Preservation
        if (response.Itinerary.Days.Count != baseline.Days.Count)
        {
            return (false, null, $"Itinerary day count changed from {baseline.Days.Count} to {response.Itinerary.Days.Count}. Day count must remain constant.");
        }

        // Validation 2: Absolute Uniqueness of Places (Zero Duplicates across trip)
        var seenPlaceIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // Validation 3: Opening/Closing Hours and Chronology
        foreach (var day in response.Itinerary.Days)
        {
            for (int i = 0; i < day.Activities.Count; i++)
            {
                var act = day.Activities[i];

                if (act.Type == "place" && !string.IsNullOrWhiteSpace(act.PlaceId))
                {
                    if (seenPlaceIds.Contains(act.PlaceId))
                    {
                        return (false, null, $"Duplicate place scheduled: '{act.Title}' (ID: {act.PlaceId}) appears multiple times across the trip.");
                    }
                    seenPlaceIds.Add(act.PlaceId);

                    // Validate opening/closing hours if known in candidateMap
                    if (candidateMap.TryGetValue(act.PlaceId, out var cand))
                    {
                        if (TimeSpan.TryParse(act.StartTime, out var actStart) &&
                            !string.IsNullOrWhiteSpace(cand.OpeningTime) &&
                            TimeSpan.TryParse(cand.OpeningTime, out var openTime))
                        {
                            if (actStart < openTime)
                            {
                                return (false, null, $"Activity '{act.Title}' starts at {act.StartTime}, before opening time {cand.OpeningTime}.");
                            }
                        }

                        if (TimeSpan.TryParse(act.EndTime, out var actEnd) &&
                            !string.IsNullOrWhiteSpace(cand.ClosingTime) &&
                            TimeSpan.TryParse(cand.ClosingTime, out var closeTime))
                        {
                            if (closeTime == TimeSpan.Zero || cand.ClosingTime == "00:00" || cand.ClosingTime == "24:00")
                            {
                                closeTime = TimeSpan.FromHours(24);
                            }
                            else if (TimeSpan.TryParse(cand.OpeningTime, out var oTime) && closeTime < oTime)
                            {
                                closeTime = closeTime.Add(TimeSpan.FromHours(24));
                            }

                            if (actEnd > closeTime)
                            {
                                return (false, null, $"Activity '{act.Title}' ends at {act.EndTime}, after closing time {cand.ClosingTime}.");
                            }
                        }
                    }
                }

                // Chronological sequence on the same day
                if (i > 0)
                {
                    var prev = day.Activities[i - 1];
                    if (TimeSpan.TryParse(prev.EndTime, out var pEnd) &&
                        TimeSpan.TryParse(act.StartTime, out var cStart))
                    {
                        if (cStart < pEnd)
                        {
                            return (false, null, $"Day {day.DayNumber}: '{act.Title}' starts at {act.StartTime} before previous '{prev.Title}' ends at {prev.EndTime}.");
                        }
                    }
                }
            }
        }

        // Validation 4: Outbound Flight Arrival Buffer (Day 1)
        if (request.Flights != null)
        {
            var outbound = request.Flights.FirstOrDefault(f => f.Type.Equals("Outbound", StringComparison.OrdinalIgnoreCase));
            if (outbound != null && !string.IsNullOrWhiteSpace(outbound.ArrivalTime) && TimeSpan.TryParse(outbound.ArrivalTime, out var landingTime))
            {
                var day1 = response.Itinerary.Days.FirstOrDefault(d => d.DayNumber == 1);
                var earliestAllowed = landingTime.Add(TimeSpan.FromHours(1.5));
                foreach (var act in day1?.Activities.Where(a => a.Type == "place") ?? Enumerable.Empty<SemiAiActivityDto>())
                {
                    if (TimeSpan.TryParse(act.StartTime, out var aStart) && aStart < earliestAllowed)
                    {
                        return (false, null, $"Day 1 activity '{act.Title}' scheduled at {act.StartTime}, conflicting with flight arrival buffer at {outbound.ArrivalTime}. At least 1.5h is required.");
                    }
                }
            }

            // Return Flight Departure Buffer (Final Day)
            var returnFlight = request.Flights.FirstOrDefault(f => f.Type.Equals("Return", StringComparison.OrdinalIgnoreCase));
            if (returnFlight != null && !string.IsNullOrWhiteSpace(returnFlight.DepartureTime) && TimeSpan.TryParse(returnFlight.DepartureTime, out var takeoffTime))
            {
                var lastDay = response.Itinerary.Days.LastOrDefault();
                var latestAllowed = takeoffTime.Subtract(TimeSpan.FromHours(2.0));
                foreach (var act in lastDay?.Activities.Where(a => a.Type == "place") ?? Enumerable.Empty<SemiAiActivityDto>())
                {
                    if (TimeSpan.TryParse(act.EndTime, out var aEnd) && aEnd > latestAllowed)
                    {
                        return (false, null, $"Final day activity '{act.Title}' ends at {act.EndTime}, conflicting with departure flight buffer at {returnFlight.DepartureTime}. At least 2.0h is required.");
                    }
                }
            }
        }

        // Validation 5: Confirmed Fixed Bookings Preservation & Non-Overlap
        if (request.Bookings != null && request.Bookings.Count > 0)
        {
            foreach (var booking in request.Bookings)
            {
                if (string.IsNullOrWhiteSpace(booking.StartTime) || string.IsNullOrWhiteSpace(booking.EndTime) ||
                    !TimeSpan.TryParse(booking.StartTime, out var bStart) || !TimeSpan.TryParse(booking.EndTime, out var bEnd))
                {
                    continue;
                }

                var bookingDay = response.Itinerary.Days.FirstOrDefault(d => !string.IsNullOrEmpty(booking.Date) && d.Date.Equals(booking.Date, StringComparison.OrdinalIgnoreCase))
                    ?? response.Itinerary.Days.FirstOrDefault(d => d.Activities.Any(a => a.Title.Contains(booking.Title, StringComparison.OrdinalIgnoreCase) || a.BookingId == booking.Id));

                if (bookingDay != null)
                {
                    foreach (var act in bookingDay.Activities)
                    {
                        var bookingKeywords = booking.Title.Split(new[] { ' ', '-', '_' }, StringSplitOptions.RemoveEmptyEntries);
                        bool isSameBooking = act.BookingId == booking.Id ||
                                             act.Title.Contains(booking.Title, StringComparison.OrdinalIgnoreCase) ||
                                             bookingKeywords.Any(k => k.Length >= 4 && act.Title.Contains(k, StringComparison.OrdinalIgnoreCase)) ||
                                             (!string.IsNullOrEmpty(act.PlaceId) && booking.Id.Contains(act.PlaceId, StringComparison.OrdinalIgnoreCase));

                        if (isSameBooking)
                            continue;

                        if (TimeSpan.TryParse(act.StartTime, out var aStart) && TimeSpan.TryParse(act.EndTime, out var aEnd))
                        {
                            if (aStart < bEnd && aEnd > bStart)
                            {
                                return (false, null, $"Activity '{act.Title}' ({act.StartTime}-{act.EndTime}) overlaps with confirmed booking '{booking.Title}' ({booking.StartTime}-{booking.EndTime}).");
                            }
                        }
                    }
                }
            }
        }

        // Validation 6: Untouched Day Preservation
        // If user prompt targets a specific day (e.g. "Day 2", or request.TargetDayNumber == 2), check that untouched days are preserved
        var targetDay = request.TargetDayNumber;
        if (!targetDay.HasValue)
        {
            var match = Regex.Match(request.UserPrompt, @"day\s+(\d+)", RegexOptions.IgnoreCase);
            if (match.Success && int.TryParse(match.Groups[1].Value, out var parsedDay))
            {
                targetDay = parsedDay;
            }
        }

        if (targetDay.HasValue)
        {
            foreach (var baseDay in baseline.Days)
            {
                if (baseDay.DayNumber == targetDay.Value) continue;

                var refinedDay = response.Itinerary.Days.FirstOrDefault(d => d.DayNumber == baseDay.DayNumber);
                if (refinedDay == null)
                {
                    return (false, null, $"Day {baseDay.DayNumber} was completely removed during refinement. Untouched days must be preserved.");
                }

                // Check that place activities on untouched days were not silently replaced
                var basePlaceIds = baseDay.Activities.Where(a => a.Type == "place").Select(a => a.PlaceId).ToList();
                var refinedPlaceIds = refinedDay.Activities.Where(a => a.Type == "place").Select(a => a.PlaceId).ToList();

                // If user didn't ask to move or swap, the place list on untouched days should match
                if (!request.UserPrompt.Contains("move", StringComparison.OrdinalIgnoreCase) &&
                    !request.UserPrompt.Contains("swap", StringComparison.OrdinalIgnoreCase))
                {
                    if (!basePlaceIds.SequenceEqual(refinedPlaceIds))
                    {
                        return (false, null, $"Day {baseDay.DayNumber} places were modified when only Day {targetDay.Value} was requested. Minimal change principle violated.");
                    }
                }
            }
        }

        // Automatically populate ModifiedDayNumbers if empty
        if (response.ModifiedDayNumbers == null || response.ModifiedDayNumbers.Count == 0)
        {
            response.ModifiedDayNumbers = new List<int>();
            foreach (var bDay in baseline.Days)
            {
                var rDay = response.Itinerary.Days.FirstOrDefault(d => d.DayNumber == bDay.DayNumber);
                if (rDay == null || !AreDaysEqual(bDay, rDay))
                {
                    response.ModifiedDayNumbers.Add(bDay.DayNumber);
                }
            }
        }

        return (true, response, string.Empty);
    }

    private static bool AreDaysEqual(SemiAiDayDto d1, SemiAiDayDto d2)
    {
        if (d1.Activities.Count != d2.Activities.Count) return false;
        for (int i = 0; i < d1.Activities.Count; i++)
        {
            var a1 = d1.Activities[i];
            var a2 = d2.Activities[i];
            if (a1.PlaceId != a2.PlaceId || a1.StartTime != a2.StartTime || a1.EndTime != a2.EndTime)
            {
                return false;
            }
        }
        return true;
    }
}
