using System.Diagnostics;
using System.Text;
using System.Text.Json;
using backend.Models.Dtos;
using Microsoft.Extensions.Caching.Memory;

namespace backend.Services;

public class RoadRoutingService : IRoadRoutingService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<RoadRoutingService> _logger;
    private readonly IMemoryCache? _cache;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;

    public RoadRoutingService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<RoadRoutingService> logger,
        IPlaceDiscoveryService placeDiscoveryService,
        IMemoryCache? cache = null)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
        _placeDiscoveryService = placeDiscoveryService;
        _cache = cache;
    }

    public static bool IsValidCoordinate(double? lat, double? lon)
    {
        if (!lat.HasValue || !lon.HasValue) return false;
        if (double.IsNaN(lat.Value) || double.IsNaN(lon.Value)) return false;
        if (double.IsInfinity(lat.Value) || double.IsInfinity(lon.Value)) return false;
        // Strictly exclude Null Island (0,0) and near-zero fake coordinates
        if (Math.Abs(lat.Value) < 0.001 && Math.Abs(lon.Value) < 0.001) return false;
        if (lat.Value < -90.0 || lat.Value > 90.0 || lon.Value < -180.0 || lon.Value > 180.0) return false;
        return true;
    }

    public async Task<RouteResultDto> ComputeRouteAsync(
        double originLat, double originLon,
        double destLat, double destLon,
        string? originName = null, string? destName = null,
        CancellationToken cancellationToken = default)
    {
        var sw = Stopwatch.StartNew();

        // 0. Guard against invalid or Null Island (0,0) coordinates
        if (!IsValidCoordinate(originLat, originLon) || !IsValidCoordinate(destLat, destLon))
        {
            sw.Stop();
            return new RouteResultDto
            {
                OriginLat = originLat,
                OriginLon = originLon,
                DestLat = destLat,
                DestLon = destLon,
                DurationMinutes = 10,
                DistanceKm = 1.0,
                IsEstimated = true,
                Source = "DefaultNear",
                LatencyMs = sw.ElapsedMilliseconds
            };
        }

        // 1. Check if same spot (< 50 meters)
        var crowFlies = _placeDiscoveryService.CalculateHaversineDistanceKm(originLat, originLon, destLat, destLon);
        if (crowFlies < 0.05)
        {
            sw.Stop();
            return new RouteResultDto
            {
                OriginLat = originLat,
                OriginLon = originLon,
                DestLat = destLat,
                DestLon = destLon,
                DurationMinutes = 0,
                DistanceKm = 0.0,
                IsEstimated = false,
                Source = "Local",
                LatencyMs = sw.ElapsedMilliseconds
            };
        }

        // 2. Normalize coordinates for 7-day memory cache (~11m resolution)
        var cacheKey = $"route:{originLat:F4},{originLon:F4}->{destLat:F4},{destLon:F4}";
        if (_cache != null && _cache.TryGetValue<RouteResultDto>(cacheKey, out var cached) && cached != null)
        {
            sw.Stop();
            return new RouteResultDto
            {
                OriginLat = originLat,
                OriginLon = originLon,
                DestLat = destLat,
                DestLon = destLon,
                DurationMinutes = cached.DurationMinutes,
                DistanceKm = cached.DistanceKm,
                IsEstimated = cached.IsEstimated,
                Source = "Cache",
                LatencyMs = sw.ElapsedMilliseconds
            };
        }

        // 3. Resolve API Key for Google Routes API
        var googleApiKey = _configuration["GOOGLE_PLACES_API_KEY"]
            ?? _configuration["Google:PlacesApiKey"]
            ?? _configuration["EXPO_PUBLIC_GOOGLE_MAPS_API_KEY"]
            ?? Environment.GetEnvironmentVariable("GOOGLE_PLACES_API_KEY")
            ?? Environment.GetEnvironmentVariable("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY");

        if (!string.IsNullOrWhiteSpace(googleApiKey))
        {
            try
            {
                var requestUrl = "https://routes.googleapis.com/directions/v2:computeRoutes";
                var payload = new
                {
                    origin = new { location = new { latLng = new { latitude = originLat, longitude = originLon } } },
                    destination = new { location = new { latLng = new { latitude = destLat, longitude = destLon } } },
                    travelMode = "DRIVE"
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
                request.Headers.Add("X-Goog-Api-Key", googleApiKey);
                // Selective field mask: only duration and distanceMeters
                request.Headers.Add("X-Goog-FieldMask", "routes.duration,routes.distanceMeters");
                request.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

                using var response = await _httpClient.SendAsync(request, cancellationToken);
                if (response.IsSuccessStatusCode)
                {
                    var json = await response.Content.ReadAsStringAsync(cancellationToken);
                    using var doc = JsonDocument.Parse(json);

                    if (doc.RootElement.TryGetProperty("routes", out var routesElem) &&
                        routesElem.ValueKind == JsonValueKind.Array &&
                        routesElem.GetArrayLength() > 0)
                    {
                        var firstRoute = routesElem[0];
                        long distanceMeters = 0;
                        if (firstRoute.TryGetProperty("distanceMeters", out var dmElem))
                        {
                            dmElem.TryGetInt64(out distanceMeters);
                        }

                        double seconds = 0;
                        if (firstRoute.TryGetProperty("duration", out var durElem))
                        {
                            var durStr = durElem.GetString() ?? "";
                            if (durStr.EndsWith("s", StringComparison.OrdinalIgnoreCase))
                            {
                                durStr = durStr.Substring(0, durStr.Length - 1);
                            }
                            double.TryParse(durStr, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out seconds);
                        }

                        var durationMinutes = (int)Math.Max(1, Math.Ceiling(seconds / 60.0));
                        var distanceKm = Math.Round(distanceMeters / 1000.0, 2);

                        sw.Stop();
                        var result = new RouteResultDto
                        {
                            OriginLat = originLat,
                            OriginLon = originLon,
                            DestLat = destLat,
                            DestLon = destLon,
                            DurationMinutes = durationMinutes,
                            DistanceKm = distanceKm,
                            IsEstimated = false,
                            Source = "GoogleRoutes",
                            LatencyMs = sw.ElapsedMilliseconds
                        };

                        // Cache for 7 days
                        _cache?.Set(cacheKey, result, TimeSpan.FromDays(7));
                        return result;
                    }
                }
                else
                {
                    _logger.LogWarning("Google Routes API returned HTTP {StatusCode} for ({Lat1},{Lon1})->({Lat2},{Lon2})",
                        response.StatusCode, originLat, originLon, destLat, destLon);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Google Routes API call failed for ({Lat1},{Lon1})->({Lat2},{Lon2}). Falling back to estimated time.",
                    originLat, originLon, destLat, destLon);
            }
        }

        // 4. Clearly marked estimated travel time fallback (NEVER presented as verified road telemetry)
        sw.Stop();
        var fallback = ComputeEstimatedTravelTime(originLat, originLon, destLat, destLon, crowFlies, sw.ElapsedMilliseconds);
        _cache?.Set(cacheKey, fallback, TimeSpan.FromHours(1));
        return fallback;
    }

    public async Task<RoutingBatchResultDto> ComputeBatchRoutesAsync(
        List<RouteLegDto> legs,
        CancellationToken cancellationToken = default)
    {
        var totalSw = Stopwatch.StartNew();
        var batchResult = new RoutingBatchResultDto
        {
            TotalRoutes = legs.Count
        };

        if (legs.Count == 0)
        {
            totalSw.Stop();
            batchResult.TotalBatchLatencyMs = totalSw.ElapsedMilliseconds;
            return batchResult;
        }

        // Group unique legs to prevent duplicate requests in the same batch
        var uniqueKeys = new Dictionary<string, RouteLegDto>();
        foreach (var leg in legs)
        {
            var key = $"{leg.OriginLat:F4},{leg.OriginLon:F4}->{leg.DestLat:F4},{leg.DestLon:F4}";
            if (!uniqueKeys.ContainsKey(key))
            {
                uniqueKeys[key] = leg;
            }
        }

        // Dispatch all unique legs concurrently via Task.WhenAll
        var tasks = uniqueKeys.Values.Select(leg =>
            ComputeRouteAsync(leg.OriginLat, leg.OriginLon, leg.DestLat, leg.DestLon, leg.OriginName, leg.DestName, cancellationToken)
        ).ToList();

        var completed = await Task.WhenAll(tasks);

        // Map results back by coordinate key
        var resultMap = new Dictionary<string, RouteResultDto>();
        foreach (var res in completed)
        {
            var key = $"{res.OriginLat:F4},{res.OriginLon:F4}->{res.DestLat:F4},{res.DestLon:F4}";
            resultMap[key] = res;

            if (res.Source == "Cache") batchResult.CacheHits++;
            else if (res.Source == "GoogleRoutes") batchResult.ApiLookups++;
            else if (res.IsEstimated) batchResult.EstimatedFallbacks++;
        }

        // Maintain original leg ordering
        foreach (var leg in legs)
        {
            var key = $"{leg.OriginLat:F4},{leg.OriginLon:F4}->{leg.DestLat:F4},{leg.DestLon:F4}";
            if (resultMap.TryGetValue(key, out var r))
            {
                batchResult.Routes.Add(r);
            }
        }

        totalSw.Stop();
        batchResult.TotalBatchLatencyMs = totalSw.ElapsedMilliseconds;

        _logger.LogInformation("Batch road routing finished for {Total} legs in {Elapsed}ms (Cache hits: {Hits}, API lookups: {Lookups}, Estimated: {Estimated})",
            batchResult.TotalRoutes, totalSw.ElapsedMilliseconds, batchResult.CacheHits, batchResult.ApiLookups, batchResult.EstimatedFallbacks);

        return batchResult;
    }

    public async Task<RoutingBatchResultDto> EnrichItineraryWithTravelTimesAsync(
        SemiAiGenerationResponse itinerary,
        CancellationToken cancellationToken = default)
    {
        if (itinerary?.Days == null || itinerary.Days.Count == 0)
        {
            return new RoutingBatchResultDto();
        }

        // 1. Sanitize coordinates across all days: nullify fake (0,0) and invalid coordinates
        foreach (var day in itinerary.Days)
        {
            if (day.Activities == null) continue;
            foreach (var act in day.Activities)
            {
                if (!IsValidCoordinate(act.Latitude, act.Longitude))
                {
                    act.Latitude = null;
                    act.Longitude = null;
                }
            }
        }

        // 2. Identify legs to compute between consecutive physical stops
        var legsToCompute = new List<RouteLegDto>();

        foreach (var day in itinerary.Days)
        {
            if (day.Activities == null || day.Activities.Count < 2) continue;

            double? lastRealLat = null;
            double? lastRealLon = null;
            string? lastRealTitle = null;

            for (int i = 0; i < day.Activities.Count; i++)
            {
                var curr = day.Activities[i];
                if (i == 0)
                {
                    curr.TravelTimeMinutes = 0;
                    curr.TravelDistanceKm = 0;
                    if (curr.Latitude.HasValue && curr.Longitude.HasValue)
                    {
                        lastRealLat = curr.Latitude.Value;
                        lastRealLon = curr.Longitude.Value;
                        lastRealTitle = curr.Title;
                    }
                    continue;
                }

                if (curr.Latitude.HasValue && curr.Longitude.HasValue)
                {
                    if (lastRealLat.HasValue && lastRealLon.HasValue)
                    {
                        var dLat = Math.Abs(curr.Latitude.Value - lastRealLat.Value);
                        var dLon = Math.Abs(curr.Longitude.Value - lastRealLon.Value);
                        if (dLat > 0.001 || dLon > 0.001)
                        {
                            legsToCompute.Add(new RouteLegDto
                            {
                                OriginLat = lastRealLat.Value,
                                OriginLon = lastRealLon.Value,
                                DestLat = curr.Latitude.Value,
                                DestLon = curr.Longitude.Value,
                                OriginName = lastRealTitle ?? "Previous Stop",
                                DestName = curr.Title
                            });
                        }
                    }

                    lastRealLat = curr.Latitude.Value;
                    lastRealLon = curr.Longitude.Value;
                    lastRealTitle = curr.Title;
                }
            }
        }

        // 3. Execute unique legs concurrently via Batch
        var batchResult = await ComputeBatchRoutesAsync(legsToCompute, cancellationToken);
        var routeMap = new Dictionary<string, RouteResultDto>();
        foreach (var r in batchResult.Routes)
        {
            var key = $"{r.OriginLat:F4},{r.OriginLon:F4}->{r.DestLat:F4},{r.DestLon:F4}";
            routeMap[key] = r;
        }

        // 4. Assign authoritative travel times and distances to every activity
        foreach (var day in itinerary.Days)
        {
            if (day.Activities == null || day.Activities.Count == 0) continue;

            double? lastRealLat = null;
            double? lastRealLon = null;

            for (int i = 0; i < day.Activities.Count; i++)
            {
                var curr = day.Activities[i];
                if (i == 0)
                {
                    curr.TravelTimeMinutes = 0;
                    curr.TravelDistanceKm = 0;
                    if (curr.Latitude.HasValue && curr.Longitude.HasValue)
                    {
                        lastRealLat = curr.Latitude.Value;
                        lastRealLon = curr.Longitude.Value;
                    }
                    continue;
                }

                var cat = (curr.Category ?? string.Empty).ToLowerInvariant();
                var type = (curr.Type ?? string.Empty).ToLowerInvariant();
                var title = (curr.Title ?? string.Empty).ToLowerInvariant();
                bool isLeisureOrFreeTime = cat.Contains("leisure") || title.Contains("free time");
                bool isMeal = type.Contains("meal") || cat.Contains("food") || title.Contains("lunch") || title.Contains("dinner");

                if (curr.Latitude.HasValue && curr.Longitude.HasValue)
                {
                    if (lastRealLat.HasValue && lastRealLon.HasValue)
                    {
                        var key = $"{lastRealLat.Value:F4},{lastRealLon.Value:F4}->{curr.Latitude.Value:F4},{curr.Longitude.Value:F4}";
                        if (routeMap.TryGetValue(key, out var route))
                        {
                            curr.TravelTimeMinutes = Math.Clamp(route.DurationMinutes, 5, 120);
                            curr.TravelDistanceKm = route.DistanceKm;
                            curr.IsEstimatedTravelTime = route.IsEstimated;
                        }
                        else
                        {
                            // Close proximity fallback
                            curr.TravelTimeMinutes = 10;
                            curr.TravelDistanceKm = 1.0;
                            curr.IsEstimatedTravelTime = true;
                        }
                    }
                    else
                    {
                        curr.TravelTimeMinutes = 15;
                        curr.TravelDistanceKm = 3.0;
                        curr.IsEstimatedTravelTime = true;
                    }

                    lastRealLat = curr.Latitude.Value;
                    lastRealLon = curr.Longitude.Value;
                }
                else
                {
                    // Non-geocoded stop (Meal near previous stop or Free Time)
                    if (isLeisureOrFreeTime)
                    {
                        curr.TravelTimeMinutes = 0;
                        curr.TravelDistanceKm = 0;
                    }
                    else if (isMeal)
                    {
                        // Walk / short local transit to meal near previous stop
                        curr.TravelTimeMinutes = 10;
                        curr.TravelDistanceKm = 0.5;
                        curr.IsEstimatedTravelTime = true;
                    }
                    else
                    {
                        curr.TravelTimeMinutes = 0;
                        curr.TravelDistanceKm = 0;
                    }
                }
            }
        }

        return batchResult;
    }

    private RouteResultDto ComputeEstimatedTravelTime(
        double originLat, double originLon,
        double destLat, double destLon,
        double crowFliesKm,
        long elapsedMs)
    {
        // Urban/regional road winding factor (roads are typically 1.35x crow-flies distance)
        var estimatedRoadKm = crowFliesKm * 1.35;

        // Estimated speed model:
        // <= 10 km: city traffic ~25 km/h + 3 min buffer
        // > 10 km: regional road ~45 km/h + 5 min buffer
        double speedKmh = crowFliesKm <= 10.0 ? 25.0 : 45.0;
        int bufferMinutes = crowFliesKm <= 10.0 ? 3 : 5;

        var drivingMinutes = (int)Math.Ceiling((estimatedRoadKm / speedKmh) * 60.0) + bufferMinutes;
        var finalMinutes = Math.Clamp(drivingMinutes, 5, 120);

        return new RouteResultDto
        {
            OriginLat = originLat,
            OriginLon = originLon,
            DestLat = destLat,
            DestLon = destLon,
            DurationMinutes = finalMinutes,
            DistanceKm = Math.Round(estimatedRoadKm, 1),
            IsEstimated = true,
            Source = "EstimatedFallback",
            LatencyMs = elapsedMs
        };
    }
}
