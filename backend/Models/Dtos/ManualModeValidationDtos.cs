using System.Text.Json.Serialization;

namespace backend.Models.Dtos;

// ─── REQUEST DTOs ─────────────────────────────────────────────────────────────

/// <summary>
/// A single activity in a manually-planned itinerary day sent for AI validation/fixing.
/// </summary>
public class ManualModeActivityDto
{
    public string? Id { get; set; }

    /// <summary>Display title of the activity / place.</summary>
    public string Title { get; set; } = string.Empty;

    /// <summary>Scheduled start time in "HH:mm" 24-hour format or "10:30 AM". Null = not set.</summary>
    public string? StartTime { get; set; }

    /// <summary>Scheduled end time in "HH:mm" 24-hour format or "12:00 PM". Null = not set.</summary>
    public string? EndTime { get; set; }

    /// <summary>Planned visit duration in minutes.</summary>
    public int DurationMinutes { get; set; } = 60;

    /// <summary>Place latitude (for travel-distance checks). Null = unknown.</summary>
    public double? Latitude { get; set; }

    /// <summary>Place longitude (for travel-distance checks). Null = unknown.</summary>
    public double? Longitude { get; set; }

    /// <summary>Venue opening time in "HH:mm". Null = always open / unknown.</summary>
    public string? OpenTime { get; set; }

    /// <summary>Venue closing time in "HH:mm". Null = always open / unknown.</summary>
    public string? CloseTime { get; set; }

    /// <summary>Place category (e.g. Beach, Museum, Restaurant, Attractions). Null = unknown.</summary>
    public string? Category { get; set; }

    /// <summary>Type: "activity", "flight", "hotel_checkin", "transport".</summary>
    public string? Type { get; set; }

    public bool IsBooking { get; set; }
    
    /// <summary>Agent-specified travel/commute time in minutes to the NEXT activity. Null = unknown/unspecified.</summary>
    public int? TravelTimeMinutes { get; set; }
}

/// <summary>
/// A single day's schedule in the manual itinerary.
/// </summary>
public class ManualModeValidationDayDto
{
    public int DayNumber { get; set; }

    /// <summary>ISO date string YYYY-MM-DD for this day. Null = unknown.</summary>
    public string? Date { get; set; }

    public List<ManualModeActivityDto> Activities { get; set; } = new();
}

/// <summary>
/// Request payload for POST /api/manual-mode/validate.
/// Does not require a saved trip ID.
/// </summary>
public class ManualModeValidationRequest
{
    public string Destination { get; set; } = string.Empty;
    public int NumberOfDays { get; set; } = 1;

    /// <summary>Trip start date YYYY-MM-DD. Null = not set by agent yet.</summary>
    public string? StartDate { get; set; }

    /// <summary>Trip end date YYYY-MM-DD. Null = not set by agent yet.</summary>
    public string? EndDate { get; set; }

    public List<ManualModeValidationDayDto> Days { get; set; } = new();

    public List<SemiAiFlightDto> Flights { get; set; } = new();
    public SemiAiHotelDto? Hotel { get; set; }
    public List<SemiAiBookingDto> Bookings { get; set; } = new();
}

/// <summary>
/// Request payload for POST /api/manual-mode/fix.
/// Asks AI to resolve validation issues by adjusting timings/durations.
/// </summary>
public class ManualModeFixRequest
{
    public string Destination { get; set; } = string.Empty;
    public int NumberOfDays { get; set; } = 1;
    public string? StartDate { get; set; }
    public string? EndDate { get; set; }
    public List<ManualModeValidationDayDto> Days { get; set; } = new();
    public List<ManualModeValidationIssue> Issues { get; set; } = new();
    public List<SemiAiFlightDto> Flights { get; set; } = new();
    public SemiAiHotelDto? Hotel { get; set; }
    public List<SemiAiBookingDto> Bookings { get; set; } = new();
}

// ─── RESPONSE DTOs ────────────────────────────────────────────────────────────

/// <summary>
/// Severity levels for a validation issue.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ValidationIssueSeverity
{
    Error,
    Warning,
    Info
}

/// <summary>
/// A single validation issue identified by the AI.
/// </summary>
public class ManualModeValidationIssue
{
    /// <summary>Day number this issue belongs to (0 = trip-level).</summary>
    public int Day { get; set; }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public ValidationIssueSeverity Severity { get; set; } = ValidationIssueSeverity.Warning;

    /// <summary>Title of the activity this issue is about.</summary>
    public string Activity { get; set; } = string.Empty;

    /// <summary>Title of the next activity in sequence (for gap/overlap issues). Empty if not applicable.</summary>
    public string NextActivity { get; set; } = string.Empty;

    /// <summary>
    /// Machine-readable issue type:
    /// overlap, insufficient_gap, travel_time, opening_hours, duration_conflict,
    /// geographic_inefficiency, overloaded_day, unrealistic_schedule
    /// </summary>
    public string Type { get; set; } = string.Empty;

    /// <summary>Human-readable description of the problem.</summary>
    public string Message { get; set; } = string.Empty;
}

/// <summary>
/// Counts of issues per severity level.
/// </summary>
public class ManualModeValidationSummary
{
    public int Errors { get; set; }
    public int Warnings { get; set; }
    public int Infos { get; set; }
    public int TotalIssues => Errors + Warnings + Infos;
}

/// <summary>
/// Response payload returned by POST /api/manual-mode/validate.
/// </summary>
public class ManualModeValidationResponse
{
    /// <summary>True if no Error-level issues were found (warnings/infos are still allowed).</summary>
    public bool IsValid { get; set; } = true;

    public List<ManualModeValidationIssue> Issues { get; set; } = new();

    public ManualModeValidationSummary Summary { get; set; } = new();
}

/// <summary>
/// Response payload returned by POST /api/manual-mode/fix.
/// </summary>
public class ManualModeFixResponse
{
    public bool Success { get; set; } = true;

    /// <summary>AI explanation of what was fixed.</summary>
    public string Message { get; set; } = string.Empty;

    /// <summary>The corrected days with adjusted timings/durations.</summary>
    public List<ManualModeValidationDayDto> Days { get; set; } = new();

    /// <summary>List of human-readable changes made.</summary>
    public List<string> ChangesApplied { get; set; } = new();
}
