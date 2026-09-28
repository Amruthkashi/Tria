using System.ComponentModel.DataAnnotations;

namespace backend.Models.Entities;

/// <summary>
/// Represents the last shared geographical location for a member within a specific trip group.
/// Level 1: Trip-scoped, single latest location per user per trip (opt-in).
/// </summary>
public class TripMemberLocation
{
    /// <summary>
    /// Unique identifier for this location record.
    /// </summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Foreign key referencing the parent Trip.
    /// </summary>
    public Guid TripId { get; set; }

    /// <summary>
    /// Navigation property to the parent Trip.
    /// </summary>
    public Trip? Trip { get; set; }

    /// <summary>
    /// Foreign key referencing the UserProfile who shared their location.
    /// </summary>
    public Guid UserId { get; set; }

    /// <summary>
    /// Navigation property to the user's profile.
    /// </summary>
    public UserProfile? User { get; set; }

    /// <summary>
    /// Last shared latitude coordinate (-90 to 90).
    /// </summary>
    public double Latitude { get; set; }

    /// <summary>
    /// Last shared longitude coordinate (-180 to 180).
    /// </summary>
    public double Longitude { get; set; }

    /// <summary>
    /// UTC timestamp of when this location was last shared or updated.
    /// </summary>
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
