namespace backend.Models.Entities;

public class TripMember
{
    /// <summary>
    /// Unique primary key identifier for the trip membership record (UUID).
    /// </summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Foreign key referencing the parent Trip ID.
    /// </summary>
    public Guid TripId { get; set; }

    /// <summary>
    /// Navigation property to the parent Trip.
    /// </summary>
    public Trip? Trip { get; set; }

    /// <summary>
    /// Foreign key referencing the participating UserProfile ID.
    /// </summary>
    public Guid UserId { get; set; }

    /// <summary>
    /// Navigation property to the participating UserProfile.
    /// </summary>
    public UserProfile? User { get; set; }

    /// <summary>
    /// Membership role within the package group (e.g. "Admin" for the agent, "Member" for travelers).
    /// </summary>
    public string Role { get; set; } = "Member";

    /// <summary>
    /// Timestamp when this user joined or was added to the trip package group.
    /// </summary>
    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
}
