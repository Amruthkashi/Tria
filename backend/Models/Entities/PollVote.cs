namespace backend.Models.Entities;

public class PollVote
{
    /// <summary>
    /// Unique primary key identifier for the vote record (UUID).
    /// </summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Foreign key referencing the parent TripPoll ID.
    /// </summary>
    public Guid PollId { get; set; }

    /// <summary>
    /// Navigation property to the parent TripPoll.
    /// </summary>
    public TripPoll? Poll { get; set; }

    /// <summary>
    /// Foreign key referencing the selected PollOption ID.
    /// </summary>
    public Guid OptionId { get; set; }

    /// <summary>
    /// Navigation property to the selected PollOption.
    /// </summary>
    public PollOption? Option { get; set; }

    /// <summary>
    /// Foreign key referencing the voting UserProfile ID.
    /// </summary>
    public Guid UserId { get; set; }

    /// <summary>
    /// Navigation property to the voting UserProfile.
    /// </summary>
    public UserProfile? User { get; set; }

    /// <summary>
    /// Timestamp when this vote was cast.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
