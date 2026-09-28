namespace backend.Models.Entities;

public class PollOption
{
    /// <summary>
    /// Unique primary key identifier for the poll option (UUID).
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
    /// Display text of this voting option.
    /// </summary>
    public string OptionText { get; set; } = string.Empty;

    /// <summary>
    /// Display order / ranking of this option within the poll.
    /// </summary>
    public int Order { get; set; } = 0;

    /// <summary>
    /// Votes cast specifically for this option.
    /// </summary>
    public ICollection<PollVote> Votes { get; set; } = new List<PollVote>();
}
