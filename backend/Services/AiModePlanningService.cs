using System.Text.Json;
using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public class AiModePlanningService : IAiModePlanningService
{
    private readonly IAiCompletionProvider _aiProvider;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly IFinalItineraryDayValidationService _finalDayValidationService;
    private readonly AiModePromptBuilder _promptBuilder;
    private readonly ILogger<AiModePlanningService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public AiModePlanningService(
        IAiCompletionProvider aiProvider,
        IPlaceDiscoveryService placeDiscoveryService,
        IRoadRoutingService roadRoutingService,
        IFinalItineraryDayValidationService finalDayValidationService,
        AiModePromptBuilder promptBuilder,
        ILogger<AiModePlanningService> logger)
    {
        _aiProvider = aiProvider;
        _placeDiscoveryService = placeDiscoveryService;
        _roadRoutingService = roadRoutingService;
        _finalDayValidationService = finalDayValidationService;
        _promptBuilder = promptBuilder;
        _logger = logger;
    }

    public async Task<SemiAiGenerationResponse> GenerateItineraryAsync(
        Trip trip,
        AiModeGenerationRequest request,
        CancellationToken cancellationToken = default)
    {
        var totalSw = System.Diagnostics.Stopwatch.StartNew();

        // 1. Input Validation
        if (string.IsNullOrWhiteSpace(request.TripProfile.Destination))
        {
            throw new ArgumentException("Destination is required for AI Mode planning.");
        }

        if (request.TripProfile.NumberOfDays <= 0)
        {
            request.TripProfile.NumberOfDays = trip.TotalDays > 0 ? trip.TotalDays : 3;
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

        if (!string.IsNullOrWhiteSpace(request.TripProfile.Destination))
        {
            try
            {
                discoveredHotels = await _placeDiscoveryService.ResolveDestinationHotelsAsync(
                    request.TripProfile.Destination,
                    10,
                    request.TripProfile.Budget,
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
                _logger.LogWarning(ex, "Could not resolve verified destination hotel for {Dest}", request.TripProfile.Destination);
            }
        }

        // 3. Discover Preference-Aware Real Candidate Places (Concurrently & Geographically Bounded)
        _logger.LogInformation("Discovering candidate places for AI Mode Trip {TripId} ({Destination})...", trip.Id, request.TripProfile.Destination);
        var discoverySw = System.Diagnostics.Stopwatch.StartNew();
        var candidatePlaces = await _placeDiscoveryService.DiscoverCandidatePlacesAsync(request.TripProfile, request.Hotel, cancellationToken);
        discoverySw.Stop();
        var discoveryMs = discoverySw.ElapsedMilliseconds;

        if (candidatePlaces.Count == 0)
        {
            throw new InvalidOperationException($"Could not discover candidate places for {request.TripProfile.Destination}.");
        }

        var candidateMap = candidatePlaces.ToDictionary(c => c.Id, StringComparer.OrdinalIgnoreCase);

        // 3. Build Prompts & Call Gemini (Single Primary Planning Call)
        var systemPrompt = _promptBuilder.BuildSystemPrompt();
        var userPrompt = _promptBuilder.BuildUserPrompt(request, candidatePlaces);

        _logger.LogInformation("Requesting AI Mode curation and itinerary generation for Trip {TripId} with {PoolSize} lean candidates...", trip.Id, candidatePlaces.Count);
        var geminiSw = System.Diagnostics.Stopwatch.StartNew();
        var rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);
        geminiSw.Stop();
        var geminiMs = geminiSw.ElapsedMilliseconds;

        var (isValid, parsedResponse, validationError) = TryParseAndValidate(request, rawResponse, candidateMap, allowHealing: false);
        int repairCount = 0;

        // 4. Controlled Repair Retry (Triggered ONLY if Attempt 1 genuinely fails validation)
        if (!isValid)
        {
            repairCount++;
            _logger.LogWarning("Initial AI Mode output for Trip {TripId} failed validation: {Error}. Initiating controlled repair retry...", trip.Id, validationError);

            var repairPrompt = _promptBuilder.BuildRepairPrompt(rawResponse, validationError, candidatePlaces);
            var repairSw = System.Diagnostics.Stopwatch.StartNew();
            var repairedResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, repairPrompt, cancellationToken);
            repairSw.Stop();
            geminiMs += repairSw.ElapsedMilliseconds;

            var (isRepairedValid, repairedParsed, repairError) = TryParseAndValidate(request, repairedResponse, candidateMap, allowHealing: true);

            if (isRepairedValid && repairedParsed != null)
            {
                parsedResponse = repairedParsed;
            }
            else
            {
                _logger.LogWarning("Repaired AI Mode output for Trip {TripId} had issue: {Error}. Attempting healing on initial output...", trip.Id, repairError);
                var (isRawHealed, rawHealedParsed, rawHealError) = TryParseAndValidate(request, rawResponse, candidateMap, allowHealing: true);
                if (isRawHealed && rawHealedParsed != null)
                {
                    parsedResponse = rawHealedParsed;
                }
                else
                {
                    _logger.LogError("Could not heal AI Mode output for Trip {TripId}: {Error}", trip.Id, repairError);
                    throw new InvalidOperationException($"The AI provider returned an invalid itinerary format that failed integrity validation: {repairError}");
                }
            }
        }

        // 5. Post-Process & Re-hydrate Full Authoritative Candidate Metadata (Coordinates, Full Images, Locations, Categories, Descriptions, Durations)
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

                if (!string.IsNullOrEmpty(act.PlaceId) && candidateMap.TryGetValue(act.PlaceId, out var candidate))
                {
                    act.Category = !string.IsNullOrWhiteSpace(candidate.Category) ? candidate.Category : "Attractions";
                    act.Latitude = candidate.Latitude;
                    act.Longitude = candidate.Longitude;
                    if (!string.IsNullOrWhiteSpace(candidate.ImageUrl)) act.ImageUrl = candidate.ImageUrl;
                    if (!string.IsNullOrWhiteSpace(candidate.Location)) act.Location = candidate.Location;
                    if (!string.IsNullOrWhiteSpace(candidate.Description)) act.Description = candidate.Description;
                }
                else if (act.Type == "meal")
                {
                    act.Category = "Food";
                    act.Location ??= request.TripProfile.Destination;
                    act.Description ??= "Enjoy authentic regional cuisine and local delicacies.";
                }
                if (!RoadRoutingService.IsValidCoordinate(act.Latitude, act.Longitude))
                {
                    act.Latitude = null;
                    act.Longitude = null;
                }
            }
        }

        // 5b. Strip unbooked hotel check-in/out milestones when user did not provide lodging
        ItineraryCompletenessHelper.StripUnbookedHotelMilestones(parsedResponse, userProvidedHotel);

        // 5c. Handle unscheduled nightlife (e.g. Toit Brewpub) with cross-midnight handling and next-day delay
        ItineraryCompletenessHelper.HandleUnscheduledNightlife(parsedResponse, request.Flights, request.TripProfile.ThingsToAvoid, candidateMap);

        // 5d. Ensure day completeness: never leave a day empty when verified places exist
        await ItineraryCompletenessHelper.EnsureDayCompletenessAsync(
            parsedResponse,
            request.TripProfile.Destination,
            _placeDiscoveryService,
            request.Flights,
            request.TripProfile.ThingsToAvoid,
            request.TripProfile.SpecialRequirements != null ? new List<string> { request.TripProfile.SpecialRequirements } : null,
            cancellationToken);

        // 5e. Guarantee Daily Breakfast & Meal Venues with Verified Hotels
        BreakfastSchedulerHelper.EnsureDailyMealsWithHotels(
            parsedResponse,
            request.Flights,
            candidateMap,
            request.TripProfile.Destination,
            request.Hotel,
            discoveredHotels);

        // 6. Real Road Routing Enrichment (Computed ONLY for the final selected consecutive activities)
        var routingSw = System.Diagnostics.Stopwatch.StartNew();
        var routingResult = await _roadRoutingService.EnrichItineraryWithTravelTimesAsync(parsedResponse, cancellationToken);
        routingSw.Stop();
        var routingMs = routingSw.ElapsedMilliseconds;

        // 7. Authoritative Final Itinerary Day Validation & Reconciliation Pass
        // Enforces route sequence, constraint-aware meals, breakfast timing, opening hours hierarchy, min 3 places, and surgical timeline ripple
        var validationResult = await _finalDayValidationService.ValidateAndReconcileItineraryAsync(
            parsedResponse,
            request.TripProfile.Destination,
            request.Flights,
            request.Hotel,
            null,
            discoveredHotels,
            request.TripProfile.ThingsToAvoid,
            cancellationToken);

        if (!validationResult.Success)
        {
            _logger.LogWarning("Final itinerary day validation failed in AI Mode: {Err}", validationResult.ErrorMessage);
            throw new InvalidOperationException(validationResult.ErrorMessage ?? "Generated itinerary failed final sequence and sanity validation.");
        }

        // 7. Summary & Telemetry Calculation
        totalSw.Stop();
        var scheduledCount = parsedResponse.Days.Sum(d => d.Activities.Count(a => a.Type == "place"));
        parsedResponse.Summary = new SemiAiSummaryDto
        {
            TotalDays = parsedResponse.Days.Count,
            ScheduledPlaces = scheduledCount,
            UnscheduledPlaces = parsedResponse.UnscheduledPlaces.Count
        };

        parsedResponse.OptimizationNotes ??= new List<string>();
        var tokenInfo = _aiProvider.LastUsage != null
            ? $" Tokens: Prompt={_aiProvider.LastUsage.PromptTokens}, Output={_aiProvider.LastUsage.CandidatesTokens}, Thinking={_aiProvider.LastUsage.ThoughtsTokens}."
            : string.Empty;

        parsedResponse.OptimizationNotes.Add(
            $"Pipeline Telemetry: Discovery={discoveryMs}ms, Planning={geminiMs}ms, Routing={routingMs}ms (Total: {totalSw.ElapsedMilliseconds}ms). Road Routing: {routingResult.ApiLookups} live lookups, {routingResult.CacheHits} cache hits, {routingResult.EstimatedFallbacks} estimated. Repairs={repairCount}.{tokenInfo}");

        _logger.LogInformation(
            "AI Mode planning complete for Trip {TripId}: {Scheduled} spots across {Days} days. Latency: Discovery={DiscoveryMs}ms, Gemini={GeminiMs}ms, Routing={RoutingMs}ms (Total: {TotalMs}ms). Repairs: {Repairs}.{TokenInfo}",
            trip.Id, scheduledCount, parsedResponse.Days.Count, discoveryMs, geminiMs, routingMs, totalSw.ElapsedMilliseconds, repairCount, tokenInfo);

        return parsedResponse;
    }

    private (bool IsValid, SemiAiGenerationResponse? Response, string Error) TryParseAndValidate(
        AiModeGenerationRequest request,
        string rawJson,
        Dictionary<string, CandidatePlaceDto> candidateMap,
        bool allowHealing = false)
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
            return (false, null, $"Invalid JSON structure: {ex.Message}");
        }

        if (response == null || response.Days == null || response.Days.Count == 0)
        {
            return (false, null, "Itinerary contains no days.");
        }

        // Reconcile activities with verified venue hours before validation
        ReconcileOperatingHours(response, candidateMap);

        // Validation 1: Candidate Pool Membership & Strict Place Uniqueness
        var seenPlaceIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var day in response.Days)
        {
            if (day.Activities == null) continue;

            for (int i = 0; i < day.Activities.Count; i++)
            {
                var act = day.Activities[i];
                if (act.Type == "place")
                {
                    var pid = act.PlaceId?.Trim() ?? string.Empty;
                    var titleLower = act.Title?.ToLowerInvariant() ?? string.Empty;
                    bool isPseudoMealOrBreak =
                        string.Equals(pid, "lunch", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "dinner", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "breakfast", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "meal", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "break", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "lunch-break", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pid, "dinner-break", StringComparison.OrdinalIgnoreCase) ||
                        titleLower.Contains("lunch break") ||
                        titleLower.Contains("dinner break") ||
                        titleLower.Contains("rest break") ||
                        titleLower.Contains("leisure break") ||
                        titleLower.Contains("downtime");

                    if (isPseudoMealOrBreak && !candidateMap.ContainsKey(pid))
                    {
                        act.Type = "meal";
                        act.PlaceId = null;
                        continue;
                    }

                    if (string.IsNullOrWhiteSpace(act.PlaceId))
                    {
                        if (allowHealing)
                        {
                            act.Type = "break";
                            act.PlaceId = null;
                            act.Category = "Leisure";
                            act.Description = "Personal downtime and leisurely exploration.";
                            continue;
                        }
                        return (false, null, $"Activity '{act.Title}' on Day {day.DayNumber} is missing required placeId.");
                    }

                    if (!candidateMap.TryGetValue(act.PlaceId, out var candidate))
                    {
                        // 1. Try prefix swap / raw ID matching
                        if (act.PlaceId.StartsWith("g_", StringComparison.OrdinalIgnoreCase))
                        {
                            candidateMap.TryGetValue("h_" + act.PlaceId[2..], out candidate);
                        }
                        else if (act.PlaceId.StartsWith("h_", StringComparison.OrdinalIgnoreCase))
                        {
                            candidateMap.TryGetValue("g_" + act.PlaceId[2..], out candidate);
                        }
                        else
                        {
                            candidateMap.TryGetValue("g_" + act.PlaceId, out candidate);
                            if (candidate == null) candidateMap.TryGetValue("h_" + act.PlaceId, out candidate);
                            if (candidate == null) candidateMap.TryGetValue("wiki_" + act.PlaceId, out candidate);
                            if (candidate == null) candidateMap.TryGetValue("geoapify_" + act.PlaceId, out candidate);
                        }

                        // 2. Try normalized name matching against candidate pool
                        if (candidate == null && !string.IsNullOrWhiteSpace(act.Title))
                        {
                            var normTitle = PlaceDiscoveryService.NormalizePlaceName(act.Title);
                            if (!string.IsNullOrWhiteSpace(normTitle))
                            {
                                candidate = candidateMap.Values.FirstOrDefault(c =>
                                {
                                    var cNorm = PlaceDiscoveryService.NormalizePlaceName(c.Name);
                                    return !string.IsNullOrWhiteSpace(cNorm) &&
                                           (cNorm == normTitle || cNorm.Contains(normTitle) || normTitle.Contains(cNorm));
                                });
                            }
                        }

                        if (candidate != null)
                        {
                            act.PlaceId = candidate.Id;
                        }
                    }

                    if (candidate == null)
                    {
                        if (allowHealing)
                        {
                            var lowerTitle = (act.Title ?? string.Empty).ToLowerInvariant();
                            bool isAccommodation = lowerTitle.Contains("hotel") || lowerTitle.Contains("check-in") || lowerTitle.Contains("checkin") ||
                                                   lowerTitle.Contains("resort") || lowerTitle.Contains("inn") || lowerTitle.Contains("stay") ||
                                                   lowerTitle.Contains("lodge") || lowerTitle.Contains("suites") || lowerTitle.Contains("checkout") ||
                                                   lowerTitle.Contains("check-out") || pid.StartsWith("h_", StringComparison.OrdinalIgnoreCase);

                            bool isDining = lowerTitle.Contains("lunch") || lowerTitle.Contains("dinner") || lowerTitle.Contains("breakfast") ||
                                            lowerTitle.Contains("brunch") || lowerTitle.Contains("cafe") || lowerTitle.Contains("café") ||
                                            lowerTitle.Contains("restaurant") || lowerTitle.Contains("bistro") || lowerTitle.Contains("eatery") ||
                                            lowerTitle.Contains("food") || lowerTitle.Contains("dining") || pid.StartsWith("r_", StringComparison.OrdinalIgnoreCase);

                            bool isLeisureOrWellness = lowerTitle.Contains("health") || lowerTitle.Contains("leisure") || lowerTitle.Contains("spa") ||
                                                      lowerTitle.Contains("walk") || lowerTitle.Contains("stroll") || lowerTitle.Contains("relax") ||
                                                      lowerTitle.Contains("gym") || lowerTitle.Contains("downtime") || lowerTitle.Contains("pool") ||
                                                      lowerTitle.Contains("beach");

                            if (isAccommodation)
                            {
                                act.Type = "break";
                                act.PlaceId = null;
                                act.Category = "Hotel";
                                act.Description = "Hotel check-in, unpacking, and downtime.";
                                _logger.LogWarning("Healed unverified accommodation '{Title}' (placeId: '{PlaceId}') on Day {Day} to safe hotel break.", act.Title, pid, day.DayNumber);
                                continue;
                            }
                            else if (isDining)
                            {
                                act.Type = "meal";
                                act.PlaceId = null;
                                act.Category = "Food";
                                act.Description = "Enjoy authentic regional cuisine and local delicacies.";
                                _logger.LogWarning("Healed unverified dining '{Title}' (placeId: '{PlaceId}') on Day {Day} to safe meal.", act.Title, pid, day.DayNumber);
                                continue;
                            }
                            else if (isLeisureOrWellness)
                            {
                                act.Type = "break";
                                act.PlaceId = null;
                                act.Category = "Leisure";
                                act.Description = "Relaxation, wellness, and personal downtime.";
                                _logger.LogWarning("Healed unverified wellness/leisure '{Title}' (placeId: '{PlaceId}') on Day {Day} to safe leisure break.", act.Title, pid, day.DayNumber);
                                continue;
                            }
                            else
                            {
                                act.Type = "break";
                                act.PlaceId = null;
                                act.Category = "Leisure";
                                act.Title = $"Leisure Exploration in {request.TripProfile.Destination}";
                                act.Description = "Personal downtime and leisurely exploration.";
                                _logger.LogWarning("Healed unverified attraction '{Title}' (placeId: '{PlaceId}') on Day {Day} to safe leisure break.", act.Title, pid, day.DayNumber);
                                continue;
                            }
                        }

                        return (false, null, $"Activity '{act.Title}' references fabricated placeId '{act.PlaceId}' which was not in the candidate places pool.");
                    }

                    // Strict uniqueness check: every non-hotel place can appear at most once across the trip.
                    // Hotels (for check-in on arrival / check-out on departure) may appear on different days, but at most once per day.
                    bool isHotel = act.PlaceId.StartsWith("h_", StringComparison.OrdinalIgnoreCase) ||
                                   string.Equals(candidate.Category, "Hotel", StringComparison.OrdinalIgnoreCase) ||
                                   string.Equals(candidate.Category, "Lodging", StringComparison.OrdinalIgnoreCase);

                    if (!isHotel && seenPlaceIds.Contains(act.PlaceId))
                    {
                        if (allowHealing)
                        {
                            act.Type = "break";
                            act.PlaceId = null;
                            act.Category = "Leisure";
                            act.Title = $"Leisure Walk near {candidate.Name}";
                            act.Description = "Relaxation, personal downtime, and leisurely stroll.";
                            continue;
                        }
                        return (false, null, $"Duplicate place detected: '{act.Title}' (placeId: '{act.PlaceId}') is scheduled multiple times across the itinerary. Each place must be scheduled at most once.");
                    }
                    seenPlaceIds.Add(act.PlaceId);

                    // Validation 8: Opening Hours check
                    if (TimeSpan.TryParse(act.StartTime, out var actStart) &&
                        !string.IsNullOrWhiteSpace(candidate.OpeningTime) &&
                        TimeSpan.TryParse(candidate.OpeningTime, out var openTime))
                    {
                        if (actStart < openTime)
                        {
                            // If activity overlaps into opening time, adjust start to opening time
                            if (TimeSpan.TryParse(act.EndTime, out var actEndVal) && actEndVal > openTime + TimeSpan.FromMinutes(15))
                            {
                                act.StartTime = candidate.OpeningTime;
                                actStart = openTime;
                            }
                            else
                            {
                                return (false, null, $"Activity '{act.Title}' starts at {act.StartTime}, but {candidate.Name} does not open until {candidate.OpeningTime}.");
                            }
                        }
                    }

                    if (TimeSpan.TryParse(act.EndTime, out var actEnd) &&
                        !string.IsNullOrWhiteSpace(candidate.ClosingTime) &&
                        TimeSpan.TryParse(candidate.ClosingTime, out var closeTime))
                    {
                        // Handle midnight ("00:00") or past-midnight closing times
                        if (closeTime == TimeSpan.Zero || candidate.ClosingTime == "00:00" || candidate.ClosingTime == "24:00")
                        {
                            closeTime = TimeSpan.FromHours(24);
                        }
                        else if (TimeSpan.TryParse(candidate.OpeningTime, out var oTime) && closeTime < oTime)
                        {
                            closeTime = closeTime.Add(TimeSpan.FromHours(24));
                        }

                        if (actEnd > closeTime)
                        {
                            // If activity started while venue is open, cap end time at closing time
                            if (TimeSpan.TryParse(act.StartTime, out var sTime) && sTime < closeTime - TimeSpan.FromMinutes(15))
                            {
                                act.EndTime = candidate.ClosingTime;
                            }
                            else
                            {
                                return (false, null, $"Activity '{act.Title}' ends at {act.EndTime}, but {candidate.Name} closes at {candidate.ClosingTime}.");
                            }
                        }
                    }
                }

                // Validation 5: Chronological non-overlapping activities on the same day
                if (i > 0)
                {
                    var prev = day.Activities[i - 1];
                    if (TimeSpan.TryParse(prev.EndTime, out var prevEnd) &&
                        TimeSpan.TryParse(act.StartTime, out var currStart))
                    {
                        if (currStart < prevEnd)
                        {
                            return (false, null, $"Activity '{act.Title}' ({act.StartTime}) starts before previous activity '{prev.Title}' ends ({prev.EndTime}) on Day {day.DayNumber}. Activities must not overlap.");
                        }
                    }
                }
            }
        }

        // Validation 2: Outbound & Return Flight Buffers
        if (request.Flights != null && request.Flights.Count > 0)
        {
            var outbound = request.Flights.FirstOrDefault(f => f.Type.Equals("Outbound", StringComparison.OrdinalIgnoreCase));
            if (outbound != null && !string.IsNullOrWhiteSpace(outbound.ArrivalTime) && TimeSpan.TryParse(outbound.ArrivalTime, out var landingTime))
            {
                var day1 = response.Days.FirstOrDefault(d => d.DayNumber == 1);
                if (day1?.Activities != null)
                {
                    var earliestAllowedSightseeing = landingTime.Add(TimeSpan.FromHours(1.5));
                    foreach (var act in day1.Activities.Where(a => a.Type == "place"))
                    {
                        if (TimeSpan.TryParse(act.StartTime, out var aStart) && aStart < earliestAllowedSightseeing)
                        {
                            return (false, null, $"Activity '{act.Title}' is scheduled at {act.StartTime} on Day 1, conflicting with flight arrival at {outbound.ArrivalTime}. At least 1.5 hours is required for airport transit.");
                        }
                    }
                }
            }

            var returnFlight = request.Flights.FirstOrDefault(f => f.Type.Equals("Return", StringComparison.OrdinalIgnoreCase));
            if (returnFlight != null && !string.IsNullOrWhiteSpace(returnFlight.DepartureTime) && TimeSpan.TryParse(returnFlight.DepartureTime, out var takeoffTime))
            {
                var lastDay = response.Days.LastOrDefault();
                if (lastDay?.Activities != null)
                {
                    var latestAllowedSightseeing = takeoffTime.Subtract(TimeSpan.FromHours(2.0));
                    foreach (var act in lastDay.Activities.Where(a => a.Type == "place"))
                    {
                        if (TimeSpan.TryParse(act.EndTime, out var aEnd) && aEnd > latestAllowedSightseeing)
                        {
                            return (false, null, $"Activity '{act.Title}' ends at {act.EndTime} on final day, conflicting with departure flight at {returnFlight.DepartureTime}. At least 2.0 hours is required for airport check-in.");
                        }
                    }
                }
            }
        }

        // Validation 4: Confirmed Fixed Bookings
        if (request.Bookings != null && request.Bookings.Count > 0)
        {
            foreach (var booking in request.Bookings)
            {
                if (string.IsNullOrWhiteSpace(booking.StartTime) || string.IsNullOrWhiteSpace(booking.EndTime) ||
                    !TimeSpan.TryParse(booking.StartTime, out var bStart) || !TimeSpan.TryParse(booking.EndTime, out var bEnd))
                {
                    continue;
                }

                // Locate the day corresponding to the booking (by Date match or Day 1 as fallback)
                var bookingDay = response.Days.FirstOrDefault(d => !string.IsNullOrEmpty(booking.Date) && d.Date.Equals(booking.Date, StringComparison.OrdinalIgnoreCase))
                    ?? response.Days.FirstOrDefault(d => d.Activities.Any(a => a.Title.Contains(booking.Title, StringComparison.OrdinalIgnoreCase) || a.BookingId == booking.Id));

                if (bookingDay?.Activities != null)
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
                                return (false, null, $"Activity '{act.Title}' ({act.StartTime}-{act.EndTime}) overlaps with confirmed booking '{booking.Title}' ({booking.StartTime}-{booking.EndTime}). Confirmed bookings are fixed hard constraints.");
                            }
                        }
                    }
                }
            }
        }

        return (true, response, string.Empty);
    }

    /// <summary>
    /// Reconciles activities with verified venue operating hours prior to integrity validation.
    /// Moves closed food venues to earlier feasible meal slots, or decouples them to valid generic meals (placeId = null).
    /// Clamps sightseeing activities ending after closing time or converts them to leisure breaks (placeId = null) if closed.
    /// Never invents fake venues or hallucinated place IDs.
    /// </summary>
    private void ReconcileOperatingHours(
        SemiAiGenerationResponse response,
        Dictionary<string, CandidatePlaceDto> candidateMap)
    {
        if (response.Days == null) return;

        foreach (var day in response.Days)
        {
            if (day.Activities == null || day.Activities.Count == 0) continue;

            for (int i = 0; i < day.Activities.Count; i++)
            {
                var act = day.Activities[i];
                if (string.IsNullOrWhiteSpace(act.PlaceId)) continue;

                if (!candidateMap.TryGetValue(act.PlaceId, out var candidate)) continue;

                // Parse operating hours with midnight / overnight handling
                TimeSpan? openTime = null;
                TimeSpan? closeTime = null;

                if (!string.IsNullOrWhiteSpace(candidate.OpeningTime) && TimeSpan.TryParse(candidate.OpeningTime, out var ot))
                {
                    openTime = ot;
                }

                if (!string.IsNullOrWhiteSpace(candidate.ClosingTime) && TimeSpan.TryParse(candidate.ClosingTime, out var ct))
                {
                    if (ct == TimeSpan.Zero || candidate.ClosingTime == "00:00" || candidate.ClosingTime == "24:00")
                    {
                        closeTime = TimeSpan.FromHours(24);
                    }
                    else if (openTime.HasValue && ct < openTime.Value)
                    {
                        closeTime = ct.Add(TimeSpan.FromHours(24));
                    }
                    else
                    {
                        closeTime = ct;
                    }
                }

                if (!openTime.HasValue && !closeTime.HasValue) continue;

                if (!TimeSpan.TryParse(act.StartTime, out var sTime) || !TimeSpan.TryParse(act.EndTime, out var eTime))
                    continue;

                bool isFood = act.Type == "meal" ||
                              string.Equals(candidate.Category, "Food", StringComparison.OrdinalIgnoreCase) ||
                              act.PlaceId.StartsWith("r_", StringComparison.OrdinalIgnoreCase) ||
                              (!string.IsNullOrEmpty(act.Title) && (
                                  act.Title.Contains("dinner", StringComparison.OrdinalIgnoreCase) ||
                                  act.Title.Contains("lunch", StringComparison.OrdinalIgnoreCase) ||
                                  act.Title.Contains("breakfast", StringComparison.OrdinalIgnoreCase)));

                if (isFood)
                {
                    // Check if venue is closed during this meal slot
                    bool isClosed = false;
                    if (closeTime.HasValue && (sTime >= closeTime.Value - TimeSpan.FromMinutes(15) || eTime > closeTime.Value))
                    {
                        isClosed = true;
                    }
                    if (openTime.HasValue && sTime < openTime.Value)
                    {
                        isClosed = true;
                    }

                    if (isClosed)
                    {
                        _logger.LogInformation(
                            "Food venue '{Venue}' ({Open}-{Close}) is closed during scheduled time {Start}-{End} on Day {Day}. Reconciling meal slot.",
                            candidate.Name, candidate.OpeningTime, candidate.ClosingTime, act.StartTime, act.EndTime, day.DayNumber);

                        // 1. Try to find a feasible earlier meal slot on the same day where venue is open
                        bool moved = false;
                        for (int j = 0; j < i; j++)
                        {
                            var earlierAct = day.Activities[j];
                            if (!TimeSpan.TryParse(earlierAct.StartTime, out var earlyStart) || !TimeSpan.TryParse(earlierAct.EndTime, out var earlyEnd))
                                continue;

                            bool isEarlierMeal = earlierAct.Type == "meal" ||
                                (!string.IsNullOrEmpty(earlierAct.Title) && (
                                    earlierAct.Title.Contains("lunch", StringComparison.OrdinalIgnoreCase) ||
                                    earlierAct.Title.Contains("breakfast", StringComparison.OrdinalIgnoreCase) ||
                                    earlierAct.Title.Contains("brunch", StringComparison.OrdinalIgnoreCase)));

                            if (!isEarlierMeal) continue;

                            // Check if candidate is open during earlier slot
                            bool openAtEarlierSlot = true;
                            if (openTime.HasValue && earlyStart < openTime.Value) openAtEarlierSlot = false;
                            if (closeTime.HasValue && earlyEnd > closeTime.Value) openAtEarlierSlot = false;

                            if (!openAtEarlierSlot) continue;

                            // Case A: Earlier slot is generic meal (placeId is null)
                            if (string.IsNullOrWhiteSpace(earlierAct.PlaceId))
                            {
                                earlierAct.PlaceId = candidate.Id;
                                earlierAct.Type = "meal";
                                earlierAct.Title = GetContextualMealTitle(candidate.Name, earlyStart);

                                act.PlaceId = null;
                                act.Type = "meal";
                                act.Title = GetGenericMealTitle(act.Title, sTime);
                                moved = true;
                                _logger.LogInformation(
                                    "Moved '{Venue}' to earlier meal slot ({Start}-{End}) on Day {Day}, decoupled late slot to '{GenericTitle}'.",
                                    candidate.Name, earlierAct.StartTime, earlierAct.EndTime, day.DayNumber, act.Title);
                                break;
                            }
                            // Case B: Earlier slot already has a restaurant R2. Can R2 work at current slot?
                            else if (candidateMap.TryGetValue(earlierAct.PlaceId, out var r2Candidate))
                            {
                                TimeSpan? r2Open = null;
                                TimeSpan? r2Close = null;
                                if (!string.IsNullOrWhiteSpace(r2Candidate.OpeningTime) && TimeSpan.TryParse(r2Candidate.OpeningTime, out var r2Ot)) r2Open = r2Ot;
                                if (!string.IsNullOrWhiteSpace(r2Candidate.ClosingTime) && TimeSpan.TryParse(r2Candidate.ClosingTime, out var r2Ct))
                                {
                                    if (r2Ct == TimeSpan.Zero || r2Candidate.ClosingTime == "00:00" || r2Candidate.ClosingTime == "24:00") r2Close = TimeSpan.FromHours(24);
                                    else if (r2Open.HasValue && r2Ct < r2Open.Value) r2Close = r2Ct.Add(TimeSpan.FromHours(24));
                                    else r2Close = r2Ct;
                                }

                                bool r2OpenAtCurrentSlot = true;
                                if (r2Open.HasValue && sTime < r2Open.Value) r2OpenAtCurrentSlot = false;
                                if (r2Close.HasValue && (sTime >= r2Close.Value - TimeSpan.FromMinutes(15) || eTime > r2Close.Value)) r2OpenAtCurrentSlot = false;

                                if (r2OpenAtCurrentSlot)
                                {
                                    // Swap places!
                                    earlierAct.PlaceId = candidate.Id;
                                    earlierAct.Title = GetContextualMealTitle(candidate.Name, earlyStart);
                                    act.PlaceId = r2Candidate.Id;
                                    act.Title = GetContextualMealTitle(r2Candidate.Name, sTime);
                                    moved = true;
                                    _logger.LogInformation(
                                        "Swapped '{Venue1}' with '{Venue2}' between slots on Day {Day}.",
                                        candidate.Name, r2Candidate.Name, day.DayNumber);
                                    break;
                                }
                            }
                        }

                        // 2. If not moved, decouple the venue from the meal slot
                        if (!moved)
                        {
                            act.PlaceId = null;
                            act.Type = "meal";
                            act.Title = GetGenericMealTitle(act.Title, sTime);
                            _logger.LogInformation(
                                "Decoupled '{Venue}' on Day {Day} to generic meal '{Title}' due to operating hours mismatch.",
                                candidate.Name, day.DayNumber, act.Title);
                        }
                    }
                }
                else
                {
                    // Sightseeing / Attractions
                    // 1. Started when venue is completely closed or closing in < 15 mins
                    if ((closeTime.HasValue && sTime >= closeTime.Value - TimeSpan.FromMinutes(15)) ||
                        (openTime.HasValue && eTime <= openTime.Value))
                    {
                        act.PlaceId = null;
                        act.Type = "break";
                        act.Category = "Leisure";
                        act.Title = $"Leisure Walk near {candidate.Name}";
                        act.Description = "Relaxation, personal downtime, and leisurely stroll.";
                        _logger.LogInformation(
                            "Converted closed attraction '{Venue}' on Day {Day} to leisure break near venue.",
                            candidate.Name, day.DayNumber);
                    }
                    // 2. Started while open, but ends after closing time
                    else if (closeTime.HasValue && !string.IsNullOrWhiteSpace(candidate.ClosingTime) && eTime > closeTime.Value)
                    {
                        var remainingMinutes = (int)(closeTime.Value - sTime).TotalMinutes;
                        if (remainingMinutes >= 20)
                        {
                            act.EndTime = candidate.ClosingTime;
                            act.DurationMinutes = remainingMinutes;
                            _logger.LogInformation(
                                "Clamped attraction '{Venue}' on Day {Day} to close at {CloseTime} ({Mins} mins duration).",
                                candidate.Name, day.DayNumber, candidate.ClosingTime, remainingMinutes);
                        }
                        else
                        {
                            act.PlaceId = null;
                            act.Type = "break";
                            act.Category = "Leisure";
                            act.Title = $"Leisure Walk near {candidate.Name}";
                            act.Description = "Relaxation, personal downtime, and leisurely stroll.";
                            _logger.LogInformation(
                                "Converted short-remaining attraction '{Venue}' on Day {Day} to leisure break.",
                                candidate.Name, day.DayNumber);
                        }
                    }
                    // 3. Starts before opening time
                    else if (openTime.HasValue && !string.IsNullOrWhiteSpace(candidate.OpeningTime) && sTime < openTime.Value)
                    {
                        var availableMinutes = (int)(eTime - openTime.Value).TotalMinutes;
                        if (availableMinutes >= 20)
                        {
                            act.StartTime = candidate.OpeningTime;
                            act.DurationMinutes = availableMinutes;
                            _logger.LogInformation(
                                "Shifted start of attraction '{Venue}' on Day {Day} to opening time {OpenTime}.",
                                candidate.Name, day.DayNumber, candidate.OpeningTime);
                        }
                        else
                        {
                            act.PlaceId = null;
                            act.Type = "break";
                            act.Category = "Leisure";
                            act.Title = $"Morning Walk near {candidate.Name}";
                            act.Description = "Relaxation and morning stroll.";
                        }
                    }
                }
            }
        }
    }

    private static string GetContextualMealTitle(string venueName, TimeSpan time)
    {
        if (time < TimeSpan.FromHours(11))
            return $"Breakfast at {venueName}";
        if (time < TimeSpan.FromHours(16))
            return $"Lunch at {venueName}";
        return $"Dinner at {venueName}";
    }

    private static string GetGenericMealTitle(string? currentTitle, TimeSpan time)
    {
        var title = currentTitle ?? string.Empty;
        var lower = title.ToLowerInvariant();

        string qualifier = "";
        if (lower.Contains("vegetarian") || lower.Contains("vegan")) qualifier = "Vegetarian ";
        else if (lower.Contains("seafood")) qualifier = "Seafood ";
        else if (lower.Contains("bistro")) qualifier = "Bistro ";
        else if (lower.Contains("cafe")) qualifier = "Cafe ";

        if (lower.Contains("dinner") || time >= TimeSpan.FromHours(16))
        {
            return $"Dinner at Local {qualifier}Restaurant".Replace("  ", " ");
        }
        if (lower.Contains("lunch") || (time >= TimeSpan.FromHours(11) && time < TimeSpan.FromHours(16)))
        {
            return $"Lunch at Local {qualifier}Eatery".Replace("  ", " ");
        }
        if (lower.Contains("breakfast") || time < TimeSpan.FromHours(11))
        {
            return "Morning Regional Breakfast";
        }
        return "Meal at Local Restaurant";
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
