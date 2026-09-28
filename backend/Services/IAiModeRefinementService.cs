using backend.Models.Dtos;
using backend.Models.Entities;

namespace backend.Services;

public interface IAiModeRefinementService
{
    /// <summary>
    /// Intelligently refines an existing AI Mode itinerary according to user requests,
    /// enforcing the Minimal Change Principle, candidate grounding for added/replaced places,
    /// and strict Phase 3C constraint validation.
    /// </summary>
    Task<AiModeRefineResponse> RefineItineraryAsync(
        Trip trip,
        AiModeRefineRequest request,
        CancellationToken cancellationToken = default);
}
