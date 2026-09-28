using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

/// <summary>
/// Service implementation for trip-scoped member location sharing (P24 Level 1).
/// </summary>
public class TripLocationService : ITripLocationService
{
    private readonly AppDbContext _db;
    private readonly ILogger<TripLocationService> _logger;

    public TripLocationService(AppDbContext db, ILogger<TripLocationService> logger)
    {
        _db = db;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task<TripMemberLocationDto> UpdateLocationAsync(
        Guid tripId,
        Guid authenticatedUserId,
        double latitude,
        double longitude,
        CancellationToken cancellationToken = default)
    {
        // 1. Coordinate range validation
        if (latitude < -90.0 || latitude > 90.0)
        {
            throw new ArgumentOutOfRangeException(nameof(latitude), "Latitude must be between -90 and 90 degrees.");
        }
        if (longitude < -180.0 || longitude > 180.0)
        {
            throw new ArgumentOutOfRangeException(nameof(longitude), "Longitude must be between -180 and 180 degrees.");
        }

        // 2. Verify trip exists and enforce authorization
        await VerifyTripMembershipAsync(tripId, authenticatedUserId, cancellationToken);

        // 3. Find existing location or create new (unique constraint: 1 location per user per trip)
        var existing = await _db.TripMemberLocations
            .FirstOrDefaultAsync(l => l.TripId == tripId && l.UserId == authenticatedUserId, cancellationToken);

        var utcNow = DateTime.UtcNow;

        if (existing != null)
        {
            existing.Latitude = latitude;
            existing.Longitude = longitude;
            existing.UpdatedAt = utcNow;
        }
        else
        {
            var newLocation = new TripMemberLocation
            {
                Id = Guid.NewGuid(),
                TripId = tripId,
                UserId = authenticatedUserId,
                Latitude = latitude,
                Longitude = longitude,
                UpdatedAt = utcNow
            };
            _db.TripMemberLocations.Add(newLocation);
            existing = newLocation;
        }

        await _db.SaveChangesAsync(cancellationToken);

        // 4. Retrieve user profile for rich DTO response
        var userProfile = await _db.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == authenticatedUserId, cancellationToken);

        _logger.LogInformation("Location updated for User {UserId} in Trip {TripId}: ({Lat}, {Lon})",
            authenticatedUserId, tripId, latitude, longitude);

        return new TripMemberLocationDto(
            existing.Id,
            existing.TripId,
            existing.UserId,
            userProfile?.Username,
            userProfile?.FullName,
            userProfile?.AvatarUrl,
            existing.Latitude,
            existing.Longitude,
            existing.UpdatedAt,
            IsCurrentUser: true
        );
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<TripMemberLocationDto>> GetTripLocationsAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default)
    {
        // 1. Verify trip exists and enforce authorization
        await VerifyTripMembershipAsync(tripId, authenticatedUserId, cancellationToken);

        // 2. Query all member locations for this trip
        var locations = await _db.TripMemberLocations
            .AsNoTracking()
            .Where(l => l.TripId == tripId)
            .Include(l => l.User)
            .OrderByDescending(l => l.UpdatedAt)
            .Select(l => new TripMemberLocationDto(
                l.Id,
                l.TripId,
                l.UserId,
                l.User != null ? l.User.Username : null,
                l.User != null ? l.User.FullName : null,
                l.User != null ? l.User.AvatarUrl : null,
                l.Latitude,
                l.Longitude,
                l.UpdatedAt,
                l.UserId == authenticatedUserId
            ))
            .ToListAsync(cancellationToken);

        return locations;
    }

    /// <inheritdoc />
    public async Task<bool> StopSharingLocationAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default)
    {
        // 1. Verify trip exists and enforce authorization
        await VerifyTripMembershipAsync(tripId, authenticatedUserId, cancellationToken);

        // 2. Remove the user's location record for this trip
        var existing = await _db.TripMemberLocations
            .FirstOrDefaultAsync(l => l.TripId == tripId && l.UserId == authenticatedUserId, cancellationToken);

        if (existing != null)
        {
            _db.TripMemberLocations.Remove(existing);
            await _db.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("User {UserId} stopped sharing location in Trip {TripId}", authenticatedUserId, tripId);
            return true;
        }

        return false;
    }

    /// <summary>
    /// Verifies that the trip exists and the user is either the trip owner or a confirmed trip member.
    /// Throws KeyNotFoundException if the trip does not exist.
    /// Throws UnauthorizedAccessException if the user is neither the owner nor a member.
    /// </summary>
    private async Task VerifyTripMembershipAsync(Guid tripId, Guid authenticatedUserId, CancellationToken cancellationToken)
    {
        var trip = await _db.Trips
            .AsNoTracking()
            .Where(t => t.Id == tripId)
            .Select(t => new { t.Id, t.OwnerId })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip {TripId} not found during location authorization check", tripId);
            throw new KeyNotFoundException($"Trip {tripId} not found.");
        }

        bool isMember = await _db.TripMembers.AnyAsync(
            m => m.TripId == tripId && m.UserId == authenticatedUserId,
            cancellationToken);

        if (trip.OwnerId != authenticatedUserId && !isMember)
        {
            _logger.LogWarning("User {UserId} unauthorized to access locations for Trip {TripId} (Owner: {OwnerId})",
                authenticatedUserId, tripId, trip.OwnerId);
            throw new UnauthorizedAccessException("You do not have permission to view or share locations for this trip.");
        }
    }
}
