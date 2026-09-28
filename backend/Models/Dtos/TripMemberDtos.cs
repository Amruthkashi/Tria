namespace backend.Models.Dtos;

/// <summary>
/// Strongly-typed response payload representing a package trip group member.
/// Sensitive UserProfile fields, passwords, and tokens are strictly excluded.
/// </summary>
public record TripMemberDto(
    Guid Id,
    Guid UserId,
    string? FullName,
    string? Username,
    string Email,
    string? AvatarUrl,
    string Role,
    DateTime JoinedAt
);
