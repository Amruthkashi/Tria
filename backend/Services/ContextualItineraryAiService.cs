using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public class ContextualItineraryAiService : IContextualItineraryAiService
{
    private readonly IAiCompletionProvider _aiProvider;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly IFinalItineraryDayValidationService _finalDayValidationService;
    private readonly backend.Data.AppDbContext _db;
    private readonly IMemoryCache? _cache;
    private readonly ILogger<ContextualItineraryAiService> _logger;
    private static readonly JsonSerializerOptions s_jsonCamelCase = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public ContextualItineraryAiService(
        IAiCompletionProvider aiProvider,
        IPlaceDiscoveryService placeDiscoveryService,
        IRoadRoutingService roadRoutingService,
        IFinalItineraryDayValidationService finalDayValidationService,
        backend.Data.AppDbContext db,
        ILogger<ContextualItineraryAiService> logger,
        IMemoryCache? cache = null)
    {
        _aiProvider = aiProvider;
        _placeDiscoveryService = placeDiscoveryService;
        _roadRoutingService = roadRoutingService;
        _finalDayValidationService = finalDayValidationService;
        _db = db;
        _logger = logger;
        _cache = cache;
    }

    public async Task<ContextualActivityAiResponse> ProcessContextualRequestAsync(
        ContextualActivityAiRequest request,
        CancellationToken cancellationToken = default)
    {
        var sw = Stopwatch.StartNew();
        var destination = (request.Destination ?? "").Trim();
        var selectedPlace = (request.SelectedActivity ?? "").Trim();
        var userRequest = (request.UserRequest ?? "").Trim();

        if (string.IsNullOrWhiteSpace(destination))
        {
            return new ContextualActivityAiResponse(
                Success: false,
                AiResponse: "Please specify a destination.",
                Intent: "unknown",
                TargetCategory: null,
                Suggestions: new List<DiscoveredPlaceDto>(),
                Message: "Destination is required."
            );
        }

        if (string.IsNullOrWhiteSpace(selectedPlace))
        {
            return new ContextualActivityAiResponse(
                Success: false,
                AiResponse: "Please select an activity to edit.",
                Intent: "unknown",
                TargetCategory: null,
                Suggestions: new List<DiscoveredPlaceDto>(),
                Message: "Selected activity is required."
            );
        }

        _logger.LogInformation("Processing contextual AI request for '{Place}' in {Destination}: \"{Query}\"",
            selectedPlace, destination, userRequest);

        // Normalize transport activities before processing so transport never appears as cards or dependencies
        if (request.DayActivities != null && request.DayActivities.Count > 0)
        {
            FinalItineraryDayValidationService.ReconcileRouteSequenceAndTransport(request.DayActivities, request.DayNumber ?? 1);
        }

        if (request.PreviousActivity != null &&
            FinalItineraryDayValidationService.IsTransportActivity(new SemiAiActivityDto { Title = request.PreviousActivity.Title, Category = request.PreviousActivity.Category }))
        {
            request = request with { PreviousActivity = null };
        }

        if (request.NextActivity != null &&
            FinalItineraryDayValidationService.IsTransportActivity(new SemiAiActivityDto { Title = request.NextActivity.Title, Category = request.NextActivity.Category }))
        {
            request = request with { NextActivity = null };
        }

        // 1. Analyze user intent via Gemini (with deterministic rule-based fallback)
        var intentResult = await AnalyzeIntentWithGeminiAsync(request, cancellationToken);

        // If intent is free_time, remove, or query, DO NOT return replacement suggestions!
        if (string.Equals(intentResult.Intent, "free_time", StringComparison.OrdinalIgnoreCase))
        {
            sw.Stop();
            return new ContextualActivityAiResponse(
                Success: true,
                AiResponse: intentResult.Explanation,
                Intent: "free_time",
                TargetCategory: null,
                Suggestions: new List<DiscoveredPlaceDto>(),
                SelectedActivityTitle: selectedPlace,
                Message: "Open time slot for your personal leisure.",
                ProposedAction: "free_time",
                PrimaryActionLabel: "Make It Free Time",
                SecondaryActionLabel: "Remove Activity Instead"
            );
        }

        if (string.Equals(intentResult.Intent, "remove", StringComparison.OrdinalIgnoreCase))
        {
            sw.Stop();
            return new ContextualActivityAiResponse(
                Success: true,
                AiResponse: intentResult.Explanation,
                Intent: "remove",
                TargetCategory: null,
                Suggestions: new List<DiscoveredPlaceDto>(),
                SelectedActivityTitle: selectedPlace,
                Message: $"Remove {selectedPlace} from day's schedule.",
                ProposedAction: "remove",
                PrimaryActionLabel: "Remove Activity",
                SecondaryActionLabel: "Keep as Free Time"
            );
        }

        if (string.Equals(intentResult.Intent, "query", StringComparison.OrdinalIgnoreCase))
        {
            sw.Stop();
            return new ContextualActivityAiResponse(
                Success: true,
                AiResponse: intentResult.Explanation,
                Intent: "query",
                TargetCategory: null,
                Suggestions: new List<DiscoveredPlaceDto>(),
                SelectedActivityTitle: selectedPlace,
                Message: "Contextual question answered.",
                ProposedAction: "query",
                PrimaryActionLabel: null,
                SecondaryActionLabel: null
            );
        }

        // 2. Discover verified candidate places in destination via PlaceDiscoveryService
        var candidatePool = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(
            destination,
            numberOfDays: Math.Max(request.DayNumber ?? 3, 5),
            category: null,
            cancellationToken: cancellationToken);

        // Deduplicate pool by verified PlaceId (primary) and normalized name (fallback)
        var seenIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var distinctPool = new List<DiscoveredPlaceDto>();
        foreach (var p in candidatePool)
        {
            if (string.IsNullOrWhiteSpace(p.Id) || seenIds.Contains(p.Id)) continue;
            var normPName = PlaceDiscoveryService.NormalizePlaceName(p.Name);
            if (seenNames.Contains(normPName)) continue;

            seenIds.Add(p.Id);
            seenNames.Add(normPName);
            distinctPool.Add(p);
        }

        // Broaden discovery: If a specific target category is requested, or if pool is small, query category-specific
        if (!string.IsNullOrWhiteSpace(intentResult.TargetCategory))
        {
            try
            {
                var catPool = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(
                    destination,
                    numberOfDays: 6,
                    category: intentResult.TargetCategory,
                    cancellationToken: cancellationToken);

                foreach (var p in catPool)
                {
                    if (string.IsNullOrWhiteSpace(p.Id) || seenIds.Contains(p.Id)) continue;
                    var normPName = PlaceDiscoveryService.NormalizePlaceName(p.Name);
                    if (seenNames.Contains(normPName)) continue;

                    seenIds.Add(p.Id);
                    seenNames.Add(normPName);
                    distinctPool.Add(p);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Broadened category search for '{Cat}' failed gracefully.", intentResult.TargetCategory);
            }
        }
        else if (distinctPool.Count < 6)
        {
            try
            {
                var broaderPool = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(
                    destination,
                    numberOfDays: 8,
                    category: null,
                    cancellationToken: cancellationToken);

                foreach (var p in broaderPool)
                {
                    if (string.IsNullOrWhiteSpace(p.Id) || seenIds.Contains(p.Id)) continue;
                    var normPName = PlaceDiscoveryService.NormalizePlaceName(p.Name);
                    if (seenNames.Contains(normPName)) continue;

                    seenIds.Add(p.Id);
                    seenNames.Add(normPName);
                    distinctPool.Add(p);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Broadened general search failed gracefully.");
            }
        }

        // 3. Exclude the currently selected place (Always and unconditionally)
        var normSelectedName = PlaceDiscoveryService.NormalizePlaceName(selectedPlace);
        var eligiblePlaces = distinctPool
            .Where(p =>
            {
                if (!string.IsNullOrWhiteSpace(request.CurrentPlaceId) &&
                    string.Equals(p.Id, request.CurrentPlaceId, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
                if (PlaceDiscoveryService.NormalizePlaceName(p.Name).Equals(normSelectedName, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
                if (request.Latitude.HasValue && request.Longitude.HasValue && p.Latitude.HasValue && p.Longitude.HasValue)
                {
                    double dist = HaversineKm(request.Latitude.Value, request.Longitude.Value, p.Latitude.Value, p.Longitude.Value);
                    if (dist < 0.05) return false;
                }
                return true;
            })
            .ToList();

        // 4. Session exclusions (prevent repeated suggestions during active flow, without permanently blacklisting across distinct categories)
        if (request.ExcludedPlaceIds != null && request.ExcludedPlaceIds.Count > 0)
        {
            var excludedSet = new HashSet<string>(request.ExcludedPlaceIds, StringComparer.OrdinalIgnoreCase);
            var nonExcluded = eligiblePlaces.Where(p => !excludedSet.Contains(p.Id)).ToList();
            if (nonExcluded.Count >= 3)
            {
                eligiblePlaces = nonExcluded;
            }
            else if (nonExcluded.Count > 0)
            {
                eligiblePlaces = nonExcluded.Concat(eligiblePlaces.Where(p => excludedSet.Contains(p.Id))).ToList();
            }
        }

        // 5. Validate EVERY candidate against the actual itinerary slot context
        var validCandidates = new List<DiscoveredPlaceDto>();
        foreach (var candidate in eligiblePlaces)
        {
            var feasibility = await ValidateCandidateFeasibilityAsync(
                candidate,
                destination,
                request.CurrentPlaceId ?? string.Empty,
                selectedPlace,
                request.Category,
                request.StartTime,
                request.EndTime,
                request.DurationMinutes,
                request.Latitude,
                request.Longitude,
                request.PreviousActivity,
                request.NextActivity,
                request.DayActivities,
                cancellationToken);

            if (feasibility.IsFeasible)
            {
                validCandidates.Add(candidate);
            }
            else
            {
                _logger.LogInformation("Discarded candidate '{Name}' from alternatives: {Reason}",
                    candidate.Name, feasibility.InfeasibilityReason);
            }
        }

        // 6. Rank and score only feasible candidate places
        var rankedSuggestions = RankCandidates(validCandidates, request, intentResult);

        sw.Stop();
        _logger.LogInformation("Contextual AI completed in {Elapsed}ms. Intent: {Intent}, Category: {Category}, Feasible Suggestions: {Count}",
            sw.ElapsedMilliseconds, intentResult.Intent, intentResult.TargetCategory, rankedSuggestions.Count);

        if (rankedSuggestions.Count == 0)
        {
            int slotStartMin = ParseStartTimeMinutes(request.StartTime);
            int slotEndMin = ParseEndTimeMinutes(request.EndTime);
            string timeRange = $"{FormatFriendlyTime(slotStartMin)}–{FormatFriendlyTime(slotEndMin)}";
            string noAltExplanation = $"No suitable verified alternative currently fits the {timeRange} time slot due to operating hours or schedule constraints. You can adjust the activity timing or reschedule it to see more options.";

            return new ContextualActivityAiResponse(
                Success: true,
                AiResponse: noAltExplanation,
                Intent: intentResult.Intent,
                TargetCategory: intentResult.TargetCategory,
                Suggestions: new List<DiscoveredPlaceDto>(),
                SelectedActivityTitle: selectedPlace,
                Message: "No suitable verified alternative currently fits the selected time slot. Try adjusting the activity timing.",
                ProposedAction: "reschedule",
                PrimaryActionLabel: "Adjust Timing",
                SecondaryActionLabel: null
            );
        }

        return new ContextualActivityAiResponse(
            Success: true,
            AiResponse: intentResult.Explanation,
            Intent: intentResult.Intent,
            TargetCategory: intentResult.TargetCategory,
            Suggestions: rankedSuggestions,
            SelectedActivityTitle: selectedPlace,
            Message: $"Found {rankedSuggestions.Count} verified alternatives for {selectedPlace}",
            ProposedAction: "replace",
            PrimaryActionLabel: null,
            SecondaryActionLabel: null
        );
    }

    private async Task<ParsedIntentResult> AnalyzeIntentWithGeminiAsync(
        ContextualActivityAiRequest request,
        CancellationToken cancellationToken)
    {
        // If AI Provider is not configured, use heuristic intent parser immediately
        if (!_aiProvider.IsConfigured)
        {
            _logger.LogInformation("Gemini provider not configured; using deterministic contextual heuristic.");
            return ParseIntentHeuristic(request);
        }

        try
        {
            var systemPrompt = @"You are TRIA's Contextual Itinerary Assistant.
Your job is to analyze a traveler's natural language request regarding a specific scheduled activity in their itinerary.
IMPORTANT CONVERSATIONAL INTENT RULES:
1. If the traveler wants free time, leisure, no scheduled activity, time off, rest, or wants to keep the slot open (e.g. 'i dont want anything at this time, i want free time leisure', 'make it free time', 'free time here'), set intent to 'free_time'.
2. If the traveler wants to remove, delete, drop, cancel, or skip this activity without replacement (e.g. 'remove this place', 'delete this activity', 'skip this stop'), set intent to 'remove'. DO NOT set intent to 'remove' if the user expresses dissatisfaction (e.g. 'I don't like this place', 'not interested') — that means they want alternatives ('suggest_alternatives').
3. LATEST INTENT PRIORITY: If the user previously asked for suggestions or replacements, but their latest request says 'Actually, don't replace it. I want free time' or 'Just remove it instead', the latest intent MUST OVERRIDE to 'free_time' or 'remove'.
4. If the traveler is asking an informational question about the activity (hours, tickets, questions, dress code), set intent to 'query'.
5. If the traveler is looking for replacement suggestions, alternatives, or expresses dissatisfaction (e.g. 'I don't like this place', 'not interested', 'give me more suggestions', 'something similar', 'replace with a museum', 'what else can I do here?', 'can you change this?', 'something closer', 'something cheaper'), set intent to 'suggest_alternatives' or 'replace'.

You must return ONLY a single, valid JSON object with no markdown backticks and no extra commentary:
{
  ""intent"": ""free_time"" | ""remove"" | ""replace"" | ""suggest_alternatives"" | ""find_similar"" | ""query"",
  ""targetCategory"": ""Culture"" | ""Beaches"" | ""Nature"" | ""Food"" | ""Religious"" | ""Shopping"" | ""Nightlife"" | ""Attractions"",
  ""searchKeywords"": [""keyword1"", ""keyword2""],
  ""explanation"": ""A friendly, concise 1-2 sentence response addressed to the traveler describing what is being suggested or confirmed and why it fits their schedule."",
  ""desiredVibe"": ""relaxing"" | ""cultural"" | ""closer"" | ""cheaper"" | ""popular"" | ""outdoor"" | ""indoor""
}";

            var userPrompt = $@"Destination: {request.Destination}
Selected Activity: {request.SelectedActivity}
Category: {request.Category ?? "Unknown"}
Day: Day {request.DayNumber ?? 1} ({request.Date ?? "Date not set"})
Scheduled Time: {request.StartTime ?? "10:00 AM"} - {request.EndTime ?? "12:00 PM"} ({request.DurationMinutes ?? 90} mins)
Location: {request.Location ?? "Central"}
Previous Activity: {request.PreviousActivity?.Title ?? "None"} ({request.PreviousActivity?.Category ?? ""}), Time: {request.PreviousActivity?.Time ?? ""}
Next Activity: {request.NextActivity?.Title ?? "None"} ({request.NextActivity?.Category ?? ""}), Time: {request.NextActivity?.Time ?? ""}
Hotel: {request.Hotel ?? "None"}
Trip Preferences: {(request.TripPreferences != null ? string.Join(", ", request.TripPreferences) : "None")}

User's Request: ""{request.UserRequest}""";

            var rawCompletion = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);
            var cleanJson = CleanJsonOutput(rawCompletion);

            using var doc = JsonDocument.Parse(cleanJson);
            var root = doc.RootElement;

            var intent = root.TryGetProperty("intent", out var iElem) ? iElem.GetString() ?? "replace" : "replace";
            var targetCategory = root.TryGetProperty("targetCategory", out var tcElem) ? tcElem.GetString() : request.Category;
            var explanation = root.TryGetProperty("explanation", out var expElem) ? expElem.GetString() : null;
            var desiredVibe = root.TryGetProperty("desiredVibe", out var dvElem) ? dvElem.GetString() : null;

            var keywords = new List<string>();
            if (root.TryGetProperty("searchKeywords", out var kwElem) && kwElem.ValueKind == JsonValueKind.Array)
            {
                foreach (var k in kwElem.EnumerateArray())
                {
                    var s = k.GetString();
                    if (!string.IsNullOrWhiteSpace(s)) keywords.Add(s);
                }
            }

            if (string.IsNullOrWhiteSpace(explanation))
            {
                if (intent == "free_time")
                {
                    explanation = $"Understood! We can clear {request.SelectedActivity} and make that time slot free for your personal leisure.";
                }
                else if (intent == "remove")
                {
                    explanation = $"Understood! We can remove {request.SelectedActivity} from your day and adjust your itinerary.";
                }
                else
                {
                    explanation = $"Here are some verified {targetCategory ?? "alternative"} options in {request.Destination} that fit your schedule instead of {request.SelectedActivity}.";
                }
            }

            return new ParsedIntentResult
            {
                Intent = intent,
                TargetCategory = NormalizeCategory(targetCategory ?? request.Category ?? "Attractions"),
                SearchKeywords = keywords,
                Explanation = explanation,
                DesiredVibe = desiredVibe
            };
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Gemini intent analysis failed for '{Place}'; falling back to deterministic heuristic.", request.SelectedActivity);
            return ParseIntentHeuristic(request);
        }
    }

    private static ParsedIntentResult ParseIntentHeuristic(ContextualActivityAiRequest request)
    {
        var query = (request.UserRequest ?? "").ToLowerInvariant().Trim();
        var currentCategory = NormalizeCategory(request.Category ?? "Attractions");

        var keywords = new List<string>();

        // 1. Check for latest user intent override: Free Time / Leisure
        // e.g. "i dont wnat anything at this time , i wnat free time leisure", "actually, don't replace it. I want free time.", "free time"
        if (query.Contains("free time") || query.Contains("leisure") || query.Contains("dont want anything") || query.Contains("don't want anything") || query.Contains("dont wnat anything") || query.Contains("don't wnat anything") || query.Contains("no activity") || query.Contains("no place") || query.Contains("open time") || query.Contains("time off") || query.Contains("rest time") || query.Contains("chill time") || query.Contains("open slot") || query.Contains("keep it open"))
        {
            return new ParsedIntentResult
            {
                Intent = "free_time",
                TargetCategory = null,
                SearchKeywords = keywords,
                Explanation = $"Understood! We can clear {request.SelectedActivity} and make that time slot free for your personal leisure.",
                DesiredVibe = "relaxing"
            };
        }

        // 2. Check for latest user intent override: Remove / Delete
        // e.g. "remove this place", "delete this activity", "drop this", "cancel this", "skip this"
        if (query.StartsWith("remove") || query.Contains("remove this") || query.Contains("remove place") || query.Contains("delete this") || query.Contains("delete place") || query.Contains("cancel this") || query.Contains("skip this") || query.Contains("drop this") || (query.Contains("remove") && !query.Contains("suggestion") && !query.Contains("alternative")))
        {
            return new ParsedIntentResult
            {
                Intent = "remove",
                TargetCategory = null,
                SearchKeywords = keywords,
                Explanation = $"Understood! We can remove {request.SelectedActivity} from your day and adjust your itinerary.",
                DesiredVibe = null
            };
        }

        string intent = "suggest_alternatives";
        string targetCategory = currentCategory;
        string? desiredVibe = null;

        if (query.Contains("similar") || query.Contains("like this"))
        {
            intent = "find_similar";
            targetCategory = currentCategory;
            desiredVibe = "similar";
        }
        else if (query.Contains("replace") || query.Contains("instead") ||
                 query.Contains("didn't like") || query.Contains("didnt like") ||
                 query.Contains("don't like") || query.Contains("dont like") ||
                 query.Contains("not interested") || query.Contains("dislike") ||
                 query.Contains("change this") || query.Contains("can you change") ||
                 query.Contains("swap this"))
        {
            intent = "replace";
        }
        else if (query.Contains("what else") || query.Contains("other option") ||
                 query.Contains("other place") || query.Contains("suggest alternative") ||
                 query.Contains("alternatives") || query.Contains("give me another") ||
                 query.Contains("another place") || query.Contains("different place") ||
                 query.Contains("different option") || query.Contains("closer") ||
                 query.Contains("cheaper"))
        {
            intent = "suggest_alternatives";
        }
        // 3. Check for Informational Query / Question
        else if (query.StartsWith("what time") || query.StartsWith("when does") || query.StartsWith("how much") || query.Contains("entry fee") || query.Contains("ticket price") || query.Contains("dress code") || query.Contains("is it open") || query.Contains("is this open") || query.StartsWith("is it ") || query.StartsWith("how far") || query.EndsWith("?"))
        {
            return new ParsedIntentResult
            {
                Intent = "query",
                TargetCategory = currentCategory,
                SearchKeywords = keywords,
                Explanation = $"{request.SelectedActivity} is a popular spot in {request.Destination}. Check local visitor guidelines for operating hours and details.",
                DesiredVibe = null
            };
        }

        // Specific category hints in user query
        if (query.Contains("museum") || query.Contains("history") || query.Contains("heritage") || query.Contains("fort") || query.Contains("palace") || query.Contains("art") || query.Contains("culture"))
        {
            targetCategory = "Culture";
            keywords.Add("museum");
            keywords.Add("heritage");
        }
        else if (query.Contains("beach") || query.Contains("sea") || query.Contains("ocean") || query.Contains("coast") || query.Contains("sun"))
        {
            targetCategory = "Beaches";
            keywords.Add("beach");
        }
        else if (query.Contains("food") || query.Contains("eat") || query.Contains("dining") || query.Contains("restaurant") || query.Contains("cafe") || query.Contains("snack"))
        {
            targetCategory = "Food";
            keywords.Add("food");
            keywords.Add("restaurant");
        }
        else if (query.Contains("temple") || query.Contains("church") || query.Contains("mosque") || query.Contains("spiritual") || query.Contains("religious"))
        {
            targetCategory = "Religious";
            keywords.Add("temple");
            keywords.Add("church");
        }
        else if (query.Contains("nature") || query.Contains("park") || query.Contains("waterfall") || query.Contains("garden") || query.Contains("green") || query.Contains("relax"))
        {
            targetCategory = "Nature";
            keywords.Add("nature");
            keywords.Add("park");
        }
        else if (query.Contains("shop") || query.Contains("market") || query.Contains("bazaar") || query.Contains("souvenir"))
        {
            targetCategory = "Shopping";
            keywords.Add("market");
            keywords.Add("shopping");
        }
        else if (query.Contains("night") || query.Contains("club") || query.Contains("bar") || query.Contains("pub") || query.Contains("party"))
        {
            targetCategory = "Nightlife";
            keywords.Add("nightlife");
        }

        if (query.Contains("closer") || query.Contains("nearby") || query.Contains("near"))
        {
            desiredVibe = "closer";
        }
        else if (query.Contains("relax") || query.Contains("chill") || query.Contains("quiet") || query.Contains("peaceful"))
        {
            desiredVibe = "relaxing";
        }
        else if (query.Contains("cheap") || query.Contains("budget") || query.Contains("free"))
        {
            desiredVibe = "cheaper";
        }

        string explanation;
        if (desiredVibe == "closer")
        {
            explanation = $"Here are verified {targetCategory} places located closer to your surrounding stops in {request.Destination}.";
        }
        else if (desiredVibe == "cheaper")
        {
            explanation = $"Here are great budget-friendly and free {targetCategory} alternatives in {request.Destination} for your schedule.";
        }
        else if (desiredVibe == "similar")
        {
            explanation = $"Here are verified places in {request.Destination} offering an experience similar to {request.SelectedActivity}.";
        }
        else if (targetCategory != currentCategory)
        {
            explanation = $"Here are verified {targetCategory} options in {request.Destination} to replace {request.SelectedActivity}.";
        }
        else if (query.Contains("nature") || targetCategory == "Nature")
        {
            explanation = $"Here are verified nature spots and green spaces in {request.Destination} that fit your day's schedule.";
        }
        else if (intent == "suggest_alternatives" || query.Contains("what else") || query.Contains("another"))
        {
            explanation = $"Here are verified alternative options in {request.Destination} that fit your schedule instead of {request.SelectedActivity}.";
        }
        else
        {
            explanation = $"Here are top verified {targetCategory} alternatives that fit your schedule instead of {request.SelectedActivity}.";
        }

        return new ParsedIntentResult
        {
            Intent = intent,
            TargetCategory = targetCategory,
            SearchKeywords = keywords,
            Explanation = explanation,
            DesiredVibe = desiredVibe
        };
    }

    private List<DiscoveredPlaceDto> RankCandidates(
        List<DiscoveredPlaceDto> places,
        ContextualActivityAiRequest request,
        ParsedIntentResult intent)
    {
        double refLat = request.Latitude ?? request.PreviousActivity?.Latitude ?? request.NextActivity?.Latitude ?? 0;
        double refLon = request.Longitude ?? request.PreviousActivity?.Longitude ?? request.NextActivity?.Longitude ?? 0;
        bool hasCoords = refLat != 0 && refLon != 0;

        bool isNearby = intent.DesiredVibe == "closer" ||
                        (request.UserRequest ?? "").Contains("nearby", StringComparison.OrdinalIgnoreCase) ||
                        (request.UserRequest ?? "").Contains("near", StringComparison.OrdinalIgnoreCase) ||
                        (request.UserRequest ?? "").Contains("closer", StringComparison.OrdinalIgnoreCase);

        bool isSimilar = intent.Intent == "find_similar" ||
                         (request.UserRequest ?? "").Contains("similar", StringComparison.OrdinalIgnoreCase) ||
                         (request.UserRequest ?? "").Contains("like this", StringComparison.OrdinalIgnoreCase);

        var scored = places.Select(p =>
        {
            double score = 0;

            if (isNearby)
            {
                // "Nearby": prioritize actual geographic proximity to the selected activity
                if (hasCoords && p.Latitude.HasValue && p.Longitude.HasValue)
                {
                    var distKm = _placeDiscoveryService.CalculateHaversineDistanceKm(
                        refLat, refLon, p.Latitude.Value, p.Longitude.Value);
                    score += Math.Max(0, 150 - (distKm * 25));
                }
                else
                {
                    score += 15;
                }

                if (p.Category.Equals(intent.TargetCategory, StringComparison.OrdinalIgnoreCase))
                {
                    score += 30;
                }
                else if (IsRelatedCategory(p.Category, intent.TargetCategory))
                {
                    score += 15;
                }

                if (p.Rating.HasValue)
                {
                    score += (p.Rating.Value - 3.5) * 6;
                }
            }
            else if (isSimilar)
            {
                // "Similar": prioritize same category and similar experience/keywords
                if (p.Category.Equals(intent.TargetCategory, StringComparison.OrdinalIgnoreCase))
                {
                    score += 90;
                }
                else if (IsRelatedCategory(p.Category, intent.TargetCategory))
                {
                    score += 35;
                }

                var pText = $"{p.Name} {p.Description} {p.Location}".ToLowerInvariant();
                foreach (var kw in intent.SearchKeywords)
                {
                    if (pText.Contains(kw.ToLowerInvariant()))
                    {
                        score += 25;
                    }
                }

                if (hasCoords && p.Latitude.HasValue && p.Longitude.HasValue)
                {
                    var distKm = _placeDiscoveryService.CalculateHaversineDistanceKm(
                        refLat, refLon, p.Latitude.Value, p.Longitude.Value);
                    score += Math.Max(0, 20 - distKm);
                }

                if (p.Rating.HasValue)
                {
                    score += (p.Rating.Value - 3.5) * 8;
                }
            }
            else
            {
                // "Alternative": broader but still relevant alternatives
                if (p.Category.Equals(intent.TargetCategory, StringComparison.OrdinalIgnoreCase))
                {
                    score += 60;
                }
                else if (IsRelatedCategory(p.Category, intent.TargetCategory))
                {
                    score += 30;
                }

                var pText = $"{p.Name} {p.Description} {p.Location}".ToLowerInvariant();
                foreach (var kw in intent.SearchKeywords)
                {
                    if (pText.Contains(kw.ToLowerInvariant()))
                    {
                        score += 15;
                    }
                }

                if (intent.DesiredVibe == "relaxing" && (p.Category == "Nature" || p.Category == "Beaches" || pText.Contains("peaceful") || pText.Contains("tranquil") || pText.Contains("quiet") || pText.Contains("scenic")))
                {
                    score += 25;
                }
                if (intent.DesiredVibe == "cultural" && (p.Category == "Culture" || p.Category == "Religious"))
                {
                    score += 25;
                }

                if (hasCoords && p.Latitude.HasValue && p.Longitude.HasValue)
                {
                    var distKm = _placeDiscoveryService.CalculateHaversineDistanceKm(
                        refLat, refLon, p.Latitude.Value, p.Longitude.Value);
                    score += Math.Max(0, 25 - distKm);
                }

                if (p.Rating.HasValue)
                {
                    score += (p.Rating.Value - 3.5) * 10;
                }
            }

            return (Place: p, Score: score);
        })
        .OrderByDescending(x => x.Score)
        .Select(x => x.Place)
        .DistinctBy(p => p.Id)
        .Take(4)
        .ToList();

        return scored;
    }

    private static bool IsRelatedCategory(string catA, string catB)
    {
        var a = catA.ToLowerInvariant();
        var b = catB.ToLowerInvariant();
        if ((a == "culture" && b == "religious") || (a == "religious" && b == "culture")) return true;
        if ((a == "nature" && b == "beaches") || (a == "beaches" && b == "nature")) return true;
        if (a == "attractions" || b == "attractions") return true;
        return false;
    }

    private static string NormalizeCategory(string category)
    {
        var c = category.Trim().ToLowerInvariant();
        if (c.Contains("beach")) return "Beaches";
        if (c.Contains("food") || c.Contains("dining") || c.Contains("culinary")) return "Food";
        if (c.Contains("religio") || c.Contains("temple") || c.Contains("church")) return "Religious";
        if (c.Contains("culture") || c.Contains("histor") || c.Contains("heritage") || c.Contains("museum")) return "Culture";
        if (c.Contains("nature") || c.Contains("park") || c.Contains("waterfall")) return "Nature";
        if (c.Contains("shop") || c.Contains("market") || c.Contains("bazaar")) return "Shopping";
        if (c.Contains("night") || c.Contains("club") || c.Contains("bar")) return "Nightlife";
        return "Attractions";
    }

    private static string CleanJsonOutput(string raw)
    {
        var text = raw.Trim();
        if (text.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
        {
            text = text.Substring(7);
        }
        else if (text.StartsWith("```"))
        {
            text = text.Substring(3);
        }

        if (text.EndsWith("```"))
        {
            text = text.Substring(0, text.Length - 3);
        }

        return text.Trim();
    }

    private class ParsedIntentResult
    {
        public string Intent { get; set; } = "replace";
        public string TargetCategory { get; set; } = "Attractions";
        public List<string> SearchKeywords { get; set; } = new();
        public string Explanation { get; set; } = string.Empty;
        public string? DesiredVibe { get; set; }
    }

    public async Task<ContextualActivityReplaceResponse> ReplaceActivityAsync(
        ContextualActivityReplaceRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.TargetActivityId))
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = "Invalid request. Target activity is required.",
                TargetActivityId = request?.TargetActivityId ?? string.Empty,
                UpdatedDayActivities = request?.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        bool isRemove = string.Equals(request.ActionType, "remove", StringComparison.OrdinalIgnoreCase);
        bool isFreeTime = string.Equals(request.ActionType, "free_time", StringComparison.OrdinalIgnoreCase);
        bool isDeleteAsFreeTime = string.Equals(request.ActionType, "delete_as_free_time", StringComparison.OrdinalIgnoreCase);
        bool isMoveSameDay = string.Equals(request.ActionType, "move_same_day", StringComparison.OrdinalIgnoreCase);
        bool isSwapAnotherDay = string.Equals(request.ActionType, "swap_another_day", StringComparison.OrdinalIgnoreCase);

        if (!isRemove && !isFreeTime && !isDeleteAsFreeTime && !isMoveSameDay && !isSwapAnotherDay && request.ReplacementPlace == null)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = "Invalid replacement request. Target activity and replacement place are required.",
                TargetActivityId = request.TargetActivityId,
                UpdatedDayActivities = request.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        var destination = (request.Destination ?? "").Trim();
        var replacement = request.ReplacementPlace;

        // Security check: Validate that the replacement place is within destination bounds (for replacements only)
        if (!isRemove && !isFreeTime && !isDeleteAsFreeTime && !isMoveSameDay && !isSwapAnotherDay && replacement != null && replacement.Latitude.HasValue && replacement.Longitude.HasValue && !string.IsNullOrWhiteSpace(destination))
        {
            var anchor = await _placeDiscoveryService.ResolveDestinationAnchorAsync(destination, 3, cancellationToken);
            if (anchor != null)
            {
                double dist = HaversineKm(anchor.Latitude, anchor.Longitude, replacement.Latitude.Value, replacement.Longitude.Value);
                double maxAllowed = Math.Max(anchor.DayTripRadiusKm, 75.0);
                if (dist > maxAllowed)
                {
                    return new ContextualActivityReplaceResponse
                    {
                        Success = false,
                        ErrorMessage = $"Replacement place '{replacement.Name}' is {dist:F1}km away, which is outside the {destination} destination area.",
                        TargetActivityId = request.TargetActivityId,
                        UpdatedDayActivities = request.DayActivities
                    };
                }
            }
        }

        // ATOMIC: Work on a working copy. Original request.DayActivities remains untouched if anything fails.
        var workingCopy = (request.DayActivities ?? new List<SemiAiActivityDto>())
            .Select(CloneActivity)
            .ToList();

        // Normalize transport before replacement: detect and absorb into connector so transport never interferes
        FinalItineraryDayValidationService.ReconcileRouteSequenceAndTransport(workingCopy, request.DayNumber);

        // Safe target resolution order:
        // 1. Exact Activity.Id == TargetActivityId
        // 2. Exact Activity.PlaceId == TargetActivityId
        // 3. Exact Activity.Title == TargetActivityId ONLY if title is unique
        int targetIdx = workingCopy.FindIndex(a => !string.IsNullOrWhiteSpace(a.Id) &&
                                                   string.Equals(a.Id, request.TargetActivityId, StringComparison.OrdinalIgnoreCase));

        if (targetIdx < 0 && !string.IsNullOrWhiteSpace(request.TargetActivityId))
        {
            targetIdx = workingCopy.FindIndex(a => !string.IsNullOrWhiteSpace(a.PlaceId) &&
                                                   string.Equals(a.PlaceId, request.TargetActivityId, StringComparison.OrdinalIgnoreCase));
        }

        if (targetIdx < 0 && !string.IsNullOrWhiteSpace(request.TargetActivityId))
        {
            var titleMatches = workingCopy
                .Select((act, idx) => (act, idx))
                .Where(t => !string.IsNullOrWhiteSpace(t.act.Title) &&
                            string.Equals(t.act.Title, request.TargetActivityId, StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (titleMatches.Count == 1)
            {
                targetIdx = titleMatches[0].idx;
            }
        }

        if (targetIdx < 0 || targetIdx >= workingCopy.Count)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = $"Could not locate unique target activity '{request.TargetActivityId}' in Day {request.DayNumber}'s itinerary.",
                TargetActivityId = request.TargetActivityId,
                DayNumber = request.DayNumber,
                UpdatedDayActivities = request.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        var target = workingCopy[targetIdx];
        string oldTitle = target.Title;

        if (isMoveSameDay)
        {
            return await MoveSameDayInternalAsync(request, workingCopy, targetIdx, target, cancellationToken);
        }

        if (isSwapAnotherDay)
        {
            return await SwapAnotherDayInternalAsync(request, workingCopy, targetIdx, target, cancellationToken);
        }

        if (isRemove)
        {
            return await RemoveActivityInternalAsync(request, workingCopy, targetIdx, target, cancellationToken);
        }

        if (isFreeTime || isDeleteAsFreeTime)
        {
            return await FreeTimeActivityInternalAsync(request, workingCopy, targetIdx, target, cancellationToken);
        }

        string? oldLocation = target.Location;
        double? oldLat = target.Latitude;
        double? oldLon = target.Longitude;

        var changedActivityIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { target.Id };
        var dependentActivitiesChanged = new List<string>();
        var warnings = new List<string>();

        // Authoritative feasibility check on replacement candidate (matching ProcessContextualRequestAsync rules)
        var feasibility = await ValidateCandidateFeasibilityAsync(
            replacement,
            destination,
            request.TargetActivityId,
            target.Title,
            target.Category,
            target.StartTime,
            target.EndTime,
            target.DurationMinutes,
            target.Latitude,
            target.Longitude,
            targetIdx > 0 ? new ContextualAdjacentActivityDto(workingCopy[targetIdx - 1].Title, workingCopy[targetIdx - 1].Category, workingCopy[targetIdx - 1].Location, workingCopy[targetIdx - 1].EndTime, workingCopy[targetIdx - 1].Latitude, workingCopy[targetIdx - 1].Longitude) : null,
            targetIdx < workingCopy.Count - 1 ? new ContextualAdjacentActivityDto(workingCopy[targetIdx + 1].Title, workingCopy[targetIdx + 1].Category, workingCopy[targetIdx + 1].Location, workingCopy[targetIdx + 1].StartTime, workingCopy[targetIdx + 1].Latitude, workingCopy[targetIdx + 1].Longitude) : null,
            workingCopy,
            cancellationToken);

        if (!feasibility.IsFeasible)
        {
            var conflictMsg = feasibility.InfeasibilityReason ?? "The selected place cannot fit into this time slot.";
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = conflictMsg,
                Warnings = new List<string> { conflictMsg },
                TargetActivityId = request.TargetActivityId,
                DayNumber = request.DayNumber,
                UpdatedDayActivities = request.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        // 1. Authoritative replacement metadata
        target.Title = replacement.Name;
        target.Category = !string.IsNullOrWhiteSpace(replacement.Category) ? replacement.Category : target.Category;
        target.Location = !string.IsNullOrWhiteSpace(replacement.SubLocation)
            ? replacement.SubLocation
            : (!string.IsNullOrWhiteSpace(replacement.Location) ? replacement.Location : (!string.IsNullOrWhiteSpace(replacement.Address) ? replacement.Address : target.Location));
        target.Latitude = replacement.Latitude ?? target.Latitude;
        target.Longitude = replacement.Longitude ?? target.Longitude;
        target.ImageUrl = !string.IsNullOrWhiteSpace(replacement.ImageUrl) ? replacement.ImageUrl : target.ImageUrl;
        target.Description = !string.IsNullOrWhiteSpace(replacement.Description) ? replacement.Description : target.Description;
        if (replacement.Rating.HasValue && replacement.Rating.Value > 0)
        {
            target.Notes = !string.IsNullOrWhiteSpace(replacement.Description)
                ? $"{replacement.Description} (Rating: {replacement.Rating.Value.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture)}★)"
                : $"Rating: {replacement.Rating.Value.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture)}★";
        }
        if (replacement.EstimatedVisitDurationMinutes > 0)
        {
            target.DurationMinutes = replacement.EstimatedVisitDurationMinutes;
        }

        // 2. DEPENDENCY DETECTION & ADJUSTMENT
        // Priority 1: RelatedActivityId
        // Priority 2: Existing structured anchor/location metadata
        // Priority 3: Proximity + category + timing
        // Priority 4: Title/description semantic matching ONLY as fallback
        List<DiscoveredPlaceDto>? destinationFoodSeeds = null;

        for (int i = 0; i < workingCopy.Count; i++)
        {
            if (i == targetIdx) continue;
            var act = workingCopy[i];
            if (FinalItineraryDayValidationService.IsTransportActivity(act)) continue;

            bool isDependent = false;

            // Priority 1: RelatedActivityId
            if (!string.IsNullOrWhiteSpace(act.RelatedActivityId) &&
                (string.Equals(act.RelatedActivityId, target.Id, StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(act.RelatedActivityId, oldTitle, StringComparison.OrdinalIgnoreCase)))
            {
                isDependent = true;
            }
            // Priority 2: Existing structured anchor/location metadata
            else if (!string.IsNullOrWhiteSpace(oldLocation) && !string.IsNullOrWhiteSpace(act.Location) &&
                     (act.Location.Contains(oldTitle, StringComparison.OrdinalIgnoreCase) ||
                      act.Location.Equals(oldLocation, StringComparison.OrdinalIgnoreCase)))
            {
                isDependent = true;
            }
            // Priority 3: Proximity + category + timing
            else if (Math.Abs(i - targetIdx) == 1 &&
                     oldLat.HasValue && oldLon.HasValue && act.Latitude.HasValue && act.Longitude.HasValue &&
                     HaversineKm(oldLat.Value, oldLon.Value, act.Latitude.Value, act.Longitude.Value) <= 1.0 &&
                     (act.Category.Contains("Food", StringComparison.OrdinalIgnoreCase) ||
                      act.Category.Contains("Dining", StringComparison.OrdinalIgnoreCase) ||
                      act.Category.Contains("Walk", StringComparison.OrdinalIgnoreCase) ||
                      act.Title.Contains("Lunch", StringComparison.OrdinalIgnoreCase) ||
                      act.Title.Contains("Dinner", StringComparison.OrdinalIgnoreCase) ||
                      act.Title.Contains("Breakfast", StringComparison.OrdinalIgnoreCase)))
            {
                isDependent = true;
            }
            // Priority 4: Title/description semantic matching ONLY as fallback
            else if (act.Title.Contains($"near {oldTitle}", StringComparison.OrdinalIgnoreCase) ||
                     act.Title.Contains($"around {oldTitle}", StringComparison.OrdinalIgnoreCase) ||
                     act.Title.Contains($"at {oldTitle}", StringComparison.OrdinalIgnoreCase) ||
                     (!string.IsNullOrWhiteSpace(oldTitle) && act.Title.Contains(oldTitle, StringComparison.OrdinalIgnoreCase)))
            {
                isDependent = true;
            }

            if (isDependent)
            {
                act.RelatedActivityId = target.Id;
                string prevActTitle = act.Title;

                bool isFood = act.Category.Contains("Food", StringComparison.OrdinalIgnoreCase) ||
                              act.Category.Contains("Dining", StringComparison.OrdinalIgnoreCase) ||
                              act.Title.Contains("Lunch", StringComparison.OrdinalIgnoreCase) ||
                              act.Title.Contains("Dinner", StringComparison.OrdinalIgnoreCase) ||
                              act.Title.Contains("Breakfast", StringComparison.OrdinalIgnoreCase) ||
                              act.Title.Contains("Coffee", StringComparison.OrdinalIgnoreCase) ||
                              act.Title.Contains("Café", StringComparison.OrdinalIgnoreCase);

                if (isFood && target.Latitude.HasValue && target.Longitude.HasValue)
                {
                    if (destinationFoodSeeds == null && !string.IsNullOrWhiteSpace(destination))
                    {
                        try
                        {
                            destinationFoodSeeds = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(destination, 3, "Food", cancellationToken);
                        }
                        catch (Exception ex)
                        {
                            _logger.LogWarning(ex, "Failed to discover food places for destination {Dest}", destination);
                            destinationFoodSeeds = new List<DiscoveredPlaceDto>();
                        }
                    }

                    var scheduledPlaceIds = new HashSet<string>(workingCopy.Where(a => !string.IsNullOrEmpty(a.PlaceId)).Select(a => a.PlaceId!), StringComparer.OrdinalIgnoreCase);
                    scheduledPlaceIds.Add(replacement.Id);

                    DiscoveredPlaceDto? bestFoodPlace = null;
                    double bestDist = double.MaxValue;

                    if (destinationFoodSeeds != null && destinationFoodSeeds.Count > 0)
                    {
                        foreach (var fp in destinationFoodSeeds)
                        {
                            if (scheduledPlaceIds.Contains(fp.Id) || !fp.Latitude.HasValue || !fp.Longitude.HasValue) continue;
                            double d = HaversineKm(target.Latitude.Value, target.Longitude.Value, fp.Latitude.Value, fp.Longitude.Value);
                            if (d < bestDist && d <= 7.5)
                            {
                                bestDist = d;
                                bestFoodPlace = fp;
                            }
                        }
                    }

                    if (bestFoodPlace != null && bestFoodPlace.Latitude.HasValue && bestFoodPlace.Longitude.HasValue)
                    {
                        string mealType = "Dining";
                        if (act.Title.Contains("Lunch", StringComparison.OrdinalIgnoreCase)) mealType = "Lunch";
                        else if (act.Title.Contains("Dinner", StringComparison.OrdinalIgnoreCase)) mealType = "Dinner";
                        else if (act.Title.Contains("Breakfast", StringComparison.OrdinalIgnoreCase)) mealType = "Breakfast";
                        else if (act.Title.Contains("Coffee", StringComparison.OrdinalIgnoreCase) || act.Title.Contains("Café", StringComparison.OrdinalIgnoreCase)) mealType = "Coffee";

                        act.Title = $"{mealType} at {bestFoodPlace.Name} (near {replacement.Name})";
                        act.PlaceId = bestFoodPlace.Id;
                        act.Location = !string.IsNullOrWhiteSpace(bestFoodPlace.SubLocation)
                            ? bestFoodPlace.SubLocation
                            : (!string.IsNullOrWhiteSpace(bestFoodPlace.Location) ? bestFoodPlace.Location : bestFoodPlace.Address ?? bestFoodPlace.Name);
                        act.Latitude = bestFoodPlace.Latitude.Value;
                        act.Longitude = bestFoodPlace.Longitude.Value;
                        if (!string.IsNullOrWhiteSpace(bestFoodPlace.ImageUrl)) act.ImageUrl = bestFoodPlace.ImageUrl;
                        if (!string.IsNullOrWhiteSpace(bestFoodPlace.Description)) act.Description = bestFoodPlace.Description;

                        scheduledPlaceIds.Add(bestFoodPlace.Id);
                        dependentActivitiesChanged.Add($"'{prevActTitle}' -> '{act.Title}'");
                        changedActivityIds.Add(act.Id);
                    }
                    else
                    {
                        // NO NEW NEARBY VENUE FOUND
                        // Rule 4: Never expose "Dependent activity cannot be relocated..."
                        // Check if existing venue remains reasonably close (<= 4.0km)
                        bool remainsGeographicallyValid = act.Latitude.HasValue && act.Longitude.HasValue &&
                            target.Latitude.HasValue && target.Longitude.HasValue &&
                            HaversineKm(target.Latitude.Value, target.Longitude.Value, act.Latitude.Value, act.Longitude.Value) <= 4.0;

                        string mealType = "Dining";
                        if (act.Title.Contains("Lunch", StringComparison.OrdinalIgnoreCase)) mealType = "Lunch";
                        else if (act.Title.Contains("Dinner", StringComparison.OrdinalIgnoreCase)) mealType = "Dinner";
                        else if (act.Title.Contains("Breakfast", StringComparison.OrdinalIgnoreCase)) mealType = "Breakfast";
                        else if (act.Title.Contains("Coffee", StringComparison.OrdinalIgnoreCase) || act.Title.Contains("Café", StringComparison.OrdinalIgnoreCase)) mealType = "Coffee";

                        if (remainsGeographicallyValid)
                        {
                            // Keep existing venue with its existing known coordinates unchanged
                            if (act.Title.Contains(oldTitle, StringComparison.OrdinalIgnoreCase))
                            {
                                act.Title = $"{mealType} near {replacement.Name}";
                            }
                            warnings.Add($"No new verified dining venue found near '{replacement.Name}'. '{act.Title}' was retained at its existing verified location.");
                            dependentActivitiesChanged.Add($"'{prevActTitle}' (retained at original location)");
                            changedActivityIds.Add(act.Id);
                        }
                        else
                        {
                            // Retain existing meal without failing the replacement.
                            // Do not fabricate coordinates or a restaurant; retain existing verified coordinates
                            // and let downstream repair pass safely resolve any timeline adjustments.
                            if (act.Title.Contains(oldTitle, StringComparison.OrdinalIgnoreCase))
                            {
                                act.Title = $"{mealType} in {destination}";
                            }
                            warnings.Add($"'{act.Title}' was retained at its existing verified location.");
                            dependentActivitiesChanged.Add($"'{prevActTitle}' (retained at original location)");
                            changedActivityIds.Add(act.Id);
                        }
                    }
                }
                else
                {
                    // Non-food dependent activity
                    bool remainsGeographicallyValid = act.Latitude.HasValue && act.Longitude.HasValue &&
                        target.Latitude.HasValue && target.Longitude.HasValue &&
                        HaversineKm(target.Latitude.Value, target.Longitude.Value, act.Latitude.Value, act.Longitude.Value) <= 4.0;

                    if (remainsGeographicallyValid)
                    {
                        if (act.Title.Contains(oldTitle, StringComparison.OrdinalIgnoreCase))
                        {
                            act.Title = act.Title.Replace(oldTitle, replacement.Name, StringComparison.OrdinalIgnoreCase);
                        }
                        warnings.Add($"'{act.Title}' was retained at its original coordinates.");
                        dependentActivitiesChanged.Add($"'{prevActTitle}' (retained at original location)");
                        changedActivityIds.Add(act.Id);
                    }
                    else
                    {
                        // Try finding a verified nearby activity in the destination
                        DiscoveredPlaceDto? bestNearbyPlace = null;
                        if (!string.IsNullOrWhiteSpace(destination) && target.Latitude.HasValue && target.Longitude.HasValue)
                        {
                            try
                            {
                                var nearbyCandidates = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(destination, 3, act.Category, cancellationToken);
                                var scheduledIds = new HashSet<string>(workingCopy.Where(a => !string.IsNullOrEmpty(a.PlaceId)).Select(a => a.PlaceId!), StringComparer.OrdinalIgnoreCase);
                                scheduledIds.Add(replacement.Id);

                                double bestD = double.MaxValue;
                                foreach (var np in nearbyCandidates)
                                {
                                    if (scheduledIds.Contains(np.Id) || !np.Latitude.HasValue || !np.Longitude.HasValue) continue;
                                    double d = HaversineKm(target.Latitude.Value, target.Longitude.Value, np.Latitude.Value, np.Longitude.Value);
                                    if (d < bestD && d <= 5.0)
                                    {
                                        bestD = d;
                                        bestNearbyPlace = np;
                                    }
                                }
                            }
                            catch (Exception ex)
                            {
                                _logger.LogWarning(ex, "Failed to discover nearby places for category {Cat}", act.Category);
                            }
                        }

                        if (bestNearbyPlace != null && bestNearbyPlace.Latitude.HasValue && bestNearbyPlace.Longitude.HasValue)
                        {
                            act.Title = $"{act.Title.Split(" near ")[0]} at {bestNearbyPlace.Name} (near {replacement.Name})";
                            act.PlaceId = bestNearbyPlace.Id;
                            act.Location = bestNearbyPlace.SubLocation ?? bestNearbyPlace.Location ?? bestNearbyPlace.Address ?? bestNearbyPlace.Name;
                            act.Latitude = bestNearbyPlace.Latitude.Value;
                            act.Longitude = bestNearbyPlace.Longitude.Value;
                            if (!string.IsNullOrWhiteSpace(bestNearbyPlace.ImageUrl)) act.ImageUrl = bestNearbyPlace.ImageUrl;
                            if (!string.IsNullOrWhiteSpace(bestNearbyPlace.Description)) act.Description = bestNearbyPlace.Description;

                            dependentActivitiesChanged.Add($"'{prevActTitle}' -> '{act.Title}'");
                            changedActivityIds.Add(act.Id);
                        }
                        else
                        {
                            // Retain existing activity without failing the replacement
                            if (act.Title.Contains(oldTitle, StringComparison.OrdinalIgnoreCase))
                            {
                                act.Title = act.Title.Replace(oldTitle, destination, StringComparison.OrdinalIgnoreCase);
                            }
                            warnings.Add($"'{act.Title}' was retained at its verified location.");
                            dependentActivitiesChanged.Add($"'{prevActTitle}' (retained at original location)");
                            changedActivityIds.Add(act.Id);
                        }
                    }
                }
            }
        }

        // 3. WHOLE-DAY ROUTING (Concurrent execution via existing IRoadRoutingService)
        var routeTasks = new List<(int Index, Task<RouteResultDto> Task)>();
        for (int i = 0; i < workingCopy.Count - 1; i++)
        {
            var from = workingCopy[i];
            var to = workingCopy[i + 1];
            if (from.Latitude.HasValue && from.Longitude.HasValue && to.Latitude.HasValue && to.Longitude.HasValue)
            {
                routeTasks.Add((i, _roadRoutingService.ComputeRouteAsync(
                    from.Latitude.Value, from.Longitude.Value,
                    to.Latitude.Value, to.Longitude.Value,
                    from.Title, to.Title, cancellationToken)));
            }
            else
            {
                workingCopy[i + 1].TravelTimeMinutes = Math.Max(workingCopy[i + 1].TravelTimeMinutes, 15);
            }
        }

        if (routeTasks.Count > 0)
        {
            await Task.WhenAll(routeTasks.Select(rt => rt.Task));
            foreach (var (idx, task) in routeTasks)
            {
                var routeRes = await task;
                // Canonical location: Inbound travel to destination activity workingCopy[idx + 1]
                workingCopy[idx + 1].TravelTimeMinutes = OperatingHoursHelper.RoundUpTo10(Math.Max(10, routeRes.DurationMinutes));
                workingCopy[idx + 1].TravelDistanceKm = routeRes.DistanceKm;
                workingCopy[idx + 1].IsEstimatedTravelTime = routeRes.IsEstimated;
            }
        }

        if (workingCopy.Count > 0)
        {
            workingCopy[0].TravelTimeMinutes = 0;
        }

        // 4. TIMELINE — MINIMUM NECESSARY CHANGE
        int origTargetStart = ParseTimeToMinutes(target.StartTime);
        int origTargetEnd = ParseTimeToMinutes(target.EndTime);
        int targetDur = target.DurationMinutes > 0 ? target.DurationMinutes : 60;
        var (openMins, closeMins) = GetGenreOperatingHours(replacement.Category ?? target.Category, replacement.Name, replacement.OpeningTime, replacement.ClosingTime);

        int targetStart = origTargetStart;

        if (targetIdx > 0)
        {
            var prev = workingCopy[targetIdx - 1];
            int prevEnd = ParseTimeToMinutes(prev.EndTime);
            int minAllowed = prevEnd + target.TravelTimeMinutes;
            if (targetStart < minAllowed)
            {
                targetStart = minAllowed;
            }
        }

        if (targetStart < openMins)
        {
            targetStart = openMins;
        }

        int targetEnd = targetStart + targetDur;

        if (closeMins <= origTargetStart || targetEnd > closeMins)
        {
            var msg = closeMins <= origTargetStart
                ? $"This place closes at {FormatFriendlyTime(closeMins)} and cannot fit the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot."
                : $"'{target.Title}' closes at {FormatFriendlyTime(closeMins)}. With travel time and a {targetDur}-minute visit, it cannot fit into this time slot.";
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = msg,
                Warnings = new List<string> { msg },
                TargetActivityId = request.TargetActivityId,
                UpdatedDayActivities = request.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        if (targetEnd > 1380)
        {
            var msg = $"Replacing with '{target.Title}' ends at {FormatFriendlyTime(targetEnd)}, past the 11:00 PM cutoff. Please select a shorter activity or an earlier time.";
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = msg,
                Warnings = new List<string> { msg },
                TargetActivityId = request.TargetActivityId,
                UpdatedDayActivities = request.DayActivities ?? new List<SemiAiActivityDto>()
            };
        }

        bool timesShifted = (targetStart != origTargetStart) || (targetEnd != origTargetEnd);
        target.StartTime = MinutesToTimeString(targetStart);
        target.EndTime = MinutesToTimeString(targetEnd);

        // Ripple-shift ONLY subsequent activities that actually need to move
        for (int i = targetIdx + 1; i < workingCopy.Count; i++)
        {
            var prevAct = workingCopy[i - 1];
            var currentAct = workingCopy[i];

            int prevActEnd = ParseTimeToMinutes(prevAct.EndTime);
            int currentActStart = ParseTimeToMinutes(currentAct.StartTime);
            int currentActDur = currentAct.DurationMinutes > 0 ? currentAct.DurationMinutes : 60;
            int minAllowed = prevActEnd + currentAct.TravelTimeMinutes;

            if (currentActStart < minAllowed)
            {
                if (currentAct.IsFixed)
                {
                    var msg = $"Replacing with '{target.Title}' conflicts with fixed activity '{currentAct.Title}' scheduled at {currentAct.StartTime}.";
                    return new ContextualActivityReplaceResponse
                    {
                        Success = false,
                        ErrorMessage = msg,
                        Warnings = new List<string> { msg },
                        TargetActivityId = request.TargetActivityId,
                        UpdatedDayActivities = request.DayActivities
                    };
                }

                timesShifted = true;
                currentActStart = minAllowed;
                int currentActEnd = currentActStart + currentActDur;

                if (currentActEnd > 1380)
                {
                    var msg = $"Replacing with '{target.Title}' would push '{currentAct.Title}' past 11:00 PM. Please select a closer alternative or one with a shorter visit duration.";
                    return new ContextualActivityReplaceResponse
                    {
                        Success = false,
                        ErrorMessage = msg,
                        Warnings = new List<string> { msg },
                        TargetActivityId = request.TargetActivityId,
                        UpdatedDayActivities = request.DayActivities
                    };
                }

                currentAct.StartTime = MinutesToTimeString(currentActStart);
                currentAct.EndTime = MinutesToTimeString(currentActEnd);
                changedActivityIds.Add(currentAct.Id);
            }
        }

        // Apply whole-day surgical timeline shifting to prevent any residual collisions
        FinalItineraryDayValidationService.ApplySurgicalTimelineShifting(workingCopy, request.DayNumber);

        // 5. WHOLE-DAY VALIDATION (Zero overlaps, fixed activities preserved, day boundaries)
        for (int i = 0; i < workingCopy.Count - 1; i++)
        {
            int endA = ParseTimeToMinutes(workingCopy[i].EndTime);
            int startB = ParseTimeToMinutes(workingCopy[i + 1].StartTime);
            if (startB < endA)
            {
                return new ContextualActivityReplaceResponse
                {
                    Success = false,
                    ErrorMessage = $"Timeline conflict: '{workingCopy[i].Title}' overlaps with '{workingCopy[i + 1].Title}'.",
                    TargetActivityId = request.TargetActivityId,
                    UpdatedDayActivities = request.DayActivities
                };
            }
        }

        for (int i = 0; i < workingCopy.Count; i++)
        {
            if (workingCopy[i].IsFixed)
            {
                var origAct = request.DayActivities.FirstOrDefault(a => string.Equals(a.Id, workingCopy[i].Id, StringComparison.OrdinalIgnoreCase));
                if (origAct != null && ParseTimeToMinutes(workingCopy[i].StartTime) != ParseTimeToMinutes(origAct.StartTime))
                {
                    return new ContextualActivityReplaceResponse
                    {
                        Success = false,
                        ErrorMessage = $"Replacement cannot be accommodated because fixed activity '{workingCopy[i].Title}' cannot be moved from {origAct.StartTime}.",
                        TargetActivityId = request.TargetActivityId,
                        UpdatedDayActivities = request.DayActivities
                    };
                }
            }
        }

        // 6. BUILD IMPACT ANALYSIS & USER CONFIRMATION GATING
        bool requiresConfirmation = timesShifted || dependentActivitiesChanged.Count > 0;
        string explanation = $"Replaced {oldTitle} with {replacement.Name}.";
        if (dependentActivitiesChanged.Count > 0)
        {
            explanation += $" Adjusted {dependentActivitiesChanged.Count} nearby dependent activity/activities to match the new location.";
        }
        if (timesShifted)
        {
            explanation += " Your schedule and travel routes were recalculated to maintain a smooth day.";
        }

        var impact = new ItineraryImpactDto
        {
            RequiresConfirmation = requiresConfirmation,
            IsResultingDayValid = true,
            SelectedActivityChange = $"\"{oldTitle}\" → \"{replacement.Name}\"",
            Reason = dependentActivitiesChanged.Count > 0
                ? $"Visiting {replacement.Name} relocates {dependentActivitiesChanged.Count} nearby dependent venue(s) and adjusts surrounding travel."
                : (timesShifted ? $"Visiting {replacement.Name} shifts subsequent activity times to fit the new visit duration and travel route." : "Replaces the selected activity cleanly."),
            UserImpactMessage = requiresConfirmation
                ? $"This change will affect {changedActivityIds.Count} activities in your day's schedule."
                : "This activity fits into your current itinerary without shifting other activities.",
            DependentActivitiesMoving = dependentActivitiesChanged.ToList()
        };

        foreach (var changedId in changedActivityIds)
        {
            var upAct = workingCopy.FirstOrDefault(a => string.Equals(a.Id, changedId, StringComparison.OrdinalIgnoreCase));
            var origAct = (request.DayActivities ?? new List<SemiAiActivityDto>())
                .FirstOrDefault(a => string.Equals(a.Id, changedId, StringComparison.OrdinalIgnoreCase));

            if (upAct != null)
            {
                bool isDep = dependentActivitiesChanged.Contains(changedId, StringComparer.OrdinalIgnoreCase);
                impact.AffectedActivities.Add(new ActivityImpactDetailDto
                {
                    ActivityId = upAct.Id,
                    Title = upAct.Title,
                    OldStartTime = origAct?.StartTime ?? upAct.StartTime,
                    NewStartTime = upAct.StartTime,
                    OldEndTime = origAct?.EndTime ?? upAct.EndTime,
                    NewEndTime = upAct.EndTime,
                    OldTravelMinutes = origAct?.TravelTimeMinutes ?? 0,
                    NewTravelMinutes = upAct.TravelTimeMinutes,
                    IsFixed = upAct.IsFixed,
                    IsDependentRelocation = isDep,
                    RelocatedVenueName = isDep ? upAct.Title : null,
                    Note = isDep ? "Relocated near new attraction" : null
                });
            }
        }

        // If cascading changes are needed and user hasn't explicitly confirmed yet, return impact preview without mutating
        if (requiresConfirmation && !request.Confirmed)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                RequiresConfirmation = true,
                ConfirmationMessage = "This change will affect your itinerary",
                Explanation = explanation,
                TimesShifted = timesShifted,
                TargetActivityId = request.TargetActivityId,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = workingCopy,
                ChangedActivityIds = changedActivityIds.ToList(),
                DependentActivitiesChanged = dependentActivitiesChanged,
                Warnings = warnings,
                Impact = impact
            };
        }

        // 7. PERSISTENCE & ATOMIC SERVER-AUTHORITATIVE UNDO SNAPSHOT
        string undoSnapshotId = Guid.NewGuid().ToString("N");
        var preChangeActivities = (request.DayActivities ?? new List<SemiAiActivityDto>())
            .Select(CloneActivity)
            .ToList();

        await PersistAtomicUndoAndDayAsync(
            undoSnapshotId,
            request.DayNumber,
            preChangeActivities,
            workingCopy,
            request.TripId,
            target.Id,
            oldTitle,
            replacement.Name,
            cancellationToken);

        return new ContextualActivityReplaceResponse
        {
            Success = true,
            RequiresConfirmation = false,
            ConfirmationMessage = $"Successfully replaced '{oldTitle}' with '{replacement.Name}'.",
            Explanation = explanation,
            TimesShifted = timesShifted,
            TargetActivityId = request.TargetActivityId,
            DayNumber = request.DayNumber,
            ReplacedActivity = target,
            UpdatedDayActivities = workingCopy,
            ChangedActivityIds = changedActivityIds.ToList(),
            DependentActivitiesChanged = dependentActivitiesChanged,
            Warnings = warnings,
            Impact = impact,
            UndoSnapshotId = undoSnapshotId
        };
    }

    private async Task<ContextualActivityReplaceResponse> RemoveActivityInternalAsync(
        ContextualActivityReplaceRequest request,
        List<SemiAiActivityDto> workingCopy,
        int targetIdx,
        SemiAiActivityDto target,
        CancellationToken cancellationToken)
    {
        string oldTitle = target.Title;
        var originalActivities = (request.DayActivities ?? new List<SemiAiActivityDto>())
            .Select(CloneActivity)
            .ToList();

        var prevAct = targetIdx > 0 ? workingCopy[targetIdx - 1] : null;
        var nextAct = targetIdx < workingCopy.Count - 1 ? workingCopy[targetIdx + 1] : null;

        var dependentActivitiesChanged = new List<string>();
        for (int i = 0; i < workingCopy.Count; i++)
        {
            if (i == targetIdx) continue;
            var act = workingCopy[i];
            if (!string.IsNullOrWhiteSpace(act.RelatedActivityId) &&
                (string.Equals(act.RelatedActivityId, target.Id, StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(act.RelatedActivityId, oldTitle, StringComparison.OrdinalIgnoreCase)))
            {
                if (nextAct != null)
                {
                    act.RelatedActivityId = nextAct.Id;
                }
                else if (prevAct != null)
                {
                    act.RelatedActivityId = prevAct.Id;
                }
                else
                {
                    act.RelatedActivityId = null;
                }
                dependentActivitiesChanged.Add(act.Id);
            }
        }

        workingCopy.RemoveAt(targetIdx);

        // Recalculate route and travel time between previous and next real activities
        if (targetIdx < workingCopy.Count)
        {
            var newCurrentAtIdx = workingCopy[targetIdx];
            SemiAiActivityDto? newPrev = null;
            for (int j = targetIdx - 1; j >= 0; j--)
            {
                if (workingCopy[j].Latitude.HasValue && workingCopy[j].Longitude.HasValue)
                {
                    newPrev = workingCopy[j];
                    break;
                }
            }

            if (newPrev != null && newPrev.Latitude.HasValue && newPrev.Longitude.HasValue &&
                newCurrentAtIdx.Latitude.HasValue && newCurrentAtIdx.Longitude.HasValue)
            {
                try
                {
                    var route = await _roadRoutingService.ComputeRouteAsync(
                        newPrev.Latitude.Value, newPrev.Longitude.Value,
                        newCurrentAtIdx.Latitude.Value, newCurrentAtIdx.Longitude.Value,
                        newPrev.Title, newCurrentAtIdx.Title,
                        cancellationToken);

                    newCurrentAtIdx.TravelDistanceKm = route.DistanceKm;
                    newCurrentAtIdx.TravelTimeMinutes = Math.Max(5, route.DurationMinutes);
                    newCurrentAtIdx.IsEstimatedTravelTime = route.IsEstimated;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Road routing failed on remove, using Haversine fallback");
                    double distKm = HaversineKm(newPrev.Latitude.Value, newPrev.Longitude.Value,
                                                newCurrentAtIdx.Latitude.Value, newCurrentAtIdx.Longitude.Value);
                    newCurrentAtIdx.TravelTimeMinutes = Math.Max(5, (int)Math.Round(distKm * 3.0 + 5));
                    newCurrentAtIdx.TravelDistanceKm = distKm;
                    newCurrentAtIdx.IsEstimatedTravelTime = true;
                }
            }
            else
            {
                newCurrentAtIdx.TravelTimeMinutes = 0;
                newCurrentAtIdx.TravelDistanceKm = 0;
            }
        }

        var changedActivityIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (int i = 1; i < workingCopy.Count; i++)
        {
            var p = workingCopy[i - 1];
            var c = workingCopy[i];

            int pEnd = ParseTimeToMinutes(p.EndTime);
            int minStart = pEnd + c.TravelTimeMinutes;
            int cStart = ParseTimeToMinutes(c.StartTime);
            int dur = c.DurationMinutes > 0 ? c.DurationMinutes : 60;

            if (cStart < minStart)
            {
                c.StartTime = MinutesToTimeString(minStart);
                c.EndTime = MinutesToTimeString(minStart + dur);
                changedActivityIds.Add(c.Id);
            }
        }

        var impact = new ItineraryImpactDto
        {
            RequiresConfirmation = false,
            IsResultingDayValid = true,
            SelectedActivityChange = $"Removed \"{oldTitle}\"",
            Reason = $"Removing \"{oldTitle}\" updates your route and adjusts remaining activities.",
            UserImpactMessage = $"Removing \"{oldTitle}\" will update your route directly to {(targetIdx < workingCopy.Count ? $"\"{workingCopy[targetIdx].Title}\"" : "the end of your day")} and adjust your schedule.",
            DependentActivitiesMoving = dependentActivitiesChanged
        };

        bool anyDownstreamChanged = false;
        foreach (var act in workingCopy)
        {
            var orig = originalActivities.FirstOrDefault(a => string.Equals(a.Id, act.Id, StringComparison.OrdinalIgnoreCase));
            if (orig != null && (orig.StartTime != act.StartTime || orig.TravelTimeMinutes != act.TravelTimeMinutes))
            {
                anyDownstreamChanged = true;
                changedActivityIds.Add(act.Id);
                impact.AffectedActivities.Add(new ActivityImpactDetailDto
                {
                    ActivityId = act.Id,
                    Title = act.Title,
                    OldStartTime = orig.StartTime,
                    NewStartTime = act.StartTime,
                    OldEndTime = orig.EndTime,
                    NewEndTime = act.EndTime,
                    OldTravelMinutes = orig.TravelTimeMinutes,
                    NewTravelMinutes = act.TravelTimeMinutes,
                    IsFixed = act.IsFixed,
                    IsDependentRelocation = false
                });
            }
        }

        bool requiresConfirmation = anyDownstreamChanged || dependentActivitiesChanged.Count > 0;
        impact.RequiresConfirmation = requiresConfirmation;

        if (requiresConfirmation && !request.Confirmed)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                RequiresConfirmation = true,
                ConfirmationMessage = "Removing this activity will update your schedule",
                Explanation = $"Removing {oldTitle} will recalculate travel to your next stop and adjust your day.",
                TimesShifted = anyDownstreamChanged,
                TargetActivityId = request.TargetActivityId,
                DayNumber = request.DayNumber,
                ReplacedActivity = null,
                UpdatedDayActivities = workingCopy,
                ChangedActivityIds = changedActivityIds.ToList(),
                DependentActivitiesChanged = dependentActivitiesChanged,
                Warnings = new List<string>(),
                Impact = impact
            };
        }

        string undoSnapshotId = Guid.NewGuid().ToString("N");
        await PersistAtomicUndoAndDayAsync(
            undoSnapshotId,
            request.DayNumber,
            originalActivities,
            workingCopy,
            request.TripId,
            target.Id,
            oldTitle,
            $"Removed '{oldTitle}'",
            cancellationToken);

        return new ContextualActivityReplaceResponse
        {
            Success = true,
            RequiresConfirmation = false,
            ConfirmationMessage = $"Removed {oldTitle}",
            Explanation = $"Removed {oldTitle}. Your travel route and remaining schedule have been updated.",
            TimesShifted = anyDownstreamChanged,
            TargetActivityId = request.TargetActivityId,
            DayNumber = request.DayNumber,
            ReplacedActivity = null,
            UpdatedDayActivities = workingCopy,
            ChangedActivityIds = changedActivityIds.ToList(),
            DependentActivitiesChanged = dependentActivitiesChanged,
            Warnings = new List<string>(),
            UndoSnapshotId = undoSnapshotId,
            Impact = impact
        };
    }

    private async Task<ContextualActivityReplaceResponse> FreeTimeActivityInternalAsync(
        ContextualActivityReplaceRequest request,
        List<SemiAiActivityDto> workingCopy,
        int targetIdx,
        SemiAiActivityDto target,
        CancellationToken cancellationToken)
    {
        string oldTitle = target.Title;
        var originalActivities = (request.DayActivities ?? new List<SemiAiActivityDto>())
            .Select(CloneActivity)
            .ToList();

        // Rule 4: No synthetic coordinates; open schedule block
        target.Title = "Free Time & Leisure";
        target.Category = "Leisure";
        target.Description = "Open time for rest and personal activities.";
        target.Location = "Flexible / At your leisure";
        target.Latitude = null;
        target.Longitude = null;
        target.ImageUrl = null;
        target.Notes = "Flexible leisure time.";
        target.RelatedActivityId = null;
        target.TravelTimeMinutes = 0;

        if (targetIdx < workingCopy.Count - 1)
        {
            var nextAct = workingCopy[targetIdx + 1];
            SemiAiActivityDto? prevAct = null;
            for (int j = targetIdx - 1; j >= 0; j--)
            {
                if (workingCopy[j].Latitude.HasValue && workingCopy[j].Longitude.HasValue)
                {
                    prevAct = workingCopy[j];
                    break;
                }
            }

            if (prevAct != null && prevAct.Latitude.HasValue && prevAct.Longitude.HasValue &&
                nextAct.Latitude.HasValue && nextAct.Longitude.HasValue)
            {
                try
                {
                    var route = await _roadRoutingService.ComputeRouteAsync(
                        prevAct.Latitude.Value, prevAct.Longitude.Value,
                        nextAct.Latitude.Value, nextAct.Longitude.Value,
                        prevAct.Title, nextAct.Title,
                        cancellationToken);

                    nextAct.TravelDistanceKm = route.DistanceKm;
                    nextAct.TravelTimeMinutes = Math.Max(5, route.DurationMinutes);
                    nextAct.IsEstimatedTravelTime = route.IsEstimated;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Road routing failed on free time, using Haversine fallback");
                    double distKm = HaversineKm(prevAct.Latitude.Value, prevAct.Longitude.Value,
                                                nextAct.Latitude.Value, nextAct.Longitude.Value);
                    nextAct.TravelTimeMinutes = Math.Max(5, (int)Math.Round(distKm * 3.0 + 5));
                    nextAct.TravelDistanceKm = distKm;
                    nextAct.IsEstimatedTravelTime = true;
                }
            }
        }

        var changedActivityIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { target.Id };
        var dependentActivitiesChanged = new List<string>();

        for (int i = targetIdx + 1; i < workingCopy.Count; i++)
        {
            var p = workingCopy[i - 1];
            var c = workingCopy[i];

            int pEnd = ParseTimeToMinutes(p.EndTime);
            int minStart = pEnd + c.TravelTimeMinutes;
            int cStart = ParseTimeToMinutes(c.StartTime);
            int dur = c.DurationMinutes > 0 ? c.DurationMinutes : 60;

            if (cStart < minStart)
            {
                c.StartTime = MinutesToTimeString(minStart);
                c.EndTime = MinutesToTimeString(minStart + dur);
                changedActivityIds.Add(c.Id);
            }
        }

        var impact = new ItineraryImpactDto
        {
            RequiresConfirmation = false,
            IsResultingDayValid = true,
            SelectedActivityChange = $"\"{oldTitle}\" → \"Free Time & Leisure\"",
            Reason = $"Converted \"{oldTitle}\" to open free time.",
            UserImpactMessage = "Converting to free time keeps this time slot open for rest and personal leisure.",
            DependentActivitiesMoving = dependentActivitiesChanged
        };

        bool anyDownstreamChanged = false;
        foreach (var act in workingCopy)
        {
            if (act.Id == target.Id) continue;
            var orig = originalActivities.FirstOrDefault(a => string.Equals(a.Id, act.Id, StringComparison.OrdinalIgnoreCase));
            if (orig != null && (orig.StartTime != act.StartTime || orig.TravelTimeMinutes != act.TravelTimeMinutes))
            {
                anyDownstreamChanged = true;
                changedActivityIds.Add(act.Id);
                impact.AffectedActivities.Add(new ActivityImpactDetailDto
                {
                    ActivityId = act.Id,
                    Title = act.Title,
                    OldStartTime = orig.StartTime,
                    NewStartTime = act.StartTime,
                    OldEndTime = orig.EndTime,
                    NewEndTime = act.EndTime,
                    OldTravelMinutes = orig.TravelTimeMinutes,
                    NewTravelMinutes = act.TravelTimeMinutes,
                    IsFixed = act.IsFixed,
                    IsDependentRelocation = false
                });
            }
        }

        bool requiresConfirmation = anyDownstreamChanged;
        impact.RequiresConfirmation = requiresConfirmation;

        if (requiresConfirmation && !request.Confirmed)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                RequiresConfirmation = true,
                ConfirmationMessage = "Schedule adjustment needed for free time",
                Explanation = $"Converting {oldTitle} to Free Time will adjust subsequent travel and start times.",
                TimesShifted = anyDownstreamChanged,
                TargetActivityId = request.TargetActivityId,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = workingCopy,
                ChangedActivityIds = changedActivityIds.ToList(),
                DependentActivitiesChanged = dependentActivitiesChanged,
                Warnings = new List<string>(),
                Impact = impact
            };
        }

        string undoSnapshotId = Guid.NewGuid().ToString("N");
        await PersistAtomicUndoAndDayAsync(
            undoSnapshotId,
            request.DayNumber,
            originalActivities,
            workingCopy,
            request.TripId,
            target.Id,
            oldTitle,
            "Free Time & Leisure",
            cancellationToken);

        return new ContextualActivityReplaceResponse
        {
            Success = true,
            RequiresConfirmation = false,
            ConfirmationMessage = "Converted to Free Time & Leisure",
            Explanation = $"Converted {oldTitle} to Free Time. Your schedule is open for rest and leisure.",
            TimesShifted = anyDownstreamChanged,
            TargetActivityId = request.TargetActivityId,
            DayNumber = request.DayNumber,
            ReplacedActivity = target,
            UpdatedDayActivities = workingCopy,
            ChangedActivityIds = changedActivityIds.ToList(),
            DependentActivitiesChanged = dependentActivitiesChanged,
            Warnings = new List<string>(),
            UndoSnapshotId = undoSnapshotId,
            Impact = impact
        };
    }

    private async Task PersistAtomicUndoAndDayAsync(
        string undoSnapshotId,
        int dayNumber,
        List<SemiAiActivityDto> preChangeActivities,
        List<SemiAiActivityDto> updatedActivities,
        string? tripId,
        string targetId,
        string oldTitle,
        string changeDescription,
        CancellationToken cancellationToken)
    {
        _cache?.Set($"undo_snapshot:{undoSnapshotId}", new ContextualDaySnapshotDto
        {
            SnapshotId = undoSnapshotId,
            DayNumber = dayNumber,
            CreatedAtUtc = DateTime.UtcNow,
            Activities = preChangeActivities.Select(CloneActivity).ToList(),
            ReplacedActivityId = targetId,
            ReplacedActivityTitle = oldTitle,
            ReplacementPlaceName = changeDescription
        }, TimeSpan.FromHours(24));

        if (!string.IsNullOrWhiteSpace(tripId) && Guid.TryParse(tripId, out var tripGuid))
        {
            try
            {
                var trip = await _db.Trips.FindAsync(new object[] { tripGuid }, cancellationToken);
                if (trip != null && trip.ItineraryData != null)
                {
                    var semiAiResp = JsonSerializer.Deserialize<SemiAiGenerationResponse>(
                        trip.ItineraryData.RootElement.GetRawText(),
                        new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                    if (semiAiResp != null)
                    {
                        var dayDto = semiAiResp.Days.FirstOrDefault(d => d.DayNumber == dayNumber);
                        if (dayDto != null)
                        {
                            semiAiResp.ContextualUndoSnapshots ??= new Dictionary<string, ContextualDaySnapshotDto>();
                            if (semiAiResp.ContextualUndoSnapshots.Count >= 10)
                            {
                                var oldestKey = semiAiResp.ContextualUndoSnapshots
                                    .OrderBy(kv => kv.Value.CreatedAtUtc)
                                    .Select(kv => kv.Key)
                                    .FirstOrDefault();
                                if (oldestKey != null) semiAiResp.ContextualUndoSnapshots.Remove(oldestKey);
                            }

                            semiAiResp.ContextualUndoSnapshots[undoSnapshotId] = new ContextualDaySnapshotDto
                            {
                                SnapshotId = undoSnapshotId,
                                DayNumber = dayNumber,
                                CreatedAtUtc = DateTime.UtcNow,
                                Activities = preChangeActivities.Select(CloneActivity).ToList(),
                                ReplacedActivityId = targetId,
                                ReplacedActivityTitle = oldTitle,
                                ReplacementPlaceName = changeDescription
                            };

                            dayDto.Activities = updatedActivities;
                            trip.ItineraryData = JsonDocument.Parse(JsonSerializer.Serialize(semiAiResp, s_jsonCamelCase));
                            trip.UpdatedAt = DateTime.UtcNow;
                            await _db.SaveChangesAsync(cancellationToken);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to persist contextual snapshot to trip {TripId} database record.", tripId);
            }
        }
    }

    private async Task PersistAtomicMultiDayUndoAndDaysAsync(
        string undoSnapshotId,
        int dayNumberA,
        List<SemiAiActivityDto> preChangeActivitiesA,
        List<SemiAiActivityDto> updatedActivitiesA,
        int dayNumberB,
        List<SemiAiActivityDto> preChangeActivitiesB,
        List<SemiAiActivityDto> updatedActivitiesB,
        string? tripId,
        string targetId,
        string oldTitle,
        string changeDescription,
        CancellationToken cancellationToken)
    {
        var snapshot = new ContextualDaySnapshotDto
        {
            SnapshotId = undoSnapshotId,
            DayNumber = dayNumberA,
            CreatedAtUtc = DateTime.UtcNow,
            Activities = preChangeActivitiesA.Select(CloneActivity).ToList(),
            TargetDayNumber = dayNumberB,
            TargetDayActivities = preChangeActivitiesB.Select(CloneActivity).ToList(),
            ReplacedActivityId = targetId,
            ReplacedActivityTitle = oldTitle,
            ReplacementPlaceName = changeDescription
        };

        _cache?.Set($"undo_snapshot:{undoSnapshotId}", snapshot, TimeSpan.FromHours(24));

        if (!string.IsNullOrWhiteSpace(tripId) && Guid.TryParse(tripId, out var tripGuid))
        {
            try
            {
                var trip = await _db.Trips.FindAsync(new object[] { tripGuid }, cancellationToken);
                if (trip != null && trip.ItineraryData != null)
                {
                    var semiAiResp = JsonSerializer.Deserialize<SemiAiGenerationResponse>(
                        trip.ItineraryData.RootElement.GetRawText(),
                        new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                    if (semiAiResp != null)
                    {
                        var dayDtoA = semiAiResp.Days.FirstOrDefault(d => d.DayNumber == dayNumberA);
                        var dayDtoB = semiAiResp.Days.FirstOrDefault(d => d.DayNumber == dayNumberB);

                        semiAiResp.ContextualUndoSnapshots ??= new Dictionary<string, ContextualDaySnapshotDto>();
                        if (semiAiResp.ContextualUndoSnapshots.Count >= 10)
                        {
                            var oldestKey = semiAiResp.ContextualUndoSnapshots
                                .OrderBy(kv => kv.Value.CreatedAtUtc)
                                .Select(kv => kv.Key)
                                .FirstOrDefault();
                            if (oldestKey != null) semiAiResp.ContextualUndoSnapshots.Remove(oldestKey);
                        }

                        semiAiResp.ContextualUndoSnapshots[undoSnapshotId] = snapshot;

                        if (dayDtoA != null) dayDtoA.Activities = updatedActivitiesA;
                        if (dayDtoB != null) dayDtoB.Activities = updatedActivitiesB;

                        trip.ItineraryData = JsonDocument.Parse(JsonSerializer.Serialize(semiAiResp, s_jsonCamelCase));
                        trip.UpdatedAt = DateTime.UtcNow;
                        await _db.SaveChangesAsync(cancellationToken);
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to persist multi-day contextual snapshot to trip {TripId} database record.", tripId);
            }
        }
    }

    private async Task<List<string>> RecalculateDayTimelineAsync(
        List<SemiAiActivityDto> dayActivities,
        int dayNum,
        CancellationToken cancellationToken = default)
    {
        var warnings = new List<string>();
        if (dayActivities == null || dayActivities.Count == 0) return warnings;

        // 0. Sanitize coordinates: nullify fake (0,0) and invalid coordinates
        foreach (var act in dayActivities)
        {
            if (!RoadRoutingService.IsValidCoordinate(act.Latitude, act.Longitude))
            {
                act.Latitude = null;
                act.Longitude = null;
            }
        }

        // 1. Authoritative Road Routing via IRoadRoutingService (Google Routes / Cache / Haversine fallback)
        var legsToRoute = new List<(int TargetIdx, SemiAiActivityDto Origin, SemiAiActivityDto Dest)>();

        for (int i = 0; i < dayActivities.Count; i++)
        {
            var curr = dayActivities[i];
            if (i == 0)
            {
                curr.TravelTimeMinutes = 0;
                curr.TravelDistanceKm = 0;
                continue;
            }

            var cat = (curr.Category ?? string.Empty).ToLowerInvariant();
            var type = (curr.Type ?? string.Empty).ToLowerInvariant();
            var title = (curr.Title ?? string.Empty).ToLowerInvariant();
            bool isLeisureOrFreeTime = cat.Contains("leisure") || title.Contains("free time");
            bool isMeal = type.Contains("meal") || cat.Contains("food") || title.Contains("lunch") || title.Contains("dinner");

            if (!curr.Latitude.HasValue || !curr.Longitude.HasValue)
            {
                if (isLeisureOrFreeTime)
                {
                    curr.TravelTimeMinutes = 0;
                    curr.TravelDistanceKm = 0;
                }
                else if (isMeal)
                {
                    curr.TravelTimeMinutes = 10;
                    curr.TravelDistanceKm = 0.5;
                    curr.IsEstimatedTravelTime = true;
                }
                else
                {
                    curr.TravelTimeMinutes = 0;
                    curr.TravelDistanceKm = 0;
                }
                continue;
            }

            // Find preceding real stop with valid coordinates
            SemiAiActivityDto? prevReal = null;
            for (int j = i - 1; j >= 0; j--)
            {
                if (dayActivities[j].Latitude.HasValue && dayActivities[j].Longitude.HasValue)
                {
                    prevReal = dayActivities[j];
                    break;
                }
            }

            if (prevReal != null && prevReal.Latitude.HasValue && prevReal.Longitude.HasValue)
            {
                legsToRoute.Add((i, prevReal, curr));
            }
            else
            {
                curr.TravelTimeMinutes = 15;
                curr.TravelDistanceKm = 3.0;
                curr.IsEstimatedTravelTime = true;
            }
        }

        if (legsToRoute.Count > 0)
        {
            var routeTasks = legsToRoute.Select(leg =>
                _roadRoutingService.ComputeRouteAsync(
                    leg.Origin.Latitude!.Value, leg.Origin.Longitude!.Value,
                    leg.Dest.Latitude!.Value, leg.Dest.Longitude!.Value,
                    leg.Origin.Title, leg.Dest.Title,
                    cancellationToken)
            ).ToList();

            RouteResultDto[] results;
            try
            {
                results = await Task.WhenAll(routeTasks);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "One or more road routing calls failed in RecalculateDayTimelineAsync, will apply fallbacks");
                results = new RouteResultDto[legsToRoute.Count];
            }

            for (int k = 0; k < legsToRoute.Count; k++)
            {
                var (targetIdx, origin, dest) = legsToRoute[k];
                var routeRes = results[k];

                if (routeRes != null && routeRes.DurationMinutes >= 0)
                {
                    dayActivities[targetIdx].TravelTimeMinutes = Math.Clamp(routeRes.DurationMinutes, 5, 120);
                    dayActivities[targetIdx].TravelDistanceKm = routeRes.DistanceKm;
                    dayActivities[targetIdx].IsEstimatedTravelTime = routeRes.IsEstimated;
                }
                else
                {
                    // Fallback to Haversine
                    double dist = HaversineKm(origin.Latitude!.Value, origin.Longitude!.Value,
                                              dest.Latitude!.Value, dest.Longitude!.Value);
                    dist = Math.Min(dist, 100);
                    dayActivities[targetIdx].TravelDistanceKm = Math.Round(dist, 1);
                    dayActivities[targetIdx].TravelTimeMinutes = Math.Clamp((int)Math.Round(dist * 3.0 + 5), 5, 120);
                    dayActivities[targetIdx].IsEstimatedTravelTime = true;
                }
            }
        }

        // 2. Ripple shift timeline to maintain chronological continuity, opening hours, zero overlaps, and day boundaries
        int cursor = ParseTimeToMinutes(dayActivities[0].StartTime);
        if (cursor < 480) cursor = 540; // Default 09:00 AM

        for (int i = 0; i < dayActivities.Count; i++)
        {
            var act = dayActivities[i];
            int dur = act.DurationMinutes > 0 ? act.DurationMinutes : 60;

            if (i > 0)
            {
                cursor += act.TravelTimeMinutes;
            }

            var origStart = ParseTimeToMinutes(act.StartTime);
            int newStart = Math.Max(cursor, origStart);

            // Opening hours check
            var (openMins, closeMins) = GetGenreOperatingHours(act.Category, act.Title, null, null);
            if (newStart < openMins)
            {
                newStart = Math.Max(newStart, openMins);
            }

            int newEnd = newStart + dur;

            if (newEnd > closeMins)
            {
                warnings.Add($"Activity '{act.Title}' on Day {dayNum} ends at {MinutesToTimeString(newEnd)}, after its expected operating hours.");
            }

            act.StartTime = MinutesToTimeString(newStart);
            act.EndTime = MinutesToTimeString(newEnd);
            cursor = newEnd;

            // Day boundary check (11:00 PM cutoff = 1380 minutes)
            if (cursor > 1380)
            {
                warnings.Add($"Activity '{act.Title}' on Day {dayNum} ends past 11:00 PM ({act.EndTime}).");
            }
        }

        // 3. Preserve stable IDs or assign fallback if missing
        for (int i = 0; i < dayActivities.Count; i++)
        {
            if (string.IsNullOrWhiteSpace(dayActivities[i].Id))
            {
                dayActivities[i].Id = $"act-{dayNum}-{i + 1}";
            }
        }

        return warnings;
    }

    private async Task<ContextualActivityReplaceResponse> MoveSameDayInternalAsync(
        ContextualActivityReplaceRequest request,
        List<SemiAiActivityDto> workingCopy,
        int targetIdx,
        SemiAiActivityDto target,
        CancellationToken cancellationToken)
    {
        string oldTitle = target.Title;
        var originalActivities = (request.DayActivities ?? new List<SemiAiActivityDto>())
            .Select(CloneActivity)
            .ToList();

        int targetPos = request.TargetPosition ?? targetIdx;
        if (targetPos < 0) targetPos = 0;
        if (targetPos >= workingCopy.Count) targetPos = workingCopy.Count - 1;

        if (targetPos == targetIdx)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                ConfirmationMessage = $"'{oldTitle}' is already at position {targetPos + 1}.",
                Explanation = "No schedule adjustment required.",
                TargetActivityId = target.Id,
                ReplacedActivity = target,
                UpdatedDayActivities = workingCopy,
                ChangedActivityIds = new List<string>(),
                DependentActivitiesChanged = new List<string>(),
                Warnings = new List<string>()
            };
        }

        // Reorder
        workingCopy.RemoveAt(targetIdx);
        workingCopy.Insert(targetPos, target);

        // Recalculate timeline with authoritative road routing
        var warnings = await RecalculateDayTimelineAsync(workingCopy, request.DayNumber, cancellationToken);

        var changedActivityIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { target.Id };
        var impact = new ItineraryImpactDto
        {
            RequiresConfirmation = false,
            IsResultingDayValid = warnings.Count == 0,
            SelectedActivityChange = $"Moved \"{oldTitle}\" to position {targetPos + 1}",
            Reason = $"Reordered \"{oldTitle}\" to slot {targetPos + 1} on Day {request.DayNumber}.",
            UserImpactMessage = $"\"{oldTitle}\" has been moved to slot {targetPos + 1}. Downstream times have been adjusted."
        };

        bool anyDownstreamChanged = false;
        for (int i = 0; i < workingCopy.Count; i++)
        {
            var act = workingCopy[i];
            var orig = originalActivities.FirstOrDefault(a => string.Equals(a.Title, act.Title, StringComparison.OrdinalIgnoreCase) || string.Equals(a.Id, act.Id, StringComparison.OrdinalIgnoreCase));
            if (orig != null && (orig.StartTime != act.StartTime || orig.TravelTimeMinutes != act.TravelTimeMinutes))
            {
                changedActivityIds.Add(act.Id);
                if (!string.Equals(act.Title, oldTitle, StringComparison.OrdinalIgnoreCase))
                {
                    anyDownstreamChanged = true;
                    impact.AffectedActivities.Add(new ActivityImpactDetailDto
                    {
                        ActivityId = act.Id,
                        Title = act.Title,
                        OldStartTime = orig.StartTime,
                        NewStartTime = act.StartTime,
                        OldEndTime = orig.EndTime,
                        NewEndTime = act.EndTime,
                        OldTravelMinutes = orig.TravelTimeMinutes,
                        NewTravelMinutes = act.TravelTimeMinutes,
                        IsFixed = act.IsFixed
                    });
                }
            }
        }

        if (anyDownstreamChanged && !request.Confirmed)
        {
            impact.RequiresConfirmation = true;
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                RequiresConfirmation = true,
                Impact = impact,
                ConfirmationMessage = $"Moving '{oldTitle}' will adjust downstream activities on Day {request.DayNumber}.",
                Explanation = "Review the schedule adjustments below before applying.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = workingCopy,
                ChangedActivityIds = changedActivityIds.ToList(),
                DependentActivitiesChanged = new List<string>(),
                Warnings = warnings
            };
        }

        string undoSnapshotId = Guid.NewGuid().ToString("N");
        await PersistAtomicUndoAndDayAsync(
            undoSnapshotId,
            request.DayNumber,
            originalActivities,
            workingCopy,
            request.TripId,
            target.Id,
            oldTitle,
            $"Moved to position {targetPos + 1}",
            cancellationToken);

        return new ContextualActivityReplaceResponse
        {
            Success = true,
            RequiresConfirmation = false,
            ConfirmationMessage = $"Successfully moved '{oldTitle}' to position {targetPos + 1}.",
            Explanation = $"Adjusted Day {request.DayNumber} timeline with updated travel times.",
            TimesShifted = anyDownstreamChanged,
            TargetActivityId = target.Id,
            DayNumber = request.DayNumber,
            ReplacedActivity = target,
            UpdatedDayActivities = workingCopy,
            ChangedActivityIds = changedActivityIds.ToList(),
            DependentActivitiesChanged = new List<string>(),
            Warnings = warnings,
            UndoSnapshotId = undoSnapshotId,
            Impact = impact
        };
    }

    private static bool IsAttractionActivity(SemiAiActivityDto act)
    {
        if (act == null) return false;
        if (FinalItineraryDayValidationService.IsTransportActivity(act)) return false;

        string title = (act.Title ?? "").ToLowerInvariant();
        string cat = (act.Category ?? "").ToLowerInvariant();
        string type = (act.Type ?? "").ToLowerInvariant();

        // Meals
        string[] mealKeywords = { "breakfast", "lunch", "dinner", "cafe", "café", "restaurant", "dining", "food", "snack", "brunch", "supper", "meal", "bistro", "buffet" };
        if (mealKeywords.Any(k => title.Contains(k) || cat.Contains(k) || type.Contains(k))) return false;

        // Hotels
        string[] hotelKeywords = { "hotel", "resort", "stay", "check-in", "check in", "check-out", "check out", "lodge", "villa", "hostel", "accommodation", "suites", "inn" };
        if (hotelKeywords.Any(k => title.Contains(k) || cat.Contains(k) || type.Contains(k))) return false;

        // Free Time
        string[] freeKeywords = { "free time", "freetime", "leisure", "relax", "open slot", "free slot", "unwind" };
        if (freeKeywords.Any(k => title.Contains(k) || cat.Contains(k) || type.Contains(k))) return false;

        // Transit
        string[] transitKeywords = { "flight", "airport", "terminal", "boarding", "transit", "train", "station", "arrival", "departure", "ferry", "cruise" };
        if (transitKeywords.Any(k => title.Contains(k) || cat.Contains(k) || type.Contains(k))) return false;

        return true;
    }

    private async Task<ContextualActivityReplaceResponse> SwapAnotherDayInternalAsync(
        ContextualActivityReplaceRequest request,
        List<SemiAiActivityDto> dayAWorkingCopy,
        int targetIdx,
        SemiAiActivityDto target,
        CancellationToken cancellationToken)
    {
        string oldTitle = target.Title;
        int targetDayNumber = request.TargetDayNumber ?? (request.DayNumber == 1 ? 2 : 1);
        var originalDayA = (request.DayActivities ?? new List<SemiAiActivityDto>()).Select(CloneActivity).ToList();
        var originalDayB = (request.TargetDayActivities ?? new List<SemiAiActivityDto>()).Select(CloneActivity).ToList();

        // 1. Verify Day A target is an exchangeable attraction
        if (!IsAttractionActivity(target))
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = "Only attractions can be swapped between days. Meals, hotels, and transit activities cannot be swapped.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = originalDayA,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = originalDayB
            };
        }

        // 2. Resolve target attraction on Day B
        if (string.IsNullOrWhiteSpace(request.TargetSwapActivityId))
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = $"Please select a valid attraction on Day {targetDayNumber} to swap with.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = originalDayA,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = originalDayB
            };
        }

        var dayBWorkingCopy = originalDayB.Select(CloneActivity).ToList();
        int swapTargetBIdx = dayBWorkingCopy.FindIndex(a =>
            string.Equals(a.Id, request.TargetSwapActivityId, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(a.Title, request.TargetSwapActivityId, StringComparison.OrdinalIgnoreCase));

        if (swapTargetBIdx < 0)
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = $"Target attraction on Day {targetDayNumber} was not found.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = originalDayA,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = originalDayB
            };
        }

        var swapTargetB = dayBWorkingCopy[swapTargetBIdx];
        if (!IsAttractionActivity(swapTargetB))
        {
            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = $"\"{swapTargetB.Title}\" is not an exchangeable attraction. Meals, hotels, and transit activities cannot be swapped.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = originalDayA,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = originalDayB
            };
        }

        // 3. Exchange complete activity objects across atomic working copies
        // Day A receives complete object swapTargetB
        var clonedTargetA = CloneActivity(target);
        var clonedTargetB = CloneActivity(swapTargetB);

        dayAWorkingCopy[targetIdx] = clonedTargetB;
        dayBWorkingCopy[swapTargetBIdx] = clonedTargetA;

        // 4. Validate & repair both days using the full engine
        var validationItinerary = new SemiAiGenerationResponse
        {
            Days = new List<SemiAiDayDto>
            {
                new SemiAiDayDto { DayNumber = request.DayNumber, Activities = dayAWorkingCopy },
                new SemiAiDayDto { DayNumber = targetDayNumber, Activities = dayBWorkingCopy }
            }
        };

        string destination = request.Destination ?? "";
        var validationResult = await _finalDayValidationService.ValidateAndReconcileItineraryAsync(
            validationItinerary,
            destination,
            flights: null,
            hotel: null,
            selectedPlaces: null,
            verifiedHotels: null,
            thingsToAvoid: null,
            cancellationToken: cancellationToken);

        if (!validationResult.Success)
        {
            _logger.LogWarning("Atomic swap between Day {DayA} and Day {DayB} rejected: {Reason}",
                request.DayNumber, targetDayNumber, validationResult.ErrorMessage);

            return new ContextualActivityReplaceResponse
            {
                Success = false,
                ErrorMessage = $"Cannot swap \"{target.Title}\" with \"{swapTargetB.Title}\": {validationResult.ErrorMessage}",
                RequiresConfirmation = false,
                Impact = new ItineraryImpactDto
                {
                    RequiresConfirmation = false,
                    IsResultingDayValid = false,
                    SelectedActivityChange = "Swap rejected due to schedule constraints.",
                    Reason = validationResult.ErrorMessage ?? "The swap cannot be scheduled without violating venue hours or schedule limits.",
                    UserImpactMessage = "The swap could not be completed because one or both days would exceed allowable hours or boundary constraints."
                },
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = originalDayA,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = originalDayB,
                Warnings = new List<string> { validationResult.ErrorMessage ?? "Validation failed." }
            };
        }

        // Both days passed validation & repair!
        dayAWorkingCopy = validationItinerary.Days[0].Activities;
        dayBWorkingCopy = validationItinerary.Days[1].Activities;

        string actionDesc = $"Swapped \"{oldTitle}\" (Day {request.DayNumber}) with \"{swapTargetB.Title}\" (Day {targetDayNumber})";

        var impact = new ItineraryImpactDto
        {
            RequiresConfirmation = false,
            IsResultingDayValid = true,
            SelectedActivityChange = actionDesc,
            Reason = actionDesc + ". Both schedules and travel times were re-routed and validated.",
            UserImpactMessage = $"\"{oldTitle}\" and \"{swapTargetB.Title}\" have swapped days. Both schedules, routes, and travel times have been recalculated."
        };

        if (!request.Confirmed)
        {
            impact.RequiresConfirmation = true;
            return new ContextualActivityReplaceResponse
            {
                Success = true,
                RequiresConfirmation = true,
                Impact = impact,
                ConfirmationMessage = $"Swap '{oldTitle}' with '{swapTargetB.Title}' (Day {targetDayNumber})?",
                Explanation = $"Swapping '{oldTitle}' and '{swapTargetB.Title}' will adjust and re-route schedules on Day {request.DayNumber} and Day {targetDayNumber}.",
                TargetActivityId = target.Id,
                DayNumber = request.DayNumber,
                ReplacedActivity = target,
                UpdatedDayActivities = dayAWorkingCopy,
                TargetDayNumber = targetDayNumber,
                UpdatedTargetDayActivities = dayBWorkingCopy,
                Warnings = new List<string>()
            };
        }

        string undoSnapshotId = Guid.NewGuid().ToString("N");
        await PersistAtomicMultiDayUndoAndDaysAsync(
            undoSnapshotId,
            request.DayNumber,
            originalDayA,
            dayAWorkingCopy,
            targetDayNumber,
            originalDayB,
            dayBWorkingCopy,
            request.TripId,
            target.Id,
            oldTitle,
            $"Swapped with {swapTargetB.Title} (Day {targetDayNumber})",
            cancellationToken);

        return new ContextualActivityReplaceResponse
        {
            Success = true,
            RequiresConfirmation = false,
            ConfirmationMessage = $"Successfully swapped '{oldTitle}' with '{swapTargetB.Title}'.",
            Explanation = $"Updated and validated schedules for Day {request.DayNumber} and Day {targetDayNumber}.",
            TimesShifted = true,
            TargetActivityId = target.Id,
            DayNumber = request.DayNumber,
            ReplacedActivity = target,
            UpdatedDayActivities = dayAWorkingCopy,
            TargetDayNumber = targetDayNumber,
            UpdatedTargetDayActivities = dayBWorkingCopy,
            Warnings = new List<string>(),
            UndoSnapshotId = undoSnapshotId,
            Impact = impact
        };
    }

    public async Task<ContextualActivityUndoResponse> UndoActivityChangeAsync(
        ContextualActivityUndoRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.UndoSnapshotId))
        {
            return new ContextualActivityUndoResponse
            {
                Success = false,
                ErrorMessage = "UndoSnapshotId is required to restore an authoritative server snapshot."
            };
        }

        ContextualDaySnapshotDto? snapshot = null;
        Trip? trip = null;
        SemiAiGenerationResponse? semiAiResp = null;

        if (!string.IsNullOrWhiteSpace(request.TripId) && Guid.TryParse(request.TripId, out var tripGuid))
        {
            trip = await _db.Trips.FindAsync(new object[] { tripGuid }, cancellationToken);
            if (trip != null && trip.ItineraryData != null)
            {
                semiAiResp = JsonSerializer.Deserialize<SemiAiGenerationResponse>(
                    trip.ItineraryData.RootElement.GetRawText(),
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                if (semiAiResp?.ContextualUndoSnapshots != null &&
                    semiAiResp.ContextualUndoSnapshots.TryGetValue(request.UndoSnapshotId, out var found))
                {
                    snapshot = found;
                }
            }
        }

        if (snapshot == null && _cache != null)
        {
            _cache.TryGetValue($"undo_snapshot:{request.UndoSnapshotId}", out snapshot);
        }

        if (snapshot == null || snapshot.Activities == null || snapshot.Activities.Count == 0)
        {
            return new ContextualActivityUndoResponse
            {
                Success = false,
                ErrorMessage = "Could not find a valid server-side snapshot for this undo request. It may have expired."
            };
        }

        var restoredActivities = snapshot.Activities.Select(CloneActivity).ToList();
        List<SemiAiActivityDto>? restoredTargetActivities = snapshot.TargetDayActivities?.Select(CloneActivity).ToList();

        // Atomically restore in database if trip was loaded
        if (trip != null && semiAiResp != null)
        {
            var dayDto = semiAiResp.Days.FirstOrDefault(d => d.DayNumber == snapshot.DayNumber);
            if (dayDto != null)
            {
                dayDto.Activities = restoredActivities;
            }

            if (snapshot.TargetDayNumber.HasValue && restoredTargetActivities != null)
            {
                var targetDayDto = semiAiResp.Days.FirstOrDefault(d => d.DayNumber == snapshot.TargetDayNumber.Value);
                if (targetDayDto != null)
                {
                    targetDayDto.Activities = restoredTargetActivities;
                }
            }

            semiAiResp.ContextualUndoSnapshots?.Remove(request.UndoSnapshotId);
            trip.ItineraryData = JsonDocument.Parse(JsonSerializer.Serialize(semiAiResp, s_jsonCamelCase));
            trip.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }

        return new ContextualActivityUndoResponse
        {
            Success = true,
            Message = "Changes undone",
            DayNumber = snapshot.DayNumber,
            RestoredDayActivities = restoredActivities,
            TargetDayNumber = snapshot.TargetDayNumber,
            RestoredTargetDayActivities = restoredTargetActivities
        };
    }

    private static int ParseTimeToMinutes(string? timeStr)
    {
        if (string.IsNullOrWhiteSpace(timeStr)) return 540; // 09:00 AM default
        var s = timeStr.Trim().ToUpperInvariant();
        bool isPM = s.Contains("PM");
        bool isAM = s.Contains("AM");
        var cleaned = Regex.Replace(s, @"[APM\s]", "");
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

    private static string MinutesToTimeString(int totalMinutes)
    {
        int wrapped = ((totalMinutes % 1440) + 1440) % 1440;
        int hours = wrapped / 60;
        int minutes = wrapped % 60;
        string period = hours >= 12 ? "PM" : "AM";
        if (hours == 0) hours = 12;
        else if (hours > 12) hours -= 12;
        return $"{hours:D2}:{minutes:D2} {period}";
    }

    private static string FormatFriendlyTime(int totalMinutes)
    {
        int wrapped = ((totalMinutes % 1440) + 1440) % 1440;
        int hours = wrapped / 60;
        int minutes = wrapped % 60;
        string period = hours >= 12 ? "PM" : "AM";
        if (hours == 0) hours = 12;
        else if (hours > 12) hours -= 12;
        return $"{hours}:{minutes:D2} {period}";
    }

    private static int ParseStartTimeMinutes(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return 540;
        if (s.Contains('-') || s.Contains('–'))
        {
            var parts = s.Split(new[] { '-', '–' }, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length > 0) return ParseTimeToMinutes(parts[0].Trim());
        }
        return ParseTimeToMinutes(s);
    }

    private static int ParseEndTimeMinutes(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return 600;
        if (s.Contains('-') || s.Contains('–'))
        {
            var parts = s.Split(new[] { '-', '–' }, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length > 1) return ParseTimeToMinutes(parts[1].Trim());
        }
        return ParseTimeToMinutes(s);
    }

    private static (int OpenMinutes, int CloseMinutes) GetGenreOperatingHours(string category, string title, string? rawOpen, string? rawClose)
    {
        return OperatingHoursHelper.GetGenreOperatingHours(category, title, rawOpen, rawClose);
    }

    public record CandidateFeasibilityResult(
        bool IsFeasible,
        string? InfeasibilityReason = null,
        int CalculatedStartMinutes = 0,
        int CalculatedEndMinutes = 0,
        int TravelFromPrevMinutes = 0,
        int TravelToNextMinutes = 0
    );

    public async Task<CandidateFeasibilityResult> ValidateCandidateFeasibilityAsync(
        DiscoveredPlaceDto candidate,
        string destination,
        string? targetActivityId,
        string? targetTitle,
        string? targetCategory,
        string? startTime,
        string? endTime,
        int? durationMinutes,
        double? targetLat,
        double? targetLon,
        ContextualAdjacentActivityDto? previousActivity,
        ContextualAdjacentActivityDto? nextActivity,
        List<SemiAiActivityDto>? dayActivities,
        CancellationToken cancellationToken = default)
    {
        if (candidate == null)
        {
            return new CandidateFeasibilityResult(false, "Invalid candidate place.");
        }

        // 1. Geographic / Coordinate validation
        if (!candidate.Latitude.HasValue || !candidate.Longitude.HasValue ||
            (candidate.Latitude.Value == 0 && candidate.Longitude.Value == 0))
        {
            return new CandidateFeasibilityResult(false, $"'{candidate.Name}' does not have verified geographic coordinates.");
        }

        // Destination bounds check
        if (!string.IsNullOrWhiteSpace(destination))
        {
            var anchor = await _placeDiscoveryService.ResolveDestinationAnchorAsync(destination, 3, cancellationToken);
            if (anchor != null)
            {
                double dist = HaversineKm(anchor.Latitude, anchor.Longitude, candidate.Latitude.Value, candidate.Longitude.Value);
                double maxAllowed = Math.Max(anchor.DayTripRadiusKm, 75.0);
                if (dist > maxAllowed)
                {
                    return new CandidateFeasibilityResult(false, $"'{candidate.Name}' is {dist:F1}km away, which is outside the {destination} destination area.");
                }
            }
        }

        // 2. Resolve Slot Context
        List<SemiAiActivityDto>? workingCopy = null;
        int targetIdx = -1;
        int origTargetStart = 0;
        int origTargetEnd = 0;
        int origTargetDur = 0;

        if (dayActivities != null && dayActivities.Count > 0)
        {
            workingCopy = dayActivities.Select(CloneActivity).ToList();
            FinalItineraryDayValidationService.ReconcileRouteSequenceAndTransport(workingCopy, 1);

            if (!string.IsNullOrWhiteSpace(targetActivityId))
            {
                targetIdx = workingCopy.FindIndex(a => !string.IsNullOrWhiteSpace(a.Id) &&
                    string.Equals(a.Id, targetActivityId, StringComparison.OrdinalIgnoreCase));

                if (targetIdx < 0)
                {
                    targetIdx = workingCopy.FindIndex(a => !string.IsNullOrWhiteSpace(a.PlaceId) &&
                        string.Equals(a.PlaceId, targetActivityId, StringComparison.OrdinalIgnoreCase));
                }
            }

            if (targetIdx < 0 && !string.IsNullOrWhiteSpace(targetTitle))
            {
                var titleMatches = workingCopy
                    .Select((act, idx) => (act, idx))
                    .Where(t => !string.IsNullOrWhiteSpace(t.act.Title) &&
                        string.Equals(t.act.Title, targetTitle, StringComparison.OrdinalIgnoreCase))
                    .ToList();
                if (titleMatches.Count == 1)
                {
                    targetIdx = titleMatches[0].idx;
                }
            }

            if (targetIdx < 0 && !string.IsNullOrWhiteSpace(startTime))
            {
                int reqStart = ParseStartTimeMinutes(startTime);
                targetIdx = workingCopy.FindIndex(a => ParseTimeToMinutes(a.StartTime) == reqStart);
            }
        }

        if (workingCopy != null && targetIdx >= 0)
        {
            var targetAct = workingCopy[targetIdx];
            origTargetStart = ParseTimeToMinutes(targetAct.StartTime);
            origTargetEnd = ParseTimeToMinutes(targetAct.EndTime);
            origTargetDur = targetAct.DurationMinutes > 0 ? targetAct.DurationMinutes : (origTargetEnd - origTargetStart);
        }
        else
        {
            origTargetStart = ParseStartTimeMinutes(startTime);
            origTargetEnd = ParseEndTimeMinutes(endTime);
            origTargetDur = durationMinutes.GetValueOrDefault(0);
            if (origTargetDur <= 0 && origTargetEnd > origTargetStart) origTargetDur = origTargetEnd - origTargetStart;
            if (origTargetDur <= 0) origTargetDur = 60;
            if (origTargetEnd <= origTargetStart) origTargetEnd = origTargetStart + origTargetDur;
        }

        // 3. Operating Hours Validation
        var (openMins, closeMins) = GetGenreOperatingHours(
            candidate.Category ?? targetCategory ?? "Attractions",
            candidate.Name,
            candidate.OpeningTime,
            candidate.ClosingTime);

        // Closes before or at the activity's scheduled start time
        if (closeMins <= origTargetStart)
        {
            return new CandidateFeasibilityResult(
                false,
                $"This place closes at {FormatFriendlyTime(closeMins)} and cannot fit the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot.");
        }

        // Opens after or at the activity's scheduled end time
        if (openMins >= origTargetEnd)
        {
            return new CandidateFeasibilityResult(
                false,
                $"This place opens at {FormatFriendlyTime(openMins)} and cannot fit the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot.");
        }

        // 4. Travel Time from Previous Activity
        int prevEnd = -1;
        double? prevLat = null;
        double? prevLon = null;
        string? prevTitle = null;

        if (workingCopy != null && targetIdx > 0)
        {
            var pAct = workingCopy[targetIdx - 1];
            prevEnd = ParseTimeToMinutes(pAct.EndTime);
            prevLat = pAct.Latitude;
            prevLon = pAct.Longitude;
            prevTitle = pAct.Title;
        }
        else if (previousActivity != null)
        {
            prevEnd = ParseEndTimeMinutes(previousActivity.Time);
            prevLat = previousActivity.Latitude;
            prevLon = previousActivity.Longitude;
            prevTitle = previousActivity.Title;
        }

        int travelFromPrev = 0;
        if (prevLat.HasValue && prevLon.HasValue && candidate.Latitude.HasValue && candidate.Longitude.HasValue)
        {
            var route = await _roadRoutingService.ComputeRouteAsync(
                prevLat.Value, prevLon.Value,
                candidate.Latitude.Value, candidate.Longitude.Value,
                prevTitle ?? "Previous Activity", candidate.Name,
                cancellationToken);
            travelFromPrev = Math.Max(10, route.DurationMinutes);
        }
        else if (prevEnd > 0)
        {
            travelFromPrev = 15;
        }

        int earliestArrival = prevEnd > 0 ? (prevEnd + travelFromPrev) : origTargetStart;

        // If arrival from previous activity is past the entire slot
        if (earliestArrival >= origTargetEnd)
        {
            return new CandidateFeasibilityResult(
                false,
                $"Travel time from '{prevTitle ?? "previous activity"}' ({travelFromPrev} mins) prevents visiting '{candidate.Name}' within the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot.");
        }

        int candDur = candidate.EstimatedVisitDurationMinutes > 0 ? candidate.EstimatedVisitDurationMinutes : origTargetDur;
        if (candDur < 30) candDur = 30;

        int candStart = Math.Max(origTargetStart, earliestArrival);

        if (candStart < openMins)
        {
            candStart = openMins;
        }

        if (candStart >= origTargetEnd)
        {
            return new CandidateFeasibilityResult(
                false,
                $"This place opens at {FormatFriendlyTime(openMins)} and cannot fit the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot.");
        }

        int candEnd = candStart + candDur;

        // Closes before visit can finish
        if (candEnd > closeMins)
        {
            return new CandidateFeasibilityResult(
                false,
                $"This place closes at {FormatFriendlyTime(closeMins)} and cannot fit the current {FormatFriendlyTime(origTargetStart)}–{FormatFriendlyTime(origTargetEnd)} slot.");
        }

        // Day boundary cutoff (11:00 PM / 1380 mins)
        if (candEnd > 1380)
        {
            return new CandidateFeasibilityResult(
                false,
                $"Replacing with '{candidate.Name}' ends at {FormatFriendlyTime(candEnd)}, past the 11:00 PM cutoff.");
        }

        // 5. Travel Time to Next Activity and Conflict Validation
        int nextStart = -1;
        double? nextLat = null;
        double? nextLon = null;
        string? nextTitle = null;
        bool nextIsFixed = false;

        if (workingCopy != null && targetIdx >= 0 && targetIdx < workingCopy.Count - 1)
        {
            var nAct = workingCopy[targetIdx + 1];
            nextStart = ParseTimeToMinutes(nAct.StartTime);
            nextLat = nAct.Latitude;
            nextLon = nAct.Longitude;
            nextTitle = nAct.Title;
            nextIsFixed = nAct.IsFixed;
        }
        else if (nextActivity != null)
        {
            nextStart = ParseStartTimeMinutes(nextActivity.Time);
            nextLat = nextActivity.Latitude;
            nextLon = nextActivity.Longitude;
            nextTitle = nextActivity.Title;
            nextIsFixed = false;
        }

        int travelToNext = 0;
        if (candidate.Latitude.HasValue && candidate.Longitude.HasValue && nextLat.HasValue && nextLon.HasValue)
        {
            var route = await _roadRoutingService.ComputeRouteAsync(
                candidate.Latitude.Value, candidate.Longitude.Value,
                nextLat.Value, nextLon.Value,
                candidate.Name, nextTitle ?? "Next Activity",
                cancellationToken);
            travelToNext = Math.Max(10, route.DurationMinutes);
        }
        else if (nextStart > 0)
        {
            travelToNext = 15;
        }

        int arrivalAtNext = candEnd + travelToNext;

        // Fixed next activity conflict
        if (nextIsFixed && arrivalAtNext > nextStart)
        {
            return new CandidateFeasibilityResult(
                false,
                $"Replacing with '{candidate.Name}' conflicts with fixed activity '{nextTitle}' scheduled at {FormatFriendlyTime(nextStart)}.",
                candStart, candEnd, travelFromPrev, travelToNext);
        }

        // If workingCopy is available, simulate ripple shift
        if (workingCopy != null && targetIdx >= 0 && targetIdx < workingCopy.Count - 1)
        {
            int currentPrevEnd = candEnd;
            int currentTravel = travelToNext;

            for (int i = targetIdx + 1; i < workingCopy.Count; i++)
            {
                var currentAct = workingCopy[i];
                int actStart = ParseTimeToMinutes(currentAct.StartTime);
                int actDur = currentAct.DurationMinutes > 0 ? currentAct.DurationMinutes : 60;
                int minAllowed = currentPrevEnd + currentTravel;

                if (actStart < minAllowed)
                {
                    if (currentAct.IsFixed)
                    {
                        return new CandidateFeasibilityResult(
                            false,
                            $"Replacing with '{candidate.Name}' conflicts with fixed activity '{currentAct.Title}' scheduled at {currentAct.StartTime}.",
                            candStart, candEnd, travelFromPrev, travelToNext);
                    }

                    actStart = minAllowed;
                    int actEnd = actStart + actDur;

                    if (actEnd > 1380 && !OperatingHoursHelper.IsAllowedMidnightActivity(currentAct))
                    {
                        int compressMin = Math.Max(20, 1380 - actStart);
                        if (actStart + compressMin > 1380)
                        {
                            return new CandidateFeasibilityResult(
                                false,
                                $"Replacing with '{candidate.Name}' would push '{currentAct.Title}' past 11:00 PM.",
                                candStart, candEnd, travelFromPrev, travelToNext);
                        }
                    }

                    var (subOpen, subClose) = GetGenreOperatingHours(currentAct.Category, currentAct.Title, null, null);
                    if (actEnd > subClose && subClose < 1440)
                    {
                        if (actStart + 30 > subClose)
                        {
                            return new CandidateFeasibilityResult(
                                false,
                                $"Replacing with '{candidate.Name}' would push '{currentAct.Title}' past its closing time ({FormatFriendlyTime(subClose)}).",
                                candStart, candEnd, travelFromPrev, travelToNext);
                        }
                    }

                    currentPrevEnd = actEnd;
                    currentTravel = currentAct.TravelTimeMinutes > 0 ? currentAct.TravelTimeMinutes : 15;
                }
                else
                {
                    currentPrevEnd = ParseTimeToMinutes(currentAct.EndTime);
                    currentTravel = currentAct.TravelTimeMinutes > 0 ? currentAct.TravelTimeMinutes : 15;
                }
            }
        }
        else if (nextStart > 0 && arrivalAtNext > nextStart)
        {
            if (arrivalAtNext + 60 > 1380)
            {
                return new CandidateFeasibilityResult(
                    false,
                    $"Replacing with '{candidate.Name}' would push next activity past 11:00 PM.",
                    candStart, candEnd, travelFromPrev, travelToNext);
            }
        }

        return new CandidateFeasibilityResult(true, null, candStart, candEnd, travelFromPrev, travelToNext);
    }

    private static SemiAiActivityDto CloneActivity(SemiAiActivityDto a)
    {
        return new SemiAiActivityDto
        {
            Id = a.Id,
            Type = a.Type,
            PlaceId = a.PlaceId,
            Title = a.Title,
            Category = a.Category,
            StartTime = a.StartTime,
            EndTime = a.EndTime,
            DurationMinutes = a.DurationMinutes,
            TravelTimeMinutes = a.TravelTimeMinutes,
            IsEstimatedTravelTime = a.IsEstimatedTravelTime,
            TravelDistanceKm = a.TravelDistanceKm,
            Location = a.Location,
            Latitude = a.Latitude,
            Longitude = a.Longitude,
            Description = a.Description,
            ImageUrl = a.ImageUrl,
            IsFixed = a.IsFixed,
            BookingId = a.BookingId,
            Notes = a.Notes,
            RelatedActivityId = a.RelatedActivityId,
            IsAiAdded = a.IsAiAdded,
            IsNextDay = a.IsNextDay
        };
    }

    private static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6371.0;
        double dLat = (lat2 - lat1) * Math.PI / 180.0;
        double dLon = (lon2 - lon1) * Math.PI / 180.0;
        double a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                   Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                   Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        double c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return R * c;
    }
}
