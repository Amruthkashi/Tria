using backend.Models.Dtos;

namespace backend.Services;

/// <summary>
/// Geocoded geographic anchor representing the real physical center, administrative
/// boundary, and configurable search radii for a destination.
/// </summary>
public class DestinationAnchor
{
    public string DestinationName { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public string? DisplayName { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Country { get; set; }
    public string? ImageUrl { get; set; }
    /// <summary>Configurable starting radius (km) for core city attractions.</summary>
    public double CoreRadiusKm { get; set; } = 25.0;
    /// <summary>Configurable starting radius (km) for regional day-trips.</summary>
    public double DayTripRadiusKm { get; set; } = 60.0;
    /// <summary>Destination category: "City", "Region", "State", "Island".</summary>
    public string DestinationType { get; set; } = "City";
    public string Source { get; set; } = "Wikipedia";
}

/// <summary>
/// Fine-grained latency metrics tracking each phase of the discovery pipeline.
/// </summary>
public class DiscoveryTimingMetrics
{
    public long AnchorResolutionMs { get; set; }
    public Dictionary<string, long> SourceTimingsMs { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public long MergeAndFilterMs { get; set; }
    public long TotalDiscoveryMs { get; set; }
}

public class CandidatePlaceDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = "Attractions";
    public string Location { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public double Rating { get; set; } = 4.5;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public int EstimatedVisitDurationMinutes { get; set; } = 90;
    public string? OpeningTime { get; set; } // HH:mm
    public string? ClosingTime { get; set; } // HH:mm
    public string? Address { get; set; }
    public string Source { get; set; } = "Curated";
    public bool IsNearbyOrDayTrip { get; set; } = false;
    public double? DistanceKm { get; set; }
    public string? SubLocation { get; set; }
    public bool IsVerified { get; set; } = true;
    public int? UserRatingCount { get; set; }
    public string? GoogleMapsUri { get; set; }
    public string? PriceLevel { get; set; }
    public List<string>? PhotoUrls { get; set; }
}

public interface IPlaceDiscoveryService
{
    /// <summary>
    /// Discovers a preference-aware candidate pool of real, geographically verified places
    /// for the given trip profile. Gemini will curate and schedule exclusively from this pool.
    /// </summary>
    Task<List<CandidatePlaceDto>> DiscoverCandidatePlacesAsync(
        AiModeTripProfileDto profile,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Discovers a preference-aware candidate pool of real, geographically verified places
    /// with awareness of existing user-selected hotel.
    /// </summary>
    Task<List<CandidatePlaceDto>> DiscoverCandidatePlacesAsync(
        AiModeTripProfileDto profile,
        SemiAiHotelDto? existingHotel,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Resolves the destination to an authoritative geographic anchor with configurable radii.
    /// </summary>
    Task<DestinationAnchor?> ResolveDestinationAnchorAsync(
        string destination,
        int numberOfDays = 3,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Pure mathematical Haversine distance in kilometers used STRICTLY for spatial filtering/bounding.
    /// </summary>
    double CalculateHaversineDistanceKm(double lat1, double lon1, double lat2, double lon2);

    /// <summary>
    /// Latency breakdown metrics for the most recent discovery run.
    /// </summary>
    DiscoveryTimingMetrics LastDiscoveryMetrics { get; }

    /// <summary>
    /// Discovers a rich pool of verified, categorized places for Semi-AI and Manual Mode.
    /// Runs multi-source concurrent discovery (curated seeds + Wikipedia geosearch + commercial providers),
    /// strictly validates geographic bounds using the destination anchor, and deduplicates without fabricating ratings.
    /// </summary>
    Task<List<DiscoveredPlaceDto>> DiscoverPlacesForExploreAsync(
        string destination,
        int numberOfDays = 3,
        string? category = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Resolves an authentic, verified hotel for a destination without fabricating synthetic names or coordinates.
    /// Priority: 1. Curated destination hotels with authentic ratings/photos, 2. Google Places Hotels discovery.
    /// If no verified hotel is found, returns null so caller can safely omit hotel/breakfast instead of inventing one.
    /// </summary>
    Task<CandidatePlaceDto?> ResolveDestinationHotelAsync(
        string destination,
        string? budget = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Resolves a pool of authentic, verified hotels for a destination for meal venue suggestions.
    /// Priority: 1. Curated destination hotels, 2. Google Places Hotels discovery.
    /// Deduplicated, strictly non-generic, with valid coordinates.
    /// </summary>
    Task<List<CandidatePlaceDto>> ResolveDestinationHotelsAsync(
        string destination,
        int count = 10,
        string? budget = null,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Resolves a Google Places (New) photo resource name to a public CDN URI on lh3.googleusercontent.com
    /// using server-side credentials. Caches resolved CDN URIs in memory for 24 hours.
    /// </summary>
    Task<string?> GetGooglePlacePhotoUriAsync(
        string photoName,
        int maxHeight = 600,
        int maxWidth = 800,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Autocomplete travel destinations using Google Places (New) Autocomplete API with server-side key.
    /// </summary>
    Task<List<DestinationAutocompleteResultDto>> AutocompleteDestinationsAsync(
        string input,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Search and autocomplete hotels using Google Places (New) Text Search with server-side key.
    /// </summary>
    Task<List<HotelSearchResultDto>> SearchHotelsAsync(
        string query,
        string? destination = null,
        int count = 10,
        CancellationToken cancellationToken = default);
}
