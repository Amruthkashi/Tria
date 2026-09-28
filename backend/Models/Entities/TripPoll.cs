namespace backend.Models.Entities;

public class TripPoll
{
    /// <summary>
    /// Unique primary key identifier for the trip poll (UUID).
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
    /// Foreign key referencing the creator's UserProfile ID.
    /// </summary>
    public Guid CreatedById { get; set; }

    /// <summary>
    /// Navigation property to the creator's UserProfile.
    /// </summary>
    public UserProfile? CreatedBy { get; set; }

    /// <summary>
    /// The question or topic being voted on.
    /// </summary>
    public string Question { get; set; } = string.Empty;

    /// <summary>
    /// Indicates whether voting is closed on this poll.
    /// </summary>
    public bool IsClosed { get; set; } = false;

    /// <summary>
    /// Timestamp when this poll was created.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Selectable voting options for this poll.
    /// </summary>
    public ICollection<PollOption> Options { get; set; } = new List<PollOption>();

    /// <summary>
    /// Votes cast by group members on this poll.
    /// </summary>
    public ICollection<PollVote> Votes { get; set; } = new List<PollVote>();
}
