namespace backend.Models.Dtos;

/// <summary>
/// Origin-destination pair for road route lookup.
/// </summary>
public class RouteLegDto
{
    public double OriginLat { get; set; }
    public double OriginLon { get; set; }
    public double DestLat { get; set; }
    public double DestLon { get; set; }
    public string? OriginName { get; set; }
    public string? DestName { get; set; }
}

/// <summary>
/// Result of a road route computation including duration, distance, and estimation status.
/// </summary>
public class RouteResultDto
{
    public double OriginLat { get; set; }
    public double OriginLon { get; set; }
    public double DestLat { get; set; }
    public double DestLon { get; set; }
    public int DurationMinutes { get; set; }
    public double DistanceKm { get; set; }
    /// <summary>True when road API was unavailable and a modeled estimate was calculated.</summary>
    public bool IsEstimated { get; set; }
    /// <summary>Source of the result: "GoogleRoutes", "Cache", "EstimatedFallback", "Local".</summary>
    public string Source { get; set; } = "GoogleRoutes";
    public long LatencyMs { get; set; }
}

/// <summary>
/// Summary telemetry and results for a concurrent batch route computation.
/// </summary>
public class RoutingBatchResultDto
{
    public List<RouteResultDto> Routes { get; set; } = new();
    public int TotalRoutes { get; set; }
    public int CacheHits { get; set; }
    public int ApiLookups { get; set; }
    public int EstimatedFallbacks { get; set; }
    public long TotalBatchLatencyMs { get; set; }
}
