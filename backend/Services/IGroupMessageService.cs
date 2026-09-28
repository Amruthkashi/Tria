using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Domain service interface for managing package trip group chat messages.
/// </summary>
public interface IGroupMessageService
{
    /// <summary>
    /// Retrieves all group messages for a package trip if the caller is the authorized trip owner.
    /// Messages are returned in chronological order (oldest to newest).
    /// </summary>
    Task<IReadOnlyList<GroupMessageDto>> GetTripMessagesAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default
    );

    /// <summary>
    /// Creates and persists a new group message sent by the authenticated trip owner.
    /// </summary>
    Task<GroupMessageDto> CreateMessageAsync(
        Guid tripId,
        Guid authenticatedUserId,
        string text,
        CancellationToken cancellationToken = default
    );
}
