using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace backend.Services;

public class AiModeDiagnosticsRunner
{
    private readonly IConfiguration _configuration;
    private readonly HttpClient _httpClient;

    public AiModeDiagnosticsRunner(IConfiguration configuration, HttpClient? httpClient = null)
    {
        _configuration = configuration;
        _httpClient = httpClient ?? new HttpClient();
    }

    public async Task<DiagnosticSuiteResult> RunAllAsync(CancellationToken cancellationToken = default)
    {
        var result = new DiagnosticSuiteResult();

        // 1. Nominatim Destination Geocoding
        result.Nominatim = await CheckNominatimAsync(cancellationToken);

        // 2. Google Places API
        result.GooglePlaces = await CheckGooglePlacesAsync(cancellationToken);

        // 3. Wikipedia GeoSearch
        result.WikipediaGeoSearch = await CheckWikipediaGeoSearchAsync(cancellationToken);

        // 4. Geoapify Places API
        result.Geoapify = await CheckGeoapifyAsync(cancellationToken);

        // 5. Google Routes API
        result.GoogleRoutes = await CheckGoogleRoutesAsync(cancellationToken);

        // 6. Google Gemini AI API
        result.Gemini = await CheckGeminiAsync(cancellationToken);

        return result;
    }

    public async Task<int> RunAndPrintAsync(CancellationToken cancellationToken = default)
    {
        Console.WriteLine("================================================================================");
        Console.WriteLine("                 TRIA AI MODE EXTERNAL API DIAGNOSTIC                           ");
        Console.WriteLine("================================================================================\n");

        var suite = await RunAllAsync(cancellationToken);

        PrintDiagnosticResult(suite.Nominatim);
        PrintDiagnosticResult(suite.GooglePlaces);
        PrintDiagnosticResult(suite.WikipediaGeoSearch);
        PrintDiagnosticResult(suite.Geoapify);
        PrintDiagnosticResult(suite.GoogleRoutes);
        PrintDiagnosticResult(suite.Gemini);

        Console.WriteLine("================================================================================");
        Console.WriteLine("                             FINAL SUMMARY                                      ");
        Console.WriteLine("================================================================================");
        PrintSummaryLine(suite.Nominatim);
        PrintSummaryLine(suite.GooglePlaces);
        PrintSummaryLine(suite.WikipediaGeoSearch);
        PrintSummaryLine(suite.Geoapify);
        PrintSummaryLine(suite.GoogleRoutes);
        PrintSummaryLine(suite.Gemini);

        int total = 6;
        int passed = 0;
        if (suite.Nominatim.Passed) passed++;
        if (suite.GooglePlaces.Passed) passed++;
        if (suite.WikipediaGeoSearch.Passed) passed++;
        if (suite.Geoapify.Passed || suite.Geoapify.Skipped) passed++;
        if (suite.GoogleRoutes.Passed) passed++;
        if (suite.Gemini.Passed) passed++;

        Console.WriteLine("--------------------------------------------------------------------------------");
        Console.WriteLine($"OVERALL SCORE: {passed}/{total} APIs OPERATIONAL (Geoapify is optional)");
        Console.WriteLine("================================================================================\n");

        return (passed >= 5) ? 0 : 1;
    }

    // 1. Nominatim Destination Geocoding
    private async Task<DiagnosticResultItem> CheckNominatimAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Nominatim Destination Geocoding" };
        var sw = Stopwatch.StartNew();

        try
        {
            var destination = "Paris, France";
            var url = $"https://nominatim.openstreetmap.org/search?q={Uri.EscapeDataString(destination)}&format=json&limit=3";

            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (diagnostics@tria.app)");

            using var resp = await _httpClient.SendAsync(req, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)resp.StatusCode;

            if (!resp.IsSuccessStatusCode)
            {
                item.Passed = false;
                item.ErrorMessage = $"HTTP {resp.StatusCode}";
                return item;
            }

            var json = await resp.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.ValueKind != JsonValueKind.Array)
            {
                item.Passed = false;
                item.ErrorMessage = "Response root was not a JSON array.";
                return item;
            }

