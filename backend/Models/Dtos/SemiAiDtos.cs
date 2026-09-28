using System.Text.Json.Serialization;

namespace backend.Models.Dtos;

/// <summary>
/// Core trip context payload for the Semi-AI planning engine.
/// </summary>
public class SemiAiTripContextDto
{
    public string Title { get; set; } = string.Empty;
    public string Destination { get; set; } = string.Empty;
    public string? StartDate { get; set; } // YYYY-MM-DD
    public string? EndDate { get; set; }   // YYYY-MM-DD
    public int TotalDays { get; set; } = 1;
    public string? Budget { get; set; }
    public int Travelers { get; set; } = 1;
}

/// <summary>
/// Flight leg representation matching existing client booking details.
/// </summary>
public class SemiAiFlightDto
{
    public string Type { get; set; } = "Outbound"; // Outbound or Return
    public string FlightNumber { get; set; } = string.Empty;
    public string? Airline { get; set; }
    public string? DepartureDate { get; set; } // YYYY-MM-DD
    public string? DepartureTime { get; set; } // HH:mm or "10:30 AM"
    public string? DepartureAirport { get; set; }
    public string? ArrivalDate { get; set; } // YYYY-MM-DD
    public string? ArrivalTime { get; set; } // HH:mm or "01:00 PM"
    public string? ArrivalAirport { get; set; }
    public int DurationMinutes { get; set; }
}

/// <summary>
/// Hotel booking representation matching existing client booking details.
/// </summary>
public class SemiAiHotelDto
{
    public string? Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Location { get; set; }
    public string? Address { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double? Rating { get; set; }
    public string? ImageUrl { get; set; }
    public string? CheckInDate { get; set; }  // YYYY-MM-DD
    public string? CheckInTime { get; set; }  // e.g. "14:00" or "02:00 PM"
    public string? CheckOutDate { get; set; } // YYYY-MM-DD
    public string? CheckOutTime { get; set; } // e.g. "11:00" or "11:00 AM"
}

/// <summary>
/// Pre-booked transport, tour, or fixed activity matching client booking details.
/// </summary>
public class SemiAiBookingDto
{
    public string Id { get; set; } = string.Empty;
    public string Type { get; set; } = "transport"; // transport, tour, activity, etc.
    public string Title { get; set; } = string.Empty;
    public string? Date { get; set; } // YYYY-MM-DD
    public string? StartTime { get; set; } // HH:mm
    public string? EndTime { get; set; }   // HH:mm
    public string? Location { get; set; }
    public string? Notes { get; set; }
}

/// <summary>
/// Normalized place selected by the user in the Semi-AI Pick Places screen.
/// </summary>
public class SemiAiSelectedPlaceDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = "Attractions";
    public string Location { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public int EstimatedVisitDurationMinutes { get; set; } = 90;
    public string? OpeningTime { get; set; } // HH:mm
    public string? ClosingTime { get; set; } // HH:mm
    public double Rating { get; set; } = 4.5;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public string? Address { get; set; }
}

/// <summary>
/// Complete request payload sent to POST /api/trips/{tripId}/semi-ai/generate.
/// </summary>
public class SemiAiGenerationRequest
{
    public SemiAiTripContextDto Trip { get; set; } = new();
    public List<SemiAiFlightDto> Flights { get; set; } = new();
    public SemiAiHotelDto? Hotel { get; set; }
    public List<SemiAiBookingDto> Bookings { get; set; } = new();
    public List<SemiAiSelectedPlaceDto> SelectedPlaces { get; set; } = new();
}

/// <summary>
/// Activity scheduled by the Semi-AI engine.
/// </summary>
public class SemiAiActivityDto
{
    public string Id { get; set; } = string.Empty;
    public string Type { get; set; } = "place"; // place, flight, hotel_checkin, transport
    public string? PlaceId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "Attractions";
    public string StartTime { get; set; } = "10:00"; // HH:mm
    public string EndTime { get; set; } = "11:30";   // HH:mm
    public int DurationMinutes { get; set; } = 90;
    public int TravelTimeMinutes { get; set; } = 0;
    public bool IsEstimatedTravelTime { get; set; } = false;
    public double? TravelDistanceKm { get; set; }
    public string? Location { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsFixed { get; set; } = false;
    public string? BookingId { get; set; }
    public string? Notes { get; set; }
    public string? RelatedActivityId { get; set; }
    public bool IsAiAdded { get; set; } = false;
    public bool IsNextDay { get; set; } = false;
}

/// <summary>
/// A day in the generated Semi-AI itinerary.
/// </summary>
public class SemiAiDayDto
{
    public int DayNumber { get; set; }
    public string Date { get; set; } = string.Empty; // YYYY-MM-DD
    public string Title { get; set; } = string.Empty;
    public List<SemiAiActivityDto> Activities { get; set; } = new();
    public string? AiInsight { get; set; }
}

/// <summary>
/// Representation of a place that could not fit into the schedule.
/// </summary>
public class SemiAiUnscheduledPlaceDto
{
    public string PlaceId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
}

/// <summary>
/// High-level summary of the generated itinerary.
/// </summary>
public class SemiAiSummaryDto
{
    public int TotalDays { get; set; }
    public int ScheduledPlaces { get; set; }
    public int UnscheduledPlaces { get; set; }
}

/// <summary>
/// Response payload returned by the Semi-AI generation endpoint.
/// </summary>
public class SemiAiGenerationResponse
{
    public bool Success { get; set; } = true;
    public SemiAiSummaryDto Summary { get; set; } = new();
    public List<SemiAiDayDto> Days { get; set; } = new();
    public List<SemiAiUnscheduledPlaceDto> UnscheduledPlaces { get; set; } = new();
    public List<string> Warnings { get; set; } = new();
    public List<string> OptimizationNotes { get; set; } = new();

    /// <summary>
    /// Server-side undo snapshots for contextual AI edits.
    /// Key: snapshotId, Value: snapshot containing DayNumber and original activities list.
    /// </summary>
    public Dictionary<string, ContextualDaySnapshotDto> ContextualUndoSnapshots { get; set; } = new();
}

/// <summary>
/// Authoritative server-side snapshot of a day's activities before an AI replacement was applied.
/// </summary>
public class ContextualDaySnapshotDto
{
    public string SnapshotId { get; set; } = string.Empty;
    public int DayNumber { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public List<SemiAiActivityDto> Activities { get; set; } = new();
    public string ReplacedActivityId { get; set; } = string.Empty;
    public string ReplacedActivityTitle { get; set; } = string.Empty;
    public string ReplacementPlaceName { get; set; } = string.Empty;
    public int? TargetDayNumber { get; set; }
    public List<SemiAiActivityDto>? TargetDayActivities { get; set; }
}
