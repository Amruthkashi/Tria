using System.Text;
using System.Text.Json;
using backend.Models.Dtos;

namespace backend.Services;

public class ManualModeValidationService : IManualModeValidationService
{
    private readonly IAiCompletionProvider _aiProvider;
    private readonly ILogger<ManualModeValidationService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() }
    };

    public ManualModeValidationService(
        IAiCompletionProvider aiProvider,
        ILogger<ManualModeValidationService> logger)
    {
        _aiProvider = aiProvider;
        _logger = logger;
    }

    public async Task<ManualModeValidationResponse> ValidateAsync(
        ManualModeValidationRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!_aiProvider.IsConfigured)
        {
            _logger.LogWarning("AI Provider {ProviderName} is not configured on the server", _aiProvider.ProviderName);
            throw new InvalidOperationException(
                $"AI Provider ({_aiProvider.ProviderName}) is not configured on the server. " +
                "Set GEMINI_API_KEY in environment variables or appsettings.json.");
        }

        _logger.LogInformation(
            "Starting Manual Mode AI validation for {Destination}, {Days} days, {Activities} total activities",
            request.Destination,
            request.NumberOfDays,
            request.Days.Sum(d => d.Activities.Count));

        var systemPrompt = BuildValidationSystemPrompt();
        var userPrompt = BuildValidationUserPrompt(request);

        string rawResponse;
        try
        {
            rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AI provider call failed during Manual Mode validation for {Destination}", request.Destination);
            throw;
        }

        var result = ParseValidationResponse(rawResponse);

        // Compute summary counts
        result.Summary = new ManualModeValidationSummary
        {
            Errors = result.Issues.Count(i => i.Severity == ValidationIssueSeverity.Error),
            Warnings = result.Issues.Count(i => i.Severity == ValidationIssueSeverity.Warning),
            Infos = result.Issues.Count(i => i.Severity == ValidationIssueSeverity.Info),
        };
        result.IsValid = result.Summary.Errors == 0;

        _logger.LogInformation(
            "Manual Mode validation completed for {Destination}: {Errors} errors, {Warnings} warnings, {Infos} info",
            request.Destination, result.Summary.Errors, result.Summary.Warnings, result.Summary.Infos);

        return result;
    }

    public async Task<ManualModeFixResponse> FixAsync(
        ManualModeFixRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!_aiProvider.IsConfigured)
        {
            _logger.LogWarning("AI Provider {ProviderName} is not configured on the server", _aiProvider.ProviderName);
            throw new InvalidOperationException(
                $"AI Provider ({_aiProvider.ProviderName}) is not configured on the server. " +
                "Set GEMINI_API_KEY in environment variables or appsettings.json.");
        }

        _logger.LogInformation(
            "Starting Manual Mode AI fix for {Destination}, {Days} days, {Issues} issues to resolve",
            request.Destination,
            request.NumberOfDays,
            request.Issues.Count);

        var systemPrompt = BuildFixSystemPrompt();
        var userPrompt = BuildFixUserPrompt(request);

        string rawResponse;
        try
        {
            rawResponse = await _aiProvider.GenerateCompletionAsync(systemPrompt, userPrompt, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AI provider call failed during Manual Mode fix for {Destination}", request.Destination);
            throw;
        }

        var result = ParseFixResponse(rawResponse, request);

        _logger.LogInformation(
            "Manual Mode fix completed for {Destination}: success={Success}, {Count} changes applied",
            request.Destination, result.Success, result.ChangesApplied.Count);

        return result;
    }

    // ─── Validation Prompt Builders ──────────────────────────────────────────

    private static string BuildValidationSystemPrompt()
    {
        return """
            You are an expert travel itinerary validator for TRIA, a professional travel agency platform.
            Your job is to VALIDATE an unsaved manually-planned travel itinerary — NOT to change it.
            You identify realistic scheduling conflicts and logistical problems a travel agent may have overlooked.

            Rules:
            - You must respond ONLY with a single valid JSON object — no markdown, no surrounding text.
            - The JSON must strictly match the schema provided.
            - Severity levels: "Error" (definitely impossible, major overlap, or severe conflict), "Warning" (likely tight commute, close to closing), "Info" (minor scheduling suggestion).
            - Be concise, specific, and actionable in each message.
            - Do NOT hallucinate place details not provided in the input.
            - If the itinerary has no conflicts or issues, return an empty issues array.
            """;
    }

    private static string BuildValidationUserPrompt(ManualModeValidationRequest request)
    {
        var sb = new StringBuilder();

        sb.AppendLine("VALIDATE the following manually-planned travel itinerary and return a JSON response.");
        sb.AppendLine();
        sb.AppendLine($"DESTINATION: {request.Destination}");
        sb.AppendLine($"DURATION: {request.NumberOfDays} days");
        if (!string.IsNullOrWhiteSpace(request.StartDate))
            sb.AppendLine($"START DATE: {request.StartDate}");
        if (!string.IsNullOrWhiteSpace(request.EndDate))
            sb.AppendLine($"END DATE: {request.EndDate}");

        // Include flight information if available
        if (request.Flights != null && request.Flights.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("FLIGHTS:");
            foreach (var f in request.Flights)
            {
                sb.AppendLine($"  - {f.Type} Flight: {f.Airline} {f.FlightNumber} departing {f.DepartureAirport} at {f.DepartureTime}, arriving {f.ArrivalAirport} at {f.ArrivalTime}");
            }
        }

        // Include hotel information if available
        if (request.Hotel != null && !string.IsNullOrWhiteSpace(request.Hotel.Name))
        {
            sb.AppendLine();
            sb.AppendLine($"HOTEL: {request.Hotel.Name} in {request.Hotel.Location ?? request.Destination} (Check-in: {request.Hotel.CheckInTime ?? "14:00"}, Check-out: {request.Hotel.CheckOutTime ?? "11:00"})");
        }

        // Include fixed bookings if available
        if (request.Bookings != null && request.Bookings.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("CONFIRMED BOOKINGS:");
            foreach (var b in request.Bookings)
            {
                sb.AppendLine($"  - {b.Title} ({b.Type}): {b.Date} from {b.StartTime} to {b.EndTime}");
            }
        }

        sb.AppendLine();
        sb.AppendLine("ITINERARY:");
        foreach (var day in request.Days.OrderBy(d => d.DayNumber))
        {
            sb.AppendLine($"  Day {day.DayNumber}{(!string.IsNullOrWhiteSpace(day.Date) ? $" ({day.Date})" : "")}:");

            if (day.Activities.Count == 0)
            {
                sb.AppendLine("    (No activities scheduled)");
                continue;
            }

            foreach (var act in day.Activities)
            {
                var timeRange = (act.StartTime != null && act.EndTime != null)
                    ? $"{act.StartTime}–{act.EndTime}"
                    : act.StartTime != null ? $"starts {act.StartTime}" : "(no time set)";

                var location = (act.Latitude.HasValue && act.Longitude.HasValue)
                    ? $"lat={act.Latitude:F4}, lng={act.Longitude:F4}"
                    : "(location unknown)";

                var hours = (act.OpenTime != null && act.CloseTime != null)
                    ? $"open {act.OpenTime}–{act.CloseTime}"
                    : act.OpenTime != null ? $"opens {act.OpenTime}" : "(hours unknown)";

                var travel = (act.TravelTimeMinutes.HasValue && act.TravelTimeMinutes.Value > 0)
                    ? $"  |  Agent-specified travel time to NEXT activity: {act.TravelTimeMinutes.Value} min"
                    : "";

                sb.AppendLine($"    - {act.Title}");
                sb.AppendLine($"      Time: {timeRange}  |  Duration: {act.DurationMinutes} min{travel}");
                sb.AppendLine($"      Location: {location}  |  Venue hours: {hours}");
                if (!string.IsNullOrWhiteSpace(act.Category))
                    sb.AppendLine($"      Category: {act.Category}");
                if (act.IsBooking)
                    sb.AppendLine("      (Confirmed Booking)");
            }
        }

        sb.AppendLine();
        sb.AppendLine("CHECK FOR THE FOLLOWING ISSUES (check all that apply):");
        sb.AppendLine("1. overlapping_activities — start time < previous end time on the same day");
        sb.AppendLine("2. travel_time — where an agent-specified travel time is provided, verify: Activity A endTime + Travel time <= Activity B startTime. Flag as Error if Activity B starts before required travel time completes. If travel time is NOT provided, treat it as unknown and do NOT assume an arbitrary commute minimum unless physical distance makes it clearly impossible.");
        sb.AppendLine("3. opening_hours — activity starts before venue opens, or ends after venue closes");
        sb.AppendLine("4. duration_conflict — scheduled duration significantly shorter than typical visit time for this category");
        sb.AppendLine("5. geographic_inefficiency — same day has widely scattered locations requiring excessive back-and-forth travel");
        sb.AppendLine("6. overloaded_day — more than 6 distinct places in a single day");
        sb.AppendLine("7. flight_buffer_conflict — activity on Day 1 is within 1.5h of flight arrival, or final day within 2h of departure flight");
        sb.AppendLine("8. booking_overlap — activity overlaps with a confirmed booking");
        sb.AppendLine();
        sb.AppendLine("REQUIRED RESPONSE FORMAT (JSON only, no markdown):");
        sb.AppendLine("""
            {
              "isValid": true,
              "issues": [
                {
                  "day": 1,
                  "severity": "Error",
                  "activity": "Activity Title",
                  "nextActivity": "Next Activity Title or empty string",
                  "type": "overlapping_activities",
                  "message": "Activity A (ends 14:00) overlaps with Activity B (starts 13:30) on Day 1."
                }
              ]
            }
            """);

        return sb.ToString();
    }

    // ─── Fix Prompt Builders ──────────────────────────────────────────────────

    private static string BuildFixSystemPrompt()
    {
        return """
            You are the TRIA AI Itinerary Assistant.
            Your task is to FIX the scheduling issues detected in a manually-planned travel itinerary.
            You must adjust start times, end times, durations, or rearrange the order of activities on affected days to resolve all conflicts.

            RULES:
            1. PRESERVE ALL PLACES: Do NOT delete activities or add new ones. Keep all user-selected places.
            2. ELIMINATE OVERLAPS: Consecutive activities must not overlap (startTime of N+1 >= endTime of N).
            3. COMMUTE BUFFERS: Where an agent-specified travel time is provided, Activity B startTime MUST be >= Activity A endTime + TravelTimeMinutes. If travel time was not specified, leave a reasonable gap of 15–30 minutes.
            4. RESPECT VENUE HOURS: Ensure visits start after openTime and conclude before closeTime where venue hours are specified.
            5. RESPECT FLIGHTS: Day 1 activities must start >= 1.5h after flight arrival. Final day activities must finish >= 2h before flight departure.
            6. PRESERVE TRAVEL TIME: Do NOT remove, zero out, or alter the Agent's specified travel times. Preserve each activity's TravelTimeMinutes.
            7. OUTPUT FORMAT: Output ONLY a valid JSON object matching the requested schema. No markdown formatting.
            """;
    }

    private static string BuildFixUserPrompt(ManualModeFixRequest request)
    {
        var sb = new StringBuilder();

        sb.AppendLine("FIX the following travel itinerary by resolving all the reported issues.");
        sb.AppendLine();
        sb.AppendLine($"DESTINATION: {request.Destination}");
        sb.AppendLine($"DURATION: {request.NumberOfDays} days");

        if (request.Issues.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("ISSUES TO RESOLVE:");
            foreach (var issue in request.Issues)
            {
                sb.AppendLine($"  - [Day {issue.Day}] ({issue.Severity}) {issue.Type}: {issue.Message}");
            }
        }

        sb.AppendLine();
        sb.AppendLine("CURRENT ITINERARY:");
        foreach (var day in request.Days.OrderBy(d => d.DayNumber))
        {
            sb.AppendLine($"  Day {day.DayNumber}{(!string.IsNullOrWhiteSpace(day.Date) ? $" ({day.Date})" : "")}:");
            foreach (var act in day.Activities)
            {
                var time = $"{act.StartTime ?? "10:00"}–{act.EndTime ?? "11:30"}";
                var hours = (act.OpenTime != null && act.CloseTime != null) ? $" [open {act.OpenTime}–{act.CloseTime}]" : "";
                var travel = (act.TravelTimeMinutes.HasValue && act.TravelTimeMinutes.Value > 0) ? $" [travel to next: {act.TravelTimeMinutes.Value} min]" : "";
                sb.AppendLine($"    - {act.Title} (id: {act.Id ?? act.Title}): {time} ({act.DurationMinutes} min){hours}{travel}");
            }
        }

        sb.AppendLine();
        sb.AppendLine("REQUIRED RESPONSE FORMAT (JSON only, no markdown):");
        sb.AppendLine("""
            {
              "success": true,
              "message": "Adjusted schedule on Day 1 and Day 2 to eliminate overlaps and add transit buffers.",
              "changesApplied": [
                "Day 1: Shifted Calangute Beach to 10:00 AM - 12:00 PM to eliminate overlap.",
                "Day 2: Added 30-minute buffer between Fort Aguada and Candolim Beach."
              ],
              "days": [
                {
                  "dayNumber": 1,
                  "date": "YYYY-MM-DD",
                  "activities": [
                    {
                      "id": "act-id",
                      "title": "Exact Activity Title",
                      "startTime": "10:00",
                      "endTime": "12:00",
                      "durationMinutes": 120,
                      "category": "Beach"
                    }
                  ]
                }
              ]
            }
            """);

        return sb.ToString();
    }

    // ─── Response Parsers ─────────────────────────────────────────────────────

    private ManualModeValidationResponse ParseValidationResponse(string rawJson)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            _logger.LogWarning("AI returned empty validation response — treating as valid with no issues");
            return new ManualModeValidationResponse { IsValid = true };
        }

        try
        {
            using var doc = JsonDocument.Parse(CleanJson(rawJson));
            var root = doc.RootElement;

            var issues = new List<ManualModeValidationIssue>();

            if (root.TryGetProperty("issues", out var issuesArr) && issuesArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in issuesArr.EnumerateArray())
                {
                    var issue = new ManualModeValidationIssue();

                    if (item.TryGetProperty("day", out var dayProp))
                        issue.Day = dayProp.GetInt32();

                    if (item.TryGetProperty("severity", out var sevProp))
                    {
                        var sevStr = sevProp.GetString() ?? "Warning";
                        issue.Severity = sevStr.ToLowerInvariant() switch
                        {
                            "error" => ValidationIssueSeverity.Error,
                            "info" => ValidationIssueSeverity.Info,
                            _ => ValidationIssueSeverity.Warning
                        };
                    }

                    if (item.TryGetProperty("activity", out var actProp))
                        issue.Activity = actProp.GetString() ?? string.Empty;

                    if (item.TryGetProperty("nextActivity", out var nextProp))
                        issue.NextActivity = nextProp.GetString() ?? string.Empty;

                    if (item.TryGetProperty("type", out var typeProp))
                        issue.Type = typeProp.GetString() ?? string.Empty;

                    if (item.TryGetProperty("message", out var msgProp))
                        issue.Message = msgProp.GetString() ?? string.Empty;

                    if (!string.IsNullOrWhiteSpace(issue.Message))
                        issues.Add(issue);
                }
            }

            return new ManualModeValidationResponse { Issues = issues };
        }
        catch (JsonException ex)
        {
            _logger.LogWarning("Failed to parse AI validation response as JSON: {Error}. Raw response: {Raw}",
                ex.Message, rawJson.Length > 500 ? rawJson[..500] : rawJson);
            return new ManualModeValidationResponse { IsValid = true };
        }
    }

    private ManualModeFixResponse ParseFixResponse(string rawJson, ManualModeFixRequest originalRequest)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return new ManualModeFixResponse
            {
                Success = false,
                Message = "AI returned an empty response.",
                Days = originalRequest.Days
            };
        }

        try
        {
            using var doc = JsonDocument.Parse(CleanJson(rawJson));
            var root = doc.RootElement;

            var response = new ManualModeFixResponse();

            if (root.TryGetProperty("success", out var succProp))
                response.Success = succProp.GetBoolean();

            if (root.TryGetProperty("message", out var msgProp))
                response.Message = msgProp.GetString() ?? string.Empty;

            if (root.TryGetProperty("changesApplied", out var changesArr) && changesArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var ch in changesArr.EnumerateArray())
                {
                    var text = ch.GetString();
                    if (!string.IsNullOrWhiteSpace(text))
                        response.ChangesApplied.Add(text);
                }
            }

            if (root.TryGetProperty("days", out var daysArr) && daysArr.ValueKind == JsonValueKind.Array)
            {
                var fixedDays = new List<ManualModeValidationDayDto>();

                // Build lookup of original activities by title to preserve metadata
                var originalActivitiesByTitle = originalRequest.Days
                    .SelectMany(d => d.Activities)
                    .ToDictionary(a => a.Title.Trim().ToLowerInvariant(), a => a);

                foreach (var dayElem in daysArr.EnumerateArray())
                {
                    var dayDto = new ManualModeValidationDayDto();
                    if (dayElem.TryGetProperty("dayNumber", out var dn)) dayDto.DayNumber = dn.GetInt32();
                    if (dayElem.TryGetProperty("date", out var dt)) dayDto.Date = dt.GetString();

                    if (dayElem.TryGetProperty("activities", out var actArr) && actArr.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var aElem in actArr.EnumerateArray())
                        {
                            var act = new ManualModeActivityDto();
                            if (aElem.TryGetProperty("id", out var idProp)) act.Id = idProp.GetString();
                            if (aElem.TryGetProperty("title", out var tProp)) act.Title = tProp.GetString() ?? string.Empty;
                            if (aElem.TryGetProperty("startTime", out var stProp)) act.StartTime = stProp.GetString();
                            if (aElem.TryGetProperty("endTime", out var etProp)) act.EndTime = etProp.GetString();
                            if (aElem.TryGetProperty("durationMinutes", out var dmProp)) act.DurationMinutes = dmProp.GetInt32();
                            if (aElem.TryGetProperty("category", out var catProp)) act.Category = catProp.GetString();
                            if (aElem.TryGetProperty("openTime", out var opProp)) act.OpenTime = opProp.GetString();
                            if (aElem.TryGetProperty("closeTime", out var clProp)) act.CloseTime = clProp.GetString();

                            // Preserve original coordinates and category if missing
                            if (!string.IsNullOrWhiteSpace(act.Title) &&
                                originalActivitiesByTitle.TryGetValue(act.Title.Trim().ToLowerInvariant(), out var orig))
                            {
                                act.Latitude ??= orig.Latitude;
                                act.Longitude ??= orig.Longitude;
                                act.Category ??= orig.Category;
                                act.OpenTime ??= orig.OpenTime;
                                act.CloseTime ??= orig.CloseTime;
                                act.Id ??= orig.Id;
                                act.IsBooking = orig.IsBooking;
                                act.Type ??= orig.Type;
                                act.TravelTimeMinutes ??= orig.TravelTimeMinutes;
                            }

                            dayDto.Activities.Add(act);
                        }
                    }

                    fixedDays.Add(dayDto);
                }

                if (fixedDays.Count > 0)
                {
                    response.Days = fixedDays;
                }
                else
                {
                    response.Days = originalRequest.Days;
                }
            }
            else
            {
                response.Days = originalRequest.Days;
            }

            return response;
        }
        catch (JsonException ex)
        {
            _logger.LogWarning("Failed to parse AI fix response as JSON: {Error}", ex.Message);
            return new ManualModeFixResponse
            {
                Success = false,
                Message = "Could not parse AI response into a valid schedule.",
                Days = originalRequest.Days
            };
        }
    }

    private static string CleanJson(string text)
    {
        var trimmed = text.Trim();
        if (trimmed.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
            trimmed = trimmed.Substring(7);
        else if (trimmed.StartsWith("```"))
            trimmed = trimmed.Substring(3);

        if (trimmed.EndsWith("```"))
            trimmed = trimmed.Substring(0, trimmed.Length - 3);

        return trimmed.Trim();
    }
}
