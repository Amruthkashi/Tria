namespace backend.Models.Entities;

public class UserProfile
{
    /// <summary>
    /// The unique identifier corresponding directly to the Supabase Auth User ID (UUID).
    /// </summary>
    public Guid Id { get; set; }

    /// <summary>
    /// User email address synced from Supabase Auth.
    /// </summary>
    public string Email { get; set; } = string.Empty;

    /// <summary>
    /// Unique username / handle.
    /// </summary>
    public string? Username { get; set; }

    /// <summary>
    /// User's display name or full name.
    /// </summary>
    public string? FullName { get; set; }

    /// <summary>
    /// URL to the user's avatar image.
    /// </summary>
    public string? AvatarUrl { get; set; }

    /// <summary>
    /// Timestamp when this profile record was created in PostgreSQL.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Timestamp when this profile record was last updated.
    /// </summary>
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Navigation property to the trips owned by this user.
    /// </summary>
    public ICollection<Trip> Trips { get; set; } = new List<Trip>();

    /// <summary>
    /// Navigation property to package group memberships for this user.
    /// </summary>
    public ICollection<TripMember> Memberships { get; set; } = new List<TripMember>();

    /// <summary>
    /// Navigation property to messages sent by this user across package trip groups.
    /// </summary>
    public ICollection<GroupMessage> SentMessages { get; set; } = new List<GroupMessage>();

    /// <summary>
    /// Navigation property to polls created by this user.
    /// </summary>
    public ICollection<TripPoll> CreatedPolls { get; set; } = new List<TripPoll>();

    /// <summary>
    /// Navigation property to poll votes cast by this user.
    /// </summary>
    public ICollection<PollVote> PollVotes { get; set; } = new List<PollVote>();

    /// <summary>
    /// Navigation property to trip locations shared by this user.
    /// </summary>
    public ICollection<TripMemberLocation> SharedLocations { get; set; } = new List<TripMemberLocation>();
}
