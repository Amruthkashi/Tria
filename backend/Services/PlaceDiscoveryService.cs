using System.Diagnostics;
using System.Text;
using System.Text.Json;
using backend.Models.Dtos;
using Microsoft.Extensions.Caching.Memory;

namespace backend.Services;

public class PlaceDiscoveryService : IPlaceDiscoveryService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<PlaceDiscoveryService> _logger;
    private readonly IMemoryCache? _cache;
    private readonly List<IPlaceDiscoveryProvider> _providers;
    private DiscoveryTimingMetrics _metrics = new();

    public DiscoveryTimingMetrics LastDiscoveryMetrics => _metrics;

    public PlaceDiscoveryService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<PlaceDiscoveryService> logger,
        IMemoryCache? cache = null)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
        _cache = cache;

        _providers = new List<IPlaceDiscoveryProvider>
        {
            new CuratedSeedDiscoveryProvider(),
            new WikipediaDiscoveryProvider(_httpClient, _logger),
            new GeoapifyDiscoveryProvider(_httpClient, _configuration, _logger),
            new GooglePlacesDiscoveryProvider(_httpClient, _configuration, _logger)
        };
    }

    public Task<List<CandidatePlaceDto>> DiscoverCandidatePlacesAsync(
        AiModeTripProfileDto profile,
        CancellationToken cancellationToken = default)
    {
        return DiscoverCandidatePlacesAsync(profile, null, cancellationToken);
    }

    public async Task<List<CandidatePlaceDto>> DiscoverCandidatePlacesAsync(
        AiModeTripProfileDto profile,
        SemiAiHotelDto? existingHotel,
        CancellationToken cancellationToken = default)
    {
        var totalSw = Stopwatch.StartNew();
        _metrics = new DiscoveryTimingMetrics();

        var destination = profile.Destination.Trim();
        if (string.IsNullOrWhiteSpace(destination))
        {
            throw new ArgumentException("Destination is required for place discovery.");
        }

        _logger.LogInformation("Starting concurrent multi-source place discovery for {Destination}...", destination);

        // 1. Resolve Destination Anchor (< 50ms / IMemoryCache)
        var anchor = await ResolveDestinationAnchorAsync(destination, profile.NumberOfDays, cancellationToken);
        if (anchor == null)
        {
            _logger.LogWarning("Unable to resolve geographic anchor for {Destination}", destination);
            throw new InvalidOperationException($"Could not determine physical location for destination '{destination}'. Please check the spelling or specify the state/country.");
        }

        // Check if candidate pool is already cached for this anchor and radius
        var candidateCacheKey = $"geo_candidates:{anchor.DestinationName.ToLowerInvariant()}:{anchor.Latitude:F3}:{anchor.Longitude:F3}:r{anchor.DayTripRadiusKm}";
        if (_cache != null && _cache.TryGetValue<List<CandidatePlaceDto>>(candidateCacheKey, out var cachedCandidates) && cachedCandidates != null && cachedCandidates.Count > 0)
        {
            _logger.LogInformation("Returning {Count} cached candidate places for {Destination}", cachedCandidates.Count, destination);
            totalSw.Stop();
            _metrics.TotalDiscoveryMs = totalSw.ElapsedMilliseconds;
            return FilterAndRankCandidates(cachedCandidates, profile);
        }

        // Determine conditional requirements
        bool needsHotels = existingHotel == null && profile.NumberOfDays > 1;
        bool needsRestaurants = profile.TravelStyle.Any(s => s.Contains("food", StringComparison.OrdinalIgnoreCase) || s.Contains("culinary", StringComparison.OrdinalIgnoreCase) || s.Contains("dining", StringComparison.OrdinalIgnoreCase)) ||
                               profile.Interests.Any(i => i.Contains("food", StringComparison.OrdinalIgnoreCase) || i.Contains("culinary", StringComparison.OrdinalIgnoreCase) || i.Contains("dining", StringComparison.OrdinalIgnoreCase) || i.Contains("cafe", StringComparison.OrdinalIgnoreCase)) ||
                               (profile.DiningStyles != null && profile.DiningStyles.Count > 0) ||
                               (profile.DietaryPreferences != null && profile.DietaryPreferences.Any(d => !d.Equals("No restriction", StringComparison.OrdinalIgnoreCase)));

        var googleApiKey = _configuration["GOOGLE_PLACES_API_KEY"]
            ?? _configuration["Google:PlacesApiKey"]
            ?? _configuration["EXPO_PUBLIC_GOOGLE_MAPS_API_KEY"]
            ?? Environment.GetEnvironmentVariable("GOOGLE_PLACES_API_KEY")
            ?? Environment.GetEnvironmentVariable("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY");

        var geoapifyKey = _configuration["GEOAPIFY_API_KEY"]
            ?? _configuration["Geoapify:ApiKey"]
            ?? Environment.GetEnvironmentVariable("GEOAPIFY_API_KEY");

        var rawCandidates = new List<CandidatePlaceDto>();

        // 2. Curated Seed Places (Instant, zero API latency)
        var seedPlaces = GetCuratedSeedPlaces(anchor.DestinationName);
        if (seedPlaces.Count > 0)
        {
            rawCandidates.AddRange(seedPlaces);
        }

        // 3. Launch Concurrent Discovery Tasks via Task.WhenAll
        var discoveryTasks = new List<Task<(string Source, List<CandidatePlaceDto> Places, long ElapsedMs)>>();

        // Task A: Wikipedia GeoSearch (strict coordinate bounding, zero cost)
        discoveryTasks.Add(Task.Run(async () =>
        {
            var sw = Stopwatch.StartNew();
            var list = await SearchWikipediaGeoPlacesAsync(anchor, cancellationToken);
            sw.Stop();
            return ("WikipediaGeoSearch", list, sw.ElapsedMilliseconds);
        }, cancellationToken));

        // Task B: Google Places Attractions (geographically restricted with circular locationBias)
        if (!string.IsNullOrWhiteSpace(googleApiKey))
        {
            discoveryTasks.Add(Task.Run(async () =>
            {
                var sw = Stopwatch.StartNew();
                var list = await SearchGooglePlacesAsync(anchor, profile, googleApiKey, cancellationToken);
                sw.Stop();
                return ("GooglePlaces", list, sw.ElapsedMilliseconds);
            }, cancellationToken));
        }

        // Task C: Hotels (Conditional: only when accommodation needed)
        if (needsHotels && !string.IsNullOrWhiteSpace(googleApiKey))
        {
            discoveryTasks.Add(Task.Run(async () =>
            {
                var sw = Stopwatch.StartNew();
                var list = await DiscoverHotelsAsync(anchor, profile, googleApiKey, cancellationToken);
                sw.Stop();
                return ("Hotels", list, sw.ElapsedMilliseconds);
            }, cancellationToken));
        }

        // Task D: Restaurants (Conditional: only when food/dining interests requested)
        if (needsRestaurants && !string.IsNullOrWhiteSpace(googleApiKey))
        {
            discoveryTasks.Add(Task.Run(async () =>
            {
                var sw = Stopwatch.StartNew();
                var list = await DiscoverRestaurantsAsync(anchor, profile, googleApiKey, cancellationToken);
                sw.Stop();
                return ("Restaurants", list, sw.ElapsedMilliseconds);
            }, cancellationToken));
        }

        // Task E: Geoapify (Optional: if key configured on server)
        if (!string.IsNullOrWhiteSpace(geoapifyKey))
        {
            discoveryTasks.Add(Task.Run(async () =>
            {
                var sw = Stopwatch.StartNew();
                var list = await SearchGeoapifyPlacesAsync(anchor, geoapifyKey, cancellationToken);
                sw.Stop();
                return ("Geoapify", list, sw.ElapsedMilliseconds);
            }, cancellationToken));
        }

        // Task F: Must-Visit Places Verification (if user specified specific bucket-list attractions)
        if (profile.MustVisitPlaces != null && profile.MustVisitPlaces.Count > 0 && !string.IsNullOrWhiteSpace(googleApiKey))
        {
            discoveryTasks.Add(Task.Run(async () =>
            {
                var sw = Stopwatch.StartNew();
                var list = await DiscoverMustVisitPlacesAsync(anchor, profile.MustVisitPlaces, googleApiKey, cancellationToken);
                sw.Stop();
                return ("MustVisitPlaces", list, sw.ElapsedMilliseconds);
            }, cancellationToken));
        }

        // Await all independent discovery sources concurrently
        var completedResults = await Task.WhenAll(discoveryTasks);

        foreach (var res in completedResults)
        {
            _metrics.SourceTimingsMs[res.Source] = res.ElapsedMs;
            rawCandidates.AddRange(res.Places);
        }

        // 4. Merge, Spatial Filter & Deduplicate
        var filterSw = Stopwatch.StartNew();
        var (verifiedPlaces, rejectedCount) = DeduplicateAndFilterGeographically(rawCandidates, anchor);
        filterSw.Stop();
        _metrics.MergeAndFilterMs = filterSw.ElapsedMilliseconds;

        _logger.LogInformation("Multi-source discovery produced {TotalRaw} raw candidates. Verified: {VerifiedCount}, Rejected out-of-boundary: {RejectedCount}",
            rawCandidates.Count, verifiedPlaces.Count, rejectedCount);

        // Cache the verified candidate pool for 24 hours
        _cache?.Set(candidateCacheKey, verifiedPlaces, TimeSpan.FromHours(24));

        // 5. Rank and scale candidate pool for Gemini itinerary curation
        var finalCandidates = FilterAndRankCandidates(verifiedPlaces, profile);

        totalSw.Stop();
        _metrics.TotalDiscoveryMs = totalSw.ElapsedMilliseconds;

        _logger.LogInformation("Discovery pipeline completed in {TotalMs}ms (Anchor: {AnchorMs}ms, Merge/Filter: {MergeMs}ms, Returned {Count} candidates).",
            _metrics.TotalDiscoveryMs, _metrics.AnchorResolutionMs, _metrics.MergeAndFilterMs, finalCandidates.Count);

        return finalCandidates;
    }

    /// <summary>
    /// Discovers a rich pool of verified, categorized places for Semi-AI and Manual Mode.
    /// Runs multi-source concurrent discovery (curated seeds + Wikipedia geosearch + commercial providers),
    /// strictly validates geographic bounds using the destination anchor, and deduplicates without fabricating ratings.
    /// </summary>
    public async Task<List<DiscoveredPlaceDto>> DiscoverPlacesForExploreAsync(
        string destination,
        int numberOfDays = 3,
        string? category = null,
        CancellationToken cancellationToken = default)
    {
        var rawName = destination?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(rawName))
        {
            return new List<DiscoveredPlaceDto>();
        }

        // 1. Resolve geographic anchor (cached or geocoded)
        var anchor = await ResolveDestinationAnchorAsync(rawName, numberOfDays, cancellationToken);
        if (anchor == null)
        {
            _logger.LogWarning("Explore discovery: could not resolve anchor for '{Destination}'", rawName);
            return new List<DiscoveredPlaceDto>();
        }

        // 2. Check cached pool for this anchor
        var cacheKey = $"explore_places_pool:{anchor.DestinationName.ToLowerInvariant()}:{anchor.Latitude:F3}:{anchor.Longitude:F3}";
        if (_cache != null && _cache.TryGetValue<List<DiscoveredPlaceDto>>(cacheKey, out var cachedPool) && cachedPool != null && cachedPool.Count > 0)
        {
            _logger.LogInformation("Returning {Count} cached explore places for {Destination}", cachedPool.Count, rawName);
            return FilterExplorePlacesByCategory(cachedPool, category);
        }

        // 3. Multi-source concurrent discovery via IPlaceDiscoveryProvider
        var providerTasks = _providers.Select(p => p.DiscoverPlacesAsync(anchor, cancellationToken));
        var providerResults = await Task.WhenAll(providerTasks);

        var rawPool = new List<DiscoveredPlaceDto>();
        foreach (var list in providerResults)
        {
            rawPool.AddRange(list);
        }

        // 4. Haversine Spatial Filter, Deduplication & Layered Photo Fallback
        var verified = DeduplicateAndFilterExplorePlaces(rawPool, anchor);

        // 5. Category Diversity Balancing (targeting 50-64 places)
        var balanced = BalanceCategoryPool(verified, targetCount: 64);

        _logger.LogInformation("Explore discovery for {Destination}: {RawCount} raw -> {VerifiedCount} verified -> {FinalCount} balanced places (target 50-64)",
            rawName, rawPool.Count, verified.Count, balanced.Count);

        // 6. Cache the balanced pool for 24 hours
        _cache?.Set(cacheKey, balanced, TimeSpan.FromHours(24));

        return FilterExplorePlacesByCategory(balanced, category);
    }

    public async Task<CandidatePlaceDto?> ResolveDestinationHotelAsync(
        string destination,
        string? budget = null,
        CancellationToken cancellationToken = default)
    {
        var hotels = await ResolveDestinationHotelsAsync(destination, 1, budget, cancellationToken);
        return hotels.FirstOrDefault();
    }

    public async Task<List<CandidatePlaceDto>> ResolveDestinationHotelsAsync(
        string destination,
        int count = 10,
        string? budget = null,
        CancellationToken cancellationToken = default)
    {
        var rawName = destination?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(rawName)) return new List<CandidatePlaceDto>();

        var results = new List<CandidatePlaceDto>();
        var seenIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var seenNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        var anchor = await ResolveDestinationAnchorAsync(rawName, 3, cancellationToken);

        // 1. Check curated seed hotels first (verified coordinates & authentic photos)
        var curatedHotels = CuratedSeedDiscoveryProvider.GetCuratedSeedHotels(rawName);
        foreach (var h in curatedHotels)
        {
            if (IsValidCandidateHotel(h, anchor))
            {
                if (seenIds.Add(h.Id) && seenNames.Add(h.Name.Trim()))
                {
                    results.Add(h);
                }
            }
        }

        // 2. Google Places Hotels discovery if needed and API key available
        if (results.Count < count && anchor != null)
        {
            var googleApiKey = _configuration["Google:PlacesApiKey"] ??
                               _configuration["GooglePlaces:ApiKey"] ??
                               _configuration["GOOGLE_API_KEY"];

            if (!string.IsNullOrWhiteSpace(googleApiKey))
            {
                var mockProfile = new AiModeTripProfileDto
                {
                    Destination = rawName,
                    Budget = budget ?? "Comfortable",
                    NumberOfDays = 3
                };
                try
                {
                    var googleHotels = await DiscoverHotelsAsync(anchor, mockProfile, googleApiKey, cancellationToken);
                    foreach (var gh in googleHotels)
                    {
                        if (IsValidCandidateHotel(gh, anchor))
                        {
                            if (seenIds.Add(gh.Id) && seenNames.Add(gh.Name.Trim()))
                            {
                                results.Add(gh);
                                if (results.Count >= count) break;
                            }
                        }
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Google hotel discovery failed for {Destination}", rawName);
                }
            }
        }

        return results;
    }

    private bool IsValidCandidateHotel(CandidatePlaceDto? h, DestinationAnchor? anchor)
    {
        if (h == null) return false;
        if (string.IsNullOrWhiteSpace(h.Name)) return false;

        var name = h.Name.Trim();
        if (name.Equals("Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Breakfast at Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Grand Hotel & Suites", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Local Cafe", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Morning Coffee", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Near Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Nearby Hotel", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Hotel Restaurant", StringComparison.OrdinalIgnoreCase) ||
            name.Equals("Restaurant", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (!h.Latitude.HasValue || !h.Longitude.HasValue) return false;
        if (h.Latitude.Value == 0 && h.Longitude.Value == 0) return false;

        if (anchor != null)
        {
            var dist = CalculateHaversineDistanceKm(anchor.Latitude, anchor.Longitude, h.Latitude.Value, h.Longitude.Value);
            if (dist > Math.Max(anchor.DayTripRadiusKm, 60.0))
            {
                return false;
            }
        }

        return true;
    }

    private static List<DiscoveredPlaceDto> FilterExplorePlacesByCategory(
        List<DiscoveredPlaceDto> places,
        string? category)
    {
        if (string.IsNullOrWhiteSpace(category) || category.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            return places;
        }

        var catLower = category.Trim().ToLowerInvariant();

        return places.Where(p =>
        {
            var pCat = p.Category.ToLowerInvariant();
            if (pCat == catLower) return true;

            return catLower switch
            {
                "beaches" or "beach" => pCat.Contains("beach") || pCat.Contains("summer"),
                "food" or "dining" or "culinary" => pCat.Contains("food") || pCat.Contains("culinary") || pCat.Contains("restaurant") || pCat.Contains("cafe"),
                "activities" or "adventure" => pCat.Contains("adventure") || pCat.Contains("activit") || pCat.Contains("nature") || pCat.Contains("beach"),
                "attractions" => pCat.Contains("attract") || pCat.Contains("culture") || pCat.Contains("religious") || pCat.Contains("heritage") || pCat.Contains("monument") || pCat.Contains("museum") || pCat.Contains("nature") || pCat.Contains("shopping") || pCat.Contains("nightlife"),
                "culture" or "history" => pCat.Contains("culture") || pCat.Contains("histor") || pCat.Contains("heritage") || pCat.Contains("museum"),
                "religious" or "temples" => pCat.Contains("religio") || pCat.Contains("temple") || pCat.Contains("church") || pCat.Contains("mosque"),
                "nature" => pCat.Contains("nature") || pCat.Contains("park") || pCat.Contains("waterfall") || pCat.Contains("lake") || pCat.Contains("wildlife"),
                "shopping" => pCat.Contains("shop") || pCat.Contains("bazaar") || pCat.Contains("market"),
                "nightlife" => pCat.Contains("night") || pCat.Contains("club") || pCat.Contains("pub") || pCat.Contains("bar"),
                _ => pCat.Contains(catLower)
            };
        }).ToList();
    }

    private static List<DiscoveredPlaceDto> BalanceCategoryPool(
        List<DiscoveredPlaceDto> verified,
        int targetCount = 64)
    {
        if (verified.Count <= targetCount)
        {
            // If destination genuinely has fewer places, return all verified places! Never fabricate.
            return verified
                .OrderByDescending(p => p.Rating.HasValue)
                .ThenByDescending(p => p.Rating ?? 0)
                .ThenBy(p => p.DistanceKm ?? 999.0)
                .ToList();
        }

        // Group places by category
        var groups = verified
            .GroupBy(p => p.Category, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(
                g => g.Key,
                g => new Queue<DiscoveredPlaceDto>(
                    g.OrderByDescending(p => p.Rating.HasValue)
                     .ThenByDescending(p => p.Rating ?? 0)
                     .ThenBy(p => p.DistanceKm ?? 999.0)
                ),
                StringComparer.OrdinalIgnoreCase
            );

        var result = new List<DiscoveredPlaceDto>();
        var seenNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // Round-robin selection across available categories to ensure rich diversity
        bool anyAdded = true;
        while (result.Count < targetCount && anyAdded)
        {
            anyAdded = false;
            foreach (var kvp in groups)
            {
                if (result.Count >= targetCount) break;

                while (kvp.Value.Count > 0)
                {
                    var candidate = kvp.Value.Dequeue();
                    if (seenNames.Add(NormalizePlaceName(candidate.Name)))
                    {
                        result.Add(candidate);
                        anyAdded = true;
                        break;
                    }
                }
            }
        }

        // If targetCount still not met, fill with any remaining places by quality
        if (result.Count < targetCount)
        {
            var remaining = verified
                .Where(p => !seenNames.Contains(NormalizePlaceName(p.Name)))
                .OrderByDescending(p => p.Rating.HasValue)
                .ThenByDescending(p => p.Rating ?? 0)
                .ThenBy(p => p.DistanceKm ?? 999.0);

            foreach (var rem in remaining)
            {
                if (result.Count >= targetCount) break;
                if (seenNames.Add(NormalizePlaceName(rem.Name)))
                {
                    result.Add(rem);
                }
            }
        }

        return result;
    }

    private List<DiscoveredPlaceDto> DeduplicateAndFilterExplorePlaces(
        List<DiscoveredPlaceDto> places,
        DestinationAnchor anchor)
    {
        var verified = new List<DiscoveredPlaceDto>();
        var seenNames = new Dictionary<string, DiscoveredPlaceDto>(StringComparer.OrdinalIgnoreCase);

        foreach (var p in places)
        {
            if (string.IsNullOrWhiteSpace(p.Name)) continue;
            if (!p.Latitude.HasValue || !p.Longitude.HasValue) continue;

            // Haversine spatial filter against authoritative destination anchor
            var distKm = CalculateHaversineDistanceKm(
                anchor.Latitude, anchor.Longitude,
                p.Latitude.Value, p.Longitude.Value);

            // Rejection rule: If beyond DayTripRadiusKm, STRICTLY reject
            if (distKm > anchor.DayTripRadiusKm)
            {
                continue;
            }

            var normName = NormalizePlaceName(p.Name);
            if (seenNames.TryGetValue(normName, out var existing))
            {
                var updated = MergeDiscoveredPlaces(existing, p);
                seenNames[normName] = updated;
                var idx = verified.FindIndex(v => NormalizePlaceName(v.Name) == normName);
                if (idx >= 0) verified[idx] = updated;
                continue;
            }

            // Proximity deduplication: another place within 250m with similar category
            var nearIdx = verified.FindIndex(v =>
                v.Latitude.HasValue && v.Longitude.HasValue &&
                v.Category.Equals(p.Category, StringComparison.OrdinalIgnoreCase) &&
                CalculateHaversineDistanceKm(v.Latitude.Value, v.Longitude.Value, p.Latitude.Value, p.Longitude.Value) < 0.25);

            if (nearIdx >= 0)
            {
                var merged = MergeDiscoveredPlaces(verified[nearIdx], p);
                verified[nearIdx] = merged;
                seenNames[normName] = merged;
                continue;
            }

            // Layered Photo Fallback: provider photo -> wikimedia -> curated -> genre fallback
            var finalImageUrl = p.ImageUrl;
            var finalImageSource = p.ImageSource ?? "fallback";
            if (string.IsNullOrWhiteSpace(finalImageUrl))
            {
                if (CategoryFallbackImages.TryGetValue(p.Category, out var catImg))
                {
                    finalImageUrl = catImg;
                }
                else
                {
                    finalImageUrl = ResolveCuratedDestinationImage(anchor.DestinationName);
                }
            }

            var subLoc = CalculateAreaSector(p.Latitude, p.Longitude, p.Address, p.Location, anchor, distKm);

            var verifiedPlace = p with
            {
                ImageUrl = finalImageUrl,
                ImageSource = finalImageSource,
                DistanceKm = Math.Round(distKm, 1),
                IsNearbyOrDayTrip = distKm > anchor.CoreRadiusKm,
                SubLocation = subLoc
            };

            seenNames[normName] = verifiedPlace;
            verified.Add(verifiedPlace);
        }

        return verified;
    }

    private static DiscoveredPlaceDto MergeDiscoveredPlaces(DiscoveredPlaceDto existing, DiscoveredPlaceDto incoming)
    {
        var rating = existing.Rating ?? incoming.Rating;
        var imageUrl = !string.IsNullOrWhiteSpace(existing.ImageUrl) && existing.ImageSource != "fallback"
            ? existing.ImageUrl
            : (!string.IsNullOrWhiteSpace(incoming.ImageUrl) ? incoming.ImageUrl : existing.ImageUrl);
        var imageSource = !string.IsNullOrWhiteSpace(existing.ImageUrl) && existing.ImageSource != "fallback"
            ? existing.ImageSource
            : (!string.IsNullOrWhiteSpace(incoming.ImageUrl) ? incoming.ImageSource : existing.ImageSource);
        var desc = !string.IsNullOrWhiteSpace(existing.Description) && existing.Description.Length > 40
            ? existing.Description
            : (!string.IsNullOrWhiteSpace(incoming.Description) ? incoming.Description : existing.Description);

        return existing with
        {
            Rating = rating,
            ImageUrl = imageUrl,
            ImageSource = imageSource,
            Description = desc,
            OpeningTime = existing.OpeningTime ?? incoming.OpeningTime,
            ClosingTime = existing.ClosingTime ?? incoming.ClosingTime
        };
    }

    private static bool IsValidTravelPoi(string title, string? desc)
    {
        if (string.IsNullOrWhiteSpace(title)) return false;
        var t = title.ToLowerInvariant();
        var d = (desc ?? "").ToLowerInvariant();

        string[] forbidden = new[]
        {
            "battle of", "siege of", "bombing of", "massacre of", "treaty of", "war of",
            "hospital", "dispensary", "infirmary", "medical center", "sanatorium",
            "constituency", "electoral district", "assembly constituency", "lok sabha",
            "vidhan sabha", "police station", "substation", "sewage", "wastewater",
            "railway station", "metro station", "bus stop", "bus station", "train station",
            "junction railway", "flyover", "toll plaza", "interchange", "expressway",
            "cemetery", "graveyard", "crematorium",
            "district court", "high court", "magistrate court", "central jail", "prison"
        };

        foreach (var f in forbidden)
        {
            if (t.Contains(f) || d.StartsWith(f))
                return false;
        }

        if (d.Contains("politician") || d.Contains("cricketer") || d.Contains("footballer") ||
            d.Contains("member of parliament") || d.Contains("chief minister") || d.Contains("general election"))
        {
            return false;
        }

        return true;
    }

    private static string InferExploreCategory(string title, string? desc)
    {
        var text = $"{title} {desc}".ToLowerInvariant();
        if (text.Contains("beach") || text.Contains("coast") || text.Contains("cove") || text.Contains("sea") || text.Contains("shore") || text.Contains("bay"))
        {
            return "Beaches";
        }
        if (text.Contains("fort") || text.Contains("temple") || text.Contains("palace") ||
            text.Contains("church") || text.Contains("cathedral") || text.Contains("mosque") ||
            text.Contains("shrine") || text.Contains("museum") || text.Contains("gallery") ||
            text.Contains("heritage") || text.Contains("archaeological") || text.Contains("monument") ||
            text.Contains("ruins") || text.Contains("basilica") || text.Contains("monastery") ||
            text.Contains("castle") || text.Contains("memorial"))
        {
            return "Culture";
        }
        if (text.Contains("restaurant") || text.Contains("cafe") || text.Contains("bakery") ||
            text.Contains("bar") || text.Contains("pub") || text.Contains("bistro") ||
            text.Contains("food market") || text.Contains("dining") || text.Contains("brewery") || text.Contains("eatery"))
        {
            return "Food";
        }
        if (text.Contains("falls") || text.Contains("waterfall") || text.Contains("lake") ||
            text.Contains("valley") || text.Contains("hill") || text.Contains("mountain") ||
            text.Contains("peak") || text.Contains("sanctuary") || text.Contains("wildlife") ||
            text.Contains("garden") || text.Contains("park") || text.Contains("forest") ||
            text.Contains("national park") || text.Contains("river") || text.Contains("cave") ||
            text.Contains("canyon") || text.Contains("botanical") || text.Contains("viewpoint"))
        {
            return "Nature";
        }
        return "Attractions";
    }

    private static readonly Dictionary<string, string> CategoryFallbackImages = new(StringComparer.OrdinalIgnoreCase)
    {
        { "Beaches", "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
        { "Culture", "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
        { "Nature", "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
        { "Food", "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
        { "Attractions", "https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=800" },
        { "Hotel", "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800" }
    };

    private async Task<List<CandidatePlaceDto>> SearchGooglePlacesAsync(
        DestinationAnchor anchor,
        AiModeTripProfileDto profile,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        try
        {
            var styles = profile.TravelStyle.Count > 0 ? string.Join(" ", profile.TravelStyle) : "top attractions";
            var query = $"{styles} in {anchor.DestinationName}";

            var requestUrl = "https://places.googleapis.com/v1/places:searchText";
            var requestPayload = new
            {
                textQuery = query,
                pageSize = 20,
                languageCode = "en",
                locationBias = new
                {
                    circle = new
                    {
                        center = new
                        {
                            latitude = anchor.Latitude,
                            longitude = anchor.Longitude
                        },
                        radius = Math.Min(50000.0, anchor.DayTripRadiusKm * 1000.0)
                    }
                }
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
            request.Headers.Add("X-Goog-Api-Key", apiKey);
            request.Headers.Add("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType,places.regularOpeningHours");
            request.Content = new StringContent(JsonSerializer.Serialize(requestPayload), Encoding.UTF8, "application/json");

            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Google Places API search returned HTTP {StatusCode}", response.StatusCode);
                return results;
            }

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var p in placesArray.EnumerateArray())
                {
                    var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : null;
                    if (string.IsNullOrWhiteSpace(name)) continue;

                    var id = p.TryGetProperty("id", out var idElem) ? idElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                    var address = p.TryGetProperty("formattedAddress", out var addr) ? addr.GetString() : null;
                    var rating = p.TryGetProperty("rating", out var rat) && rat.TryGetDouble(out var rVal) ? rVal : 4.5;
                    var primaryType = p.TryGetProperty("primaryType", out var pt) ? pt.GetString() : "tourist_attraction";

                    double? lat = null;
                    double? lng = null;
                    if (p.TryGetProperty("location", out var loc))
                    {
                        if (loc.TryGetProperty("latitude", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                        if (loc.TryGetProperty("longitude", out var lngElem) && lngElem.TryGetDouble(out var lngVal)) lng = lngVal;
                    }

                    if (!lat.HasValue || !lng.HasValue) continue;

                    ParseGoogleOpeningHours(p, out var openTime, out var closeTime);

                    results.Add(new CandidatePlaceDto
                    {
                        Id = $"g_{id}",
                        Name = name,
                        Category = MapGoogleCategory(primaryType),
                        Location = address ?? $"{name}, {anchor.DestinationName}",
                        Address = address,
                        Latitude = lat,
                        Longitude = lng,
                        Rating = rating,
                        OpeningTime = openTime,
                        ClosingTime = closeTime,
                        EstimatedVisitDurationMinutes = 90,
                        Source = "GooglePlaces",
                        IsVerified = true
                    });
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Google Places search failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }

    private async Task<List<CandidatePlaceDto>> SearchWikipediaGeoPlacesAsync(
        DestinationAnchor anchor,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        try
        {
            // Wikipedia list=geosearch maximum server-enforced radius is 10,000 meters (10 km)
            var radiusMeters = (int)Math.Min(10000, Math.Max(1000, anchor.CoreRadiusKm * 1000));
            var geoUrl = $"https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord={anchor.Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}|{anchor.Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&gsradius={radiusMeters}&gslimit=50&format=json";

            using var geoReq = new HttpRequestMessage(HttpMethod.Get, geoUrl);
            geoReq.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
            using var geoResp = await _httpClient.SendAsync(geoReq, cancellationToken);

            if (!geoResp.IsSuccessStatusCode)
            {
                _logger.LogWarning("Wikipedia GeoSearch returned HTTP {StatusCode}", geoResp.StatusCode);
                return results;
            }

            var geoJson = await geoResp.Content.ReadAsStringAsync(cancellationToken);
            using var geoDoc = JsonDocument.Parse(geoJson);

            var pageIds = new List<int>();
            if (geoDoc.RootElement.TryGetProperty("query", out var queryElem) &&
                queryElem.TryGetProperty("geosearch", out var gsArray) &&
                gsArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in gsArray.EnumerateArray())
                {
                    if (item.TryGetProperty("pageid", out var pidElem) && pidElem.TryGetInt32(out var pid))
                    {
                        pageIds.Add(pid);
                    }
                }
            }

            if (pageIds.Count == 0)
            {
                return results;
            }

            // Batch query details for up to 50 pages in 1 HTTP call
            var batchPageIds = string.Join("|", pageIds.Take(50));
            var detailUrl = $"https://en.wikipedia.org/w/api.php?action=query&pageids={batchPageIds}&prop=coordinates|pageimages|description|extracts&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=800&format=json";

            using var detailReq = new HttpRequestMessage(HttpMethod.Get, detailUrl);
            detailReq.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
            using var detailResp = await _httpClient.SendAsync(detailReq, cancellationToken);

            if (!detailResp.IsSuccessStatusCode)
            {
                return results;
            }

            var detailJson = await detailResp.Content.ReadAsStringAsync(cancellationToken);
            using var detailDoc = JsonDocument.Parse(detailJson);

            if (detailDoc.RootElement.TryGetProperty("query", out var dQueryElem) &&
                dQueryElem.TryGetProperty("pages", out var pagesElem) &&
                pagesElem.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in pagesElem.EnumerateObject())
                {
                    var page = prop.Value;
                    var title = page.TryGetProperty("title", out var titleElem) ? titleElem.GetString() : null;
                    if (string.IsNullOrWhiteSpace(title)) continue;

                    // Skip the main destination city article itself if exact match
                    if (title.Equals(anchor.DestinationName, StringComparison.OrdinalIgnoreCase))
                        continue;

                    var pageId = page.TryGetProperty("pageid", out var pid) ? pid.GetInt32().ToString() : Guid.NewGuid().ToString();
                    var desc = page.TryGetProperty("description", out var dElem) ? dElem.GetString() :
                               page.TryGetProperty("extract", out var extElem) ? extElem.GetString() : null;

                    double? lat = null;
                    double? lng = null;
                    if (page.TryGetProperty("coordinates", out var coords) && coords.ValueKind == JsonValueKind.Array && coords.GetArrayLength() > 0)
                    {
                        var firstCoord = coords[0];
                        if (firstCoord.TryGetProperty("lat", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                        if (firstCoord.TryGetProperty("lon", out var lonElem) && lonElem.TryGetDouble(out var lonVal)) lng = lonVal;
                    }

                    if (!lat.HasValue || !lng.HasValue) continue;

                    string? imageUrl = null;
                    if (page.TryGetProperty("thumbnail", out var thumb) && thumb.TryGetProperty("source", out var srcElem))
                    {
                        imageUrl = srcElem.GetString();
                    }

                    var category = InferCategoryFromDescription(title, desc);

                    results.Add(new CandidatePlaceDto
                    {
                        Id = $"wiki_{pageId}",
                        Name = title,
                        Category = category,
                        Location = $"{title}, {anchor.DestinationName}",
                        Latitude = lat,
                        Longitude = lng,
                        Rating = 4.5,
                        Description = desc != null && desc.Length > 160 ? desc.Substring(0, 160) + "..." : desc,
                        ImageUrl = imageUrl,
                        EstimatedVisitDurationMinutes = 90,
                        Source = "WikipediaGeoSearch",
                        IsVerified = true
                    });
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Wikipedia GeoSearch failed for anchor {Destination}", anchor.DestinationName);
        }

        return results;
    }

    private async Task<List<CandidatePlaceDto>> DiscoverHotelsAsync(
        DestinationAnchor anchor,
        AiModeTripProfileDto profile,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        try
        {
            var budgetKeyword = profile.Budget switch
            {
                "Luxury" => "luxury resort hotel",
                "Premium" => "boutique hotel",
                "Budget" => "budget friendly hotel",
                _ => "hotels"
            };
            var query = $"{budgetKeyword} in {anchor.DestinationName}";

            var requestUrl = "https://places.googleapis.com/v1/places:searchText";
            var requestPayload = new
            {
                textQuery = query,
                pageSize = 8,
                languageCode = "en",
                locationBias = new
                {
                    circle = new
                    {
                        center = new { latitude = anchor.Latitude, longitude = anchor.Longitude },
                        radius = Math.Min(30000.0, anchor.CoreRadiusKm * 1000.0)
                    }
                }
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
            request.Headers.Add("X-Goog-Api-Key", apiKey);
            request.Headers.Add("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType");
            request.Content = new StringContent(JsonSerializer.Serialize(requestPayload), Encoding.UTF8, "application/json");

            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode) return results;

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var p in placesArray.EnumerateArray())
                {
                    var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : null;
                    if (string.IsNullOrWhiteSpace(name)) continue;

                    var id = p.TryGetProperty("id", out var idElem) ? idElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                    var address = p.TryGetProperty("formattedAddress", out var addr) ? addr.GetString() : null;
                    var rating = p.TryGetProperty("rating", out var rat) && rat.TryGetDouble(out var rVal) ? rVal : 4.3;

                    double? lat = null;
                    double? lng = null;
                    if (p.TryGetProperty("location", out var loc))
                    {
                        if (loc.TryGetProperty("latitude", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                        if (loc.TryGetProperty("longitude", out var lngElem) && lngElem.TryGetDouble(out var lngVal)) lng = lngVal;
                    }

                    if (!lat.HasValue || !lng.HasValue) continue;

                    results.Add(new CandidatePlaceDto
                    {
                        Id = $"h_{id}",
                        Name = name,
                        Category = "Hotel",
                        Location = address ?? $"{name}, {anchor.DestinationName}",
                        Address = address,
                        Latitude = lat,
                        Longitude = lng,
                        Rating = rating,
                        Description = $"{profile.Budget ?? "Recommended"} accommodation in {anchor.DestinationName}",
                        EstimatedVisitDurationMinutes = 60,
                        Source = "GooglePlacesHotels",
                        IsVerified = true
                    });
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Hotel discovery failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }

    private async Task<List<CandidatePlaceDto>> DiscoverRestaurantsAsync(
        DestinationAnchor anchor,
        AiModeTripProfileDto profile,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        try
        {
            var dietaryTerms = profile.DietaryPreferences?
                .Where(d => !string.IsNullOrWhiteSpace(d) && !d.Equals("No restriction", StringComparison.OrdinalIgnoreCase))
                .ToList() ?? new List<string>();
            var diningTerms = profile.DiningStyles?
                .Where(s => !string.IsNullOrWhiteSpace(s) && !s.Equals("Flexible", StringComparison.OrdinalIgnoreCase))
                .ToList() ?? new List<string>();

            var prefixParts = new List<string>();
            if (dietaryTerms.Count > 0) prefixParts.AddRange(dietaryTerms);
            if (diningTerms.Count > 0) prefixParts.AddRange(diningTerms);

            var queryPrefix = prefixParts.Count > 0 ? string.Join(" ", prefixParts) + " " : "popular ";
            var query = $"{queryPrefix}restaurants and dining in {anchor.DestinationName}";

            var requestUrl = "https://places.googleapis.com/v1/places:searchText";
            var requestPayload = new
            {
                textQuery = query,
                pageSize = 15,
                languageCode = "en",
                locationBias = new
                {
                    circle = new
                    {
                        center = new { latitude = anchor.Latitude, longitude = anchor.Longitude },
                        radius = Math.Min(25000.0, anchor.CoreRadiusKm * 1000.0)
                    }
                }
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
            request.Headers.Add("X-Goog-Api-Key", apiKey);
            request.Headers.Add("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType,places.regularOpeningHours");
            request.Content = new StringContent(JsonSerializer.Serialize(requestPayload), Encoding.UTF8, "application/json");

            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode) return results;

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var p in placesArray.EnumerateArray())
                {
                    var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : null;
                    if (string.IsNullOrWhiteSpace(name)) continue;

                    var id = p.TryGetProperty("id", out var idElem) ? idElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                    var address = p.TryGetProperty("formattedAddress", out var addr) ? addr.GetString() : null;
                    var rating = p.TryGetProperty("rating", out var rat) && rat.TryGetDouble(out var rVal) ? rVal : 4.4;
                    var primaryType = p.TryGetProperty("primaryType", out var pt) ? pt.GetString() : "restaurant";

                    double? lat = null;
                    double? lng = null;
                    if (p.TryGetProperty("location", out var loc))
                    {
                        if (loc.TryGetProperty("latitude", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                        if (loc.TryGetProperty("longitude", out var lngElem) && lngElem.TryGetDouble(out var lngVal)) lng = lngVal;
                    }

                    if (!lat.HasValue || !lng.HasValue) continue;

                    ParseGoogleOpeningHours(p, out var openTime, out var closeTime);

                    string description = $"Popular dining stop in {anchor.DestinationName}.";
                    if (dietaryTerms.Count > 0)
                    {
                        var evidence = dietaryTerms.FirstOrDefault(dt =>
                            (name != null && name.Contains(dt, StringComparison.OrdinalIgnoreCase)) ||
                            (address != null && address.Contains(dt, StringComparison.OrdinalIgnoreCase)) ||
                            (primaryType != null && primaryType.Contains(dt, StringComparison.OrdinalIgnoreCase)));
                        if (evidence != null)
                        {
                            description = $"Verified {evidence} dining spot in {anchor.DestinationName}.";
                        }
                    }

                    results.Add(new CandidatePlaceDto
                    {
                        Id = $"r_{id}",
                        Name = name,
                        Category = "Food",
                        Location = address ?? $"{name}, {anchor.DestinationName}",
                        Address = address,
                        Latitude = lat,
                        Longitude = lng,
                        Rating = rating,
                        OpeningTime = openTime ?? "11:00",
                        ClosingTime = closeTime ?? "22:30",
                        EstimatedVisitDurationMinutes = 60,
                        Description = description,
                        Source = "GooglePlacesRestaurants",
                        IsVerified = true
                    });
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Restaurant discovery failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }

    private async Task<List<CandidatePlaceDto>> DiscoverMustVisitPlacesAsync(
        DestinationAnchor anchor,
        List<string> mustVisitPlaces,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        foreach (var rawPlace in mustVisitPlaces)
        {
            if (string.IsNullOrWhiteSpace(rawPlace)) continue;
            var placeName = rawPlace.Trim();

            try
            {
                var query = $"{placeName} in {anchor.DestinationName}";
                var requestUrl = "https://places.googleapis.com/v1/places:searchText";
                var requestPayload = new
                {
                    textQuery = query,
                    pageSize = 3,
                    languageCode = "en",
                    locationBias = new
                    {
                        circle = new
                        {
                            center = new { latitude = anchor.Latitude, longitude = anchor.Longitude },
                            radius = Math.Min(60000.0, anchor.DayTripRadiusKm * 1000.0)
                        }
                    }
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, requestUrl);
                request.Headers.Add("X-Goog-Api-Key", apiKey);
                request.Headers.Add("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType,places.regularOpeningHours");
                request.Content = new StringContent(JsonSerializer.Serialize(requestPayload), Encoding.UTF8, "application/json");

                using var response = await _httpClient.SendAsync(request, cancellationToken);
                if (!response.IsSuccessStatusCode) continue;

                var json = await response.Content.ReadAsStringAsync(cancellationToken);
                using var doc = JsonDocument.Parse(json);

                if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
                {
                    foreach (var p in placesArray.EnumerateArray())
                    {
                        var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : null;
                        if (string.IsNullOrWhiteSpace(name)) continue;

                        var id = p.TryGetProperty("id", out var idElem) ? idElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                        var address = p.TryGetProperty("formattedAddress", out var addr) ? addr.GetString() : null;
                        var rating = p.TryGetProperty("rating", out var rat) && rat.TryGetDouble(out var rVal) ? rVal : 4.5;
                        var primaryType = p.TryGetProperty("primaryType", out var pt) ? pt.GetString() : "tourist_attraction";

                        double? lat = null;
                        double? lng = null;
                        if (p.TryGetProperty("location", out var loc))
                        {
                            if (loc.TryGetProperty("latitude", out var latElem) && latElem.TryGetDouble(out var latVal)) lat = latVal;
                            if (loc.TryGetProperty("longitude", out var lngElem) && lngElem.TryGetDouble(out var lngVal)) lng = lngVal;
                        }

                        if (!lat.HasValue || !lng.HasValue) continue;

                        // Geographic validation against anchor:
                        var distKm = CalculateHaversineDistanceKm(anchor.Latitude, anchor.Longitude, lat.Value, lng.Value);
                        if (distKm > anchor.DayTripRadiusKm)
                        {
                            // Strictly reject out-of-boundary / impossible places
                            _logger.LogWarning("Requested must-visit place '{Requested}' resolved to '{Resolved}' at {DistKm:F1}km, exceeding boundary {MaxKm}km. Rejecting.",
                                placeName, name, distKm, anchor.DayTripRadiusKm);
                            continue;
                        }

                        results.Add(new CandidatePlaceDto
                        {
                            Id = id,
                            Name = name,
                            Category = MapGoogleCategory(primaryType),
                            Location = address ?? anchor.DestinationName,
                            Address = address,
                            Latitude = lat.Value,
                            Longitude = lng.Value,
                            Rating = rating,
                            EstimatedVisitDurationMinutes = 90,
                            Description = $"Must-visit attraction requested by traveler: {name}.",
                            IsNearbyOrDayTrip = distKm > anchor.CoreRadiusKm,
                            DistanceKm = distKm,
                            SubLocation = distKm > anchor.CoreRadiusKm ? $"{distKm:F0}km from {anchor.DestinationName}" : null,
                            Source = "MustVisitVerification",
                            IsVerified = true
                        });
                        break; // take best match
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to verify must-visit place: {PlaceName}", placeName);
            }
        }

        return results;
    }

    private async Task<List<CandidatePlaceDto>> SearchGeoapifyPlacesAsync(
        DestinationAnchor anchor,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var results = new List<CandidatePlaceDto>();

        try
        {
            var radiusMeters = (int)Math.Min(50000, anchor.CoreRadiusKm * 1000);
            var url = $"https://api.geoapify.com/v2/places?categories=tourism.attraction,tourism.sights&filter=circle:{anchor.Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{anchor.Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{radiusMeters}&bias=proximity:{anchor.Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{anchor.Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&limit=20&apiKey={apiKey}";

            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            using var resp = await _httpClient.SendAsync(req, cancellationToken);
            if (!resp.IsSuccessStatusCode) return results;

            var json = await resp.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("features", out var features) && features.ValueKind == JsonValueKind.Array)
            {
                foreach (var feat in features.EnumerateArray())
                {
                    if (!feat.TryGetProperty("properties", out var props)) continue;
                    var name = props.TryGetProperty("name", out var nElem) ? nElem.GetString() : null;
                    if (string.IsNullOrWhiteSpace(name)) continue;

                    var placeId = props.TryGetProperty("place_id", out var pElem) ? pElem.GetString() ?? Guid.NewGuid().ToString() : Guid.NewGuid().ToString();
                    var formatted = props.TryGetProperty("formatted", out var fElem) ? fElem.GetString() : null;
                    var lat = props.TryGetProperty("lat", out var latElem) && latElem.TryGetDouble(out var lVal) ? (double?)lVal : null;
                    var lon = props.TryGetProperty("lon", out var lonElem) && lonElem.TryGetDouble(out var lonVal) ? (double?)lonVal : null;

                    if (!lat.HasValue || !lon.HasValue) continue;

                    results.Add(new CandidatePlaceDto
                    {
                        Id = $"geoapify_{placeId}",
                        Name = name,
                        Category = "Attractions",
                        Location = formatted ?? $"{name}, {anchor.DestinationName}",
                        Address = formatted,
                        Latitude = lat,
                        Longitude = lon,
                        Rating = 4.5,
                        EstimatedVisitDurationMinutes = 90,
                        Source = "Geoapify",
                        IsVerified = true
                    });
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Geoapify place search failed for {Destination}", anchor.DestinationName);
        }

        return results;
    }

    private (List<CandidatePlaceDto> verified, int rejectedCount) DeduplicateAndFilterGeographically(
        List<CandidatePlaceDto> candidates,
        DestinationAnchor anchor)
    {
        var verified = new List<CandidatePlaceDto>();
        var seenNames = new Dictionary<string, CandidatePlaceDto>(StringComparer.OrdinalIgnoreCase);
        int rejectedCount = 0;

        foreach (var place in candidates)
        {
            if (string.IsNullOrWhiteSpace(place.Name)) continue;

            // Reject candidates with missing coordinates (cannot verify geography)
            if (!place.Latitude.HasValue || !place.Longitude.HasValue)
            {
                rejectedCount++;
                continue;
            }

            // Strict Haversine spatial filter against authoritative destination anchor
            var distKm = CalculateHaversineDistanceKm(
                anchor.Latitude, anchor.Longitude,
                place.Latitude.Value, place.Longitude.Value);

            // Rejection rule: If beyond DayTripRadiusKm, STRICTLY reject
            if (distKm > anchor.DayTripRadiusKm)
            {
                rejectedCount++;
                _logger.LogDebug("Rejected out-of-boundary candidate '{Name}' ({DistKm:F1} km from anchor {Destination}, max allowed {MaxKm} km)",
                    place.Name, distKm, anchor.DestinationName, anchor.DayTripRadiusKm);
                continue;
            }

            // Honest classification: Core vs Day-Trip
            place.DistanceKm = Math.Round(distKm, 1);
            place.IsNearbyOrDayTrip = distKm > anchor.CoreRadiusKm;

            // Informative geographic area/sector planning context
            place.SubLocation = CalculateAreaSector(place, anchor, distKm);

            // Never overwrite real location/address with just destination string
            if (string.IsNullOrWhiteSpace(place.Location))
            {
                place.Location = !string.IsNullOrWhiteSpace(place.Address)
                    ? place.Address
                    : $"{place.Name}, {anchor.DestinationName}";
            }

            // Normalization key for name deduplication
            var normName = NormalizePlaceName(place.Name);

            // Check duplicate by name
            if (seenNames.TryGetValue(normName, out var existingByName))
            {
                MergePlaceDetails(existingByName, place);
                continue;
            }

            // Proximity deduplication: If another candidate of similar category is within 250m
            var existingNear = verified.FirstOrDefault(v =>
                v.Latitude.HasValue && v.Longitude.HasValue &&
                v.Category.Equals(place.Category, StringComparison.OrdinalIgnoreCase) &&
                CalculateHaversineDistanceKm(v.Latitude.Value, v.Longitude.Value, place.Latitude.Value, place.Longitude.Value) < 0.25);

            if (existingNear != null)
            {
                MergePlaceDetails(existingNear, place);
                continue;
            }

            place.IsVerified = true;
            seenNames[normName] = place;
            verified.Add(place);
        }

        return (verified, rejectedCount);
    }

    private static void MergePlaceDetails(CandidatePlaceDto existing, CandidatePlaceDto incoming)
    {
        if (existing.Rating <= 4.5 && incoming.Rating > 4.5) existing.Rating = incoming.Rating;
        if (string.IsNullOrEmpty(existing.OpeningTime) && !string.IsNullOrEmpty(incoming.OpeningTime))
        {
            existing.OpeningTime = incoming.OpeningTime;
            existing.ClosingTime = incoming.ClosingTime;
        }
        if (string.IsNullOrEmpty(existing.ImageUrl) && !string.IsNullOrEmpty(incoming.ImageUrl))
        {
            existing.ImageUrl = incoming.ImageUrl;
        }
        if (string.IsNullOrEmpty(existing.Address) && !string.IsNullOrEmpty(incoming.Address))
        {
            existing.Address = incoming.Address;
        }
        if ((string.IsNullOrEmpty(existing.Description) || existing.Description.Length < 30) &&
            !string.IsNullOrEmpty(incoming.Description))
        {
            existing.Description = incoming.Description;
        }
    }

    private static void ParseGoogleOpeningHours(
        JsonElement placeElement,
        out string? openingTime,
        out string? closingTime)
    {
        openingTime = null;
        closingTime = null;

        if (!placeElement.TryGetProperty("regularOpeningHours", out var hoursElem)) return;
        if (!hoursElem.TryGetProperty("periods", out var periodsElem) || periodsElem.ValueKind != JsonValueKind.Array) return;

        foreach (var period in periodsElem.EnumerateArray())
        {
            if (period.TryGetProperty("open", out var openElem) &&
                openElem.TryGetProperty("hour", out var oH) && oH.TryGetInt32(out var hourOpen) &&
                openElem.TryGetProperty("minute", out var oM) && oM.TryGetInt32(out var minOpen))
            {
                openingTime = $"{hourOpen:D2}:{minOpen:D2}";
            }

            if (period.TryGetProperty("close", out var closeElem) &&
                closeElem.TryGetProperty("hour", out var cH) && cH.TryGetInt32(out var hourClose) &&
                closeElem.TryGetProperty("minute", out var cM) && cM.TryGetInt32(out var minClose))
            {
                closingTime = $"{hourClose:D2}:{minClose:D2}";
            }

            if (openingTime != null) break;
        }
    }

    public static string NormalizePlaceName(string name)
    {
        if (string.IsNullOrWhiteSpace(name)) return string.Empty;
        var cleaned = new StringBuilder();
        foreach (var ch in name.ToLowerInvariant())
        {
            if (char.IsLetterOrDigit(ch) || char.IsWhiteSpace(ch))
            {
                cleaned.Append(ch);
            }
        }
        var tokens = cleaned.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t != "the" && t != "and" && t != "of" && t != "in" && t != "at");
        return string.Join(" ", tokens);
    }

    private static string InferCategoryFromDescription(string title, string? desc)
    {
        var text = $"{title} {desc}".ToLowerInvariant();
        if (text.Contains("fort") || text.Contains("temple") || text.Contains("palace") ||
            text.Contains("church") || text.Contains("mosque") || text.Contains("museum") ||
            text.Contains("heritage") || text.Contains("archaeological") || text.Contains("monument"))
        {
            return "Culture";
        }
        if (text.Contains("beach") || text.Contains("coast") || text.Contains("cove") || text.Contains("sea"))
        {
            return "Beaches";
        }
        if (text.Contains("restaurant") || text.Contains("cafe") || text.Contains("bakery") || text.Contains("bar"))
        {
            return "Food";
        }
        if (text.Contains("falls") || text.Contains("waterfall") || text.Contains("lake") ||
            text.Contains("valley") || text.Contains("hill") || text.Contains("sanctuary") ||
            text.Contains("wildlife") || text.Contains("garden") || text.Contains("park") || text.Contains("forest"))
        {
            return "Attractions";
        }
        return "Attractions";
    }

    private List<CandidatePlaceDto> FilterAndRankCandidates(
        List<CandidatePlaceDto> candidates,
        AiModeTripProfileDto profile)
    {
        var avoidTerms = profile.ThingsToAvoid?.Select(a => a.ToLowerInvariant().Trim()).Where(a => !string.IsNullOrEmpty(a)).ToList() ?? new List<string>();
        var styleTerms = profile.TravelStyle?.Select(s => s.ToLowerInvariant().Trim()).ToList() ?? new List<string>();
        var interestTerms = profile.Interests?.Select(i => i.ToLowerInvariant().Trim()).ToList() ?? new List<string>();
        var mustVisitTerms = profile.MustVisitPlaces?.Select(m => m.ToLowerInvariant().Trim()).Where(m => !string.IsNullOrEmpty(m)).ToList() ?? new List<string>();

        var hotels = new List<CandidatePlaceDto>();
        var restaurants = new List<CandidatePlaceDto>();
        var attractions = new List<CandidatePlaceDto>();

        foreach (var place in candidates)
        {
            if (string.IsNullOrWhiteSpace(place.Name)) continue;
            var normalizedName = place.Name.Trim().ToLowerInvariant();

            bool shouldAvoid = false;
            foreach (var avoid in avoidTerms)
            {
                if (normalizedName.Contains(avoid) ||
                    (place.Description != null && place.Description.ToLowerInvariant().Contains(avoid)) ||
                    (place.Category != null && place.Category.ToLowerInvariant().Contains(avoid)))
                {
                    shouldAvoid = true;
                    break;
                }
            }
            if (shouldAvoid) continue;

            if (string.Equals(place.Category, "Hotel", StringComparison.OrdinalIgnoreCase))
            {
                hotels.Add(place);
            }
            else if (string.Equals(place.Category, "Food", StringComparison.OrdinalIgnoreCase))
            {
                restaurants.Add(place);
            }
            else
            {
                attractions.Add(place);
            }
        }

        // Score attractions based on travel styles, interests, and must-visit preferences
        var scoredAttractions = attractions.Select(p =>
        {
            int score = 0;
            var fullText = $"{p.Name} {p.Category} {p.Description}".ToLowerInvariant();

            foreach (var style in styleTerms)
            {
                if (fullText.Contains(style)) score += 3;
            }

            foreach (var interest in interestTerms)
            {
                if (fullText.Contains(interest)) score += 2;
            }

            foreach (var mv in mustVisitTerms)
            {
                if (p.Name.ToLowerInvariant().Contains(mv) || mv.Contains(p.Name.ToLowerInvariant()))
                {
                    score += 50; // Priority boost so verified must-visits are included in candidate pool for Gemini
                }
            }

            if (styleTerms.Contains("beach") && p.Category.Equals("Beaches", StringComparison.OrdinalIgnoreCase)) score += 5;
            if (styleTerms.Contains("culture") && p.Category.Equals("Culture", StringComparison.OrdinalIgnoreCase)) score += 4;

            score += (int)Math.Round(p.Rating * 2.0);

            return new { Place = p, Score = score };
        })
        .OrderByDescending(x => x.Score)
        .ThenByDescending(x => x.Place.Rating)
        .Select(x => x.Place)
        .Take(Math.Min(50, Math.Max(25, profile.NumberOfDays * 7)))
        .ToList();

        var finalPool = new List<CandidatePlaceDto>();

        // Include top hotels (up to 4)
        finalPool.AddRange(hotels.OrderByDescending(h => mustVisitTerms.Any(mv => h.Name.ToLowerInvariant().Contains(mv)) ? 100 : 0).ThenByDescending(h => h.Rating).Take(4));

        // Include balanced selection of top restaurants (ensuring dinner-capable venues closing >= 20:30 are well-represented)
        int targetRestaurantCount = Math.Max(8, Math.Min(16, profile.NumberOfDays * 2));

        static bool IsDinnerCapable(CandidatePlaceDto r)
        {
            if (string.IsNullOrWhiteSpace(r.ClosingTime)) return true;
            if (r.ClosingTime == "00:00" || r.ClosingTime == "24:00") return true;
            if (TimeSpan.TryParse(r.ClosingTime, out var ct))
            {
                if (ct >= new TimeSpan(20, 30, 0)) return true;
                if (TimeSpan.TryParse(r.OpeningTime, out var ot) && ct < ot) return true; // Closes past midnight
            }
            return false;
        }

        var mustVisitRestaurants = restaurants
            .Where(r => mustVisitTerms.Any(mv => r.Name.ToLowerInvariant().Contains(mv)))
            .OrderByDescending(r => r.Rating)
            .ToList();

        var remainingRestaurants = restaurants
            .Where(r => !mustVisitRestaurants.Contains(r))
            .ToList();

        var dinnerCapable = remainingRestaurants
            .Where(r => IsDinnerCapable(r))
            .OrderByDescending(r => r.Rating)
            .ToList();

        var daytimeOnly = remainingRestaurants
            .Where(r => !IsDinnerCapable(r))
            .OrderByDescending(r => r.Rating)
            .ToList();

        var selectedRestaurants = new List<CandidatePlaceDto>();
        selectedRestaurants.AddRange(mustVisitRestaurants);

        // Target ~60% dinner-capable and ~40% daytime
        int remainingNeeded = Math.Max(0, targetRestaurantCount - selectedRestaurants.Count);
        int dinnerTarget = Math.Max(2, (int)Math.Ceiling(remainingNeeded * 0.6));
        int daytimeTarget = remainingNeeded - dinnerTarget;

        var dinnerPicked = dinnerCapable.Take(dinnerTarget).ToList();
        selectedRestaurants.AddRange(dinnerPicked);

        var daytimePicked = daytimeOnly.Take(daytimeTarget).ToList();
        selectedRestaurants.AddRange(daytimePicked);

        // If still under target, backfill from remaining unused restaurants
        if (selectedRestaurants.Count < targetRestaurantCount)
        {
            var unused = remainingRestaurants.Except(selectedRestaurants).OrderByDescending(r => r.Rating);
            selectedRestaurants.AddRange(unused.Take(targetRestaurantCount - selectedRestaurants.Count));
        }

        finalPool.AddRange(selectedRestaurants);

        // Include scored attractions
        finalPool.AddRange(scoredAttractions);

        return finalPool;
    }

    private static string MapGoogleCategory(string? primaryType)
    {
        if (string.IsNullOrEmpty(primaryType)) return "Attractions";
        var lower = primaryType.ToLowerInvariant();
        if (lower.Contains("beach")) return "Beaches";
        if (lower.Contains("restaurant") || lower.Contains("cafe") || lower.Contains("food") || lower.Contains("bar") || lower.Contains("bakery")) return "Food";
        if (lower.Contains("hotel") || lower.Contains("lodging") || lower.Contains("resort") || lower.Contains("motel") || lower.Contains("hostel") || lower.Contains("inn") || lower.Contains("bed_and_breakfast")) return "Hotel";
        if (lower.Contains("spa") || lower.Contains("gym") || lower.Contains("fitness") || lower.Contains("health") || lower.Contains("sports_club") || lower.Contains("wellness")) return "Leisure";
        if (lower.Contains("museum") || lower.Contains("church") || lower.Contains("temple") || lower.Contains("monument") || lower.Contains("historic") || lower.Contains("castle") || lower.Contains("palace")) return "Culture";
        if (lower.Contains("park") || lower.Contains("garden") || lower.Contains("hiking") || lower.Contains("natural")) return "Nature";
        return "Attractions";
    }

    /// <summary>
    /// Compact curated seed catalog for the primary travel hubs to guarantee 100% real coordinates and photos.
    /// Avoids duplicating massive frontend datasets while guaranteeing grounded candidate pools.
    /// </summary>
    private static List<CandidatePlaceDto> GetCuratedSeedPlaces(string destination)
    {
        var dest = destination.ToLowerInvariant();
        if (dest.Contains("goa"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "goa-1", Name = "Palolem Beach", Category = "Beaches", Location = "Canacona, South Goa", Latitude = 15.0100, Longitude = 74.0232, Rating = 4.8, EstimatedVisitDurationMinutes = 150, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Crescent beach with calm waters, coconut palms, and colorful wooden beach huts.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-2", Name = "Fort Aguada & Lighthouse", Category = "Culture", Location = "Candolim, North Goa", Latitude = 15.4925, Longitude = 73.7736, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:30", ClosingTime = "17:30", Description = "Historic 17th-century Portuguese fort and lighthouse with sweeping Arabian Sea views.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-3", Name = "Basilica of Bom Jesus", Category = "Culture", Location = "Old Goa", Latitude = 15.5009, Longitude = 73.9116, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:00", ClosingTime = "18:30", Description = "UNESCO World Heritage Baroque church housing the sacred relics of St. Francis Xavier.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "goa-4", Name = "Anjuna Beach & Flea Market", Category = "Beaches", Location = "Anjuna, North Goa", Latitude = 15.5818, Longitude = 73.7431, Rating = 4.4, EstimatedVisitDurationMinutes = 120, OpeningTime = "08:00", ClosingTime = "22:00", Description = "Iconic beach famous for vibrant cliffside cafes, soft sand, and beachside craft markets.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-5", Name = "Fontainhas Latin Quarter", Category = "Culture", Location = "Panaji", Latitude = 15.4989, Longitude = 73.8278, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "08:00", ClosingTime = "20:00", Description = "Charming heritage precinct with colorful Portuguese villas, narrow winding streets, and bakeries.", ImageUrl = "https://images.unsplash.com/photo-1614082242765-7c98ca0f3df3?w=800" },
                new() { Id = "goa-6", Name = "Dudhsagar Waterfalls", Category = "Attractions", Location = "Sonaulim", Latitude = 15.3144, Longitude = 74.3143, Rating = 4.8, EstimatedVisitDurationMinutes = 240, OpeningTime = "07:00", ClosingTime = "16:00", Description = "Four-tiered majestic cascading waterfall amidst the lush Western Ghats forest.", ImageUrl = "https://images.unsplash.com/photo-1582650625119-3a31f8418b7d?w=800" },
                new() { Id = "goa-7", Name = "Chapora Fort", Category = "Culture", Location = "Vagator, North Goa", Latitude = 15.6058, Longitude = 73.7369, Rating = 4.5, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:00", ClosingTime = "18:00", Description = "Historic cliffside ramparts made famous by Bollywood cinema, overlooking the Chapora River.", ImageUrl = "https://images.unsplash.com/photo-1600100397608-f40449bc9827?w=800" },
                new() { Id = "goa-8", Name = "Vagator Beach & Sunsets", Category = "Beaches", Location = "Vagator", Latitude = 15.5986, Longitude = 73.7381, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Scenic red-cliff beach dotted with boutique seaside eateries and sunset viewpoints.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-9", Name = "Martin's Corner", Category = "Food", Location = "Betalbatim, South Goa", Latitude = 15.2891, Longitude = 73.9214, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "11:30", ClosingTime = "23:00", Description = "Legendary culinary haven celebrated for authentic Goan prawn balchão and live music.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "goa-10", Name = "Baga Beach Water Adventures", Category = "Beaches", Location = "Baga, North Goa", Latitude = 15.5553, Longitude = 73.7517, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "07:00", ClosingTime = "22:00", Description = "Lively coastline known for golden sand, water sports, and beach shacks.", ImageUrl = "https://images.unsplash.com/photo-1520483601560-389dff434fdf?w=800" },
                new() { Id = "goa-11", Name = "Morjim Beach & Turtle Nesting", Category = "Beaches", Location = "Morjim, Pernem", Latitude = 15.6322, Longitude = 73.7339, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "19:00", Description = "Tranquil, wide sandy haven often referred to as Little Russia, known for Olive Ridley turtles.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-12", Name = "Thalassa Greek Taverna", Category = "Food", Location = "Siolim", Latitude = 15.6172, Longitude = 73.7494, Rating = 4.6, EstimatedVisitDurationMinutes = 105, OpeningTime = "12:00", ClosingTime = "00:00", Description = "High-end waterfront restaurant offering Greek cuisine and celebrated sunset vistas.", ImageUrl = "https://images.unsplash.com/photo-1544025162-d76694265947?w=800" },
                new() { Id = "goa-13", Name = "Se Cathedral", Category = "Culture", Location = "Old Goa", Latitude = 15.5036, Longitude = 73.9128, Rating = 4.6, EstimatedVisitDurationMinutes = 60, OpeningTime = "07:30", ClosingTime = "18:00", Description = "One of the largest churches in Asia, famous for its grand Portuguese-Manueline architecture.", ImageUrl = "https://images.unsplash.com/photo-1548625361-165b4c1066d1?w=800" },
                new() { Id = "goa-14", Name = "Mangueshi Temple", Category = "Culture", Location = "Priol, Ponda", Latitude = 15.4344, Longitude = 73.9681, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Prominent 400-year-old Hindu temple dedicated to Lord Shiva with an iconic multi-story Deepstambha.", ImageUrl = "https://images.unsplash.com/photo-1564507592333-c60657eea523?w=800" },
                new() { Id = "goa-15", Name = "Cabo de Rama Fort", Category = "Culture", Location = "Canacona", Latitude = 15.0933, Longitude = 73.9219, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Ancient cliffside citadel with breathtaking panoramas of the sea and pristine coastline.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "goa-16", Name = "Calangute Beach Promenade", Category = "Beaches", Location = "Calangute, North Goa", Latitude = 15.5430, Longitude = 73.7553, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Bustling sandy shoreline known as the Queen of Beaches with water skiing and parasailing.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-17", Name = "Candolim Beach Dunes", Category = "Beaches", Location = "Candolim, North Goa", Latitude = 15.5178, Longitude = 73.7629, Rating = 4.5, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Serene beach strip with gentle surf, coastal sand dunes, and beach cafes.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-18", Name = "Sinquerim Beach & Lower Fort", Category = "Attractions", Location = "Sinquerim, North Goa", Latitude = 15.4989, Longitude = 73.7686, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "08:00", ClosingTime = "18:30", Description = "Scenic beach adjacent to the historic lower bastion of Aguada Fort with watersport launches.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-19", Name = "Miramar Beach & Estuary Walk", Category = "Beaches", Location = "Panaji", Latitude = 15.4842, Longitude = 73.8091, Rating = 4.4, EstimatedVisitDurationMinutes = 60, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Golden urban beach where the Mandovi River empties into the Arabian Sea, ideal for sunset walks.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-20", Name = "Dona Paula Viewpoint", Category = "Attractions", Location = "Panaji", Latitude = 15.4542, Longitude = 73.8058, Rating = 4.5, EstimatedVisitDurationMinutes = 60, OpeningTime = "08:00", ClosingTime = "19:00", Description = "Dramatic rocky promontory overlooking Mormugao Harbor with the iconic whitewashed statue.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "goa-21", Name = "Colva Beach White Sands", Category = "Beaches", Location = "Colva, South Goa", Latitude = 15.2797, Longitude = 73.9119, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "22:00", Description = "Broad stretch of fine powdery white sand flanked by coconut groves and beach dining.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-22", Name = "Benaulim Beach & Dolphin Spotting", Category = "Beaches", Location = "Benaulim, South Goa", Latitude = 15.2589, Longitude = 73.9167, Rating = 4.6, EstimatedVisitDurationMinutes = 100, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Peaceful South Goa beach celebrated for calm waters, fishing boats, and morning dolphin tours.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-23", Name = "Cavelossim Beach & Sal River", Category = "Beaches", Location = "Cavelossim, South Goa", Latitude = 15.1783, Longitude = 73.9428, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Pristine white sand shoreline contrasting with black volcanic rock formations.", ImageUrl = "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800" },
                new() { Id = "goa-24", Name = "Agonda Beach Turtle Sanctuary", Category = "Beaches", Location = "Agonda, South Goa", Latitude = 15.0442, Longitude = 73.9875, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "20:00", Description = "Quiet, unspoiled crescent cove renowned for gentle surf and nesting Olive Ridley sea turtles.", ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
                new() { Id = "goa-25", Name = "Reis Magos Fort & Gallery", Category = "Culture", Location = "Verem, North Goa", Latitude = 15.4981, Longitude = 73.8092, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:30", ClosingTime = "17:30", Description = "Carefully restored 16th-century fortress on Mandovi estuary displaying cultural heritage exhibits.", ImageUrl = "https://images.unsplash.com/photo-1587922546307-776227941871?w=800" },
                new() { Id = "goa-26", Name = "Church of Our Lady of Immaculate Conception", Category = "Culture", Location = "Panaji", Latitude = 15.4989, Longitude = 73.8322, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "18:30", Description = "Iconic white Baroque church famous for its symmetrical zig-zag outdoor staircases and central bell tower.", ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
                new() { Id = "goa-27", Name = "Ashvem Beach Oasis", Category = "Beaches", Location = "Mandrem, North Goa", Latitude = 15.6578, Longitude = 73.7172, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:00", ClosingTime = "21:00", Description = "Chic, bohemian beach lined with trendy beach clubs, coconut palms, and peaceful sandy stretches.", ImageUrl = "https://images.unsplash.com/photo-1519046904884-53103b34b206?w=800" },
                new() { Id = "goa-28", Name = "Arambol Sweetwater Lake & Drum Circle", Category = "Attractions", Location = "Arambol, North Goa", Latitude = 15.6869, Longitude = 73.7042, Rating = 4.6, EstimatedVisitDurationMinutes = 120, OpeningTime = "08:00", ClosingTime = "20:00", Description = "Unique freshwater lagoon nestled just behind the beach, famous for sunset drum gatherings.", ImageUrl = "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
                new() { Id = "goa-29", Name = "Sahakari Spice Farm", Category = "Attractions", Location = "Curti, Ponda", Latitude = 15.4056, Longitude = 74.0200, Rating = 4.6, EstimatedVisitDurationMinutes = 150, OpeningTime = "09:00", ClosingTime = "16:30", Description = "Lush 130-acre organic spice plantation offering botanical tours, elephant experiences, and Goan buffet.", ImageUrl = "https://images.unsplash.com/photo-1582650625119-3a31f8418b7d?w=800" },
                new() { Id = "goa-30", Name = "Church of St. Cajetan", Category = "Culture", Location = "Old Goa", Latitude = 15.5056, Longitude = 73.9139, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Majestic domed church architecturally inspired by the Basilica of St. Peter in Rome.", ImageUrl = "https://images.unsplash.com/photo-1548625361-165b4c1066d1?w=800" },
                new() { Id = "goa-31", Name = "Tito's Nightlife Lane", Category = "Attractions", Location = "Baga, North Goa", Latitude = 15.5550, Longitude = 73.7533, Rating = 4.4, EstimatedVisitDurationMinutes = 120, OpeningTime = "18:00", ClosingTime = "03:00", Description = "Goa's premier entertainment strip lined with vibrant dance clubs, live music bars, and eateries.", ImageUrl = "https://images.unsplash.com/photo-1520483601560-389dff434fdf?w=800" },
                new() { Id = "goa-32", Name = "Curlies Beach Shack & Sunset Deck", Category = "Food", Location = "Anjuna, North Goa", Latitude = 15.5786, Longitude = 73.7411, Rating = 4.5, EstimatedVisitDurationMinutes = 105, OpeningTime = "10:00", ClosingTime = "02:00", Description = "Legendary two-story seaside venue offering fresh seafood, chilled cocktails, and cliff sunset views.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" }
            };
        }

        if (dest.Contains("tokyo"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "tokyo-1", Name = "Senso-ji Temple", Category = "Culture", Location = "Asakusa, Taito", Latitude = 35.7148, Longitude = 139.7967, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "17:00", Description = "Tokyo's oldest and most significant ancient Buddhist temple with Nakamise shopping street.", ImageUrl = "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800" },
                new() { Id = "tokyo-2", Name = "Meiji Jingu Shrine", Category = "Culture", Location = "Shibuya", Latitude = 35.6764, Longitude = 139.6993, Rating = 4.8, EstimatedVisitDurationMinutes = 90, OpeningTime = "06:00", ClosingTime = "18:00", Description = "Serene Shinto shrine set in a 170-acre tranquil forest in the heart of bustling Tokyo.", ImageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800" },
                new() { Id = "tokyo-3", Name = "Shibuya Crossing & Hachiko", Category = "Attractions", Location = "Shibuya", Latitude = 35.6595, Longitude = 139.7005, Rating = 4.6, EstimatedVisitDurationMinutes = 60, OpeningTime = "00:00", ClosingTime = "23:59", Description = "World's busiest pedestrian crossing surrounded by neon lights, vibrant shops, and cafes.", ImageUrl = "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?w=800" },
                new() { Id = "tokyo-4", Name = "Tsukiji Outer Food Market", Category = "Food", Location = "Chuo City", Latitude = 35.6655, Longitude = 139.7708, Rating = 4.6, EstimatedVisitDurationMinutes = 100, OpeningTime = "08:00", ClosingTime = "14:00", Description = "Bustling market stalls serving the freshest sushi, wagyu skewers, tamagoyaki, and seafood.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "tokyo-5", Name = "teamLab Planets Tokyo", Category = "Attractions", Location = "Toyosu, Koto City", Latitude = 35.6480, Longitude = 139.7898, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "22:00", Description = "Immersive body-interactive digital art museum with water gardens and infinite crystal spaces.", ImageUrl = "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?w=800" },
                new() { Id = "tokyo-6", Name = "Shinjuku Gyoen National Garden", Category = "Attractions", Location = "Shinjuku", Latitude = 35.6852, Longitude = 139.7101, Rating = 4.7, EstimatedVisitDurationMinutes = 105, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Sprawling tranquil park blending traditional Japanese, English, and French landscaped gardens.", ImageUrl = "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800" },
                new() { Id = "tokyo-7", Name = "Tokyo Skytree", Category = "Attractions", Location = "Sumida City", Latitude = 35.7101, Longitude = 139.8107, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "21:00", Description = "World's tallest broadcasting tower with observation decks offering 360-degree Kanto Plain views.", ImageUrl = "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?w=800" },
                new() { Id = "tokyo-8", Name = "Akihabara Electric Town", Category = "Attractions", Location = "Chiyoda City", Latitude = 35.6983, Longitude = 139.7731, Rating = 4.5, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:00", ClosingTime = "21:00", Description = "Mecca for gaming, anime culture, manga, and cutting-edge tech gadgets.", ImageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800" },
                new() { Id = "tokyo-9", Name = "Roppongi Hills Mori Art Museum", Category = "Culture", Location = "Minato City", Latitude = 35.6605, Longitude = 139.7292, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Modern art powerhouse atop a 53-story skyscraper with an open-air city observation deck.", ImageUrl = "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800" },
                new() { Id = "tokyo-10", Name = "Omoide Yokocho (Memory Lane)", Category = "Food", Location = "Shinjuku", Latitude = 35.6928, Longitude = 139.6997, Rating = 4.5, EstimatedVisitDurationMinutes = 75, OpeningTime = "16:00", ClosingTime = "23:30", Description = "Atmospheric narrow alleyway packed with authentic yakitori stalls and lantern-lit izakayas.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" }
            };
        }

        if (dest.Contains("paris"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "paris-1", Name = "Eiffel Tower", Category = "Attractions", Location = "Champ de Mars, 7th arr.", Latitude = 48.8584, Longitude = 2.2945, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "23:45", Description = "World-famous wrought-iron lattice monument offering panoramic views across Paris.", ImageUrl = "https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=800" },
                new() { Id = "paris-2", Name = "Louvre Museum", Category = "Culture", Location = "Rue de Rivoli, 1st arr.", Latitude = 48.8606, Longitude = 2.3376, Rating = 4.8, EstimatedVisitDurationMinutes = 180, OpeningTime = "09:00", ClosingTime = "18:00", Description = "World's most visited art museum, home to the Mona Lisa, Venus de Milo, and Winged Victory.", ImageUrl = "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=800" },
                new() { Id = "paris-3", Name = "Montmartre & Sacré-Cœur", Category = "Culture", Location = "18th arr.", Latitude = 48.8867, Longitude = 2.3431, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "06:30", ClosingTime = "22:30", Description = "Historic hilltop village with cobblestone lanes, bohemian artist squares, and white basilica.", ImageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
                new() { Id = "paris-4", Name = "Musée d'Orsay", Category = "Culture", Location = "7th arr.", Latitude = 48.8599, Longitude = 2.3266, Rating = 4.8, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:30", ClosingTime = "18:00", Description = "Gleaming former Beaux-Arts railway station exhibiting impressionist masterpieces by Monet, Van Gogh, and Renoir.", ImageUrl = "https://images.unsplash.com/photo-1520939817895-060bdef4df1b?w=800" },
                new() { Id = "paris-5", Name = "Seine River Cruise", Category = "Attractions", Location = "Pont Neuf / Eiffel", Latitude = 48.8566, Longitude = 2.3126, Rating = 4.6, EstimatedVisitDurationMinutes = 70, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Glide past illuminated Gothic bridges, Notre-Dame, and riverside monuments at dusk.", ImageUrl = "https://images.unsplash.com/photo-1509356843151-3e7d96241e11?w=800" },
                new() { Id = "paris-6", Name = "Le Marais Dining & Boutiques", Category = "Food", Location = "4th arr.", Latitude = 48.8575, Longitude = 2.3598, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "10:00", ClosingTime = "23:00", Description = "Chic district blending fashionable concept boutiques, historic Jewish bakeries, and courtyard cafes.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "paris-7", Name = "Luxembourg Gardens", Category = "Attractions", Location = "6th arr.", Latitude = 48.8462, Longitude = 2.3372, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "07:30", ClosingTime = "20:00", Description = "Regal 17th-century park with Medici fountain, tree-lined promenades, and palace terraces.", ImageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
                new() { Id = "paris-8", Name = "Arc de Triomphe & Champs-Élysées", Category = "Attractions", Location = "Place Charles de Gaulle", Latitude = 48.8738, Longitude = 2.2950, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "10:00", ClosingTime = "23:00", Description = "Triumphal arch honoring French military victories, crowning Paris's grandest avenue.", ImageUrl = "https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?w=800" }
            };
        }

        if (dest.Contains("london"))
        {
            return new List<CandidatePlaceDto>
            {
                new() { Id = "london-1", Name = "Tower Bridge", Category = "Attractions", Location = "Tower Bridge Rd, London", Latitude = 51.5055, Longitude = -0.0754, Rating = 4.7, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:30", ClosingTime = "18:00", Description = "Victorian suspension bridge with glass walkways and panoramic Thames views.", ImageUrl = "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800" },
                new() { Id = "london-2", Name = "British Museum", Category = "Culture", Location = "Great Russell St, Bloomsbury", Latitude = 51.5194, Longitude = -0.1270, Rating = 4.8, EstimatedVisitDurationMinutes = 150, OpeningTime = "10:00", ClosingTime = "17:00", Description = "World-famous museum of human history, art, and culture housing the Rosetta Stone.", ImageUrl = "https://images.unsplash.com/photo-1590756254933-2873d72a83b6?w=800" },
                new() { Id = "london-3", Name = "Big Ben & Palace of Westminster", Category = "Culture", Location = "Westminster, London", Latitude = 51.5007, Longitude = -0.1246, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "09:00", ClosingTime = "17:00", Description = "Iconic Neo-Gothic clock tower and parliamentary seat along the River Thames.", ImageUrl = "https://images.unsplash.com/photo-1529655683826-aba9b3e77383?w=800" },
                new() { Id = "london-4", Name = "The London Eye", Category = "Attractions", Location = "Riverside Building, County Hall", Latitude = 51.5033, Longitude = -0.1195, Rating = 4.6, EstimatedVisitDurationMinutes = 60, OpeningTime = "10:00", ClosingTime = "20:30", Description = "Giant observation wheel on the South Bank with 360-degree city views.", ImageUrl = "https://images.unsplash.com/photo-1486299267070-83823f5448dd?w=800" },
                new() { Id = "london-5", Name = "Tower of London", Category = "Culture", Location = "Tower Hill, London", Latitude = 51.5081, Longitude = -0.0759, Rating = 4.7, EstimatedVisitDurationMinutes = 120, OpeningTime = "09:00", ClosingTime = "17:30", Description = "Historic medieval royal fortress and prison housing the glittering Crown Jewels.", ImageUrl = "https://images.unsplash.com/photo-1533929736458-ca588d08c8be?w=800" },
                new() { Id = "london-6", Name = "Westminster Abbey", Category = "Culture", Location = "Dean's Yard, Westminster", Latitude = 51.4993, Longitude = -0.1273, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "09:30", ClosingTime = "15:30", Description = "Royal coronation church dating back to 1066 with magnificent Gothic cloisters.", ImageUrl = "https://images.unsplash.com/photo-1543731068-7e0f5beff43a?w=800" },
                new() { Id = "london-7", Name = "Borough Market", Category = "Food", Location = "8 Southwark St, London", Latitude = 51.5055, Longitude = -0.0910, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "17:00", Description = "Centuries-old artisanal food market famous for international street food and gourmet treats.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "london-8", Name = "Buckingham Palace & St James's Park", Category = "Culture", Location = "Westminster, London", Latitude = 51.5014, Longitude = -0.1419, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "09:30", ClosingTime = "18:00", Description = "The British Monarch's administrative headquarters, famous for Changing the Guard.", ImageUrl = "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=800" },
                new() { Id = "london-9", Name = "St Paul's Cathedral", Category = "Culture", Location = "St. Paul's Churchyard", Latitude = 51.5138, Longitude = -0.0984, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "08:30", ClosingTime = "16:30", Description = "Sir Christopher Wren's masterpiece featuring the famous Whispering Gallery and crypt.", ImageUrl = "https://images.unsplash.com/photo-1578925518470-4def7a0f08bb?w=800" },
                new() { Id = "london-10", Name = "Covent Garden & Piazza", Category = "Attractions", Location = "Cranbourn St, London", Latitude = 51.5117, Longitude = -0.1240, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Vibrant piazza teeming with street performers, boutique shops, and outdoor cafes.", ImageUrl = "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800" },
                new() { Id = "london-11", Name = "The Shard", Category = "Attractions", Location = "32 London Bridge St", Latitude = 51.5045, Longitude = -0.0865, Rating = 4.6, EstimatedVisitDurationMinutes = 75, OpeningTime = "10:00", ClosingTime = "22:00", Description = "Western Europe's tallest skyscraper with open-air observation deck on Level 72.", ImageUrl = "https://images.unsplash.com/photo-1533929736458-ca588d08c8be?w=800" },
                new() { Id = "london-12", Name = "Hyde Park & Kensington Gardens", Category = "Nature", Location = "Westminster, London", Latitude = 51.5073, Longitude = -0.1657, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "05:00", ClosingTime = "23:59", Description = "Expansive historic royal park featuring the Serpentine lake and Memorial Fountain.", ImageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800" },
                new() { Id = "london-13", Name = "National Gallery", Category = "Culture", Location = "Trafalgar Square", Latitude = 51.5089, Longitude = -0.1283, Rating = 4.8, EstimatedVisitDurationMinutes = 105, OpeningTime = "10:00", ClosingTime = "18:00", Description = "Treasury of Western European painting from 1260 to 1900 on iconic Trafalgar Square.", ImageUrl = "https://images.unsplash.com/photo-1590756254933-2873d72a83b6?w=800" },
                new() { Id = "london-14", Name = "Dishoom Covent Garden", Category = "Food", Location = "12 Upper St Martin's Ln", Latitude = 51.5126, Longitude = -0.1264, Rating = 4.7, EstimatedVisitDurationMinutes = 90, OpeningTime = "08:00", ClosingTime = "23:00", Description = "Atmospheric Bombay-style cafe famed for house black daal and breakfast naan rolls.", ImageUrl = "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800" },
                new() { Id = "london-15", Name = "Duck & Waffle", Category = "Food", Location = "110 Bishopsgate, London", Latitude = 51.5161, Longitude = -0.0809, Rating = 4.6, EstimatedVisitDurationMinutes = 90, OpeningTime = "00:00", ClosingTime = "23:59", Description = "Sky-high 40th-floor restaurant offering inventive British-European fare and 24/7 city views.", ImageUrl = "https://images.unsplash.com/photo-1544025162-d76694265947?w=800" },
                new() { Id = "london-16", Name = "The Ritz London", Category = "Hotel", Location = "150 Piccadilly, St. James's", Latitude = 51.5071, Longitude = -0.1416, Rating = 4.7, EstimatedVisitDurationMinutes = 60, OpeningTime = "00:00", ClosingTime = "23:59", Description = "Historic luxury 5-star neoclassical hotel renowned for traditional afternoon tea.", ImageUrl = "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800" },
                new() { Id = "london-17", Name = "The Savoy", Category = "Hotel", Location = "Strand, London", Latitude = 51.5101, Longitude = -0.1205, Rating = 4.8, EstimatedVisitDurationMinutes = 60, OpeningTime = "00:00", ClosingTime = "23:59", Description = "Landmark Edwardian hotel on the Thames celebrated for classic luxury and heritage.", ImageUrl = "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800" }
            };
        }

        return new List<CandidatePlaceDto>();
    }

    /// <summary>
    /// Pure mathematical Haversine distance in kilometers.
    /// STRICTLY used for spatial boundary filtering to exclude out-of-boundary places.
    /// Never presented as actual road travel time.
    /// </summary>
    public double CalculateHaversineDistanceKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double EarthRadiusKm = 6371.0;
        var dLat = (lat2 - lat1) * (Math.PI / 180.0);
        var dLon = (lon2 - lon1) * (Math.PI / 180.0);

        var a = Math.Sin(dLat / 2.0) * Math.Sin(dLat / 2.0) +
                Math.Cos(lat1 * (Math.PI / 180.0)) * Math.Cos(lat2 * (Math.PI / 180.0)) *
                Math.Sin(dLon / 2.0) * Math.Sin(dLon / 2.0);

        var c = 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        return EarthRadiusKm * c;
    }

    /// <summary>
    /// Resolves the destination to an authoritative geographic anchor (lat, lon, region/state)
    /// with adaptive starting radii and 7-day memory caching.
    /// </summary>
    public async Task<DestinationAnchor?> ResolveDestinationAnchorAsync(
        string destination,
        int numberOfDays = 3,
        CancellationToken cancellationToken = default)
    {
        var sw = Stopwatch.StartNew();
        var rawName = destination.Trim();
        if (string.IsNullOrWhiteSpace(rawName)) return null;

        var normalized = rawName.ToLowerInvariant();
        var cacheKey = $"geo_anchor:{normalized}";

        // 1. Check in-memory cache
        if (_cache != null && _cache.TryGetValue<DestinationAnchor>(cacheKey, out var cached) && cached != null)
        {
            sw.Stop();
            _metrics.AnchorResolutionMs = sw.ElapsedMilliseconds;
            _logger.LogInformation("Resolved destination anchor for '{Destination}' from cache in {Elapsed}ms: ({Lat}, {Lon})",
                rawName, sw.ElapsedMilliseconds, cached.Latitude, cached.Longitude);
            return cached;
        }

        DestinationAnchor? anchor = null;

        // 2. Curated anchors for top known hubs
        if (normalized.Contains("chitradurga"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Chitradurga",
                DisplayName = "Chitradurga, Karnataka, India",
                Latitude = 14.2266,
                Longitude = 76.4005,
                City = "Chitradurga",
                State = "Karnataka",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("goa"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Goa",
                DisplayName = "Goa, India",
                Latitude = 15.2993,
                Longitude = 74.1240,
                City = "Panaji",
                State = "Goa",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800",
                CoreRadiusKm = 45.0,
                DayTripRadiusKm = 75.0,
                DestinationType = "Region",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("tokyo"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Tokyo",
                DisplayName = "Tokyo, Japan",
                Latitude = 35.6762,
                Longitude = 139.6503,
                City = "Tokyo",
                Country = "Japan",
                ImageUrl = "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("paris"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Paris",
                DisplayName = "Paris, France",
                Latitude = 48.8566,
                Longitude = 2.3522,
                City = "Paris",
                Country = "France",
                ImageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800",
                CoreRadiusKm = 20.0,
                DayTripRadiusKm = 50.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("bali"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Bali",
                DisplayName = "Bali, Indonesia",
                Latitude = -8.4095,
                Longitude = 115.1889,
                City = "Denpasar",
                Country = "Indonesia",
                ImageUrl = "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800",
                CoreRadiusKm = 50.0,
                DayTripRadiusKm = 80.0,
                DestinationType = "Island",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("delhi"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Delhi",
                DisplayName = "Delhi, India",
                Latitude = 28.6139,
                Longitude = 77.2090,
                City = "New Delhi",
                State = "Delhi",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1587474260584-136574528ed5?w=800",
                CoreRadiusKm = 30.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("jaipur"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Jaipur",
                DisplayName = "Jaipur, Rajasthan, India",
                Latitude = 26.9124,
                Longitude = 75.7873,
                City = "Jaipur",
                State = "Rajasthan",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1477587458883-47145ed94245?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("chennai") || normalized.Contains("madras"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Chennai",
                DisplayName = "Chennai, Tamil Nadu, India",
                Latitude = 13.0827,
                Longitude = 80.2707,
                City = "Chennai",
                State = "Tamil Nadu",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 65.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("bengaluru") || normalized.Contains("bangalore"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Bengaluru",
                DisplayName = "Bengaluru, Karnataka, India",
                Latitude = 12.9716,
                Longitude = 77.5946,
                City = "Bengaluru",
                State = "Karnataka",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("mumbai") || normalized.Contains("bombay"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "Mumbai",
                DisplayName = "Mumbai, Maharashtra, India",
                Latitude = 19.0760,
                Longitude = 72.8777,
                City = "Mumbai",
                State = "Maharashtra",
                Country = "India",
                ImageUrl = "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=800",
                CoreRadiusKm = 30.0,
                DayTripRadiusKm = 65.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }
        else if (normalized.Contains("london"))
        {
            anchor = new DestinationAnchor
            {
                DestinationName = "London",
                DisplayName = "London, United Kingdom",
                Latitude = 51.5074,
                Longitude = -0.1278,
                City = "London",
                Country = "United Kingdom",
                ImageUrl = "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800",
                CoreRadiusKm = 25.0,
                DayTripRadiusKm = 60.0,
                DestinationType = "City",
                Source = "CuratedAnchor"
            };
        }

        // 3. If not in curated hubs, resolve via Wikipedia Coordinate API
        if (anchor == null)
        {
            var cleanCity = rawName.Split(',')[0].Trim();
            try
            {
                var wikiUrl = $"https://en.wikipedia.org/w/api.php?action=query&titles={Uri.EscapeDataString(cleanCity)}&prop=coordinates|pageprops|pageimages&piprop=thumbnail&pithumbsize=800&redirects=1&format=json";
                using var req = new HttpRequestMessage(HttpMethod.Get, wikiUrl);
                req.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
                using var resp = await _httpClient.SendAsync(req, cancellationToken);

                if (resp.IsSuccessStatusCode)
                {
                    var json = await resp.Content.ReadAsStringAsync(cancellationToken);
                    using var doc = JsonDocument.Parse(json);
                    if (doc.RootElement.TryGetProperty("query", out var queryElem) &&
                        queryElem.TryGetProperty("pages", out var pagesElem))
                    {
                        foreach (var prop in pagesElem.EnumerateObject())
                        {
                            var page = prop.Value;
                            if (page.TryGetProperty("coordinates", out var coords) &&
                                coords.ValueKind == JsonValueKind.Array &&
                                coords.GetArrayLength() > 0)
                            {
                                var c = coords[0];
                                if (c.TryGetProperty("lat", out var latElem) && latElem.TryGetDouble(out var latVal) &&
                                    c.TryGetProperty("lon", out var lonElem) && lonElem.TryGetDouble(out var lonVal))
                                {
                                    string? wikiThumb = null;
                                    if (page.TryGetProperty("thumbnail", out var thumbElem) && thumbElem.TryGetProperty("source", out var srcElem))
                                    {
                                        wikiThumb = srcElem.GetString();
                                    }

                                    anchor = new DestinationAnchor
                                    {
                                        DestinationName = cleanCity,
                                        DisplayName = rawName,
                                        Latitude = latVal,
                                        Longitude = lonVal,
                                        City = cleanCity,
                                        ImageUrl = wikiThumb,
                                        Source = "WikipediaCoordinates"
                                    };
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Wikipedia coordinates lookup failed for {City}", cleanCity);
            }
        }

        // 4. Fallback to OpenStreetMap Nominatim if Wikipedia did not provide coordinates
        if (anchor == null)
        {
            try
            {
                var nomUrl = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(rawName)}&format=json&limit=1";
                using var req = new HttpRequestMessage(HttpMethod.Get, nomUrl);
                req.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (info@tria.travel)");
                using var resp = await _httpClient.SendAsync(req, cancellationToken);

                if (resp.IsSuccessStatusCode)
                {
                    var json = await resp.Content.ReadAsStringAsync(cancellationToken);
                    using var doc = JsonDocument.Parse(json);
                    if (doc.RootElement.ValueKind == JsonValueKind.Array && doc.RootElement.GetArrayLength() > 0)
                    {
                        var first = doc.RootElement[0];
                        if (first.TryGetProperty("lat", out var latStrElem) && double.TryParse(latStrElem.GetString(), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var nLat) &&
                            first.TryGetProperty("lon", out var lonStrElem) && double.TryParse(lonStrElem.GetString(), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var nLon))
                        {
                            var displayName = first.TryGetProperty("display_name", out var dnElem) ? dnElem.GetString() : rawName;
                            anchor = new DestinationAnchor
                            {
                                DestinationName = rawName.Split(',')[0].Trim(),
                                DisplayName = displayName,
                                Latitude = nLat,
                                Longitude = nLon,
                                Source = "Nominatim"
                            };
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Nominatim geocoding fallback failed for {Destination}", rawName);
            }
        }

        if (anchor != null)
        {
            // Adapt radii based on destination type and trip duration
            var isIsland = normalized.Contains("island") || normalized.Contains("bali") || normalized.Contains("maldives");
            var isRegion = normalized.Contains("goa") || normalized.Contains("region") ||
                           normalized.Contains("state") || normalized.Contains("county") ||
                           normalized.Contains("province") || normalized.Contains("national park");

            if (isIsland)
            {
                anchor.DestinationType = "Island";
                anchor.CoreRadiusKm = Math.Max(anchor.CoreRadiusKm, 45.0);
                anchor.DayTripRadiusKm = Math.Max(anchor.DayTripRadiusKm, 80.0);
            }
            else if (isRegion)
            {
                anchor.DestinationType = "Region";
                anchor.CoreRadiusKm = Math.Max(anchor.CoreRadiusKm, 45.0);
                anchor.DayTripRadiusKm = Math.Max(anchor.DayTripRadiusKm, 75.0);
            }

            // Adapt DayTrip radius based on trip length
            if (numberOfDays >= 5)
            {
                anchor.DayTripRadiusKm = Math.Max(anchor.DayTripRadiusKm, 65.0);
            }
            else if (numberOfDays <= 2)
            {
                anchor.DayTripRadiusKm = anchor.CoreRadiusKm;
            }

            if (string.IsNullOrEmpty(anchor.ImageUrl))
            {
                anchor.ImageUrl = ResolveCuratedDestinationImage(anchor.DestinationName ?? rawName);
            }

            // Cache for 7 days
            _cache?.Set(cacheKey, anchor, TimeSpan.FromDays(7));
        }

        sw.Stop();
        _metrics.AnchorResolutionMs = sw.ElapsedMilliseconds;

        if (anchor != null)
        {
            _logger.LogInformation("Resolved destination anchor for '{Destination}' via {Source} in {Elapsed}ms: ({Lat}, {Lon}), CoreRadius: {Core}km, DayTripRadius: {DayTrip}km",
                rawName, anchor.Source, sw.ElapsedMilliseconds, anchor.Latitude, anchor.Longitude, anchor.CoreRadiusKm, anchor.DayTripRadiusKm);
        }
        else
        {
            _logger.LogWarning("Could not resolve destination anchor for '{Destination}' after {Elapsed}ms", rawName, sw.ElapsedMilliseconds);
        }

        return anchor;
    }

    private static string CalculateAreaSector(CandidatePlaceDto place, DestinationAnchor anchor, double distKm)
        => CalculateAreaSector(place.Latitude, place.Longitude, place.Address, place.Location, anchor, distKm);

    private static string CalculateAreaSector(double? latitude, double? longitude, string? address, string? location, DestinationAnchor anchor, double distKm)
    {
        string? cleanLocality = ExtractCleanLocality(address, location, anchor.DestinationName);

        if (!latitude.HasValue || !longitude.HasValue)
        {
            return cleanLocality ?? anchor.DestinationName;
        }

        // Inner core (within 4 km or 25% of core radius): marked as Central
        var centralThreshold = Math.Min(4.5, anchor.CoreRadiusKm * 0.25);
        if (distKm <= centralThreshold)
        {
            return !string.IsNullOrWhiteSpace(cleanLocality)
                ? $"Central (~{Math.Round(distKm, 0)}km, {cleanLocality})"
                : $"Central (~{Math.Round(distKm, 0)}km)";
        }

        // Calculate compass bearing from anchor center to place
        double lat1 = anchor.Latitude * (Math.PI / 180.0);
        double lon1 = anchor.Longitude * (Math.PI / 180.0);
        double lat2 = latitude.Value * (Math.PI / 180.0);
        double lon2 = longitude.Value * (Math.PI / 180.0);

        double dLon = lon2 - lon1;
        double y = Math.Sin(dLon) * Math.Cos(lat2);
        double x = Math.Cos(lat1) * Math.Sin(lat2) - Math.Sin(lat1) * Math.Cos(lat2) * Math.Cos(dLon);
        double bearing = (Math.Atan2(y, x) * 180.0 / Math.PI + 360.0) % 360.0;

        string compassSector;
        if (bearing >= 337.5 || bearing < 22.5) compassSector = "North";
        else if (bearing >= 22.5 && bearing < 67.5) compassSector = "North-East";
        else if (bearing >= 67.5 && bearing < 112.5) compassSector = "East";
        else if (bearing >= 112.5 && bearing < 157.5) compassSector = "South-East";
        else if (bearing >= 157.5 && bearing < 202.5) compassSector = "South";
        else if (bearing >= 202.5 && bearing < 247.5) compassSector = "South-West";
        else if (bearing >= 247.5 && bearing < 292.5) compassSector = "West";
        else compassSector = "North-West";

        return !string.IsNullOrWhiteSpace(cleanLocality)
            ? $"{compassSector} (~{Math.Round(distKm, 0)}km, {cleanLocality})"
            : $"{compassSector} (~{Math.Round(distKm, 0)}km)";
    }

    private static string? ExtractCleanLocality(string? address, string? location, string destinationName)
    {
        var raw = !string.IsNullOrWhiteSpace(address) ? address : location;
        if (string.IsNullOrWhiteSpace(raw)) return null;

        var parts = raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 0) return null;

        var candidates = parts
            .Where(p => !System.Text.RegularExpressions.Regex.IsMatch(p, @"^\d{5,6}$") &&
                        !p.Contains('+') &&
                        !p.Equals("India", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals("Indonesia", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals("Karnataka", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals("Bali", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals("Goa", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals("Delhi", StringComparison.OrdinalIgnoreCase) &&
                        !p.Equals(destinationName, StringComparison.OrdinalIgnoreCase) &&
                        !p.StartsWith("Kec.", StringComparison.OrdinalIgnoreCase) &&
                        !p.StartsWith("Kabupaten", StringComparison.OrdinalIgnoreCase))
            .ToList();

        if (candidates.Count > 0)
        {
            var chosen = candidates.LastOrDefault(c => c.Length >= 3 && c.Length <= 25);
            return chosen ?? candidates.First();
        }

        return null;
    }

    private static readonly Dictionary<string, string> CuratedDestinationPhotos = new(StringComparer.OrdinalIgnoreCase)
    {
        { "tokyo", "https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?w=800" },
        { "japan", "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800" },
        { "kyoto", "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800" },
        { "osaka", "https://images.unsplash.com/photo-1590559899731-a382839e5549?w=800" },
        { "paris", "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
        { "france", "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800" },
        { "goa", "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800" },
        { "bali", "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800" },
        { "indonesia", "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=800" },
        { "thailand", "https://images.unsplash.com/photo-1528181304800-259b08848526?w=800" },
        { "bangkok", "https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=800" },
        { "phuket", "https://images.unsplash.com/photo-1589394815804-964ed0be2eb5?w=800" },
        { "vietnam", "https://images.unsplash.com/photo-1528127269322-539801943592?w=800" },
        { "hanoi", "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800" },
        { "da nang", "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=800" },
        { "singapore", "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?w=800" },
        { "malaysia", "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=800" },
        { "kuala lumpur", "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=800" },
        { "philippines", "https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?w=800" },
        { "boracay", "https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?w=800" },
        { "south korea", "https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800" },
        { "korea", "https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800" },
        { "seoul", "https://images.unsplash.com/photo-1538485399081-7191377e8241?w=800" },
        { "taiwan", "https://images.unsplash.com/photo-1508248017054-13e798e352dc?w=800" },
        { "taipei", "https://images.unsplash.com/photo-1508248017054-13e798e352dc?w=800" },
        { "maldives", "https://images.unsplash.com/photo-1514282401047-d79a71a590e8?w=800" },
        { "sri lanka", "https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?w=800" },
        { "nepal", "https://images.unsplash.com/photo-1544735716-392fe2489ffa?w=800" },
        { "cambodia", "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=800" },
        { "siem reap", "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=800" },
        { "hong kong", "https://images.unsplash.com/photo-1506318137071-a8e063b4bec0?w=800" },
        { "dubai", "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800" },
        { "london", "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=800" },
        { "rome", "https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=800" },
        { "italy", "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=800" },
        { "switzerland", "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800" },
        { "swiss alps", "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800" },
        { "santorini", "https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800" },
        { "greece", "https://images.unsplash.com/photo-1533105079780-92b9be482077?w=800" },
        { "mumbai", "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=800" },
        { "delhi", "https://images.unsplash.com/photo-1587474260584-136574528ed5?w=800" },
        { "bengaluru", "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=800" },
        { "jaipur", "https://images.unsplash.com/photo-1477587458883-47145ed94245?w=800" },
        { "kerala", "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?w=800" },
        { "manali", "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?w=800" },
        { "ladakh", "https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?w=800" },
        { "munnar", "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" },
        { "chitradurga", "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?w=800" }
    };

    public static string ResolveCuratedDestinationImage(string destination)
    {
        if (string.IsNullOrWhiteSpace(destination)) return "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800";
        var norm = destination.Trim().ToLowerInvariant();
        foreach (var (key, url) in CuratedDestinationPhotos)
        {
            if (norm.Contains(key) || key.Contains(norm)) return url;
        }
        return "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800";
    }
}

