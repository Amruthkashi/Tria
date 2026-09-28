namespace backend.Models.Entities;

public class Category
{
    /// <summary>
    /// Unique primary key identifier for the Category (UUID).
    /// </summary>
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>
    /// Human-readable display name of the category (e.g. "Weekend Vacation", "Beaches").
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// URL-friendly canonical slug for consistent filtering and matching (e.g. "weekend-vacation", "beaches").
    /// </summary>
    public string Slug { get; set; } = string.Empty;

    /// <summary>
    /// Flag indicating whether this category is active and visible for selection.
    /// </summary>
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// Timestamp when this category was created in PostgreSQL.
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Navigation property to trips associated with this category.
    /// </summary>
    public ICollection<TripCategory> TripCategories { get; set; } = new List<TripCategory>();
}
