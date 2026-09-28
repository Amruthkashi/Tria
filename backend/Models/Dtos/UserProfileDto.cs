namespace backend.Models.Dtos;

/// <summary>
/// Optional request payload sent by client to update profile metadata.
/// Note: User ID is never accepted from the request body; it is always derived from the authenticated Supabase JWT.
/// </summary>
public record SyncProfileRequest(
    string? Username,
    string? FullName,
    string? AvatarUrl
);

/// <summary>
/// Safe user profile response payload (never exposes credentials or tokens).
/// </summary>
public record UserProfileResponse(
    Guid Id,
    string Email,
    string? Username,
    string? FullName,
    string? AvatarUrl,
    DateTime CreatedAt,
    DateTime UpdatedAt
);
