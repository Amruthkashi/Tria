using System.Text.Json.Serialization;

namespace backend.Models.Dtos;

/// <summary>
/// Structured trip profile collected during AI Mode conversational intake.
/// </summary>
public class AiModeTripProfileDto
{
    public string Destination { get; set; } = string.Empty;
    public string? StartDate { get; set; }           // Format: YYYY-MM-DD
    public string? EndDate { get; set; }             // Format: YYYY-MM-DD
    public int NumberOfDays { get; set; } = 0;
    public int TravellerCount { get; set; } = 1;
    public string? TravellerType { get; set; }       // e.g. "Couple", "Family", "Friends", "Solo", "Corporate"
    public int? AdultsCount { get; set; }
    public int? ChildrenCount { get; set; }
    public List<string> TravelStyle { get; set; } = new(); // e.g. ["Heritage & History", "Beaches & Coastal"]
    public List<string> Interests { get; set; } = new();   // e.g. ["Photography", "Street Food", "Architecture"]
    public string? Pace { get; set; }                // e.g. "Relaxed", "Balanced", "Packed"
    public string? Budget { get; set; }              // e.g. "Budget", "Moderate", "Premium", "Luxury"
    public List<string> ThingsToAvoid { get; set; } = new();
    public List<string> MustVisitPlaces { get; set; } = new();
    public List<string> DietaryPreferences { get; set; } = new();
    public List<string> DiningStyles { get; set; } = new();
    public string? SpecialRequirements { get; set; }
    public string? PreferredStartTime { get; set; }  // e.g. "09:00"
    public string? PreferredEndTime { get; set; }    // e.g. "21:00"
    public string? FreeTimePreference { get; set; }
    /// <summary>Agent-requested target number of places/attractions per day. Null = determine by pace and available time.</summary>
    public int? TargetPlacesPerDay { get; set; }
}

/// <summary>
/// Complete request payload sent to POST /api/trips/{tripId}/ai-mode/generate.
/// </summary>
public class AiModeGenerationRequest
{
    public AiModeTripProfileDto TripProfile { get; set; } = new();
    public List<SemiAiFlightDto> Flights { get; set; } = new();
    public SemiAiHotelDto? Hotel { get; set; }
    public List<SemiAiBookingDto> Bookings { get; set; } = new();
    public string? ConversationSummary { get; set; }
}

/// <summary>
/// A chat turn in the refinement conversation history.
/// </summary>
public class AiRefinementChatTurnDto
{
    public string Role { get; set; } = "user"; // "user" or "assistant"
    public string Text { get; set; } = string.Empty;
}

/// <summary>
/// Complete request payload sent to POST /api/trips/{tripId}/ai-mode/refine.
/// </summary>
public class AiModeRefineRequest
{
    /// <summary>
    /// Natural language refinement request from the user (e.g. "Make Day 2 more relaxed", "Remove shopping").
    /// </summary>
    public string UserPrompt { get; set; } = string.Empty;

    /// <summary>
    /// Current client itinerary state (incorporating any recent manual edits).
    /// </summary>
    public SemiAiGenerationResponse? CurrentItinerary { get; set; }

    /// <summary>
    /// Baseline trip profile (destination, dates, travellers, pace, style, budget).
    /// </summary>
    public AiModeTripProfileDto TripProfile { get; set; } = new();

    /// <summary>
    /// Flight arrival and departure constraints.
    /// </summary>
    public List<SemiAiFlightDto> Flights { get; set; } = new();

    /// <summary>
    /// Hotel booking details (check-in and check-out times).
    /// </summary>
    public SemiAiHotelDto? Hotel { get; set; }

    /// <summary>
    /// Confirmed fixed bookings (tours, transport).
    /// </summary>
    public List<SemiAiBookingDto> Bookings { get; set; } = new();

    /// <summary>
    /// Optional target day number if the user is focusing on a specific day.
    /// </summary>
    public int? TargetDayNumber { get; set; }

