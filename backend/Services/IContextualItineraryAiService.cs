namespace backend.Services;

using backend.Models.Dtos;

public interface IContextualItineraryAiService
{
    /// <summary>
    /// Processes a contextual natural-language edit or alternative request for a specific itinerary activity.
    /// Uses Gemini to understand user intent and discovers verified real alternative places via PlaceDiscoveryService.
    /// </summary>
    Task<ContextualActivityAiResponse> ProcessContextualRequestAsync(
        ContextualActivityAiRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Replaces the selected itinerary activity with a verified discovered place and recalculates
    /// the affected day's timeline (travel times, opening hours, buffer constraints, ripple shifts).
    /// </summary>
    Task<ContextualActivityReplaceResponse> ReplaceActivityAsync(
        ContextualActivityReplaceRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Restores the complete day's activities from an authoritative server-persisted undo snapshot.
    /// Does not accept client-supplied activity data.
    /// </summary>
    Task<ContextualActivityUndoResponse> UndoActivityChangeAsync(
        ContextualActivityUndoRequest request,
        CancellationToken cancellationToken = default);
}
