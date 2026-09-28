using backend.Models.Dtos;

namespace backend.Services;

public interface IRoadRoutingService
{
    /// <summary>
    /// Computes real road routing for an origin-destination pair.
    /// Checks IMemoryCache first. If not cached, calls Google Routes API.
    /// If routing API fails or coordinates are missing, falls back to clearly marked estimated time (IsEstimated = true).
    /// </summary>
    Task<RouteResultDto> ComputeRouteAsync(
        double originLat, double originLon,
        double destLat, double destLon,
        string? originName = null, string? destName = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Batches multiple route lookups concurrently via Task.WhenAll.
    /// Deduplicates duplicate legs and caches results.
    /// </summary>
    Task<RoutingBatchResultDto> ComputeBatchRoutesAsync(
        List<RouteLegDto> legs,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Enriches an itinerary response with real road travel times and distance between consecutive activities.
    /// </summary>
    Task<RoutingBatchResultDto> EnrichItineraryWithTravelTimesAsync(
        SemiAiGenerationResponse itinerary,
        CancellationToken cancellationToken = default);
}
