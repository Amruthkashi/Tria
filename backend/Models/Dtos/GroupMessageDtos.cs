namespace backend.Models.Dtos;

/// <summary>
/// Strongly-typed read DTO representing a message sent in a package trip group chat.
/// Exposes safe sender profile attributes; completely omits sensitive auth fields.
/// </summary>
public record GroupMessageDto(
    Guid Id,
    Guid TripId,
    Guid SenderId,
    string? SenderFullName,
    string? SenderUsername,
    string? SenderAvatarUrl,
    string Text,
    bool IsPinned,
    DateTime CreatedAt
);

/// <summary>
/// Request payload sent by client to create a message in a package trip group chat.
/// SenderId is intentionally omitted and derived strictly from authenticated JWT claims on the server.
/// </summary>
public record CreateGroupMessageRequest(
    string Text
);
