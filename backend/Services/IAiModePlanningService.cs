using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public interface IAiModePlanningService
{
    /// <summary>
    /// Discovers candidate places, prompts Gemini to curate and schedule them according to
    /// traveler preferences, validates data fidelity, and returns a structured itinerary.
    /// </summary>
    Task<SemiAiGenerationResponse> GenerateItineraryAsync(
        Trip trip,
        AiModeGenerationRequest request,
        CancellationToken cancellationToken = default);
}
