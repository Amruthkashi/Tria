using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Service interface for trip group member location sharing (P24 Level 1).
/// </summary>
public interface ITripLocationService
{
    /// <summary>
    /// Saves or updates the authenticated user's last shared location for a trip.
    /// Strictly authorized for the trip owner and confirmed trip members.
    /// </summary>
    Task<TripMemberLocationDto> UpdateLocationAsync(
        Guid tripId,
        Guid authenticatedUserId,
        double latitude,
        double longitude,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Retrieves all last shared locations for members of a specific trip.
    /// Strictly authorized for the trip owner and confirmed trip members.
    /// </summary>
    Task<IReadOnlyList<TripMemberLocationDto>> GetTripLocationsAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Stops location sharing by removing the authenticated user's location record for that trip.
    /// </summary>
    Task<bool> StopSharingLocationAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default);
}
