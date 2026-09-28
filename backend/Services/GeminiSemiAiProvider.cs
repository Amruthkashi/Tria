using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace backend.Services;

public class GeminiSemiAiProvider : ISemiAiProvider, IAiCompletionProvider
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<GeminiSemiAiProvider> _logger;

    public GeminiSemiAiProvider(HttpClient httpClient, IConfiguration configuration, ILogger<GeminiSemiAiProvider> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public string ProviderName => "Google Gemini";

    public GeminiUsageMetadata? LastUsage { get; private set; }

    public bool IsConfigured
    {
        get
        {
            var apiKey = GetApiKey();
            return !string.IsNullOrWhiteSpace(apiKey);
        }
    }

    private string? GetApiKey()
    {
        return _configuration["GEMINI_API_KEY"]
            ?? _configuration["AI:Gemini:ApiKey"]
            ?? _configuration["Google:ApiKey"]
            ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY")
            ?? Environment.GetEnvironmentVariable("GOOGLE_API_KEY");
    }

    private string GetModelName()
    {
        return _configuration["AI:Gemini:Model"]
            ?? Environment.GetEnvironmentVariable("GEMINI_MODEL")
            ?? "gemini-2.5-flash";
    }

    private int? GetThinkingBudget()
    {
        if (int.TryParse(_configuration["AI:Gemini:ThinkingBudget"], out var budget))
        {
            return budget;
        }
        if (int.TryParse(Environment.GetEnvironmentVariable("GEMINI_THINKING_BUDGET"), out var envBudget))
        {
            return envBudget;
        }
        return 1024; // Default to 1024 (Config C3: Balanced Path)
    }

    public async Task<string> GenerateCompletionAsync(string systemPrompt, string userPrompt, CancellationToken cancellationToken = default)
    {
        var apiKey = GetApiKey();
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            throw new InvalidOperationException("Gemini API key is not configured on the server. Set GEMINI_API_KEY in environment variables or appsettings.json.");
        }

        var model = GetModelName();
        var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";
        var thinkingBudget = GetThinkingBudget();

        object genConfig;
        if (thinkingBudget.HasValue)
        {
            genConfig = new
            {
                responseMimeType = "application/json",
                temperature = 0.2,
                thinkingConfig = new
                {
                    thinkingBudget = thinkingBudget.Value
                }
            };
        }
        else
        {
            genConfig = new
            {
                responseMimeType = "application/json",
                temperature = 0.2
            };
        }

        var requestBody = new
        {
            systemInstruction = new
            {
                parts = new object[]
                {
                    new { text = systemPrompt }
                }
            },
            contents = new object[]
            {
                new
                {
                    role = "user",
                    parts = new object[]
                    {
                        new { text = userPrompt }
                    }
                }
            },
            generationConfig = genConfig
        };

        var jsonPayload = JsonSerializer.Serialize(requestBody);
        using var content = new StringContent(jsonPayload, Encoding.UTF8, "application/json");
        var sw = Stopwatch.StartNew();
        _logger.LogInformation("Calling Gemini AI Provider ({Model}). Payload: {SizeKB} KB. HttpClient Timeout: {TimeoutSec}s...",
            model, (jsonPayload.Length / 1024.0).ToString("F2"), _httpClient.Timeout.TotalSeconds);

        HttpResponseMessage response;
        string responseString;

        try
        {
            response = await _httpClient.PostAsync(endpoint, content, cancellationToken);
            responseString = await response.Content.ReadAsStringAsync(cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            sw.Stop();
            _logger.LogWarning("Gemini AI request ({Model}) was cancelled by the caller/client after {ElapsedMs}ms ({ElapsedSec}s).",
                model, sw.ElapsedMilliseconds, (sw.ElapsedMilliseconds / 1000.0).ToString("F2"));
            throw;
        }
        catch (OperationCanceledException ex)
        {
            sw.Stop();
            _logger.LogError(ex, "Gemini AI request ({Model}) timed out after {ElapsedMs}ms ({ElapsedSec}s). HttpClient Timeout is configured to {TimeoutSec}s.",
                model, sw.ElapsedMilliseconds, (sw.ElapsedMilliseconds / 1000.0).ToString("F2"), _httpClient.Timeout.TotalSeconds);
            throw new TimeoutException($"Gemini AI request timed out after {sw.Elapsed.TotalSeconds:F1}s while waiting for {model} to complete generation. Please try again.");
        }
        catch (HttpRequestException ex)
        {
            sw.Stop();
            _logger.LogError(ex, "Gemini AI HTTP request ({Model}) failed after {ElapsedMs}ms: {Message} (StatusCode: {StatusCode})",
                model, sw.ElapsedMilliseconds, ex.Message, ex.StatusCode);
            throw;
        }

        sw.Stop();
        _logger.LogInformation("Gemini AI Provider ({Model}) responded with HTTP {StatusCode} in {ElapsedMs}ms ({ElapsedSec}s). Response size: {SizeKB} KB",
            model, (int)response.StatusCode, sw.ElapsedMilliseconds, (sw.ElapsedMilliseconds / 1000.0).ToString("F2"), (responseString.Length / 1024.0).ToString("F2"));

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogError("Gemini API returned HTTP {StatusCode}: {Response}", response.StatusCode, responseString);
                throw new HttpRequestException($"AI Provider HTTP error ({response.StatusCode}): {responseString}");
            }
        }

        using var doc = JsonDocument.Parse(responseString);
        var root = doc.RootElement;

        if (root.TryGetProperty("usageMetadata", out var usageElem))
        {
            var promptTokens = usageElem.TryGetProperty("promptTokenCount", out var pt) ? pt.GetInt32() : 0;
            var candidatesTokens = usageElem.TryGetProperty("candidatesTokenCount", out var ct) ? ct.GetInt32() : 0;
            var thoughtsTokens = usageElem.TryGetProperty("thoughtsTokenCount", out var tht) ? tht.GetInt32() : 0;
            var totalTokens = usageElem.TryGetProperty("totalTokenCount", out var tt) ? tt.GetInt32() : 0;

            LastUsage = new GeminiUsageMetadata
            {
                PromptTokens = promptTokens,
                CandidatesTokens = candidatesTokens,
                ThoughtsTokens = thoughtsTokens,
                TotalTokens = totalTokens
            };

            _logger.LogInformation("Gemini Token Usage ({Model}): Prompt={Prompt}, Output={Output}, Thinking={Thinking}, Total={Total}",
                model, promptTokens, candidatesTokens, thoughtsTokens, totalTokens);
        }

        if (root.TryGetProperty("candidates", out var candidates) &&
            candidates.GetArrayLength() > 0 &&
            candidates[0].TryGetProperty("content", out var contentElem) &&
            contentElem.TryGetProperty("parts", out var parts))
        {
            // Iterate through parts to find the appropriate non-thought text part
            string? chosenText = null;

            foreach (var part in parts.EnumerateArray())
            {
                // Check if this part is a thought / thinking part
                bool isThought = false;
                if (part.TryGetProperty("thought", out var thoughtElem))
                {
                    if (thoughtElem.ValueKind == JsonValueKind.True)
                    {
                        isThought = true;
                    }
                    else if (thoughtElem.ValueKind == JsonValueKind.String &&
                             bool.TryParse(thoughtElem.GetString(), out var b) && b)
                    {
                        isThought = true;
                    }
                }

                if (!isThought && part.TryGetProperty("text", out var textElem))
                {
                    var text = textElem.GetString();
                    if (!string.IsNullOrWhiteSpace(text))
                    {
                        chosenText = text;
                    }
                }
            }

            // Fallback: If no non-thought part found but at least one part has text, use first part's text
            if (string.IsNullOrEmpty(chosenText) && parts.GetArrayLength() > 0 && parts[0].TryGetProperty("text", out var fallbackTextElem))
            {
                chosenText = fallbackTextElem.GetString();
            }

            if (!string.IsNullOrEmpty(chosenText))
            {
                return CleanJsonMarkdown(chosenText);
            }
        }

        throw new InvalidOperationException("Gemini returned a response without valid candidate text.");
    }

    private static string CleanJsonMarkdown(string text)
    {
        var trimmed = text.Trim();
        if (trimmed.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed.Substring(7);
        }
        else if (trimmed.StartsWith("```"))
        {
            trimmed = trimmed.Substring(3);
        }

        if (trimmed.EndsWith("```"))
        {
            trimmed = trimmed.Substring(0, trimmed.Length - 3);
        }

        return trimmed.Trim();
    }
}
