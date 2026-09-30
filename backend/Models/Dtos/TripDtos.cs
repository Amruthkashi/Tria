using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace backend.Models.Dtos;

/// <summary>
/// DTO representing a canonical Trip Category.
/// </summary>
public record CategoryDto(
    Guid Id,
    string Name,
    string Slug,
    bool IsActive = true
);

/// <summary>
/// Payload sent by the client to create a new Trip.
/// Note: Id, OwnerId, Status, CreatedAt, and UpdatedAt are managed exclusively by the server.
/// </summary>
public record CreateTripRequest(
    string Title,
    string Destination,
    string? Category = null,
    string? Status = null,
    DateOnly? StartDate = null,
    DateOnly? EndDate = null,
    int TotalDays = 1,
    string? Price = null,
    string? ClientGroup = null,
    string? CoverImageUrl = null,
    string? PrimaryHotel = null,
    string? PrimaryFlight = null,
    JsonDocument? ItineraryData = null,
    List<Guid>? CategoryIds = null
);

/// <summary>
/// Payload sent by the client to update an existing Trip.
/// Note: Id, OwnerId, CreatedAt, and UpdatedAt are managed exclusively by the server.
/// </summary>
public record UpdateTripRequest(
    string Title,
    string Destination,
    string? Category = null,
    string? Status = null,
    DateOnly? StartDate = null,
    DateOnly? EndDate = null,
    int TotalDays = 1,
    string? Price = null,
    string? ClientGroup = null,
    string? CoverImageUrl = null,
    string? PrimaryHotel = null,
    string? PrimaryFlight = null,
    JsonDocument? ItineraryData = null,
    List<Guid>? CategoryIds = null
);

/// <summary>
/// Strongly-typed response payload representing a Trip for owners/agents.
/// </summary>
public record TripResponse(
    Guid Id,
    Guid OwnerId,
    string Title,
    string Destination,
    string? Category,
    string Status,
    DateOnly? StartDate,
    DateOnly? EndDate,
    int TotalDays,
    string? Price,
    string? ClientGroup,
    string? CoverImageUrl,
    string? PrimaryHotel,
    string? PrimaryFlight,
    JsonDocument? ItineraryData,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string? JoinCode = null,
    IReadOnlyList<CategoryDto>? Categories = null,
    int? MemberCount = null
);

/// <summary>
/// Public customer-facing package response for Normal Users.
/// Strictly excludes private Agent info, OwnerId, JoinCode, and internal management fields.
/// </summary>
public record PublishedPackageResponse(
    Guid Id,
    string Title,
    string Destination,
    string Status,
    DateOnly? StartDate,
    DateOnly? EndDate,
    int TotalDays,
    string? Price,
    string? CoverImageUrl,
    string? PrimaryHotel,
    string? PrimaryFlight,
    JsonDocument? ItineraryData,
    IReadOnlyList<CategoryDto> Categories,
    bool IsAlreadyMember = false,
    bool IsExpired = false,
    string? CreatorName = null
);

/// <summary>
/// Request payload for joining a trip by its 6-digit numeric invite code.
/// </summary>
public record JoinTripByCodeRequest(
    string Code
);

/// <summary>
/// Safe response payload after joining a trip package group.
/// </summary>
public record JoinTripResponse(
    Guid TripId,
    bool Joined,
    bool AlreadyMember,
    string? TripTitle = null,
    string? Destination = null
);

/// <summary>
/// Request payload for sharing or updating a member's location within a trip group.
/// Identity is strictly derived from the authenticated JWT token; UserId is never accepted from client.
/// </summary>
public record UpdateTripLocationRequest(
    [Range(-90.0, 90.0, ErrorMessage = "Latitude must be between -90 and 90.")] double Latitude,
    [Range(-180.0, 180.0, ErrorMessage = "Longitude must be between -180 and 180.")] double Longitude
);

/// <summary>
/// Safe response payload representing a member's last shared location within a trip group.
/// </summary>
public record TripMemberLocationDto(
    Guid Id,
    Guid TripId,
    Guid UserId,
    string? UserName,
    string? FullName,
    string? AvatarUrl,
    double Latitude,
    double Longitude,
    DateTime UpdatedAt,
    bool IsCurrentUser = false
);