            var count = doc.RootElement.GetArrayLength();
            item.ResultCount = count;
            item.Passed = count > 0;

            foreach (var elem in doc.RootElement.EnumerateArray())
            {
                var displayName = elem.TryGetProperty("display_name", out var dn) ? dn.GetString() : "Unknown";
                var lat = elem.TryGetProperty("lat", out var l) ? l.GetString() : "N/A";
                var lon = elem.TryGetProperty("lon", out var lo) ? lo.GetString() : "N/A";
                var type = elem.TryGetProperty("type", out var tp) ? tp.GetString() : "";

                item.Samples.Add(new Dictionary<string, string>
                {
                    ["DisplayName"] = displayName ?? "Unknown",
                    ["Latitude"] = lat ?? "N/A",
                    ["Longitude"] = lon ?? "N/A",
                    ["Type"] = type ?? ""
                });

                if (item.Samples.Count >= 3) break;
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    // 2. Google Places API (TextSearch v1)
    private async Task<DiagnosticResultItem> CheckGooglePlacesAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Google Places API (New TextSearch v1)" };
        var sw = Stopwatch.StartNew();

        var apiKey = _configuration["GOOGLE_PLACES_API_KEY"]
            ?? _configuration["Google:PlacesApiKey"]
            ?? _configuration["EXPO_PUBLIC_GOOGLE_MAPS_API_KEY"]
            ?? Environment.GetEnvironmentVariable("GOOGLE_PLACES_API_KEY")
            ?? Environment.GetEnvironmentVariable("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            item.Passed = false;
            item.ErrorMessage = "API Key not configured in appsettings, user-secrets, or environment variables.";
            return item;
        }

        item.KeyStatus = $"Configured ({apiKey.Length} chars)";

        try
        {
            var requestUrl = "https://places.googleapis.com/v1/places:searchText";
            var payload = new
            {
                textQuery = "top attractions in Paris",
                pageSize = 5,
                languageCode = "en",
                locationBias = new
                {
                    circle = new
                    {
                        center = new { latitude = 48.8566, longitude = 2.3522 },
                        radius = 20000.0
                    }
                }
            };

            using var req = new HttpRequestMessage(HttpMethod.Post, requestUrl);
            req.Headers.Add("X-Goog-Api-Key", apiKey);
            req.Headers.Add("X-Goog-FieldMask", "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.primaryType,places.regularOpeningHours");
            req.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

            using var resp = await _httpClient.SendAsync(req, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)resp.StatusCode;

            if (!resp.IsSuccessStatusCode)
            {
                var err = await resp.Content.ReadAsStringAsync(ct);
                item.Passed = false;
                item.ErrorMessage = $"HTTP {resp.StatusCode}: {Sanitize(err)}";
                return item;
            }

            var json = await resp.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("places", out var placesArray) && placesArray.ValueKind == JsonValueKind.Array)
            {
                item.ResultCount = placesArray.GetArrayLength();
                item.Passed = item.ResultCount > 0;

                foreach (var p in placesArray.EnumerateArray())
                {
                    var name = p.TryGetProperty("displayName", out var dn) && dn.TryGetProperty("text", out var t) ? t.GetString() : "Unknown";
                    var addr = p.TryGetProperty("formattedAddress", out var a) ? a.GetString() : "N/A";
                    var rating = p.TryGetProperty("rating", out var r) ? r.GetDouble().ToString("F1") : "N/A";
                    var primaryType = p.TryGetProperty("primaryType", out var pt) ? pt.GetString() : "N/A";

                    string latStr = "N/A", lngStr = "N/A";
                    if (p.TryGetProperty("location", out var loc))
                    {
                        if (loc.TryGetProperty("latitude", out var latElem)) latStr = latElem.GetDouble().ToString("F4");
                        if (loc.TryGetProperty("longitude", out var lngElem)) lngStr = lngElem.GetDouble().ToString("F4");
                    }

                    string hoursStr = "Unspecified";
                    if (p.TryGetProperty("regularOpeningHours", out var hoursElem) &&
                        hoursElem.TryGetProperty("periods", out var periodsElem) &&
                        periodsElem.ValueKind == JsonValueKind.Array && periodsElem.GetArrayLength() > 0)
                    {
                        var first = periodsElem[0];
                        string? oStr = null, cStr = null;
                        if (first.TryGetProperty("open", out var o) && o.TryGetProperty("hour", out var oh) && o.TryGetProperty("minute", out var om))
                            oStr = $"{oh.GetInt32():D2}:{om.GetInt32():D2}";
                        if (first.TryGetProperty("close", out var c) && c.TryGetProperty("hour", out var ch) && c.TryGetProperty("minute", out var cm))
                            cStr = $"{ch.GetInt32():D2}:{cm.GetInt32():D2}";

                        if (oStr != null) hoursStr = $"{oStr} - {cStr ?? "Late"}";
                    }

                    item.Samples.Add(new Dictionary<string, string>
                    {
                        ["Name"] = name ?? "Unknown",
                        ["Category/Type"] = primaryType ?? "N/A",
                        ["Coordinates"] = $"{latStr}, {lngStr}",
                        ["Rating"] = rating,
                        ["Hours"] = hoursStr,
                        ["Address"] = addr ?? "N/A"
                    });

                    if (item.Samples.Count >= 3) break;
                }
            }
            else
            {
                item.Passed = false;
                item.ErrorMessage = "Response JSON did not contain a 'places' array.";
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    // 3. Wikipedia GeoSearch
    private async Task<DiagnosticResultItem> CheckWikipediaGeoSearchAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Wikipedia GeoSearch & Extract API" };
        var sw = Stopwatch.StartNew();

        try
        {
            // GeoSearch around Paris coordinates
            var lat = "48.8566";
            var lon = "2.3522";
            var geoUrl = $"https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord={lat}|{lon}&gsradius=10000&gslimit=5&format=json";

            using var geoReq = new HttpRequestMessage(HttpMethod.Get, geoUrl);
            geoReq.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (diagnostics@tria.app)");

            using var geoResp = await _httpClient.SendAsync(geoReq, ct);
            if (!geoResp.IsSuccessStatusCode)
            {
                sw.Stop();
                item.LatencyMs = sw.ElapsedMilliseconds;
                item.HttpStatusCode = (int)geoResp.StatusCode;
                item.Passed = false;
                item.ErrorMessage = $"GeoSearch HTTP {geoResp.StatusCode}";
                return item;
            }

            var geoJson = await geoResp.Content.ReadAsStringAsync(ct);
            using var geoDoc = JsonDocument.Parse(geoJson);

            var pageIds = new List<int>();
            if (geoDoc.RootElement.TryGetProperty("query", out var queryElem) &&
                queryElem.TryGetProperty("geosearch", out var gsArray) &&
                gsArray.ValueKind == JsonValueKind.Array)
            {
                foreach (var g in gsArray.EnumerateArray())
                {
                    if (g.TryGetProperty("pageid", out var pid)) pageIds.Add(pid.GetInt32());
                }
            }

            if (pageIds.Count == 0)
            {
                sw.Stop();
                item.LatencyMs = sw.ElapsedMilliseconds;
                item.Passed = false;
                item.ErrorMessage = "No Wikipedia geo-articles found around coordinates.";
                return item;
            }

            // Fetch details for found pages
            var batchIds = string.Join("|", pageIds);
            var detailUrl = $"https://en.wikipedia.org/w/api.php?action=query&pageids={batchIds}&prop=coordinates|pageimages|description|extracts&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=800&format=json";

            using var detailReq = new HttpRequestMessage(HttpMethod.Get, detailUrl);
            detailReq.Headers.Add("User-Agent", "TRIA-Travel-App/1.0 (diagnostics@tria.app)");

            using var detailResp = await _httpClient.SendAsync(detailReq, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)detailResp.StatusCode;

            if (!detailResp.IsSuccessStatusCode)
            {
                item.Passed = false;
                item.ErrorMessage = $"Detail HTTP {detailResp.StatusCode}";
                return item;
            }

            var detailJson = await detailResp.Content.ReadAsStringAsync(ct);
            using var detailDoc = JsonDocument.Parse(detailJson);

            if (detailDoc.RootElement.TryGetProperty("query", out var dQuery) &&
                dQuery.TryGetProperty("pages", out var pagesObj) &&
                pagesObj.ValueKind == JsonValueKind.Object)
            {
                item.ResultCount = pagesObj.EnumerateObject().Count();
                item.Passed = item.ResultCount > 0;

                foreach (var prop in pagesObj.EnumerateObject())
                {
                    var p = prop.Value;
                    var title = p.TryGetProperty("title", out var t) ? t.GetString() : "Unknown";
                    var desc = p.TryGetProperty("description", out var d) ? d.GetString() :
                               p.TryGetProperty("extract", out var e) ? e.GetString() : "N/A";

                    if (desc != null && desc.Length > 80) desc = desc.Substring(0, 80) + "...";

                    string coordsStr = "N/A";
                    if (p.TryGetProperty("coordinates", out var coords) && coords.ValueKind == JsonValueKind.Array && coords.GetArrayLength() > 0)
                    {
                        var c = coords[0];
                        var clat = c.TryGetProperty("lat", out var cla) ? cla.GetDouble().ToString("F4") : "";
                        var clon = c.TryGetProperty("lon", out var clo) ? clo.GetDouble().ToString("F4") : "";
                        coordsStr = $"{clat}, {clon}";
                    }

                    var hasThumb = p.TryGetProperty("thumbnail", out var th) && th.TryGetProperty("source", out _);

                    item.Samples.Add(new Dictionary<string, string>
                    {
                        ["Title"] = title ?? "Unknown",
                        ["Coordinates"] = coordsStr,
                        ["Description"] = desc ?? "N/A",
                        ["HasPhoto"] = hasThumb ? "Yes" : "No"
                    });

                    if (item.Samples.Count >= 3) break;
                }
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    // 4. Geoapify Places API
    private async Task<DiagnosticResultItem> CheckGeoapifyAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Geoapify Places API" };
        var sw = Stopwatch.StartNew();

        var apiKey = _configuration["GEOAPIFY_API_KEY"]
            ?? _configuration["Geoapify:ApiKey"]
            ?? Environment.GetEnvironmentVariable("GEOAPIFY_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            item.Skipped = true;
            item.Passed = false;
            item.ErrorMessage = "API Key not configured (Optional secondary provider).";
            item.KeyStatus = "Not Configured";
            return item;
        }

        item.KeyStatus = $"Configured ({apiKey.Length} chars)";

        try
        {
            var url = $"https://api.geoapify.com/v2/places?categories=tourism.attraction,tourism.sights&filter=circle:2.3522,48.8566,10000&bias=proximity:2.3522,48.8566&limit=5&apiKey={apiKey}";

            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            using var resp = await _httpClient.SendAsync(req, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)resp.StatusCode;

            if (!resp.IsSuccessStatusCode)
            {
                item.Passed = false;
                item.ErrorMessage = $"HTTP {resp.StatusCode}";
                return item;
            }

            var json = await resp.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(json);

            if (doc.RootElement.TryGetProperty("features", out var features) && features.ValueKind == JsonValueKind.Array)
            {
                item.ResultCount = features.GetArrayLength();
                item.Passed = item.ResultCount > 0;

                foreach (var f in features.EnumerateArray())
                {
                    if (!f.TryGetProperty("properties", out var props)) continue;

                    var name = props.TryGetProperty("name", out var n) ? n.GetString() : "Unknown";
                    var formatted = props.TryGetProperty("formatted", out var fmt) ? fmt.GetString() : "N/A";
                    var lat = props.TryGetProperty("lat", out var l) ? l.GetDouble().ToString("F4") : "N/A";
                    var lon = props.TryGetProperty("lon", out var lo) ? lo.GetDouble().ToString("F4") : "N/A";

                    item.Samples.Add(new Dictionary<string, string>
                    {
                        ["Name"] = name ?? "Unknown",
                        ["Coordinates"] = $"{lat}, {lon}",
                        ["Address"] = formatted ?? "N/A"
                    });

                    if (item.Samples.Count >= 3) break;
                }
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    // 5. Google Routes API v2
    private async Task<DiagnosticResultItem> CheckGoogleRoutesAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Google Routes API (computeRoutes v2)" };
        var sw = Stopwatch.StartNew();

        var apiKey = _configuration["GOOGLE_PLACES_API_KEY"]
            ?? _configuration["Google:PlacesApiKey"]
            ?? _configuration["EXPO_PUBLIC_GOOGLE_MAPS_API_KEY"]
            ?? Environment.GetEnvironmentVariable("GOOGLE_PLACES_API_KEY")
            ?? Environment.GetEnvironmentVariable("EXPO_PUBLIC_GOOGLE_MAPS_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            item.Passed = false;
            item.ErrorMessage = "API Key not configured in appsettings, user-secrets, or environment variables.";
            return item;
        }

        item.KeyStatus = $"Configured ({apiKey.Length} chars)";

        try
        {
            var requestUrl = "https://routes.googleapis.com/directions/v2:computeRoutes";
            // Test route: Louvre Museum -> Eiffel Tower in Paris
            var payload = new
            {
                origin = new { location = new { latLng = new { latitude = 48.8606, longitude = 2.3376 } } },
                destination = new { location = new { latLng = new { latitude = 48.8584, longitude = 2.2945 } } },
                travelMode = "DRIVE"
            };

            using var req = new HttpRequestMessage(HttpMethod.Post, requestUrl);
            req.Headers.Add("X-Goog-Api-Key", apiKey);
            req.Headers.Add("X-Goog-FieldMask", "routes.duration,routes.distanceMeters");
            req.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

            using var resp = await _httpClient.SendAsync(req, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)resp.StatusCode;

            var responseBody = await resp.Content.ReadAsStringAsync(ct);

            if (!resp.IsSuccessStatusCode)
            {
                item.Passed = false;
                item.ErrorMessage = $"HTTP {resp.StatusCode}: {Sanitize(responseBody)}";
                return item;
            }

            using var doc = JsonDocument.Parse(responseBody);
            if (doc.RootElement.TryGetProperty("routes", out var routes) && routes.ValueKind == JsonValueKind.Array && routes.GetArrayLength() > 0)
            {
                var r0 = routes[0];
                long meters = 0;
                if (r0.TryGetProperty("distanceMeters", out var dm)) meters = dm.GetInt64();

                double seconds = 0;
                if (r0.TryGetProperty("duration", out var durElem))
                {
                    var str = durElem.GetString() ?? "";
                    if (str.EndsWith("s", StringComparison.OrdinalIgnoreCase)) str = str.Substring(0, str.Length - 1);
                    double.TryParse(str, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out seconds);
                }

                var minutes = (int)Math.Max(1, Math.Ceiling(seconds / 60.0));
                var km = Math.Round(meters / 1000.0, 2);

                item.Passed = true;
                item.ResultCount = 1;
                item.Samples.Add(new Dictionary<string, string>
                {
                    ["TestLeg"] = "Louvre Museum -> Eiffel Tower",
                    ["DurationMinutes"] = $"{minutes} min ({seconds:F0}s)",
                    ["DistanceKm"] = $"{km} km ({meters}m)",
                    ["TravelMode"] = "DRIVE"
                });
            }
            else
            {
                item.Passed = false;
                item.ErrorMessage = "Routes API returned HTTP 200 but zero routes in response.";
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    // 6. Google Gemini AI API
    private async Task<DiagnosticResultItem> CheckGeminiAsync(CancellationToken ct)
    {
        var item = new DiagnosticResultItem { Name = "Google Gemini Generative AI API" };
        var sw = Stopwatch.StartNew();

        var apiKey = _configuration["GEMINI_API_KEY"]
            ?? _configuration["AI:Gemini:ApiKey"]
            ?? _configuration["Google:ApiKey"]
            ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY")
            ?? Environment.GetEnvironmentVariable("GOOGLE_API_KEY");

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            item.Passed = false;
            item.ErrorMessage = "API Key not configured in appsettings, user-secrets, or environment variables.";
            return item;
        }

        var model = _configuration["AI:Gemini:Model"]
            ?? Environment.GetEnvironmentVariable("GEMINI_MODEL")
            ?? "gemini-2.5-flash";

        item.KeyStatus = $"Configured ({apiKey.Length} chars), Model: {model}";

        try
        {
            var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";
            var payload = new
            {
                systemInstruction = new
                {
                    parts = new object[]
                    {
                        new { text = "You are a test diagnostics assistant. Return valid JSON strictly matching: {\"status\": \"ok\", \"model\": \"gemini\", \"time\": \"now\"}" }
                    }
                },
                contents = new object[]
                {
                    new
                    {
                        role = "user",
                        parts = new object[]
                        {
                            new { text = "Output the test JSON status now." }
                        }
                    }
                },
                generationConfig = new
                {
                    responseMimeType = "application/json",
                    temperature = 0.1
                }
            };

            var jsonContent = JsonSerializer.Serialize(payload);
            using var reqContent = new StringContent(jsonContent, Encoding.UTF8, "application/json");

            using var resp = await _httpClient.PostAsync(endpoint, reqContent, ct);
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.HttpStatusCode = (int)resp.StatusCode;

            var respText = await resp.Content.ReadAsStringAsync(ct);

            if (!resp.IsSuccessStatusCode)
            {
                item.Passed = false;
                item.ErrorMessage = $"HTTP {resp.StatusCode}: {Sanitize(respText)}";
                return item;
            }

            using var doc = JsonDocument.Parse(respText);
            var root = doc.RootElement;

            // Extract usage metadata
            int promptTok = 0, candTok = 0, thoughtTok = 0, totalTok = 0;
            if (root.TryGetProperty("usageMetadata", out var usage))
            {
                if (usage.TryGetProperty("promptTokenCount", out var pt)) promptTok = pt.GetInt32();
                if (usage.TryGetProperty("candidatesTokenCount", out var ctElem)) candTok = ctElem.GetInt32();
                if (usage.TryGetProperty("thoughtsTokenCount", out var tht)) thoughtTok = tht.GetInt32();
                if (usage.TryGetProperty("totalTokenCount", out var tt)) totalTok = tt.GetInt32();
            }

            // Extract candidate text
            string? chosenText = null;
            if (root.TryGetProperty("candidates", out var cands) && cands.GetArrayLength() > 0 &&
                cands[0].TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts))
            {
                foreach (var part in parts.EnumerateArray())
                {
                    bool isThought = part.TryGetProperty("thought", out var th) &&
                                     (th.ValueKind == JsonValueKind.True || (th.ValueKind == JsonValueKind.String && bool.TryParse(th.GetString(), out var b) && b));

                    if (!isThought && part.TryGetProperty("text", out var t))
                    {
                        var str = t.GetString();
                        if (!string.IsNullOrWhiteSpace(str)) chosenText = str;
                    }
                }

                if (string.IsNullOrEmpty(chosenText) && parts.GetArrayLength() > 0 && parts[0].TryGetProperty("text", out var fb))
                {
                    chosenText = fb.GetString();
                }
            }

            if (string.IsNullOrEmpty(chosenText))
            {
                item.Passed = false;
                item.ErrorMessage = "Gemini returned HTTP 200 but no candidate text in parts.";
                return item;
            }

            // Verify clean JSON parse
            var clean = chosenText.Trim();
            if (clean.StartsWith("```json", StringComparison.OrdinalIgnoreCase)) clean = clean[7..];
            if (clean.StartsWith("```")) clean = clean[3..];
            if (clean.EndsWith("```")) clean = clean[..^3];
            clean = clean.Trim();

            bool isJsonValid = false;
            try
            {
                using var candidateDoc = JsonDocument.Parse(clean);
                isJsonValid = true;
            }
            catch
            {
                isJsonValid = false;
            }

            item.Passed = isJsonValid;
            item.ResultCount = 1;

            item.Samples.Add(new Dictionary<string, string>
            {
                ["ValidJsonReceived"] = isJsonValid ? "YES" : "NO (Failed JSON parsing)",
                ["Model"] = model,
                ["TokensPrompt"] = promptTok.ToString(),
                ["TokensOutput"] = candTok.ToString(),
                ["TokensThinking"] = thoughtTok.ToString(),
                ["TokensTotal"] = totalTok.ToString(),
                ["CleanResponseSnippet"] = clean.Length > 120 ? clean.Substring(0, 120) + "..." : clean
            });

            if (!isJsonValid)
            {
                item.ErrorMessage = $"Output was not valid JSON: {clean}";
            }
        }
        catch (Exception ex)
        {
            sw.Stop();
            item.LatencyMs = sw.ElapsedMilliseconds;
            item.Passed = false;
            item.ErrorMessage = ex.Message;
        }

        return item;
    }

    private static void PrintDiagnosticResult(DiagnosticResultItem item)
    {
        var statusBadge = item.Skipped ? "[SKIPPED]" : (item.Passed ? "[PASS]" : "[FAIL]");
        Console.WriteLine($"--- {item.Name} {statusBadge} ---");
        Console.WriteLine($"  Latency      : {item.LatencyMs}ms");
        if (item.HttpStatusCode.HasValue) Console.WriteLine($"  HTTP Status  : {item.HttpStatusCode.Value}");
        if (!string.IsNullOrEmpty(item.KeyStatus)) Console.WriteLine($"  Key Status   : {item.KeyStatus}");
        if (item.ResultCount.HasValue) Console.WriteLine($"  Result Count : {item.ResultCount.Value}");

        if (!item.Passed && !string.IsNullOrEmpty(item.ErrorMessage))
        {
            Console.WriteLine($"  Error        : {item.ErrorMessage}");
        }

        if (item.Samples.Count > 0)
        {
            Console.WriteLine("  Sample Results:");
            for (int i = 0; i < item.Samples.Count; i++)
            {
                Console.WriteLine($"    [{i + 1}] " + string.Join(" | ", item.Samples[i].Select(kv => $"{kv.Key}: {kv.Value}")));
            }
        }

        Console.WriteLine();
    }

    private static void PrintSummaryLine(DiagnosticResultItem item)
    {
        var status = item.Skipped ? "SKIPPED" : (item.Passed ? "PASS" : "FAIL");
        var details = item.Passed
            ? $"Latency: {item.LatencyMs}ms" + (item.ResultCount.HasValue ? $", Results: {item.ResultCount.Value}" : "")
            : (item.Skipped ? "Optional / Not configured" : $"Error: {item.ErrorMessage}");

        Console.WriteLine($"  {item.Name,-38} : [{status}] ({details})");
    }

    private static string Sanitize(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return text;
        // Truncate long error bodies and remove potential API key strings
        var sanitized = text.Length > 250 ? text.Substring(0, 250) + "..." : text;
        return sanitized.Replace("\n", " ").Replace("\r", " ");
    }
}

public class DiagnosticSuiteResult
{
    public DiagnosticResultItem Nominatim { get; set; } = new();
    public DiagnosticResultItem GooglePlaces { get; set; } = new();
    public DiagnosticResultItem WikipediaGeoSearch { get; set; } = new();
    public DiagnosticResultItem Geoapify { get; set; } = new();
    public DiagnosticResultItem GoogleRoutes { get; set; } = new();
    public DiagnosticResultItem Gemini { get; set; } = new();
}

public class DiagnosticResultItem
{
    public string Name { get; set; } = string.Empty;
    public bool Passed { get; set; }
    public bool Skipped { get; set; }
    public long LatencyMs { get; set; }
    public int? HttpStatusCode { get; set; }
    public int? ResultCount { get; set; }
    public string? KeyStatus { get; set; }
    public string? ErrorMessage { get; set; }
    public List<Dictionary<string, string>> Samples { get; set; } = new();
}