    /// <summary>
    /// Multi-turn conversation history for context continuity.
    /// </summary>
    public List<AiRefinementChatTurnDto> ConversationHistory { get; set; } = new();
}

/// <summary>
/// Response payload returned by POST /api/trips/{tripId}/ai-mode/refine.
/// </summary>
public class AiModeRefineResponse
{
    public bool Success { get; set; } = true;

    /// <summary>
    /// The updated, validated itinerary conforming to SemiAiGenerationResponse.
    /// </summary>
    public SemiAiGenerationResponse Itinerary { get; set; } = new();

    /// <summary>
    /// Conversational message explaining what was adjusted and why.
    /// </summary>
    public string AiExplanation { get; set; } = string.Empty;

    /// <summary>
    /// Precise bullet-point list detailing the modifications made.
    /// </summary>
    public List<string> ChangesSummary { get; set; } = new();

    /// <summary>
    /// Day numbers that were modified.
    /// </summary>
    public List<int> ModifiedDayNumbers { get; set; } = new();

    /// <summary>
    /// Any warnings or conflict notices.
    /// </summary>
    public List<string> Warnings { get; set; } = new();
}

// ─────────────────────────────────────────────────────────────────────────────
// CONVERSATIONAL AI PLANNER DTOS (Chat Turns, Suggestions, Readiness, Profile Patches)
// ─────────────────────────────────────────────────────────────────────────────

/// <summary>
/// A single conversational turn in the AI Planner chat history.
/// </summary>
public class AiChatMessageDto
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = Guid.NewGuid().ToString("N");

    [JsonPropertyName("role")]
    public string Role { get; set; } = "user"; // "user" or "assistant"

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    [JsonPropertyName("timestamp")]
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    [JsonPropertyName("suggestions")]
    public List<AiChatSuggestionDto>? Suggestions { get; set; }

    [JsonPropertyName("quickActions")]
    public List<AiChatQuickActionDto>? QuickActions { get; set; }
}

/// <summary>
/// Verified, grounded interactive suggestion presented to the user as a chip, rich card, or action.
/// </summary>
public class AiChatSuggestionDto
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = Guid.NewGuid().ToString("N");

    /// <summary>User-facing display text (e.g. "🏖️ Goa, India", "📅 Pick Dates", "☕ KDHP Tea Museum")</summary>
    [JsonPropertyName("label")]
    public string Label { get; set; } = string.Empty;

    /// <summary>Value sent back or applied when selected (e.g. "Goa", "action:calendar", "KDHP Tea Museum")</summary>
    [JsonPropertyName("value")]
    public string Value { get; set; } = string.Empty;

    /// <summary>"chip" (pill button), "card" (rich destination/place card), "action" (interactive trigger)</summary>
    [JsonPropertyName("type")]
    public string Type { get; set; } = "chip"; // "chip" | "card" | "action"

    /// <summary>Context category: "destination" | "dates" | "travellers" | "style" | "place" | "budget" | "pace"</summary>
    [JsonPropertyName("category")]
    public string? Category { get; set; }

    /// <summary>Secondary subtitle for rich cards (e.g. "Coastal paradise • India", "Historic 17th-century fort")</summary>
    [JsonPropertyName("subtitle")]
    public string? Subtitle { get; set; }

    /// <summary>Verified image URL for rich cards</summary>
    [JsonPropertyName("imageUrl")]
    public string? ImageUrl { get; set; }

    /// <summary>Venue or destination rating if available</summary>
    [JsonPropertyName("rating")]
    public double? Rating { get; set; }

    /// <summary>Status or category badge (e.g. "Verified Destination", "Top Attraction")</summary>
    [JsonPropertyName("badge")]
    public string? Badge { get; set; }

    /// <summary>Optional structured payload to merge into TripProfile on click</summary>
    [JsonPropertyName("payload")]
    public Dictionary<string, object>? Payload { get; set; }
}

