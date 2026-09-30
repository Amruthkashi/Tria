using System.Text.Json;
using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public class SemiAiPlanningService : ISemiAiPlanningService
{
    private readonly ISemiAiProvider _aiProvider;
    private readonly SemiAiPromptBuilder _promptBuilder;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly IFinalItineraryDayValidationService _finalDayValidationService;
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
        IFinalItineraryDayValidationService finalDayValidationService,
        ILogger<SemiAiPlanningService> logger)
    {
        _aiProvider = aiProvider;
        _promptBuilder = promptBuilder;
        _placeDiscoveryService = placeDiscoveryService;
        _roadRoutingService = roadRoutingService;
        _finalDayValidationService = finalDayValidationService;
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

        // 2. Resolve Hotel Context if omitted (authentic verified hotel only, strictly for breakfast recommendation)
        bool userProvidedHotel = request.Hotel != null && !string.IsNullOrWhiteSpace(request.Hotel.Name);
        SemiAiHotelDto? breakfastHotel = request.Hotel;
        List<CandidatePlaceDto> discoveredHotels = new();

        if (!string.IsNullOrWhiteSpace(request.Trip.Destination))
        {
            try
            {
                discoveredHotels = await _placeDiscoveryService.ResolveDestinationHotelsAsync(
                    request.Trip.Destination,
                    10,
                    request.Trip.Budget,
                    cancellationToken);

                if (breakfastHotel == null && discoveredHotels.Count > 0)
                {
                    var resolvedHotel = discoveredHotels[0];
                    if (resolvedHotel.Latitude.HasValue && resolvedHotel.Longitude.HasValue)
                    {
                        breakfastHotel = new SemiAiHotelDto
                        {
                            Id = resolvedHotel.Id,
                            Name = resolvedHotel.Name,
                            Location = resolvedHotel.Address ?? resolvedHotel.Location,
                            Latitude = resolvedHotel.Latitude,
                            Longitude = resolvedHotel.Longitude,
                            Rating = resolvedHotel.Rating,
                            ImageUrl = resolvedHotel.ImageUrl,
                            Address = resolvedHotel.Address,
                            CheckInTime = "14:00",
                            CheckOutTime = "11:00"
                        };
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not resolve verified destination hotel for {Dest}", request.Trip.Destination);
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
            if (day.DayNumber <= 0)
            {
                day.DayNumber = d + 1;
            }

            if (string.IsNullOrWhiteSpace(day.Date) && trip.StartDate.HasValue)
            {
                day.Date = trip.StartDate.Value.AddDays(d).ToString("yyyy-MM-dd");
            }

            for (int a = 0; a < day.Activities.Count; a++)
            {
                var act = day.Activities[a];
                if (string.IsNullOrWhiteSpace(act.Id) || act.Id.StartsWith("act-0-", StringComparison.OrdinalIgnoreCase))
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
                if (!RoadRoutingService.IsValidCoordinate(act.Latitude, act.Longitude))
                {
                    act.Latitude = null;
                    act.Longitude = null;
                }
            }
        }

        // 6b. Strip unbooked hotel check-in/out milestones when user did not provide lodging
        ItineraryCompletenessHelper.StripUnbookedHotelMilestones(parsedResponse, userProvidedHotel);

        // 6c. Handle unscheduled nightlife (e.g. Toit Brewpub) with cross-midnight handling and next-day delay
        ItineraryCompletenessHelper.HandleUnscheduledNightlife(parsedResponse, request.Flights, null, null, request.SelectedPlaces);

        // 6d. Ensure day completeness: never leave a day empty when verified places exist
        await ItineraryCompletenessHelper.EnsureDayCompletenessAsync(
            parsedResponse,
            request.Trip.Destination,
            _placeDiscoveryService,
            request.Flights,
            null,
            null,
            cancellationToken);

        // 6e. Guarantee Daily Breakfast & Meal Venues with Verified Hotels
        BreakfastSchedulerHelper.EnsureDailyMealsWithHotels(
            parsedResponse,
            request.Flights,
            null,
            request.Trip.Destination,
            request.Hotel,
            discoveredHotels,
            request.SelectedPlaces);

        // 7. Real Road Routing Enrichment (Calculates travel times & distances between consecutive activities)
        try
        {
            await _roadRoutingService.EnrichItineraryWithTravelTimesAsync(parsedResponse, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Road routing enrichment encountered non-fatal error: {Msg}", ex.Message);
        }

        // 8. Authoritative Final Itinerary Day Validation & Reconciliation Pass
        // Enforces route sequence, constraint-aware meals, breakfast timing, opening hours hierarchy, min 3 places, and surgical timeline ripple
        var validationResult = await _finalDayValidationService.ValidateAndReconcileItineraryAsync(
            parsedResponse,
            request.Trip.Destination,
            request.Flights,
            request.Hotel,
            request.SelectedPlaces,
            discoveredHotels,
            null,
            cancellationToken);

        if (!validationResult.Success)
        {
            _logger.LogWarning("Final itinerary day validation failed: {Err}", validationResult.ErrorMessage);
            throw new InvalidOperationException(validationResult.ErrorMessage ?? "Generated itinerary failed final sequence and sanity validation.");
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

    private static int ParseTimeToMinutes(string? timeStr)
    {
        if (string.IsNullOrWhiteSpace(timeStr)) return 540;
        var s = timeStr.Trim().ToUpperInvariant();
        bool isPM = s.Contains("PM");
        bool isAM = s.Contains("AM");
        var cleaned = System.Text.RegularExpressions.Regex.Replace(s, @"[APM\s]", "");
        var parts = cleaned.Split(':');
        if (int.TryParse(parts[0], out int h))
        {
            int m = parts.Length > 1 && int.TryParse(parts[1], out int parsedM) ? parsedM : 0;
            if (isPM && h < 12) h += 12;
            if (isAM && h == 12) h = 0;
            return h * 60 + m;
        }
        return 540;
    }

    private static string MinutesTo24HTimeString(int totalMinutes)
    {
        int clamped = Math.Clamp(totalMinutes, 0, 1439);
        return $"{clamped / 60:D2}:{clamped % 60:D2}";
    }
}