/// <summary>
/// Strongly-typed public response DTO representing a geographically verified, categorized place
/// discovered for Semi-AI and Manual Mode.
/// </summary>
public record DiscoveredPlaceDto(
    string Id,
    string Name,
    string Category,
    string Location,
    double? Latitude,
    double? Longitude,
    double? Rating = null,
    int? UserRatingCount = null,
    string? Description = null,
    string? ImageUrl = null,
    string? ImageSource = null,
    int EstimatedVisitDurationMinutes = 90,
    string? OpeningTime = null,
    string? ClosingTime = null,
    string? Address = null,
    string Source = "Curated",
    bool IsNearbyOrDayTrip = false,
    double? DistanceKm = null,
    string? SubLocation = null,
    string? PrimaryType = null,
    List<string>? Types = null,
    string? GoogleMapsUri = null,
    string? WebsiteUri = null,
    string? PriceLevel = null,
    List<string>? PhotoUrls = null,
    List<string>? WeekdayDescriptions = null
);

/// <summary>
/// Summary DTO for adjacent or reference activities in contextual AI requests.
/// </summary>
public record ContextualAdjacentActivityDto(
    string? Title,
    string? Category,
    string? Location,
    string? Time,
    double? Latitude = null,
    double? Longitude = null
);

/// <summary>
/// Request DTO for Phase 2 Contextual Itinerary Activity AI Editing.
/// Contains complete contextual details of the selected activity and trip context.
/// </summary>
public record ContextualActivityAiRequest(
    string SelectedActivity,
    string Destination,
    string? Category = null,
    int? DayNumber = null,
    string? Date = null,
    string? StartTime = null,
    string? EndTime = null,
    int? DurationMinutes = null,
    string? Location = null,
    double? Latitude = null,
    double? Longitude = null,
    ContextualAdjacentActivityDto? PreviousActivity = null,
    ContextualAdjacentActivityDto? NextActivity = null,
    string? Hotel = null,
    int? TravelTimeMinutes = null,
    List<string>? TripPreferences = null,
    string UserRequest = "",
    List<string>? ExcludedPlaceIds = null,
    string? CurrentPlaceId = null,
    List<SemiAiActivityDto>? DayActivities = null
);

/// <summary>
/// Response DTO for Phase 2 Contextual Itinerary Activity AI Editing.
/// </summary>
public record ContextualActivityAiResponse(
    bool Success,
    string AiResponse,
    string Intent,
    string? TargetCategory,
    List<DiscoveredPlaceDto> Suggestions,
    string? SelectedActivityTitle = null,
    string? Message = null,
    string? ProposedAction = null,
    string? PrimaryActionLabel = null,
    string? SecondaryActionLabel = null
);

/// <summary>
/// Request DTO for Phase 3 Contextual Itinerary Activity Replacement.
/// Replaces the selected activity with a verified discovered place and recalculates timeline.
/// </summary>
public class ContextualActivityReplaceRequest
{
    public string Destination { get; set; } = string.Empty;
    public int DayNumber { get; set; } = 1;
    public string TargetActivityId { get; set; } = string.Empty;
    public string SelectedPlaceId { get; set; } = string.Empty;
    public DiscoveredPlaceDto? ReplacementPlace { get; set; }
    public List<SemiAiActivityDto> DayActivities { get; set; } = new();
    public string? Hotel { get; set; }
    public List<string>? TripPreferences { get; set; }
    public string? TripId { get; set; }

    /// <summary>
    /// When false, the backend checks for cascading schedule changes and returns an impact preview requiring confirmation.
    /// When true, the user has reviewed and approved the impact, so changes are committed.
    /// </summary>
    public bool Confirmed { get; set; } = false;

    /// <summary>
    /// Action to perform: "replace" (default), "remove", "free_time", "delete_as_free_time", "move_same_day", "swap_another_day", "free_time_add".
    /// </summary>
    public string ActionType { get; set; } = "replace";

    /// <summary>
    /// For "move_same_day" action: new 0-indexed position within DayActivities.
    /// </summary>
    public int? TargetPosition { get; set; }

    /// <summary>
    /// For "swap_another_day" action: target day number.
    /// </summary>
    public int? TargetDayNumber { get; set; }

    /// <summary>
    /// For "swap_another_day" action: target day's activities before swap.
    /// </summary>
    public List<SemiAiActivityDto>? TargetDayActivities { get; set; }

    /// <summary>
    /// For "swap_another_day" action: specific activity ID on target day to swap places with (optional).
    /// </summary>
    public string? TargetSwapActivityId { get; set; }

    /// <summary>
    /// For "free_time_add" or free time operations: duration in minutes.
    /// </summary>
    public int? FreeTimeDurationMinutes { get; set; }
}

