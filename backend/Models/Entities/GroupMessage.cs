namespace backend.Models.Entities;

public class GroupMessage
{
    /// <summary>
    /// Unique primary key identifier for the group message (UUID).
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
    /// Foreign key referencing the author UserProfile ID.
    /// </summary>
    public Guid SenderId { get; set; }

    /// <summary>
    /// Navigation property to the author UserProfile.
    /// </summary>
    public UserProfile? Sender { get; set; }

    /// <summary>
    /// Message body content.
    /// </summary>
    public string Text { get; set; } = string.Empty;

    /// <summary>
    /// Indicates whether this message is pinned to the top of the group chat feed.
    /// </summary>
    public bool IsPinned { get; set; } = false;

    /// <summary>
    /// Timestamp when this message was sent.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
