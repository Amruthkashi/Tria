using System.Text.Json;

namespace backend.Models.Entities;

public class Trip
{
    /// <summary>
    /// Unique primary key identifier for the trip (UUID).
    /// </summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Foreign key referencing the owner/creator's UserProfile ID (Supabase User UUID).
    /// </summary>
    public Guid OwnerId { get; set; }

    /// <summary>
    /// Navigation property to the owner's UserProfile.
    /// </summary>
    public UserProfile? Owner { get; set; }

    /// <summary>
    /// Human-readable title/name of the trip (e.g. "Goa Luxury Coastal Escape").
    /// </summary>
    public string Title { get; set; } = string.Empty;

    /// <summary>
    /// Primary destination name (e.g. "Goa", "Tokyo", "Switzerland").
    /// </summary>
    public string Destination { get; set; } = string.Empty;

    /// <summary>
    /// Trip category tag (e.g. "BEACH & WELLNESS", "DRAFT ITINERARY", "PUBLISHED PACKAGE").
    /// </summary>
    public string? Category { get; set; }

    /// <summary>
    /// Current trip lifecycle status ("Draft", "Saved", "Published", "Active", "Archived").
    /// "Draft" and "Saved" are private to the trip owner; "Published" and "Active" are public agent packages.
    /// </summary>
    public string Status { get; set; } = "Draft";

    /// <summary>
    /// Scheduled start date (YYYY-MM-DD).
    /// </summary>
    public DateOnly? StartDate { get; set; }

    /// <summary>
    /// Scheduled end date (YYYY-MM-DD).
    /// </summary>
    public DateOnly? EndDate { get; set; }

    /// <summary>
    /// Total duration in days.
    /// </summary>
    public int TotalDays { get; set; } = 1;

    /// <summary>
    /// Formatted package or estimated price (e.g. "₹1,45,000").
    /// </summary>
    public string? Price { get; set; }

    /// <summary>
    /// Client group / pax summary (e.g. "The Sharma Family • 6 Travellers").
    /// </summary>
    public string? ClientGroup { get; set; }

    /// <summary>
    /// URL to the trip's cover image.
    /// </summary>
    public string? CoverImageUrl { get; set; }

    /// <summary>
    /// Primary accommodation name (e.g. "Taj Exotica Resort & Spa").
    /// </summary>
    public string? PrimaryHotel { get; set; }

    /// <summary>
    /// Primary flight identifier (e.g. "Air India AI302").
    /// </summary>
    public string? PrimaryFlight { get; set; }

    /// <summary>
    /// Structured itinerary days, places, activities, routes, and metadata stored as PostgreSQL JSONB.
    /// </summary>
    public JsonDocument? ItineraryData { get; set; }

    /// <summary>
    /// Unique 6-numeric-digit code used by members to join the package trip group (e.g. "739241").
    /// Nullable for backward compatibility; unique across non-null values.
    /// </summary>
    public string? JoinCode { get; set; }

    /// <summary>
    /// Members/travelers and admins associated with this trip package group.
    /// </summary>
    public ICollection<TripMember> Members { get; set; } = new List<TripMember>();

    /// <summary>
    /// Chat messages sent in this package group.
    /// </summary>
    public ICollection<GroupMessage> Messages { get; set; } = new List<GroupMessage>();

    /// <summary>
    /// Polls created for this trip package group.
    /// </summary>
    public ICollection<TripPoll> Polls { get; set; } = new List<TripPoll>();

    /// <summary>
    /// Multiple categories associated with this trip package.
    /// </summary>
    public ICollection<TripCategory> TripCategories { get; set; } = new List<TripCategory>();

    /// <summary>
    /// Last shared locations for members of this trip group.
    /// </summary>
    public ICollection<TripMemberLocation> MemberLocations { get; set; } = new List<TripMemberLocation>();

    /// <summary>
    /// Timestamp when this trip record was created in PostgreSQL.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Timestamp when this trip record was last updated.
    /// </summary>
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
