using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public interface ISemiAiPlanningService
{
    /// <summary>
    /// Generates and validates an AI-organized itinerary based on the user's selected places and bookings.
    /// </summary>
    Task<SemiAiGenerationResponse> GenerateItineraryAsync(
        Trip trip,
        SemiAiGenerationRequest request,
        CancellationToken cancellationToken = default
    );
}