/// <summary>
/// Quick modal action trigger (e.g. opening Calendar modal or triggering itinerary build).
/// </summary>
public class AiChatQuickActionDto
{
    [JsonPropertyName("action")]
    public string Action { get; set; } = string.Empty; // "open_calendar" | "build_itinerary"

    [JsonPropertyName("label")]
    public string Label { get; set; } = string.Empty;

    [JsonPropertyName("icon")]
    public string? Icon { get; set; }
}

/// <summary>
/// A selectable option for an interactive planning question.
/// </summary>
public class AiPlannerQuestionOptionDto
{
    [JsonPropertyName("label")]
    public string Label { get; set; } = string.Empty;

    [JsonPropertyName("value")]
    public string Value { get; set; } = string.Empty;

    [JsonPropertyName("category")]
    public string? Category { get; set; }

    [JsonPropertyName("icon")]
    public string? Icon { get; set; }

    [JsonPropertyName("imageUrl")]
    public string? ImageUrl { get; set; }
}

/// <summary>
/// Structured question model telling the client exactly what the AI is asking.
/// </summary>
public class AiPlannerCurrentQuestionDto
{
    /// <summary>
    /// Question topic key:
    /// "destination" | "duration" | "dates" | "traveller_type" |
    /// "food" | "vibe" | "pace" | "must_visit" |
    /// "avoid" | "budget" | "traveller_count" | null
    /// </summary>
    [JsonPropertyName("key")]
    public string? Key { get; set; }

    /// <summary>Human-readable question prompt</summary>
    [JsonPropertyName("question")]
    public string Question { get; set; } = string.Empty;

    /// <summary>
    /// Interaction type:
    /// "single_select" | "multi_select" | "date_range" |
    /// "destination_cards" | "place_cards" | "text" | null
    /// </summary>
    [JsonPropertyName("type")]
    public string? Type { get; set; }

    /// <summary>Preset response options for interactive selection</summary>
    [JsonPropertyName("options")]
    public List<AiPlannerQuestionOptionDto> Options { get; set; } = new();

    /// <summary>True for the 3 essential fields (destination, duration/dates, traveller_type), false for optional</summary>
    [JsonPropertyName("required")]
    public bool Required { get; set; }
}

/// <summary>
/// Partial TripProfile patch extracted by Gemini NLU from natural language user input.
/// </summary>
public class AiChatTripProfilePatchDto
{
    [JsonPropertyName("destination")]
    public string? Destination { get; set; }

    [JsonPropertyName("clearDestination")]
    public bool? ClearDestination { get; set; }

    [JsonPropertyName("startDate")]
    public string? StartDate { get; set; }

    [JsonPropertyName("endDate")]
    public string? EndDate { get; set; }

    [JsonPropertyName("numberOfDays")]
    public int? NumberOfDays { get; set; }

    [JsonPropertyName("travellerCount")]
    public int? TravellerCount { get; set; }

    [JsonPropertyName("travellerType")]
    public string? TravellerType { get; set; }

    [JsonPropertyName("adultsCount")]
    public int? AdultsCount { get; set; }

    [JsonPropertyName("childrenCount")]
    public int? ChildrenCount { get; set; }

    [JsonPropertyName("travelStyle")]
    public List<string>? TravelStyle { get; set; }

    [JsonPropertyName("interests")]
    public List<string>? Interests { get; set; }

    [JsonPropertyName("pace")]
    public string? Pace { get; set; }

    [JsonPropertyName("budget")]
    public string? Budget { get; set; }

    [JsonPropertyName("thingsToAvoid")]
    public List<string>? ThingsToAvoid { get; set; }

    [JsonPropertyName("mustVisitPlaces")]
    public List<string>? MustVisitPlaces { get; set; }

    [JsonPropertyName("dietaryPreferences")]
    public List<string>? DietaryPreferences { get; set; }

