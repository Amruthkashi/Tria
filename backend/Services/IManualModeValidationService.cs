using backend.Models.Dtos;

namespace backend.Services;

public interface IManualModeValidationService
{
    /// <summary>
    /// Validates a manually-planned itinerary using AI and returns structured issues.
    /// Never modifies or persists the itinerary — validation only.
    /// Works with unsaved itineraries directly from Draft Preview.
    /// </summary>
    Task<ManualModeValidationResponse> ValidateAsync(
        ManualModeValidationRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Intelligently fixes validation issues (overlaps, buffers, venue hours) in an unsaved
    /// manual itinerary by adjusting activity start/end times and durations.
    /// Does NOT auto-save or auto-publish.
    /// </summary>
    Task<ManualModeFixResponse> FixAsync(
        ManualModeFixRequest request,
        CancellationToken cancellationToken = default);
}