/// <summary>
/// Response DTO for Phase 3 Contextual Itinerary Activity Replacement.
/// Contains updated day activities with recalculated travel times and adjusted schedule.
/// </summary>
public class ContextualActivityReplaceResponse
{
    public bool Success { get; set; }
    public string ConfirmationMessage { get; set; } = string.Empty;
    public string Explanation { get; set; } = string.Empty;
    public bool TimesShifted { get; set; }
    public string TargetActivityId { get; set; } = string.Empty;
    public SemiAiActivityDto? ReplacedActivity { get; set; }
    public List<SemiAiActivityDto> UpdatedDayActivities { get; set; } = new();
    public List<string> ChangedActivityIds { get; set; } = new();
    public List<string> DependentActivitiesChanged { get; set; } = new();
    public List<string> Warnings { get; set; } = new();
    public string? ErrorMessage { get; set; }

    /// <summary>
    /// Set to true if the replacement causes cascading schedule shifts or moves dependent activities,
    /// indicating the client must display the confirmation UI before final application.
    /// </summary>
    public bool RequiresConfirmation { get; set; }

    /// <summary>
    /// Structured impact details describing the affected activities, old/new times, and travel changes.
    /// </summary>
    public ItineraryImpactDto? Impact { get; set; }

    /// <summary>
    /// Server-persisted snapshot identifier for authoritative undo.
    /// </summary>
    public string? UndoSnapshotId { get; set; }

    /// <summary>
    /// For cross-day actions: target day number.
    /// </summary>
    public int? TargetDayNumber { get; set; }

    /// <summary>
    /// The originating day number of the activity that was replaced or modified.
    /// </summary>
    public int DayNumber { get; set; }

    /// <summary>
    /// For cross-day actions: updated target day activities.
    /// </summary>
    public List<SemiAiActivityDto>? UpdatedTargetDayActivities { get; set; }
}

/// <summary>
/// Structured itinerary impact analysis for user confirmation before cascading timeline changes.
/// </summary>
public class ItineraryImpactDto
{
    public bool RequiresConfirmation { get; set; }
    public string Reason { get; set; } = string.Empty;
    public bool IsResultingDayValid { get; set; } = true;
    public string UserImpactMessage { get; set; } = string.Empty;
    public string? SelectedActivityChange { get; set; }
    public List<ActivityImpactDetailDto> AffectedActivities { get; set; } = new();
    public List<string> DependentActivitiesMoving { get; set; } = new();
}

/// <summary>
/// Detailed change info for an individual activity affected by a contextual replacement.
/// </summary>
public class ActivityImpactDetailDto
{
    public string ActivityId { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string OldStartTime { get; set; } = string.Empty;
    public string NewStartTime { get; set; } = string.Empty;
    public string OldEndTime { get; set; } = string.Empty;
    public string NewEndTime { get; set; } = string.Empty;
    public int OldTravelMinutes { get; set; }
    public int NewTravelMinutes { get; set; }
    public bool IsFixed { get; set; }
    public bool IsDependentRelocation { get; set; }
    public string? RelocatedVenueName { get; set; }
    public string? Note { get; set; }
}

/// <summary>
/// Server-authoritative request to undo a contextual AI change.
/// Does not accept client-provided activity data; restores from server-stored snapshot.
/// </summary>
public class ContextualActivityUndoRequest
{
    public string TripId { get; set; } = string.Empty;
    public int DayNumber { get; set; } = 1;
    public string UndoSnapshotId { get; set; } = string.Empty;
}

/// <summary>
/// Response containing the server-restored day activities after an authoritative undo.
/// </summary>
public class ContextualActivityUndoResponse
{
    public bool Success { get; set; }
    public string Message { get; set; } = "Changes undone";
    public int DayNumber { get; set; } = 1;
    public List<SemiAiActivityDto> RestoredDayActivities { get; set; } = new();

    /// <summary>
    /// For cross-day actions: target day number.
    /// </summary>
    public int? TargetDayNumber { get; set; }

    /// <summary>
    /// For cross-day actions: restored target day activities.
    /// </summary>
    public List<SemiAiActivityDto>? RestoredTargetDayActivities { get; set; }
    public string? ErrorMessage { get; set; }
}

/// <summary>
/// Result for destination autocomplete using Google Places (New) autocomplete.
/// </summary>
public record DestinationAutocompleteResultDto(
    string Id,
    string City,
    string Country,
    string Formatted,
    double? Latitude = null,
    double? Longitude = null
);

/// <summary>
/// Result for hotel search and autocomplete using Google Places (New).
/// </summary>
public record HotelSearchResultDto(
    string Id,
    string Name,
    string Address,
    string? City = null,
    string? Country = null,
    double? Latitude = null,
    double? Longitude = null,
    double? Rating = null,
    int? UserRatingCount = null,
    string? ImageUrl = null
);
