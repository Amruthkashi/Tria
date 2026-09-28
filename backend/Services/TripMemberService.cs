using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class TripMemberService : ITripMemberService
{
    private readonly AppDbContext _db;
    private readonly ILogger<TripMemberService> _logger;

    public TripMemberService(AppDbContext db, ILogger<TripMemberService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<IReadOnlyList<TripMemberDto>> GetTripMembersAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default)
    {
        // 1. Verify trip exists and retrieve its OwnerId
        var trip = await _db.Trips
            .AsNoTracking()
            .Where(t => t.Id == tripId)
            .Select(t => new { t.Id, t.OwnerId })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip {TripId} not found while querying trip members", tripId);
            throw new KeyNotFoundException($"Trip {tripId} not found.");
        }

        // 2. Enforce authorization: Trip owner/agent OR any joined TripMember can view members
        bool isMember = await _db.TripMembers.AnyAsync(
            tm => tm.TripId == tripId && tm.UserId == authenticatedUserId,
            cancellationToken);

        if (trip.OwnerId != authenticatedUserId && !isMember)
        {
            _logger.LogWarning("User {UserId} unauthorized to view members for Trip {TripId} (Owner: {OwnerId})",
                authenticatedUserId, tripId, trip.OwnerId);
            throw new UnauthorizedAccessException("You do not have permission to view members for this trip.");
        }

        // 3. Query TripMembers with UserProfile projection only (lean query, no messages/polls/itinerary)
        var rawMembers = await _db.TripMembers
            .AsNoTracking()
            .Where(tm => tm.TripId == tripId)
            .Include(tm => tm.User)
            .Select(tm => new TripMemberDto(
                tm.Id,
                tm.UserId,
                tm.User != null ? tm.User.FullName : null,
                tm.User != null ? tm.User.Username : null,
                tm.User != null ? tm.User.Email : string.Empty,
                tm.User != null ? tm.User.AvatarUrl : null,
                tm.Role,
                tm.JoinedAt
            ))
            .ToListAsync(cancellationToken);

        // 4. Order: Admin/owner first, then members by JoinedAt ascending
        return rawMembers
            .OrderByDescending(m => m.Role.Equals("Admin", StringComparison.OrdinalIgnoreCase))
            .ThenBy(m => m.JoinedAt)
            .ToList();
    }

    public async Task<JoinTripResponse> JoinTripAsync(
        Guid tripId,
        Guid authenticatedUserId,
        string? userEmail = null,
        string? userFullName = null,
        CancellationToken cancellationToken = default)
    {
        // 1. Verify trip exists and retrieve status, owner, and EndDate
        var trip = await _db.Trips
            .Where(t => t.Id == tripId)
            .Select(t => new { t.Id, t.Status, t.OwnerId, t.Title, t.Destination, t.EndDate })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip {TripId} not found while attempting to join", tripId);
            throw new KeyNotFoundException($"Trip {tripId} not found.");
        }

        // 2. Verify trip status is Published or Active (Draft trips cannot be joined)
        var isPublishedOrActive = string.Equals(trip.Status, "Published", StringComparison.OrdinalIgnoreCase) ||
                                  string.Equals(trip.Status, "Active", StringComparison.OrdinalIgnoreCase);

        if (!isPublishedOrActive)
        {
            _logger.LogWarning("User {UserId} attempted to join Trip {TripId} which is not Published/Active (Status: {Status})",
                authenticatedUserId, tripId, trip.Status);
            throw new InvalidOperationException("Only Published or Active packages can be joined.");
        }

        // 3. Verify trip has not expired using Asia/Kolkata business date
        if (BusinessDateHelper.IsExpired(trip.EndDate))
        {
            _logger.LogWarning("User {UserId} attempted to join expired Trip {TripId} (EndDate: {EndDate})",
                authenticatedUserId, tripId, trip.EndDate);
            throw new InvalidOperationException("This travel package has expired and can no longer be joined or booked.");
        }

        // 4. If user is the trip owner/creator, reject duplicate join/booking attempt
        if (trip.OwnerId == authenticatedUserId)
        {
            _logger.LogWarning("User {UserId} is the owner/creator of Trip {TripId} and attempted to join.",
                authenticatedUserId, tripId);
            throw new InvalidOperationException("You are the owner of this trip package and are already a member.");
        }

        // 5. Check if user is already a member (Admin or Member) and reject duplicate join/booking
        var existingMember = await _db.TripMembers
            .FirstOrDefaultAsync(tm => tm.TripId == tripId && tm.UserId == authenticatedUserId, cancellationToken);

        if (existingMember != null)
        {
            _logger.LogWarning("User {UserId} is already a member of Trip {TripId} (Role: {Role}). Rejecting duplicate join.",
                authenticatedUserId, tripId, existingMember.Role);
            throw new InvalidOperationException("You have already joined this trip package.");
        }

        // 6. Ensure UserProfile exists in database for referential integrity
        var userProfile = await _db.UserProfiles
            .FirstOrDefaultAsync(p => p.Id == authenticatedUserId, cancellationToken);

        if (userProfile == null)
        {
            userProfile = new UserProfile
            {
                Id = authenticatedUserId,
                Email = !string.IsNullOrWhiteSpace(userEmail) ? userEmail : $"{authenticatedUserId}@auth.supabase",
                FullName = userFullName,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _db.UserProfiles.Add(userProfile);
            await _db.SaveChangesAsync(cancellationToken);
        }

        // 7. Create new TripMember with Role = "Member"
        var newMember = new TripMember
        {
            Id = Guid.NewGuid(),
            TripId = tripId,
            UserId = authenticatedUserId,
            Role = "Member",
            JoinedAt = DateTime.UtcNow
        };

        _db.TripMembers.Add(newMember);

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("User {UserId} successfully joined Trip {TripId} ('{Title}') as Member",
                authenticatedUserId, tripId, trip.Title);
            return new JoinTripResponse(tripId, true, false, trip.Title, trip.Destination);
        }
        catch (DbUpdateException ex)
        {
            // Concurrency protection: composite unique constraint ix_trip_members_trip_id_user_id caught duplicate
            _logger.LogWarning(ex, "Concurrent duplicate join caught for User {UserId} on Trip {TripId}", authenticatedUserId, tripId);
            throw new InvalidOperationException("You have already joined this trip package.");
        }
    }

    public async Task<JoinTripResponse> JoinTripByCodeAsync(
        string joinCode,
        Guid authenticatedUserId,
        string? userEmail = null,
        string? userFullName = null,
        CancellationToken cancellationToken = default)
    {
        // 1. Before querying JoinCode: Trim code and validate exactly 6 numeric digits
        var normalizedCode = joinCode?.Trim();
        if (string.IsNullOrEmpty(normalizedCode) || normalizedCode.Length != 6 || !normalizedCode.All(char.IsDigit))
        {
            _logger.LogWarning("Join trip by code rejected invalid code format: '{Code}'", joinCode);
            throw new ArgumentException("Join code must be exactly 6 numeric digits.");
        }

        // 2. Query trip by JoinCode
        var trip = await _db.Trips
            .Where(t => t.JoinCode == normalizedCode)
            .Select(t => new { t.Id, t.Status, t.OwnerId, t.Title, t.Destination, t.EndDate })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip with join code '{JoinCode}' not found", normalizedCode);
            throw new KeyNotFoundException($"No trip found matching join code '{normalizedCode}'.");
        }

        // 3. Verify status is Published or Active
        var isPublishedOrActive = string.Equals(trip.Status, "Published", StringComparison.OrdinalIgnoreCase) ||
                                  string.Equals(trip.Status, "Active", StringComparison.OrdinalIgnoreCase);

        if (!isPublishedOrActive)
        {
            _logger.LogWarning("Trip {TripId} with join code '{JoinCode}' is not Published/Active (Status: {Status})",
                trip.Id, normalizedCode, trip.Status);
            throw new InvalidOperationException("Only Published or Active packages can be joined.");
        }

        // 4. Verify trip has not expired using Asia/Kolkata business date
        if (BusinessDateHelper.IsExpired(trip.EndDate))
        {
            _logger.LogWarning("User {UserId} attempted to join expired Trip {TripId} with code '{Code}' (EndDate: {EndDate})",
                authenticatedUserId, trip.Id, normalizedCode, trip.EndDate);
            throw new InvalidOperationException("This travel package has expired and can no longer be joined or booked.");
        }

        // 5. If the authenticated user is already the Trip Owner, reject duplicate join
        if (trip.OwnerId == authenticatedUserId)
        {
            _logger.LogWarning("Authenticated user {UserId} is already the Owner of Trip {TripId}.",
                authenticatedUserId, trip.Id);
            throw new InvalidOperationException("You are the owner of this trip package and are already a member.");
        }

        // 6. Delegate to JoinTripAsync to handle membership check, profile creation, and member insert
        return await JoinTripAsync(trip.Id, authenticatedUserId, userEmail, userFullName, cancellationToken);
    }
}