    [JsonPropertyName("diningStyles")]
    public List<string>? DiningStyles { get; set; }

    [JsonPropertyName("specialRequirements")]
    public string? SpecialRequirements { get; set; }
}

/// <summary>
/// Request payload sent from the client to POST /api/ai-mode/chat on each user message.
/// </summary>
public class AiModeChatRequest
{
    /// <summary>Latest message typed by the user or suggestion clicked</summary>
    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;

    /// <summary>Multi-turn conversation history for context continuity</summary>
    [JsonPropertyName("conversationHistory")]
    public List<AiChatMessageDto> ConversationHistory { get; set; } = new();

    /// <summary>Current accumulated TripProfile on the client</summary>
    [JsonPropertyName("currentProfile")]
    public AiModeTripProfileDto CurrentProfile { get; set; } = new();

    /// <summary>Optional existing trip draft ID if one has been created</summary>
    [JsonPropertyName("tripId")]
    public Guid? TripId { get; set; }

    /// <summary>List of destination values already suggested in this conversation to prevent duplicate suggestions</summary>
    [JsonPropertyName("suggestedDestinations")]
    public List<string>? SuggestedDestinations { get; set; }
}

/// <summary>
/// Response payload returned by POST /api/ai-mode/chat.
/// Contains the natural language response, updated profile, verified suggestions, and readiness status.
/// </summary>
public class AiModeChatResponse
{
    /// <summary>Conversational response from the AI acknowledging user input and contextualizing suggestions</summary>
    [JsonPropertyName("reply")]
    public string Reply { get; set; } = string.Empty;

    /// <summary>Targeted follow-up question asking only for missing or useful information (null if complete)</summary>
    [JsonPropertyName("followUpQuestion")]
    public string? FollowUpQuestion { get; set; }

    /// <summary>Structured question telling the frontend what the AI is asking now</summary>
    [JsonPropertyName("currentQuestion")]
    public AiPlannerCurrentQuestionDto? CurrentQuestion { get; set; }

    /// <summary>Current planning phase: "DESTINATION" | "ESSENTIALS" | "READY" | "PERSONALIZING"</summary>
    [JsonPropertyName("planningStage")]
    public string PlanningStage { get; set; } = "DESTINATION";

    /// <summary>List of optional personalization topics that remain unconfigured</summary>
    [JsonPropertyName("remainingOptionalTopics")]
    public List<string> RemainingOptionalTopics { get; set; } = new();

    /// <summary>Updated complete TripProfile with newly extracted fields merged</summary>
    [JsonPropertyName("updatedProfile")]
    public AiModeTripProfileDto UpdatedProfile { get; set; } = new();

    /// <summary>The delta/patch extracted from this specific message</summary>
    [JsonPropertyName("extractedPatch")]
    public AiChatTripProfilePatchDto ExtractedPatch { get; set; } = new();

    /// <summary>Verified, grounded suggestions (destinations, places, preferences, or actions)</summary>
    [JsonPropertyName("suggestions")]
    public List<AiChatSuggestionDto> Suggestions { get; set; } = new();

    /// <summary>True when destination, duration/dates, and travellers are sufficiently satisfied to generate itinerary</summary>
    [JsonPropertyName("isReadyToBuild")]
    public bool IsReadyToBuild { get; set; }

    /// <summary>List of human-readable essential missing fields ("Destination", "Dates or Duration", "Traveller Count")</summary>
    [JsonPropertyName("missingFields")]
    public List<string> MissingFields { get; set; } = new();

    /// <summary>Readiness percentage (0 to 100) based on core essentials + personalized preferences</summary>
    [JsonPropertyName("readinessScore")]
    public int ReadinessScore { get; set; }

    /// <summary>One-line summary of current understanding (e.g. "4-Day Family Trip to Munnar • Scenic & Nature")</summary>
    [JsonPropertyName("blueprintSummary")]
    public string BlueprintSummary { get; set; } = string.Empty;
}
