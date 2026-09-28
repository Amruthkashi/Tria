import fs from 'fs';
import path from 'path';

const rootDir = 'c:/Users/amruth.ks/Desktop/Tria';

// ----------------------------------------------------
// 1. Update backend/Services/AiModeChatPromptBuilder.cs
// ----------------------------------------------------
console.log('1. Updating AiModeChatPromptBuilder.cs...');
const promptBuilderPath = path.join(rootDir, 'backend/Services/AiModeChatPromptBuilder.cs');
let promptBuilderContent = fs.readFileSync(promptBuilderPath, 'utf8');

// Replace candidateDestinations rule
const oldDestRule = `    - "candidateDestinations":
      * ONLY provide candidate destinations when:
        (a) The user explicitly asks for destination ideas/recommendations (e.g. "Where should I go for beaches?", "Suggest some vacation spots"), OR
        (b) The user has NOT selected a destination and is asking where to go, OR
        (c) The user rejects their previous destination (e.g. "I don't want Goa, suggest another city").
      * When not requested, leave "candidateDestinations" EMPTY: [].`;

const newDestRule = `    - "candidateDestinations":
      * ONLY provide candidate destinations when:
        (a) The user explicitly asks for destination ideas/recommendations (e.g. "Where should I go?", "Suggest some vacation spots", "Any Asian countries", "beach destinations in Asia"), OR
        (b) The user has NOT selected a destination and is asking where to go, OR
        (c) The user rejects their previous destination (e.g. "I don't want Goa, suggest another city"), OR
        (d) The user asks for "more", "other options", "show me more", or "any other options".
      * When candidate destinations ARE requested:
        - Provide between 6 to 10 distinct, verified, compelling destination options (cities, regions, or countries) matching the user's intent or region.
        - DO NOT repeat destinations that were already suggested earlier in the conversation or listed under PREVIOUSLY SUGGESTED DESTINATIONS.
        - If the user asks for "more" or "other options", provide a fresh batch of completely new candidates.
      * When not requested, leave "candidateDestinations" EMPTY: [].`;

const normalize = (s) => s.replace(/\r\n/g, '\n');

if (normalize(promptBuilderContent).includes(normalize(oldDestRule))) {
  const isCRLF = promptBuilderContent.includes('\r\n');
  const target = isCRLF ? oldDestRule.replace(/\n/g, '\r\n') : oldDestRule;
  const replacement = isCRLF ? newDestRule.replace(/\n/g, '\r\n') : newDestRule;
  promptBuilderContent = promptBuilderContent.replace(target, replacement);
  console.log('   Updated candidateDestinations rule.');
} else {
  console.warn('   Could not match oldDestRule in AiModeChatPromptBuilder.cs');
}

// Update BuildUserPrompt to include PREVIOUSLY SUGGESTED DESTINATIONS
const oldHistoryEnd = `        var historyText = historyLines.Count > 0 ? string.Join("\\n", historyLines) : "(No previous turns - this is the first message)";

        return $\"\"\"
CURRENT ACCUMULATED TRIP PROFILE:
{currentProfileJson}`;

const newHistoryEnd = `        var historyText = historyLines.Count > 0 ? string.Join("\\n", historyLines) : "(No previous turns - this is the first message)";

        var previouslySuggestedList = request.SuggestedDestinations ?? new List<string>();
        var prevDestText = previouslySuggestedList.Count > 0
            ? $\"\\nPREVIOUSLY SUGGESTED DESTINATIONS (DO NOT REPEAT): {string.Join(\", \", previouslySuggestedList)}\\n\"
            : \"\";

        return $\"\"\"
CURRENT ACCUMULATED TRIP PROFILE:
{currentProfileJson}
{prevDestText}`;

if (normalize(promptBuilderContent).includes(normalize(oldHistoryEnd))) {
  const isCRLF = promptBuilderContent.includes('\r\n');
  const target = isCRLF ? oldHistoryEnd.replace(/\n/g, '\r\n') : oldHistoryEnd;
  const replacement = isCRLF ? newHistoryEnd.replace(/\n/g, '\r\n') : newHistoryEnd;
  promptBuilderContent = promptBuilderContent.replace(target, replacement);
  console.log('   Updated BuildUserPrompt with previously suggested destinations.');
} else {
  console.warn('   Could not match oldHistoryEnd in AiModeChatPromptBuilder.cs');
}

fs.writeFileSync(promptBuilderPath, promptBuilderContent, 'utf8');

// ----------------------------------------------------
// 2. Update backend/Services/AiModeChatService.cs
// ----------------------------------------------------
console.log('2. Updating AiModeChatService.cs...');
const chatServicePath = path.join(rootDir, 'backend/Services/AiModeChatService.cs');
let chatServiceContent = fs.readFileSync(chatServicePath, 'utf8');

