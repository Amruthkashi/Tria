using backend.Models.Dtos;

namespace backend.Services;

public interface ITripMemberService
{
    /// <summary>
    /// Retrieves all members belonging to the specified trip group if and only if the authenticated user is the trip owner.
    /// </summary>
    /// <param name="tripId">The unique identifier of the trip.</param>
    /// <param name="authenticatedUserId">The Supabase user UUID extracted from the JWT token.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>List of member DTOs with Admin ordered first, followed by members ordered by JoinedAt ascending.</returns>
    /// <exception cref="KeyNotFoundException">Thrown when the trip does not exist.</exception>
    /// <exception cref="UnauthorizedAccessException">Thrown when the authenticated user is not the trip owner.</exception>
    Task<IReadOnlyList<TripMemberDto>> GetTripMembersAsync(
        Guid tripId,
        Guid authenticatedUserId,
        CancellationToken cancellationToken = default
    );

    /// <summary>
    /// Joins an authenticated user into a Published or Active trip package group.
    /// If the user is already a member, returns alreadyMember = true without duplicating records.
    /// Never modifies owner or Admin membership.
    /// </summary>
    Task<JoinTripResponse> JoinTripAsync(
        Guid tripId,
        Guid authenticatedUserId,
        string? userEmail = null,
        string? userFullName = null,
        CancellationToken cancellationToken = default
    );

    /// <summary>
    /// Joins an authenticated user into a Published or Active trip package group using its 6-digit numeric Join Code.
    /// Validates code format before querying DB.
    /// If the user is the trip owner or already a member, returns alreadyMember = true without duplicating records.
    /// Never modifies owner or Admin membership.
    /// </summary>
    Task<JoinTripResponse> JoinTripByCodeAsync(
        string joinCode,
        Guid authenticatedUserId,
        string? userEmail = null,
        string? userFullName = null,
        CancellationToken cancellationToken = default
    );
}
