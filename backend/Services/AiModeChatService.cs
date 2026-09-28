using System.Text.Json;
using System.Text.RegularExpressions;
using backend.Models.Dtos;

namespace backend.Services;

public class AiModeChatService : IAiModeChatService
{
    private readonly IAiCompletionProvider _aiProvider;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly AiModeChatPromptBuilder _promptBuilder;
    private readonly ILogger<AiModeChatService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public AiModeChatService(
        IAiCompletionProvider aiProvider,
        IPlaceDiscoveryService placeDiscoveryService,
        AiModeChatPromptBuilder promptBuilder,
        ILogger<AiModeChatService> logger)
    {
        _aiProvider = aiProvider;
        _placeDiscoveryService = placeDiscoveryService;
        _promptBuilder = promptBuilder;
        _logger = logger;
    }

    public async Task<AiModeChatResponse> ProcessChatTurnAsync(
        AiModeChatRequest request,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Message))
        {
            throw new ArgumentException("User message cannot be empty.");
        }

        request.CurrentProfile ??= new AiModeTripProfileDto();
        request.ConversationHistory ??= new List<AiChatMessageDto>();

        // 1. Build Prompts and Query Gemini
        var systemPrompt = _promptBuilder.BuildSystemPrompt();
        var userPrompt = _promptBuilder.BuildUserPrompt(request);

        _logger.LogInformation("Processing AI Mode conversational turn for user message: '{Message}'", request.Message);

        string rawResponse;
        if (_aiProvider.IsConfigured)
        {
            rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);
        }
        else
        {
            _logger.LogWarning("AI Provider is not configured. Using rule-based fallback response.");
            rawResponse = GenerateFallbackJson(request);
        }

        // 2. Parse Gemini JSON Output
        var parsed = ParseGeminiOutput(rawResponse, request);

        // 3. Handle destination rejection & apply Extracted Patch
        var userMsg = (request.Message ?? string.Empty).Trim();
        var patch = parsed.ExtractedPatch ?? new AiChatTripProfilePatchDto();

        // Extra robustness for preset single-word or short answers
        if (string.IsNullOrWhiteSpace(patch.TravellerType))
        {
            if (userMsg.Equals("Solo", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("solo", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("alone", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("by myself", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("just me", StringComparison.OrdinalIgnoreCase))
            {
                patch.TravellerType = "Solo";
                if (!patch.TravellerCount.HasValue) patch.TravellerCount = 1;
            }
            else if (userMsg.Equals("Couple", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("couple", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my wife", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my husband", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my partner", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my girlfriend", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my boyfriend", StringComparison.OrdinalIgnoreCase))
            {
                patch.TravellerType = "Couple";
                if (!patch.TravellerCount.HasValue) patch.TravellerCount = 2;
            }
            else if (userMsg.Equals("Family", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("family", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with kids", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with my kids", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with children", StringComparison.OrdinalIgnoreCase))
            {
                patch.TravellerType = "Family";
            }
            else if (userMsg.Equals("Friends", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("friends", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("with friends", StringComparison.OrdinalIgnoreCase) || userMsg.Contains("buddies", StringComparison.OrdinalIgnoreCase))
            {
                patch.TravellerType = "Friends";
            }
            else if (userMsg.Equals("Other", StringComparison.OrdinalIgnoreCase))
            {
                patch.TravellerType = "Other";
            }
        }

        // Check for exact YYYY-MM-DD date range: e.g. "2026-10-10 to 2026-10-14" or "2026-10-10 - 2026-10-14"
        var dateRangeMatch = System.Text.RegularExpressions.Regex.Match(
            userMsg,
            @"(\d{4}-\d{2}-\d{2})\s*(?:to|–|-)\s*(\d{4}-\d{2}-\d{2})",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);

        if (dateRangeMatch.Success)
        {
            var sStr = dateRangeMatch.Groups[1].Value;
            var eStr = dateRangeMatch.Groups[2].Value;
            if (DateTime.TryParse(sStr, out var sD) && DateTime.TryParse(eStr, out var eD) && eD >= sD)
            {
                patch.StartDate = sStr;
                patch.EndDate = eStr;
                patch.NumberOfDays = (int)(eD - sD).TotalDays + 1;
            }
        }

        // Check for number of days: e.g. "5 days" or "3 days"
        if (!patch.NumberOfDays.HasValue || patch.NumberOfDays.Value <= 0)
        {
            var matchDays = System.Text.RegularExpressions.Regex.Match(userMsg, @"\b(\d+)\s*days?\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (matchDays.Success && int.TryParse(matchDays.Groups[1].Value, out int d) && d > 0 && d <= 60)
            {
                patch.NumberOfDays = d;
            }
        }

        // Auto-calculate numberOfDays from startDate and endDate if provided
        if ((!patch.NumberOfDays.HasValue || patch.NumberOfDays.Value <= 0) &&
            !string.IsNullOrWhiteSpace(patch.StartDate) &&
            !string.IsNullOrWhiteSpace(patch.EndDate) &&
            DateTime.TryParse(patch.StartDate, out var parsedStart) &&
            DateTime.TryParse(patch.EndDate, out var parsedEnd) &&
            parsedEnd >= parsedStart)
        {
            patch.NumberOfDays = (int)(parsedEnd - parsedStart).TotalDays + 1;
        }

        bool userRejectsDestination = !string.IsNullOrWhiteSpace(request.CurrentProfile.Destination) &&
            (patch.ClearDestination == true ||
             userMsg.Contains("don't want", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("dont want", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("not " + request.CurrentProfile.Destination, StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("another city", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("different city", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("change destination", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("somewhere else", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("instead of " + request.CurrentProfile.Destination, StringComparison.OrdinalIgnoreCase));

        if (userRejectsDestination)
        {
            if (string.IsNullOrWhiteSpace(patch.Destination) ||
                string.Equals(patch.Destination, request.CurrentProfile.Destination, StringComparison.OrdinalIgnoreCase))
            {
                patch.ClearDestination = true;
                patch.Destination = null;
            }
            parsed.CandidateAttractions?.Clear();
        }

        var updatedProfile = MergeProfile(request.CurrentProfile, patch);

        // 4. Grounded Suggestions Engine
        var suggestions = await GenerateGroundedSuggestionsAsync(parsed, updatedProfile, userMsg, userRejectsDestination, request, cancellationToken);

        // 5. Calculate Readiness & Blueprint Summary
        var (isReady, missingFields, score, summary) = CalculateReadiness(updatedProfile);

        // If ready, ensure "🚀 Build Plan" action is present
        if (isReady && !suggestions.Any(s => s.Value == "action:build_itinerary"))
        {
            suggestions.Insert(0, new AiChatSuggestionDto
            {
                Id = "action-build",
                Label = "🚀 Build Plan",
                Value = "action:build_itinerary",
                Type = "action",
                Category = "action"
            });
        }

        // 6. Determine PlanningStage, CurrentQuestion, and RemainingOptionalTopics
        var (currentQuestion, stage, remainingTopics) = DeterminePlanningStageAndQuestion(
            parsed, updatedProfile, suggestions, isReady, missingFields, patch, userMsg);

        // 7. Ensure Rule 7 READY text is present in Reply when isReady is true
        const string ReadyMessage = "I have enough to build your trip. You can build it now, or add preferences for a more personalized itinerary.";
        string finalReply = parsed.Reply ?? string.Empty;
        if (isReady && !finalReply.Contains("enough to build", StringComparison.OrdinalIgnoreCase))
        {
            finalReply = string.IsNullOrWhiteSpace(finalReply)
                ? ReadyMessage
                : $"{finalReply.Trim()} {ReadyMessage}";
        }

        return new AiModeChatResponse
        {
            Reply = finalReply,
            FollowUpQuestion = parsed.FollowUpQuestion,
            CurrentQuestion = currentQuestion,
            PlanningStage = stage,
            RemainingOptionalTopics = remainingTopics,
            UpdatedProfile = updatedProfile,
            ExtractedPatch = patch,
            Suggestions = suggestions,
            IsReadyToBuild = isReady,
            MissingFields = missingFields,
            ReadinessScore = score,
            BlueprintSummary = summary
        };
    }

    private async Task<List<AiChatSuggestionDto>> GenerateGroundedSuggestionsAsync(
        GeminiChatTurnOutput parsed,
        AiModeTripProfileDto profile,
        string userMsg,
        bool userRejectsDestination,
        AiModeChatRequest request,
        CancellationToken cancellationToken)
    {
        var suggestions = new List<AiChatSuggestionDto>();

        // Gather all previously suggested destinations for deduplication
        var previouslySuggested = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (request.SuggestedDestinations != null)
        {
            foreach (var d in request.SuggestedDestinations)
            {
                if (!string.IsNullOrWhiteSpace(d)) previouslySuggested.Add(d.Trim());
            }
        }
        if (request.ConversationHistory != null)
        {
            foreach (var turn in request.ConversationHistory)
            {
                if (turn.Suggestions != null)
                {
                    foreach (var s in turn.Suggestions)
                    {
                        if (string.Equals(s.Category, "destination", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(s.Value))
                        {
                            previouslySuggested.Add(s.Value.Trim());
                        }
                    }
                }
            }
        }

        // A. Grounded Destination Suggestions
        // Only return destination cards when:
        // 1. User explicitly asks for destination ideas / suggestions / where to go / more options, OR
        // 2. Destination is not yet selected, OR
        // 3. User rejects current destination
        var trimmedMsg = userMsg.Trim();
        bool isMoreRequest =
            trimmedMsg.Equals("more", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Equals("show more", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Equals("more options", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Equals("other options", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Equals("any other options?", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Equals("any other options", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Contains("show me more", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Contains("any other", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Contains("other suggestions", StringComparison.OrdinalIgnoreCase) ||
            trimmedMsg.Contains("give me more", StringComparison.OrdinalIgnoreCase);

        bool userAsksForDestinations =
            string.IsNullOrWhiteSpace(profile.Destination) ||
            userRejectsDestination ||
            isMoreRequest ||
            userMsg.Contains("suggest", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("recommend", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where should", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where can", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where to go", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("ideas", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("destination", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("options", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("countries", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("country", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("cities", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("city", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("asia", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("asian", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("europe", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("beach", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("places to visit", StringComparison.OrdinalIgnoreCase);

        if (userAsksForDestinations)
        {
            var candidates = parsed.CandidateDestinations != null
                ? new List<string>(parsed.CandidateDestinations)
                : new List<string>();

            // Filter out already suggested destinations
            var unseenCandidates = candidates
                .Where(c => !string.IsNullOrWhiteSpace(c) && !previouslySuggested.Contains(c.Trim()))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            // If we have fewer than 6 unseen candidates, supplement from curated pools matching query context
            if (unseenCandidates.Count < 6)
            {
                List<string> fallbackPool;
                var lowerMsg = userMsg.ToLowerInvariant();
                if (lowerMsg.Contains("asia") || lowerMsg.Contains("asian"))
                {
                    fallbackPool = new List<string> { "Tokyo", "Bali", "Singapore", "Bangkok", "Seoul", "Hanoi", "Kuala Lumpur", "Phuket", "Taipei", "Maldives", "Sri Lanka", "Siem Reap", "Kyoto" };
                }
                else if (lowerMsg.Contains("beach") || lowerMsg.Contains("coastal") || lowerMsg.Contains("island"))
                {
                    fallbackPool = new List<string> { "Bali", "Goa", "Phuket", "Maldives", "Boracay", "Santorini", "Da Nang" };
                }
                else if (lowerMsg.Contains("europe") || lowerMsg.Contains("european"))
                {
                    fallbackPool = new List<string> { "Paris", "Rome", "London", "Santorini", "Switzerland", "Barcelona", "Amsterdam" };
                }
                else
                {
                    fallbackPool = new List<string> { "Tokyo", "Paris", "Bali", "Rome", "Goa", "London", "Bangkok", "Singapore", "Dubai", "New York" };
                }

                foreach (var item in fallbackPool)
                {
                    if (!unseenCandidates.Contains(item, StringComparer.OrdinalIgnoreCase) && !previouslySuggested.Contains(item))
                    {
                        unseenCandidates.Add(item);
                    }
                    if (unseenCandidates.Count >= 8) break;
                }
            }

            foreach (var destQuery in unseenCandidates.Take(8))
            {
                if (string.IsNullOrWhiteSpace(destQuery)) continue;
                try
                {
                    var anchor = await _placeDiscoveryService.ResolveDestinationAnchorAsync(destQuery, 3, cancellationToken);
                    if (anchor != null && !string.IsNullOrWhiteSpace(anchor.DestinationName))
                    {
                        if (suggestions.Any(s => string.Equals(s.Value, anchor.DestinationName, StringComparison.OrdinalIgnoreCase)))
                        {
                            continue;
                        }

                        var photoUrl = anchor.ImageUrl;
                        if (string.IsNullOrWhiteSpace(photoUrl))
                        {
                            photoUrl = PlaceDiscoveryService.ResolveCuratedDestinationImage(anchor.DestinationName);
                        }

                        suggestions.Add(new AiChatSuggestionDto
                        {
                            Id = $"dest-{Guid.NewGuid():N}",
                            Label = $"📍 {anchor.DestinationName}",
                            Value = anchor.DestinationName,
                            Type = "card",
                            Category = "destination",
                            Subtitle = anchor.DisplayName,
                            ImageUrl = photoUrl,
                            Badge = "Verified Destination",
                            Payload = new Dictionary<string, object>
                            {
                                { "destination", anchor.DestinationName },
                                { "latitude", anchor.Latitude },
                                { "longitude", anchor.Longitude }
                            }
                        });
                        previouslySuggested.Add(anchor.DestinationName);
                    }
                    else
                    {
                        _logger.LogInformation("Discarded unverified destination suggestion: '{Dest}'", destQuery);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to resolve destination anchor for '{Dest}'", destQuery);
                }
            }

            if (suggestions.Count(s => s.Category == "destination" && s.Type == "card") >= 4)
            {
                suggestions.Add(new AiChatSuggestionDto
                {
                    Id = $"chip-more-dest-{Guid.NewGuid():N}",
                    Label = "More options",
                    Value = "Show me more options",
                    Type = "action",
                    Category = "action"
                });
            }
        }

        // B. Grounded Attraction Suggestions
        // Show attraction/place cards ONLY when:
        // 1. The user explicitly asks for attractions/places/sights, or
        // 2. The user asks something like "what can I visit there?"
        // Under no circumstances show attraction cards if user is answering duration/travellers/budget,
        // or if destination was rejected.
        bool userAsksForAttractions =
            !userRejectsDestination &&
            (userMsg.Contains("attraction", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("sights", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("sightseeing", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("visit", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("places", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("what can i", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("what to do", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("what to see", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("things to do", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("explore", StringComparison.OrdinalIgnoreCase) ||
             userMsg.Contains("landmarks", StringComparison.OrdinalIgnoreCase));

        if (!string.IsNullOrWhiteSpace(profile.Destination) &&
            !userRejectsDestination &&
            userAsksForAttractions &&
            parsed.CandidateAttractions != null &&
            parsed.CandidateAttractions.Count > 0)
        {
            try
            {
                var candidatePlaces = await _placeDiscoveryService.DiscoverCandidatePlacesAsync(profile, cancellationToken);
                if (candidatePlaces != null && candidatePlaces.Count > 0)
                {
                    var existingMustVisits = new HashSet<string>(profile.MustVisitPlaces, StringComparer.OrdinalIgnoreCase);

                    // Strictly filter to genuine attractions (exclude hotels, accommodations, restaurants, cafes, retail)
                    var attractionPool = candidatePlaces
                        .Where(c => IsValidAttractionCandidate(c) && !existingMustVisits.Contains(c.Name))
                        .ToList();

                    var matchedCandidates = new List<CandidatePlaceDto>();

                    foreach (var targetName in parsed.CandidateAttractions)
                    {
                        var match = attractionPool.FirstOrDefault(c =>
                            c.Name.Contains(targetName, StringComparison.OrdinalIgnoreCase) ||
                            targetName.Contains(c.Name, StringComparison.OrdinalIgnoreCase));
                        if (match != null && !matchedCandidates.Any(m => m.Id == match.Id))
                        {
                            matchedCandidates.Add(match);
                        }
                    }

                    // Fallback to top rated/relevant verified attractions if specific matches were fewer
                    if (matchedCandidates.Count < 3)
                    {
                        var additional = attractionPool
                            .Where(c => !matchedCandidates.Any(m => m.Id == c.Id))
                            .OrderByDescending(c => c.Rating)
                            .Take(3 - matchedCandidates.Count);
                        matchedCandidates.AddRange(additional);
                    }

                    foreach (var spot in matchedCandidates.Take(3))
                    {
                        suggestions.Add(new AiChatSuggestionDto
                        {
                            Id = $"place-{spot.Id}",
                            Label = spot.Name,
                            Value = spot.Name,
                            Type = "card",
                            Category = "place",
                            Subtitle = !string.IsNullOrWhiteSpace(spot.Location) ? spot.Location : spot.Category,
                            ImageUrl = spot.ImageUrl,
                            Rating = spot.Rating > 0 ? spot.Rating : null,
                            Badge = spot.Category,
                            Payload = new Dictionary<string, object>
                            {
                                { "mustVisitPlace", spot.Name },
                                { "placeId", spot.Id },
                                { "latitude", spot.Latitude ?? 0.0 },
                                { "longitude", spot.Longitude ?? 0.0 }
                            }
                        });
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to discover verified attractions for '{Dest}'", profile.Destination);
            }
        }

        // C. Contextual Chips & Actions
        if (parsed.SuggestedChips != null && parsed.SuggestedChips.Count > 0)
        {
            bool hasDestCards = suggestions.Any(s => s.Category == "destination" && s.Type == "card");
            foreach (var chip in parsed.SuggestedChips)
            {
                // Avoid redundant raw destination text chips when rich destination cards already exist
                if (hasDestCards && string.Equals(chip.Category, "destination", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                var isAction = chip.Value != null && chip.Value.StartsWith("action:");
                suggestions.Add(new AiChatSuggestionDto
                {
                    Id = $"chip-{Guid.NewGuid():N}",
                    Label = chip.Label,
                    Value = chip.Value ?? chip.Label,
                    Type = isAction ? "action" : "chip",
                    Category = chip.Category
                });
            }
        }

        return suggestions;
    }

    public static AiModeTripProfileDto MergeProfile(AiModeTripProfileDto current, AiChatTripProfilePatchDto patch)
    {
        string? dest = current.Destination;
        if (patch.ClearDestination == true || patch.Destination == "" || patch.Destination == "CLEAR")
        {
            dest = null;
        }
        else if (!string.IsNullOrWhiteSpace(patch.Destination))
        {
            dest = patch.Destination.Trim();
        }

        var updated = new AiModeTripProfileDto
        {
            Destination = dest,
            StartDate = !string.IsNullOrWhiteSpace(patch.StartDate) ? patch.StartDate.Trim() : current.StartDate,
            EndDate = !string.IsNullOrWhiteSpace(patch.EndDate) ? patch.EndDate.Trim() : current.EndDate,
            NumberOfDays = patch.NumberOfDays.HasValue && patch.NumberOfDays.Value > 0 ? patch.NumberOfDays.Value : current.NumberOfDays,
            TravellerCount = patch.TravellerCount.HasValue && patch.TravellerCount.Value > 0 ? patch.TravellerCount.Value : current.TravellerCount,
            TravellerType = !string.IsNullOrWhiteSpace(patch.TravellerType) ? patch.TravellerType.Trim() : current.TravellerType,
            AdultsCount = patch.AdultsCount.HasValue && patch.AdultsCount.Value > 0 ? patch.AdultsCount.Value : current.AdultsCount,
            ChildrenCount = patch.ChildrenCount.HasValue ? patch.ChildrenCount.Value : current.ChildrenCount,
            Pace = !string.IsNullOrWhiteSpace(patch.Pace) ? patch.Pace.Trim() : current.Pace,
            Budget = !string.IsNullOrWhiteSpace(patch.Budget) ? patch.Budget.Trim() : current.Budget,
            SpecialRequirements = !string.IsNullOrWhiteSpace(patch.SpecialRequirements) ? patch.SpecialRequirements.Trim() : current.SpecialRequirements,
            TargetPlacesPerDay = current.TargetPlacesPerDay,
            PreferredStartTime = current.PreferredStartTime,
            PreferredEndTime = current.PreferredEndTime,
            FreeTimePreference = current.FreeTimePreference,
        };

        // Auto-compute NumberOfDays if dates provided
        if ((updated.NumberOfDays <= 0 || (patch.StartDate != null && patch.EndDate != null)) &&
            !string.IsNullOrWhiteSpace(updated.StartDate) &&
            !string.IsNullOrWhiteSpace(updated.EndDate) &&
            DateTime.TryParse(updated.StartDate, out var s) &&
            DateTime.TryParse(updated.EndDate, out var e) &&
            e >= s)
        {
            updated.NumberOfDays = (e - s).Days + 1;
        }

        // Default traveller count for Couple or Solo if not explicitly set
        if (string.Equals(updated.TravellerType, "Couple", StringComparison.OrdinalIgnoreCase) && updated.TravellerCount <= 1)
        {
            updated.TravellerCount = 2;
        }
        else if (string.Equals(updated.TravellerType, "Solo", StringComparison.OrdinalIgnoreCase))
        {
            updated.TravellerCount = 1;
        }

        // If destination changed or was cleared, reset mustVisitPlaces
        if (!string.Equals(dest, current.Destination, StringComparison.OrdinalIgnoreCase))
        {
            updated.MustVisitPlaces = patch.MustVisitPlaces != null && patch.MustVisitPlaces.Count > 0
                ? MergeStringLists(new List<string>(), patch.MustVisitPlaces)
                : new List<string>();
        }
        else
        {
            updated.MustVisitPlaces = MergeStringLists(current.MustVisitPlaces, patch.MustVisitPlaces);
        }

        // Merge lists with distinct preservation
        updated.TravelStyle = MergeStringLists(current.TravelStyle, patch.TravelStyle);
        updated.Interests = MergeStringLists(current.Interests, patch.Interests);
        updated.ThingsToAvoid = MergeStringLists(current.ThingsToAvoid, patch.ThingsToAvoid);
        updated.DietaryPreferences = MergeStringLists(current.DietaryPreferences, patch.DietaryPreferences);
        updated.DiningStyles = MergeStringLists(current.DiningStyles, patch.DiningStyles);

        return updated;
    }

    public static (bool IsReady, List<string> MissingFields, int Score, string Summary) CalculateReadiness(AiModeTripProfileDto profile)
    {
        var missing = new List<string>();
        bool hasDestination = !string.IsNullOrWhiteSpace(profile.Destination);
        if (!hasDestination) missing.Add("Destination");

        bool hasDatesOrDays = profile.NumberOfDays > 0 ||
            (!string.IsNullOrWhiteSpace(profile.StartDate) && !string.IsNullOrWhiteSpace(profile.EndDate));
        if (!hasDatesOrDays) missing.Add("Dates or Duration");

        bool hasTravellerType = !string.IsNullOrWhiteSpace(profile.TravellerType);
        if (!hasTravellerType) missing.Add("Traveller Type");

        bool isReady = hasDestination && hasDatesOrDays && hasTravellerType;

        // Exactly 3 required fields for demo/planning readiness:
        // When all 3 are present, score is 100% and missing is strictly empty!
        // Budget, pace, style, interests, exact count are strictly optional and never block readiness.
        int score;
        if (isReady)
        {
            score = 100;
            missing.Clear();
        }
        else
        {
            int count = (hasDestination ? 1 : 0) + (hasDatesOrDays ? 1 : 0) + (hasTravellerType ? 1 : 0);
            score = count switch
            {
                2 => 67,
                1 => 34,
                _ => 0
            };
        }

        // Summary line
        var parts = new List<string>();
        if (hasDestination) parts.Add(profile.Destination);
        if (profile.NumberOfDays > 0) parts.Add($"{profile.NumberOfDays} Days");
        else if (!string.IsNullOrWhiteSpace(profile.StartDate) && !string.IsNullOrWhiteSpace(profile.EndDate)) parts.Add($"{profile.StartDate} – {profile.EndDate}");
        if (hasTravellerType) parts.Add(profile.TravellerType);
        else if (profile.TravellerCount > 0) parts.Add($"{profile.TravellerCount} {(profile.TravellerCount == 1 ? "Traveller" : "Travellers")}");
        if (profile.TravelStyle != null && profile.TravelStyle.Count > 0) parts.Add(string.Join(", ", profile.TravelStyle.Take(2)));

        string summary = parts.Count > 0 ? string.Join(" • ", parts) : "Planning your trip...";

        return (isReady, missing, score, summary);
    }

    public static List<string> ComputeRemainingOptionalTopics(AiModeTripProfileDto profile)
    {
        var remaining = new List<string>();

        bool hasFood = (profile.DietaryPreferences != null && profile.DietaryPreferences.Count > 0) ||
                       (profile.DiningStyles != null && profile.DiningStyles.Count > 0);
        if (!hasFood) remaining.Add("food");

        bool hasVibe = (profile.TravelStyle != null && profile.TravelStyle.Count > 0) ||
                       (profile.Interests != null && profile.Interests.Count > 0);
        if (!hasVibe) remaining.Add("vibe");

        bool hasPace = !string.IsNullOrWhiteSpace(profile.Pace);
        if (!hasPace) remaining.Add("pace");

        bool hasMustVisit = profile.MustVisitPlaces != null && profile.MustVisitPlaces.Count > 0;
        if (!hasMustVisit) remaining.Add("must_visit");

        bool hasAvoid = profile.ThingsToAvoid != null && profile.ThingsToAvoid.Count > 0;
        if (!hasAvoid) remaining.Add("avoid");

        bool hasBudget = !string.IsNullOrWhiteSpace(profile.Budget);
        if (!hasBudget) remaining.Add("budget");

        bool hasTravellerCount = profile.AdultsCount.HasValue ||
                                 profile.ChildrenCount.HasValue ||
                                 string.Equals(profile.TravellerType, "Solo", StringComparison.OrdinalIgnoreCase) ||
                                 string.Equals(profile.TravellerType, "Couple", StringComparison.OrdinalIgnoreCase) ||
                                 (profile.TravellerCount > 1 && !string.Equals(profile.TravellerType, "Couple", StringComparison.OrdinalIgnoreCase));
        if (!hasTravellerCount) remaining.Add("traveller_count");

        return remaining;
    }

    public static (AiPlannerCurrentQuestionDto? CurrentQuestion, string PlanningStage, List<string> RemainingOptionalTopics) DeterminePlanningStageAndQuestion(
        GeminiChatTurnOutput parsed,
        AiModeTripProfileDto profile,
        List<AiChatSuggestionDto> suggestions,
        bool isReady,
        List<string> missingFields,
        AiChatTripProfilePatchDto patch,
        string userMsg = "")
    {
        var remainingTopics = ComputeRemainingOptionalTopics(profile);

        // 1. Missing Destination
        if (string.IsNullOrWhiteSpace(profile.Destination))
        {
            var seenDestValues = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var destSuggestions = new List<AiPlannerQuestionOptionDto>();

            foreach (var s in suggestions.Where(s => s.Category == "destination" && s.Type == "card"))
            {
                var val = !string.IsNullOrWhiteSpace(s.Value) ? s.Value.Trim() : s.Label.Trim();
                if (val.StartsWith("action:", StringComparison.OrdinalIgnoreCase)) continue;
                if (!seenDestValues.Add(val)) continue;

                var photo = s.ImageUrl;
                if (string.IsNullOrWhiteSpace(photo))
                {
                    photo = PlaceDiscoveryService.ResolveCuratedDestinationImage(val);
                }

                destSuggestions.Add(new AiPlannerQuestionOptionDto
                {
                    Label = s.Label,
                    Value = val,
                    Category = "destination",
                    ImageUrl = photo
                });
            }

            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "destination",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Where would you like to travel?",
                Type = destSuggestions.Count > 0 ? "destination_cards" : "text",
                Options = destSuggestions,
                Required = true
            };

            return (q, "DESTINATION", remainingTopics);
        }

        // 2. Missing Dates or Duration
        bool hasDatesOrDays = profile.NumberOfDays > 0 ||
            (!string.IsNullOrWhiteSpace(profile.StartDate) && !string.IsNullOrWhiteSpace(profile.EndDate));

        if (!hasDatesOrDays)
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "duration",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "How long would you like to travel? You can pick exact dates or choose a number of days.",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Select Dates", Value = "action:open_calendar", Category = "dates", Icon = "calendar-outline" },
                    new() { Label = "3 days", Value = "3 days", Category = "duration", Icon = "time-outline" },
                    new() { Label = "5 days", Value = "5 days", Category = "duration", Icon = "time-outline" },
                    new() { Label = "7 days", Value = "7 days", Category = "duration", Icon = "time-outline" }
                },
                Required = true
            };

            return (q, "ESSENTIALS", remainingTopics);
        }

        // 3. Missing Traveller Type
        if (string.IsNullOrWhiteSpace(profile.TravellerType))
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "traveller_type",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Who will be travelling on this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Solo", Value = "Solo", Category = "traveller_type", Icon = "person-outline" },
                    new() { Label = "Couple", Value = "Couple", Category = "traveller_type", Icon = "heart-outline" },
                    new() { Label = "Family", Value = "Family", Category = "traveller_type", Icon = "people-outline" },
                    new() { Label = "Friends", Value = "Friends", Category = "traveller_type", Icon = "people-outline" },
                    new() { Label = "Other", Value = "Other", Category = "traveller_type", Icon = "sparkles-outline" }
                },
                Required = true
            };

            return (q, "ESSENTIALS", remainingTopics);
        }

        // 4. All 3 Essentials Complete -> READY (currentQuestion is null by default!)
        // Optional questions are ONLY opened if the user explicitly requested a specific topic.
        AiPlannerCurrentQuestionDto? optionalQ = null;
        string stage = "READY";

        string lowerMsg = (userMsg ?? string.Empty).ToLowerInvariant();
        string lowerFollowUp = (parsed.FollowUpQuestion ?? string.Empty).ToLowerInvariant();

        // Differentiate general attraction discovery vs explicit must-visit personalization
        bool isGeneralAttractionQuery = lowerMsg.Contains("what can i visit") ||
                                       lowerMsg.Contains("what to visit") ||
                                       lowerMsg.Contains("places to visit") ||
                                       lowerMsg.Contains("things to do") ||
                                       lowerMsg.Contains("what is there to do") ||
                                       lowerMsg.Contains("show me sights") ||
                                       lowerMsg.Contains("attractions in");

        // Track whether user just answered a personalization field in this turn
        bool justAnsweredFood = (patch.DietaryPreferences != null && patch.DietaryPreferences.Count > 0) || (patch.DiningStyles != null && patch.DiningStyles.Count > 0);
        bool justAnsweredVibe = (patch.TravelStyle != null && patch.TravelStyle.Count > 0) || (patch.Interests != null && patch.Interests.Count > 0);
        bool justAnsweredPace = !string.IsNullOrWhiteSpace(patch.Pace);
        bool justAnsweredBudget = !string.IsNullOrWhiteSpace(patch.Budget);
        bool justAnsweredAvoid = patch.ThingsToAvoid != null && patch.ThingsToAvoid.Count > 0;
        bool justAnsweredMustVisit = patch.MustVisitPlaces != null && patch.MustVisitPlaces.Count > 0;
        bool justAnsweredTravellerCount = patch.AdultsCount.HasValue || patch.ChildrenCount.HasValue || patch.TravellerCount > 0;

        // Explicit optional personalization requests (ask if user requested it and did not just answer it)
        bool asksFood = !justAnsweredFood && (lowerMsg.Contains("food") || lowerMsg.Contains("dining") || lowerMsg.Contains("diet") || lowerMsg.Contains("eat") || lowerFollowUp.Contains("food") || lowerFollowUp.Contains("dining"));
        bool asksVibe = !justAnsweredVibe && (lowerMsg.Contains("vibe") || lowerMsg.Contains("travel style") || lowerMsg.Contains("interest") || lowerMsg.Contains("activities") || lowerFollowUp.Contains("vibe") || lowerFollowUp.Contains("travel style"));
        bool asksPace = !justAnsweredPace && (lowerMsg.Contains("pace") || lowerMsg.Contains("speed") || lowerFollowUp.Contains("pace"));
        bool asksBudget = !justAnsweredBudget && (lowerMsg.Contains("budget") || lowerMsg.Contains("cost") || lowerMsg.Contains("spend") || lowerMsg.Contains("luxury") || lowerFollowUp.Contains("budget"));
        bool asksAvoid = !justAnsweredAvoid && (lowerMsg.Contains("avoid") || lowerMsg.Contains("exclude") || lowerFollowUp.Contains("avoid"));
        bool asksTravellerCount = !justAnsweredTravellerCount && (lowerMsg.Contains("traveller count") || lowerMsg.Contains("number of travellers") || lowerMsg.Contains("how many people") || lowerFollowUp.Contains("how many travellers"));
        bool asksMustVisit = !justAnsweredMustVisit && (lowerMsg.Contains("must-visit") || lowerMsg.Contains("must visit") || lowerFollowUp.Contains("must-visit")) && !isGeneralAttractionQuery;

        if (isGeneralAttractionQuery)
        {
            // General attraction discovery: do NOT set must_visit optional question; keep optionalQ = null
            stage = "READY";
            optionalQ = null;
        }
        else if (asksFood)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "food",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What kind of food experience or dietary preferences do you have?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Vegetarian", Value = "Vegetarian", Category = "food", Icon = "leaf" },
                    new() { Label = "Vegan", Value = "Vegan", Category = "food", Icon = "leaf" },
                    new() { Label = "Halal", Value = "Halal", Category = "food", Icon = "checkmark-circle" },
                    new() { Label = "Local Street Food", Value = "Street Food", Category = "food", Icon = "restaurant" },
                    new() { Label = "Fine Dining", Value = "Fine Dining", Category = "food", Icon = "wine" },
                    new() { Label = "No Restrictions", Value = "No Restrictions", Category = "food", Icon = "happy" }
                },
                Required = false
            };
        }
        else if (asksVibe)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "vibe",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What travel style or vibe fits you best?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Beaches & Coastal", Value = "Beaches & Coastal", Category = "vibe", Icon = "sunny" },
                    new() { Label = "Heritage & Culture", Value = "Heritage & History", Category = "vibe", Icon = "business" },
                    new() { Label = "Nature & Scenic", Value = "Nature & Outdoors", Category = "vibe", Icon = "leaf" },
                    new() { Label = "Food & Culinary", Value = "Food & Culture", Category = "vibe", Icon = "restaurant" },
                    new() { Label = "Adventure & Sports", Value = "Adventure & Sports", Category = "vibe", Icon = "bicycle" }
                },
                Required = false
            };
        }
        else if (asksPace)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "pace",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What pace would you prefer for this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Relaxed", Value = "Relaxed", Category = "pace", Icon = "cafe" },
                    new() { Label = "Balanced", Value = "Balanced", Category = "pace", Icon = "compass" },
                    new() { Label = "Fast-Paced / Packed", Value = "Packed", Category = "pace", Icon = "flash" }
                },
                Required = false
            };
        }
        else if (asksBudget)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "budget",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What budget level do you have in mind?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Budget", Value = "Budget", Category = "budget", Icon = "cash-outline" },
                    new() { Label = "Moderate", Value = "Moderate", Category = "budget", Icon = "wallet-outline" },
                    new() { Label = "Premium", Value = "Premium", Category = "budget", Icon = "ribbon-outline" },
                    new() { Label = "Luxury", Value = "Luxury", Category = "budget", Icon = "diamond-outline" }
                },
                Required = false
            };
        }
        else if (asksAvoid)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "avoid",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Is there anything you prefer to avoid during your trip?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Crowded Places", Value = "Crowded places", Category = "avoid", Icon = "people-outline" },
                    new() { Label = "Long Drives", Value = "Long drives", Category = "avoid", Icon = "car-outline" },
                    new() { Label = "Late Nights", Value = "Late nights", Category = "avoid", Icon = "moon-outline" },
                    new() { Label = "Spicy Food", Value = "Spicy food", Category = "avoid", Icon = "flame-outline" }
                },
                Required = false
            };
        }
        else if (asksTravellerCount)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "traveller_count",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Exactly how many people will be travelling?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "2 Travellers", Value = "2 travellers", Category = "traveller_count", Icon = "people" },
                    new() { Label = "3 Travellers", Value = "3 travellers", Category = "traveller_count", Icon = "people" },
                    new() { Label = "4 Travellers", Value = "4 travellers", Category = "traveller_count", Icon = "people" },
                    new() { Label = "5+ Travellers", Value = "5 travellers", Category = "traveller_count", Icon = "people" }
                },
                Required = false
            };
        }
        else if (asksMustVisit && suggestions.Any(s => (s.Type == "card" || s.Type == "place") && (s.Category == "place" || s.Category == "attraction")))
        {
            stage = "PERSONALIZING";
            var seenPlaceValues = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var placeOptions = new List<AiPlannerQuestionOptionDto>();

            foreach (var s in suggestions.Where(s => (s.Type == "card" || s.Type == "place") && (s.Category == "place" || s.Category == "attraction")))
            {
                var val = !string.IsNullOrWhiteSpace(s.Value) ? s.Value.Trim() : s.Label.Trim();
                if (val.StartsWith("action:", StringComparison.OrdinalIgnoreCase)) continue;
                if (!seenPlaceValues.Add(val)) continue;

                var photo = s.ImageUrl;
                if (string.IsNullOrWhiteSpace(photo))
                {
                    photo = PlaceDiscoveryService.ResolveCuratedDestinationImage(profile.Destination);
                }

                placeOptions.Add(new AiPlannerQuestionOptionDto
                {
                    Label = s.Label,
                    Value = val,
                    Category = !string.IsNullOrWhiteSpace(s.Badge) ? s.Badge : "Attraction",
                    Icon = "landmark",
                    ImageUrl = photo
                });
            }

            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "must_visit",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Which must-visit places would you like to include?",
                Type = "place_cards",
                Options = placeOptions,
                Required = false
            };
        }
        else
        {
            // Default in READY state: currentQuestion is strictly null!
            stage = "READY";
            optionalQ = null;
        }

        return (optionalQ, stage, remainingTopics);
    }

    private static List<string> MergeStringLists(List<string> existing, List<string>? incoming)
    {
        if (incoming == null || incoming.Count == 0) return new List<string>(existing);
        var set = new HashSet<string>(existing, StringComparer.OrdinalIgnoreCase);
        foreach (var item in incoming)
        {
            if (!string.IsNullOrWhiteSpace(item))
            {
                set.Add(item.Trim());
            }
        }
        return set.ToList();
    }

    /// <summary>
    /// Verifies that a discovered candidate place is a genuine sight, attraction, or cultural landmark,
    /// strictly excluding hotels, hostels, resorts, restaurants, cafes, and non-attraction commercial businesses.
    /// </summary>
    public static bool IsValidAttractionCandidate(CandidatePlaceDto? place)
    {
        if (place == null) return false;

        // 1. Explicit ID prefix check: 'h_' = hotel, 'r_' = restaurant
        if (!string.IsNullOrEmpty(place.Id))
        {
            if (place.Id.StartsWith("h_", StringComparison.OrdinalIgnoreCase) ||
                place.Id.StartsWith("r_", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
        }

        // 2. Reject blacklisted categories (Hotels, Accommodations, Dining, Commercial)
        var cat = (place.Category ?? string.Empty).Trim().ToLowerInvariant();
        var blacklistedCategories = new[]
        {
            "hotel", "hotels", "accommodation", "lodging", "resort", "hostel", "guesthouse",
            "guest house", "motel", "inn", "stay", "homestay", "villa", "camp", "campsite",
            "food", "restaurant", "restaurants", "cafe", "cafes", "bar", "bars", "bakery",
            "pub", "bistro", "eatery", "dining", "diner",
            "store", "shop", "shopping", "supermarket", "grocery", "pharmacy", "bank", "atm",
            "gas station", "service"
        };

        if (blacklistedCategories.Any(b => cat.Contains(b)))
            return false;

        // 3. Reject names containing explicit accommodation or dining brand/type words
        var nameLower = (place.Name ?? string.Empty).Trim().ToLowerInvariant();
        var nameBlacklistWords = new[]
        {
            "hotel", "hostel", "resort", "homestay", "guest house", "guesthouse",
            "zostel", "backpackers", "inn", "suites", "lodge", "motel", "bed and breakfast", "b&b",
            "restaurant", "bistro", "cafe", "dhaba", "bar & grill", "pub"
        };

        if (nameBlacklistWords.Any(w => nameLower.Contains(w)))
            return false;

        return true;
    }

    private GeminiChatTurnOutput ParseGeminiOutput(string rawResponse, AiModeChatRequest request)
    {
        try
        {
            var cleanJson = StripCodeFences(rawResponse);
            var parsed = JsonSerializer.Deserialize<GeminiChatTurnOutput>(cleanJson, JsonOptions);
            if (parsed != null && !string.IsNullOrWhiteSpace(parsed.Reply))
            {
                return parsed;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to parse Gemini chat response JSON: {Raw}", rawResponse);
        }

        return new GeminiChatTurnOutput
        {
            Reply = "Got it! I've noted that down for your trip.",
            FollowUpQuestion = "What else would you like to include in this trip?",
            ExtractedPatch = new AiChatTripProfilePatchDto()
        };
    }

    private static string StripCodeFences(string input)
    {
        var text = input.Trim();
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

    private string GenerateFallbackJson(AiModeChatRequest request)
    {
        var msg = request.Message ?? string.Empty;
        if (msg.Contains("asia", StringComparison.OrdinalIgnoreCase) || msg.Contains("asian", StringComparison.OrdinalIgnoreCase))
        {
            return """
            {
              "reply": "Here are some wonderful Asian destinations to explore for your journey!",
              "followUpQuestion": "Which of these destinations catches your interest?",
              "extractedPatch": {},
              "candidateDestinations": ["Tokyo", "Bali", "Singapore", "Bangkok", "Seoul", "Hanoi", "Kuala Lumpur", "Phuket"]
            }
            """;
        }

        if (msg.Contains("more", StringComparison.OrdinalIgnoreCase) || msg.Contains("other", StringComparison.OrdinalIgnoreCase))
        {
            return """
            {
              "reply": "Here are more great destinations for your trip!",
              "followUpQuestion": "Which of these destinations would you like to explore?",
              "extractedPatch": {},
              "candidateDestinations": ["Seoul", "Hanoi", "Kuala Lumpur", "Phuket", "Taipei", "Maldives", "Sri Lanka", "Siem Reap"]
            }
            """;
        }

        return """
        {
          "reply": "I've noted your request. Let's customize your trip!",
          "followUpQuestion": "What destination or dates do you have in mind?",
          "extractedPatch": {},
          "candidateDestinations": ["Tokyo", "Paris", "Bali", "Rome", "Goa", "London", "Singapore", "Dubai"],
          "suggestedChips": [
            { "label": "📅 Pick Dates", "value": "action:open_calendar", "category": "dates" },
            { "label": "3 Days", "value": "3 Days", "category": "dates" },
            { "label": "5 Days", "value": "5 Days", "category": "dates" }
          ]
        }
        """;
    }

    public class GeminiChatTurnOutput
    {
        public string Reply { get; set; } = string.Empty;
        public string? FollowUpQuestion { get; set; }
        public AiChatTripProfilePatchDto? ExtractedPatch { get; set; }
        public List<GeminiSuggestedChip>? SuggestedChips { get; set; }
        public List<string>? CandidateDestinations { get; set; }
        public List<string>? CandidateAttractions { get; set; }
    }

    public class GeminiSuggestedChip
    {
        public string Label { get; set; } = string.Empty;
        public string? Value { get; set; }
        public string? Category { get; set; }
    }
}
