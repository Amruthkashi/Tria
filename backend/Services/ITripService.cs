using backend.Models.Dtos;

namespace backend.Services;

public interface ITripService
{
    /// <summary>
    /// Creates a new draft trip for the specified authenticated owner.
    /// </summary>
    Task<TripResponse> CreateTripAsync(Guid ownerId, CreateTripRequest request, CancellationToken cancellationToken = default);

    /// <summary>
    /// Retrieves all trips owned by the specified authenticated user.
    /// </summary>
    Task<IReadOnlyList<TripResponse>> GetUserTripsAsync(Guid ownerId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Retrieves a single trip by ID if and only if it belongs to the authenticated owner.
    /// </summary>
    Task<TripResponse?> GetTripByIdAsync(Guid tripId, Guid ownerId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Updates an existing trip if and only if it belongs to the authenticated owner.
    /// Returns null if the trip is not found or not owned by the user.
    /// </summary>
    Task<TripResponse?> UpdateTripAsync(Guid tripId, Guid ownerId, UpdateTripRequest request, CancellationToken cancellationToken = default);

    /// <summary>
    /// Deletes an existing trip if and only if it belongs to the authenticated owner.
    /// Returns true if deleted, false if not found or not owned by the user.
    /// </summary>
    Task<bool> DeleteTripAsync(Guid tripId, Guid ownerId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Retrieves published/active packages available for Normal Users with optional search, category filter, and exclusion of already-joined trips.
    /// Excludes expired packages based on Asia/Kolkata business date.
    /// </summary>
    Task<IReadOnlyList<PublishedPackageResponse>> GetPublishedPackagesAsync(string? search = null, string? category = null, Guid? requestingUserId = null, CancellationToken cancellationToken = default);

    /// <summary>
    /// Retrieves public details of a published package, strictly excluding private Travel Agent information, and evaluating membership status and expiry.
    /// </summary>
    Task<PublishedPackageResponse?> GetPublishedPackageByIdAsync(Guid tripId, Guid? requestingUserId = null, CancellationToken cancellationToken = default);
}
