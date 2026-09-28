using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class GroupMessageService : IGroupMessageService
{
    private const int MaxMessageLength = 2000;
    private readonly AppDbContext _db;
    private readonly ILogger<GroupMessageService> _logger;

    public GroupMessageService(AppDbContext db, ILogger<GroupMessageService> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<IReadOnlyList<GroupMessageDto>> GetTripMessagesAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default)
    {
        // 1. Verify trip exists and retrieve OwnerId
        var trip = await _db.Trips
            .AsNoTracking()
            .Where(t => t.Id == tripId)
            .Select(t => new { t.Id, t.OwnerId })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip {TripId} not found while querying group messages", tripId);
            throw new KeyNotFoundException($"Trip {tripId} not found.");
        }

        // 2. Enforce authorization: Trip owner/agent OR any joined TripMember can access the chat
        bool isMember = await _db.TripMembers.AnyAsync(
            m => m.TripId == tripId && m.UserId == authenticatedUserId,
            cancellationToken);

        if (trip.OwnerId != authenticatedUserId && !isMember)
        {
            _logger.LogWarning("User {UserId} unauthorized to view messages for Trip {TripId} (Owner: {OwnerId})",
                authenticatedUserId, tripId, trip.OwnerId);
            throw new UnauthorizedAccessException("You do not have permission to view messages for this trip.");
        }

        // 3. Query GroupMessages with AsNoTracking and lean projection (oldest -> newest)
        var messages = await _db.GroupMessages
            .AsNoTracking()
            .Where(m => m.TripId == tripId)
            .Include(m => m.Sender)
            .OrderBy(m => m.CreatedAt)
            .Select(m => new GroupMessageDto(
                m.Id,
                m.TripId,
                m.SenderId,
                m.Sender != null ? m.Sender.FullName : null,
                m.Sender != null ? m.Sender.Username : null,
                m.Sender != null ? m.Sender.AvatarUrl : null,
                m.Text,
                m.IsPinned,
                m.CreatedAt
            ))
            .ToListAsync(cancellationToken);

        return messages;
    }

    public async Task<GroupMessageDto> CreateMessageAsync(
        Guid tripId,
        Guid authenticatedUserId,
        string text,
        CancellationToken cancellationToken = default)
    {
        // 1. Validate message text
        if (string.IsNullOrWhiteSpace(text))
        {
            throw new ArgumentException("Message text cannot be empty or whitespace.", nameof(text));
        }

        var trimmedText = text.Trim();
        if (trimmedText.Length > MaxMessageLength)
        {
            throw new ArgumentException($"Message cannot exceed {MaxMessageLength} characters.", nameof(text));
        }

        // 2. Verify trip exists and retrieve OwnerId
        var trip = await _db.Trips
            .AsNoTracking()
            .Where(t => t.Id == tripId)
            .Select(t => new { t.Id, t.OwnerId })
            .FirstOrDefaultAsync(cancellationToken);

        if (trip == null)
        {
            _logger.LogWarning("Trip {TripId} not found while sending group message", tripId);
            throw new KeyNotFoundException($"Trip {tripId} not found.");
        }

        // 3. Enforce authorization: Trip owner/agent OR any joined TripMember can send messages
        bool isMember = await _db.TripMembers.AnyAsync(
            m => m.TripId == tripId && m.UserId == authenticatedUserId,
            cancellationToken);

        if (trip.OwnerId != authenticatedUserId && !isMember)
        {
            _logger.LogWarning("User {UserId} unauthorized to send message for Trip {TripId} (Owner: {OwnerId})",
                authenticatedUserId, tripId, trip.OwnerId);
            throw new UnauthorizedAccessException("You do not have permission to send messages for this trip.");
        }

        // 4. Create and persist the GroupMessage
        var message = new GroupMessage
        {
            Id = Guid.NewGuid(),
            TripId = tripId,
            SenderId = authenticatedUserId,
            Text = trimmedText,
            IsPinned = false,
            CreatedAt = DateTime.UtcNow
        };

        _db.GroupMessages.Add(message);
        await _db.SaveChangesAsync(cancellationToken);

        // 5. Retrieve sender details for DTO response
        var sender = await _db.UserProfiles
            .AsNoTracking()
            .Where(u => u.Id == authenticatedUserId)
            .Select(u => new { u.FullName, u.Username, u.AvatarUrl })
            .FirstOrDefaultAsync(cancellationToken);

        return new GroupMessageDto(
            message.Id,
            message.TripId,
            message.SenderId,
            sender?.FullName,
            sender?.Username,
            sender?.AvatarUrl,
            message.Text,
            message.IsPinned,
            message.CreatedAt
        );
    }
}
