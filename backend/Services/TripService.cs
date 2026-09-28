using System.Security.Cryptography;
using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class TripService : ITripService
{
    private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "Draft",
        "Saved",
        "Published",
        "Active",
        "Archived"
    };

    private readonly AppDbContext _db;
    private readonly ILogger<TripService> _logger;

    public TripService(AppDbContext db, ILogger<TripService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<TripResponse> CreateTripAsync(Guid ownerId, CreateTripRequest request, CancellationToken cancellationToken = default)
    {
        // 1. Verify UserProfile exists in database; if missing, automatically provision record
        var ownerExists = await _db.UserProfiles
            .AnyAsync(u => u.Id == ownerId, cancellationToken);

        if (!ownerExists)
        {
            _logger.LogInformation("UserProfile {OwnerId} not found during trip creation; auto-provisioning profile record", ownerId);
            var newProfile = new UserProfile
            {
                Id = ownerId,
                Email = $"{ownerId}@auth.supabase",
                Username = "traveler",
                FullName = "Traveler",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _db.UserProfiles.Add(newProfile);
            await _db.SaveChangesAsync(cancellationToken);
        }

        // 2. Validate request parameters
        ValidateCreateTripRequest(request);

        // 3. Begin atomic transaction for Trip, JoinCode (if published), and TripMember (Admin)
        await using var transaction = await _db.Database.BeginTransactionAsync(cancellationToken);

        // Determine initial status: use request.Status if provided, defaulting to "Draft"
        var status = !string.IsNullOrWhiteSpace(request.Status) ? request.Status.Trim() : "Draft";

        // If Published or Active, generate unique JoinCode
        string? joinCode = null;
        if (string.Equals(status, "Published", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(status, "Active", StringComparison.OrdinalIgnoreCase))
        {
            joinCode = await GenerateUniqueJoinCodeAsync(cancellationToken);
        }

        // Construct Trip entity
        var trip = new Trip
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            Title = request.Title.Trim(),
            Destination = request.Destination.Trim(),
            Category = request.Category?.Trim(),
            Status = status,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            TotalDays = request.TotalDays,
            Price = request.Price?.Trim(),
            ClientGroup = request.ClientGroup?.Trim(),
            CoverImageUrl = request.CoverImageUrl?.Trim(),
            PrimaryHotel = request.PrimaryHotel?.Trim(),
            PrimaryFlight = request.PrimaryFlight?.Trim(),
            ItineraryData = request.ItineraryData,
            JoinCode = joinCode,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.Trips.Add(trip);

        // Associate multiple categories if provided
        var associatedCategories = new List<CategoryDto>();
        if (request.CategoryIds != null && request.CategoryIds.Count > 0)
        {
            var validCategories = await _db.Categories
                .Where(c => request.CategoryIds.Contains(c.Id))
                .ToListAsync(cancellationToken);

            foreach (var cat in validCategories)
            {
                _db.TripCategories.Add(new TripCategory
                {
                    TripId = trip.Id,
                    CategoryId = cat.Id,
                    CreatedAt = DateTime.UtcNow
                });
                associatedCategories.Add(new CategoryDto(cat.Id, cat.Name, cat.Slug, cat.IsActive));
            }
        }

        // Create owner TripMember with Role = Admin
        var adminMember = new TripMember
        {
            Id = Guid.NewGuid(),
            TripId = trip.Id,
            UserId = ownerId,
            Role = "Admin",
            JoinedAt = DateTime.UtcNow
        };

        _db.TripMembers.Add(adminMember);

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        _logger.LogInformation("Trip {TripId} (Status: {Status}, JoinCode: {JoinCode}) successfully created with owner Admin {OwnerId}", trip.Id, trip.Status, trip.JoinCode ?? "none", ownerId);

        return MapToTripResponse(trip, associatedCategories, memberCount: 0);
    }

    public async Task<IReadOnlyList<TripResponse>> GetUserTripsAsync(Guid ownerId, CancellationToken cancellationToken = default)
    {
        return await _db.Trips
            .AsNoTracking()
            .Include(t => t.TripCategories)
                .ThenInclude(tc => tc.Category)
            .Where(t => t.OwnerId == ownerId || t.Members.Any(m => m.UserId == ownerId))
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new TripResponse(
                t.Id,
                t.OwnerId,
                t.Title,
                t.Destination,
                t.Category,
                t.Status,
                t.StartDate,
                t.EndDate,
                t.TotalDays,
                t.Price,
                t.ClientGroup,
                t.CoverImageUrl,
                t.PrimaryHotel,
                t.PrimaryFlight,
                t.ItineraryData,
                t.CreatedAt,
                t.UpdatedAt,
                t.JoinCode,
                t.TripCategories
                    .Where(tc => tc.Category != null)
                    .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
                    .ToList(),
                t.Members.Count(m => m.UserId != t.OwnerId)
            ))
            .ToListAsync(cancellationToken);
    }

    public async Task<TripResponse?> GetTripByIdAsync(Guid tripId, Guid ownerId, CancellationToken cancellationToken = default)
    {
        return await _db.Trips
            .AsNoTracking()
            .Include(t => t.TripCategories)
                .ThenInclude(tc => tc.Category)
            .Where(t => t.Id == tripId && (t.OwnerId == ownerId || t.Members.Any(m => m.UserId == ownerId)))
            .Select(t => new TripResponse(
                t.Id,
                t.OwnerId,
                t.Title,
                t.Destination,
                t.Category,
                t.Status,
                t.StartDate,
                t.EndDate,
                t.TotalDays,
                t.Price,
                t.ClientGroup,
                t.CoverImageUrl,
                t.PrimaryHotel,
                t.PrimaryFlight,
                t.ItineraryData,
                t.CreatedAt,
                t.UpdatedAt,
                t.JoinCode,
                t.TripCategories
                    .Where(tc => tc.Category != null)
                    .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
                    .ToList(),
                t.Members.Count(m => m.UserId != t.OwnerId)
            ))
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<TripResponse?> UpdateTripAsync(Guid tripId, Guid ownerId, UpdateTripRequest request, CancellationToken cancellationToken = default)
    {
        ValidateUpdateTripRequest(request);

        var trip = await _db.Trips
            .Include(t => t.TripCategories)
                .ThenInclude(tc => tc.Category)
            .FirstOrDefaultAsync(t => t.Id == tripId, cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip update failed: Trip {TripId} not found", tripId);
            return null;
        }

        if (trip.OwnerId != ownerId)
        {
            _logger.LogWarning("Trip update forbidden: User {UserId} is not the Owner {OwnerId} of Trip {TripId}", ownerId, trip.OwnerId, tripId);
            throw new UnauthorizedAccessException("Only the Travel Agent owner can modify or delete this trip.");
        }

        // Authoritative duration guard: persisted trip.TotalDays is the single source of truth
        int expectedTotalDays = trip.TotalDays > 0 ? trip.TotalDays : request.TotalDays;

        if (trip.TotalDays > 0 && request.TotalDays != trip.TotalDays)
        {
            throw new ArgumentException($"TotalDays cannot be modified for an existing itinerary. Expected {trip.TotalDays} days, got {request.TotalDays} days.");
        }

        if (request.StartDate.HasValue && request.EndDate.HasValue)
        {
            int actualDuration = (request.EndDate.Value.DayNumber - request.StartDate.Value.DayNumber) + 1;
            if (actualDuration != expectedTotalDays)
            {
                throw new ArgumentException($"Package travel dates duration ({actualDuration} days) must match itinerary duration ({expectedTotalDays} days).");
            }
        }

        if (string.Equals(request.Status?.Trim(), "Published", StringComparison.OrdinalIgnoreCase))
        {
            if (!request.StartDate.HasValue || !request.EndDate.HasValue)
            {
                throw new ArgumentException("Published packages require both StartDate and EndDate.");
            }
            int actualDuration = (request.EndDate.Value.DayNumber - request.StartDate.Value.DayNumber) + 1;
            if (actualDuration != expectedTotalDays)
            {
                throw new ArgumentException($"Package travel dates duration ({actualDuration} days) must match itinerary duration ({expectedTotalDays} days).");
            }
        }

        trip.Title = request.Title.Trim();
        trip.Destination = request.Destination.Trim();
        trip.Category = request.Category?.Trim();

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            trip.Status = request.Status.Trim();
        }

        // If trip is Published or Active and doesn't have a JoinCode yet, assign one
        if ((string.Equals(trip.Status, "Published", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(trip.Status, "Active", StringComparison.OrdinalIgnoreCase)) &&
            string.IsNullOrWhiteSpace(trip.JoinCode))
        {
            trip.JoinCode = await GenerateUniqueJoinCodeAsync(cancellationToken);
        }
        else if (string.Equals(trip.Status, "Saved", StringComparison.OrdinalIgnoreCase) ||
                 string.Equals(trip.Status, "Draft", StringComparison.OrdinalIgnoreCase))
        {
            // Personal Saved or Draft trips must never have a JoinCode
            trip.JoinCode = null;
        }

        trip.StartDate = request.StartDate;
        trip.EndDate = request.EndDate;
        trip.TotalDays = expectedTotalDays;
        trip.Price = request.Price?.Trim();
        trip.ClientGroup = request.ClientGroup?.Trim();
        trip.CoverImageUrl = request.CoverImageUrl?.Trim();
        trip.PrimaryHotel = request.PrimaryHotel?.Trim();
        trip.PrimaryFlight = request.PrimaryFlight?.Trim();

        if (request.ItineraryData != null)
        {
            trip.ItineraryData = request.ItineraryData;
        }

        // Update multiple categories if provided in request
        if (request.CategoryIds != null)
        {
            _db.TripCategories.RemoveRange(trip.TripCategories);

            var validCategories = await _db.Categories
                .Where(c => request.CategoryIds.Contains(c.Id))
                .ToListAsync(cancellationToken);

            foreach (var cat in validCategories)
            {
                _db.TripCategories.Add(new TripCategory
                {
                    TripId = trip.Id,
                    CategoryId = cat.Id,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        trip.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Trip {TripId} successfully updated for User {OwnerId}", tripId, ownerId);

        // Reload updated categories
        var updatedCategories = await _db.TripCategories
            .AsNoTracking()
            .Where(tc => tc.TripId == trip.Id && tc.Category != null)
            .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
            .ToListAsync(cancellationToken);

        var memberCount = await _db.TripMembers.CountAsync(m => m.TripId == trip.Id && m.UserId != trip.OwnerId, cancellationToken);

        return MapToTripResponse(trip, updatedCategories, memberCount: memberCount);
    }

    public async Task<bool> DeleteTripAsync(Guid tripId, Guid ownerId, CancellationToken cancellationToken = default)
    {
        var trip = await _db.Trips
            .FirstOrDefaultAsync(t => t.Id == tripId, cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip deletion failed: Trip {TripId} not found", tripId);
            return false;
        }

        if (trip.OwnerId != ownerId)
        {
            _logger.LogWarning("Trip deletion forbidden: User {UserId} is not the Owner {OwnerId} of Trip {TripId}", ownerId, trip.OwnerId, tripId);
            throw new UnauthorizedAccessException("Only the Travel Agent owner can modify or delete this trip.");
        }

        _db.Trips.Remove(trip);
        await _db.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Trip {TripId} successfully deleted by User {OwnerId}", tripId, ownerId);

        return true;
    }

    public async Task<IReadOnlyList<PublishedPackageResponse>> GetPublishedPackagesAsync(
        string? search = null,
        string? category = null,
        Guid? requestingUserId = null,
        CancellationToken cancellationToken = default)
    {
        var currentBusinessDate = BusinessDateHelper.GetCurrentBusinessDate();

        var query = _db.Trips
            .AsNoTracking()
            .Include(t => t.TripCategories)
                .ThenInclude(tc => tc.Category)
            .Where(t => (t.Status == "Published" || t.Status == "Active") &&
                        (!t.EndDate.HasValue || t.EndDate.Value >= currentBusinessDate));

        // Exclude packages the requesting user has already joined or owns
        if (requestingUserId.HasValue && requestingUserId.Value != Guid.Empty)
        {
            var uid = requestingUserId.Value;
            query = query.Where(t => t.OwnerId != uid && !t.Members.Any(m => m.UserId == uid));
        }

        // Category filtering (explicit canonical category or legacy text, with singular/plural support)
        if (!string.IsNullOrWhiteSpace(category) && !category.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            var catTerm = category.Trim().ToLower();
            bool isBeach = catTerm == "beach" || catTerm == "beaches";
            bool isVilla = catTerm == "villa" || catTerm == "villas";

            query = query.Where(t =>
                t.TripCategories.Any(tc => tc.Category != null && (
                    tc.Category.Slug.ToLower() == catTerm ||
                    tc.Category.Name.ToLower() == catTerm ||
                    (isBeach && (tc.Category.Slug.ToLower() == "beaches" || tc.Category.Slug.ToLower() == "beach")) ||
                    (isVilla && (tc.Category.Slug.ToLower() == "villas" || tc.Category.Slug.ToLower() == "villa"))
                )) ||
                (t.Category != null && (
                    t.Category.ToLower() == catTerm ||
                    (isBeach && (t.Category.ToLower().Contains("beach") || t.Category.ToLower().Contains("beaches"))) ||
                    (isVilla && (t.Category.ToLower().Contains("villa") || t.Category.ToLower().Contains("villas")))
                ))
            );
        }

        // Search filtering:
        // Matches package title, destination, legacy Trip.Category, canonical Category.Name, canonical Category.Slug
        // Supports simple singular/plural matching such as "beach" <-> "beaches", "villa" <-> "villas"
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            bool isBeach = term == "beach" || term == "beaches";
            bool isVilla = term == "villa" || term == "villas";

            query = query.Where(t =>
                EF.Functions.ILike(t.Title, $"%{term}%") ||
                EF.Functions.ILike(t.Destination, $"%{term}%") ||
                (t.Category != null && (
                    EF.Functions.ILike(t.Category, $"%{term}%") ||
                    (isBeach && EF.Functions.ILike(t.Category, "%beach%")) ||
                    (isVilla && EF.Functions.ILike(t.Category, "%villa%"))
                )) ||
                t.TripCategories.Any(tc => tc.Category != null && (
                    EF.Functions.ILike(tc.Category.Name, $"%{term}%") ||
                    EF.Functions.ILike(tc.Category.Slug, $"%{term}%") ||
                    (isBeach && (tc.Category.Slug.ToLower() == "beaches" || tc.Category.Slug.ToLower() == "beach")) ||
                    (isVilla && (tc.Category.Slug.ToLower() == "villas" || tc.Category.Slug.ToLower() == "villa"))
                ))
            );
        }

        // Order: Available "Published" packages first, then "Active", then by creation date descending
        // Left-join to UserProfile to resolve the agent's public display name (database-side, no N+1).
        return await query
            .OrderBy(t => t.Status == "Published" ? 0 : 1)
            .ThenByDescending(t => t.CreatedAt)
            .Select(t => new PublishedPackageResponse(
                t.Id,
                t.Title,
                t.Destination,
                t.Status,
                t.StartDate,
                t.EndDate,
                t.TotalDays,
                t.Price,
                t.CoverImageUrl,
                t.PrimaryHotel,
                t.PrimaryFlight,
                t.ItineraryData,
                t.TripCategories
                    .Where(tc => tc.Category != null)
                    .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
                    .ToList(),
                false, // IsAlreadyMember — not computed in the bulk list projection
                false, // IsExpired — filtered out by query; false is safe
                _db.UserProfiles
                    .Where(up => up.Id == t.OwnerId)
                    .Select(up => up.FullName != null && up.FullName != "" ? up.FullName : up.Username)
                    .FirstOrDefault()
            ))
            .ToListAsync(cancellationToken);
    }

    public async Task<PublishedPackageResponse?> GetPublishedPackageByIdAsync(
        Guid tripId,
        Guid? requestingUserId = null,
        CancellationToken cancellationToken = default)
    {
        var trip = await _db.Trips
            .AsNoTracking()
            .Include(t => t.TripCategories)
                .ThenInclude(tc => tc.Category)
            .Where(t => t.Id == tripId && (t.Status == "Published" || t.Status == "Active"))
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            return null;
        }

        var isExpired = BusinessDateHelper.IsExpired(trip.EndDate);
        var isAlreadyMember = false;
        if (requestingUserId.HasValue && requestingUserId.Value != Guid.Empty)
        {
            var uid = requestingUserId.Value;
            isAlreadyMember = trip.OwnerId == uid ||
                              await _db.TripMembers.AnyAsync(tm => tm.TripId == tripId && tm.UserId == uid, cancellationToken);
        }

        // Resolve agent's public display name — FullName preferred, Username as fallback.
        // OwnerId is intentionally never included in the response.
        var creatorProfile = await _db.UserProfiles
            .AsNoTracking()
            .Where(up => up.Id == trip.OwnerId)
            .Select(up => new { up.FullName, up.Username })
            .FirstOrDefaultAsync(cancellationToken);
        var creatorName = (creatorProfile?.FullName is { Length: > 0 } fn)
            ? fn
            : creatorProfile?.Username;

        var categories = trip.TripCategories
            .Where(tc => tc.Category != null)
            .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
            .ToList();

        // Customer-facing response strictly excluding private agent, owner, and join code data
        return new PublishedPackageResponse(
            trip.Id,
            trip.Title,
            trip.Destination,
            trip.Status,
            trip.StartDate,
            trip.EndDate,
            trip.TotalDays,
            trip.Price,
            trip.CoverImageUrl,
            trip.PrimaryHotel,
            trip.PrimaryFlight,
            trip.ItineraryData,
            categories,
            isAlreadyMember,
            isExpired,
            creatorName
        );
    }

    private static void ValidateCreateTripRequest(CreateTripRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
        {
            throw new ArgumentException("Title is required.");
        }

        if (request.Title.Trim().Length > 200)
        {
            throw new ArgumentException("Title cannot exceed 200 characters.");
        }

        if (string.IsNullOrWhiteSpace(request.Destination))
        {
            throw new ArgumentException("Destination is required.");
        }

        if (request.Destination.Trim().Length > 100)
        {
            throw new ArgumentException("Destination cannot exceed 100 characters.");
        }

        if (request.Category != null && request.Category.Length > 50)
        {
            throw new ArgumentException("Category cannot exceed 50 characters.");
        }

        if (!string.IsNullOrWhiteSpace(request.Status) && !AllowedStatuses.Contains(request.Status.Trim()))
        {
            throw new ArgumentException($"Invalid status. Allowed values are: {string.Join(", ", AllowedStatuses)}");
        }

        if (request.TotalDays < 1)
        {
            throw new ArgumentException("TotalDays must be at least 1.");
        }

        if (request.StartDate.HasValue && request.EndDate.HasValue)
        {
            if (request.EndDate < request.StartDate)
            {
                throw new ArgumentException("EndDate cannot be earlier than StartDate.");
            }

            int actualDuration = (request.EndDate.Value.DayNumber - request.StartDate.Value.DayNumber) + 1;
            if (actualDuration != request.TotalDays)
            {
                throw new ArgumentException($"Trip dates duration ({actualDuration} days) does not match TotalDays ({request.TotalDays} days). StartDate and EndDate must span exactly TotalDays.");
            }
        }
        else if (request.StartDate.HasValue != request.EndDate.HasValue)
        {
            throw new ArgumentException("Both StartDate and EndDate must be provided together, or both omitted.");
        }

        if (string.Equals(request.Status?.Trim(), "Published", StringComparison.OrdinalIgnoreCase))
        {
            if (!request.StartDate.HasValue || !request.EndDate.HasValue)
            {
                throw new ArgumentException("Published packages require both StartDate and EndDate.");
            }
        }

        if (request.Price != null && request.Price.Length > 50)
        {
            throw new ArgumentException("Price cannot exceed 50 characters.");
        }

        if (request.ClientGroup != null && request.ClientGroup.Length > 150)
        {
            throw new ArgumentException("ClientGroup cannot exceed 150 characters.");
        }

        if (request.CoverImageUrl != null && request.CoverImageUrl.Length > 500)
        {
            throw new ArgumentException("CoverImageUrl cannot exceed 500 characters.");
        }

        if (request.PrimaryHotel != null && request.PrimaryHotel.Length > 150)
        {
            throw new ArgumentException("PrimaryHotel cannot exceed 150 characters.");
        }

        if (request.PrimaryFlight != null && request.PrimaryFlight.Length > 100)
        {
            throw new ArgumentException("PrimaryFlight cannot exceed 100 characters.");
        }
    }

    private static void ValidateUpdateTripRequest(UpdateTripRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
        {
            throw new ArgumentException("Title is required.");
        }

        if (request.Title.Trim().Length > 200)
        {
            throw new ArgumentException("Title cannot exceed 200 characters.");
        }

        if (string.IsNullOrWhiteSpace(request.Destination))
        {
            throw new ArgumentException("Destination is required.");
        }

        if (request.Destination.Trim().Length > 100)
        {
            throw new ArgumentException("Destination cannot exceed 100 characters.");
        }

        if (!string.IsNullOrWhiteSpace(request.Status) && !AllowedStatuses.Contains(request.Status.Trim()))
        {
            throw new ArgumentException($"Status must be one of: {string.Join(", ", AllowedStatuses)}.");
        }

        // When publishing a package, require at least one category and exact travel dates
        if (string.Equals(request.Status?.Trim(), "Published", StringComparison.OrdinalIgnoreCase))
        {
            var hasCategories = (request.CategoryIds != null && request.CategoryIds.Count > 0) ||
                                !string.IsNullOrWhiteSpace(request.Category);
            if (!hasCategories)
            {
                throw new ArgumentException("At least one category is required to publish a package.");
            }

            if (!request.StartDate.HasValue || !request.EndDate.HasValue)
            {
                throw new ArgumentException("Published packages require both StartDate and EndDate.");
            }
        }

        if (request.Category != null && request.Category.Length > 50)
        {
            throw new ArgumentException("Category cannot exceed 50 characters.");
        }

        if (request.TotalDays < 1)
        {
            throw new ArgumentException("TotalDays must be at least 1.");
        }

        if (request.StartDate.HasValue && request.EndDate.HasValue)
        {
            if (request.EndDate < request.StartDate)
            {
                throw new ArgumentException("EndDate cannot be earlier than StartDate.");
            }

            int actualDuration = (request.EndDate.Value.DayNumber - request.StartDate.Value.DayNumber) + 1;
            if (actualDuration != request.TotalDays)
            {
                throw new ArgumentException($"Trip dates duration ({actualDuration} days) does not match TotalDays ({request.TotalDays} days). StartDate and EndDate must span exactly TotalDays.");
            }
        }
        else if (request.StartDate.HasValue != request.EndDate.HasValue)
        {
            throw new ArgumentException("Both StartDate and EndDate must be provided together, or both omitted.");
        }

        if (request.Price != null && request.Price.Length > 50)
        {
            throw new ArgumentException("Price cannot exceed 50 characters.");
        }

        if (request.ClientGroup != null && request.ClientGroup.Length > 150)
        {
            throw new ArgumentException("ClientGroup cannot exceed 150 characters.");
        }

        if (request.CoverImageUrl != null && request.CoverImageUrl.Length > 500)
        {
            throw new ArgumentException("CoverImageUrl cannot exceed 500 characters.");
        }

        if (request.PrimaryHotel != null && request.PrimaryHotel.Length > 150)
        {
            throw new ArgumentException("PrimaryHotel cannot exceed 150 characters.");
        }

        if (request.PrimaryFlight != null && request.PrimaryFlight.Length > 100)
        {
            throw new ArgumentException("PrimaryFlight cannot exceed 100 characters.");
        }
    }

    private static TripResponse MapToTripResponse(Trip trip, IReadOnlyList<CategoryDto>? categories = null, int? memberCount = null)
    {
        return new TripResponse(
            trip.Id,
            trip.OwnerId,
            trip.Title,
            trip.Destination,
            trip.Category,
            trip.Status,
            trip.StartDate,
            trip.EndDate,
            trip.TotalDays,
            trip.Price,
            trip.ClientGroup,
            trip.CoverImageUrl,
            trip.PrimaryHotel,
            trip.PrimaryFlight,
            trip.ItineraryData,
            trip.CreatedAt,
            trip.UpdatedAt,
            trip.JoinCode,
            categories ?? trip.TripCategories?
                .Where(tc => tc.Category != null)
                .Select(tc => new CategoryDto(tc.Category!.Id, tc.Category.Name, tc.Category.Slug, tc.Category.IsActive))
                .ToList() ?? new List<CategoryDto>(),
            memberCount ?? (trip.Members != null ? trip.Members.Count(m => m.UserId != trip.OwnerId) : null)
        );
    }

    private async Task<string> GenerateUniqueJoinCodeAsync(CancellationToken cancellationToken)
    {
        const int maxAttempts = 10;
        for (var attempt = 0; attempt < maxAttempts; attempt++)
        {
            var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var exists = await _db.Trips.AnyAsync(t => t.JoinCode == code, cancellationToken);
            if (!exists)
            {
                return code;
            }
        }

        throw new InvalidOperationException("Failed to generate a unique 6-digit numeric JoinCode after multiple attempts.");
    }
}
