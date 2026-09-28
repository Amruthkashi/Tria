namespace backend.Models.Entities;

public class TripCategory
{
    /// <summary>
    /// Foreign key referencing the associated Trip (UUID).
    /// </summary>
    public Guid TripId { get; set; }

    /// <summary>
    /// Navigation property to the Trip.
    /// </summary>
    public Trip? Trip { get; set; }

    /// <summary>
    /// Foreign key referencing the associated Category (UUID).
    /// </summary>
    public Guid CategoryId { get; set; }

    /// <summary>
    /// Navigation property to the Category.
    /// </summary>
    public Category? Category { get; set; }

    /// <summary>
    /// Timestamp when this association was created in PostgreSQL.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