// Update call to GenerateGroundedSuggestionsAsync
chatServiceContent = chatServiceContent.replace(
  'var suggestions = await GenerateGroundedSuggestionsAsync(parsed, updatedProfile, userMsg, userRejectsDestination, cancellationToken);',
  'var suggestions = await GenerateGroundedSuggestionsAsync(parsed, updatedProfile, userMsg, userRejectsDestination, request, cancellationToken);'
);

// Find and replace GenerateGroundedSuggestionsAsync signature and destination handling
const oldMethodSig = `    private async Task<List<AiChatSuggestionDto>> GenerateGroundedSuggestionsAsync(
        GeminiChatTurnOutput parsed,
        AiModeTripProfileDto profile,
        string userMsg,
        bool userRejectsDestination,
        CancellationToken cancellationToken)
    {
        var suggestions = new List<AiChatSuggestionDto>();

        // A. Grounded Destination Suggestions
        // Only return destination cards when:
        // 1. User explicitly asks for destination ideas / suggestions / where to go, OR
        // 2. Destination is not yet selected, OR
        // 3. User rejects current destination
        bool userAsksForDestinations =
            string.IsNullOrWhiteSpace(profile.Destination) ||
            userRejectsDestination ||
            userMsg.Contains("suggest", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("recommend", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where should", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where can", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("where to go", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("ideas", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("destination", StringComparison.OrdinalIgnoreCase) ||
            userMsg.Contains("options", StringComparison.OrdinalIgnoreCase);

        if (userAsksForDestinations && parsed.CandidateDestinations != null && parsed.CandidateDestinations.Count > 0)
        {
            foreach (var destQuery in parsed.CandidateDestinations.Take(4))
            {
                if (string.IsNullOrWhiteSpace(destQuery)) continue;
                try
                {
                    var anchor = await _placeDiscoveryService.ResolveDestinationAnchorAsync(destQuery, 3, cancellationToken);
                    if (anchor != null && !string.IsNullOrWhiteSpace(anchor.DestinationName))
                    {
                        suggestions.Add(new AiChatSuggestionDto
                        {
                            Id = $"dest-{Guid.NewGuid():N}",
                            Label = $"📍 {anchor.DestinationName}",
                            Value = anchor.DestinationName,
                            Type = "card",
                            Category = "destination",
                            Subtitle = anchor.DisplayName,
                            Badge = "Verified Destination",
                            Payload = new Dictionary<string, object>
                            {
                                { "destination", anchor.DestinationName },
                                { "latitude", anchor.Latitude },
                                { "longitude", anchor.Longitude }
                            }
                        });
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
        }`;

const newMethodSig = `    private async Task<List<AiChatSuggestionDto>> GenerateGroundedSuggestionsAsync(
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
        }`;

if (normalize(chatServiceContent).includes(normalize(oldMethodSig))) {
  const isCRLF = chatServiceContent.includes('\r\n');
  const target = isCRLF ? oldMethodSig.replace(/\n/g, '\r\n') : oldMethodSig;
  const replacement = isCRLF ? newMethodSig.replace(/\n/g, '\r\n') : newMethodSig;
  chatServiceContent = chatServiceContent.replace(target, replacement);
  console.log('   Updated GenerateGroundedSuggestionsAsync.');
} else {
  console.warn('   Could not match oldMethodSig in AiModeChatService.cs');
}

// Update GenerateFallbackJson to return candidate destinations for broad queries and "more"
const oldFallbackJson = `    private string GenerateFallbackJson(AiModeChatRequest request)
    {
        return """
        {
          "reply": "I've noted your request. Let's customize your trip!",
          "followUpQuestion": "What destination or dates do you have in mind?",
          "extractedPatch": {},
          "suggestedChips": [
            { "label": "📅 Pick Dates", "value": "action:open_calendar", "category": "dates" },
            { "label": "3 Days", "value": "3 Days", "category": "dates" },
            { "label": "5 Days", "value": "5 Days", "category": "dates" }
          ]
        }
        """;
    }`;

const newFallbackJson = `    private string GenerateFallbackJson(AiModeChatRequest request)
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
    }`;

if (normalize(chatServiceContent).includes(normalize(oldFallbackJson))) {
  const isCRLF = chatServiceContent.includes('\r\n');
  const target = isCRLF ? oldFallbackJson.replace(/\n/g, '\r\n') : oldFallbackJson;
  const replacement = isCRLF ? newFallbackJson.replace(/\n/g, '\r\n') : newFallbackJson;
  chatServiceContent = chatServiceContent.replace(target, replacement);
  console.log('   Updated GenerateFallbackJson.');
} else {
  console.warn('   Could not match oldFallbackJson in AiModeChatService.cs');
}

fs.writeFileSync(chatServicePath, chatServiceContent, 'utf8');

console.log('Done 1 and 2.');
