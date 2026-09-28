using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Internal discovery provider contract for gathering raw place candidates.
/// Supports clean multi-source orchestration (Curated, Wikipedia, Geoapify, Google Places).
/// </summary>
public interface IPlaceDiscoveryProvider
{
    string ProviderName { get; }

    Task<List<DiscoveredPlaceDto>> DiscoverPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken = default);
}
