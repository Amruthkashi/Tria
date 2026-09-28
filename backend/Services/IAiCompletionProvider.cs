namespace backend.Services;

public class GeminiUsageMetadata
{
    public int PromptTokens { get; set; }
    public int CandidatesTokens { get; set; }
    public int ThoughtsTokens { get; set; }
    public int TotalTokens { get; set; }
}

public interface IAiCompletionProvider
{
    /// <summary>
    /// Indicates whether the AI provider is properly configured with an API key and credentials on the server.
    /// </summary>
    bool IsConfigured { get; }

    /// <summary>
    /// Friendly name of the active provider (e.g. "Google Gemini", "OpenAI").
    /// </summary>
    string ProviderName { get; }

    /// <summary>
    /// Token usage metadata from the most recent completion call, if available.
    /// </summary>
    GeminiUsageMetadata? LastUsage { get; }

    /// <summary>
    /// Sends the prompt to the server-side AI provider and returns the raw completion text.
    /// </summary>
    Task<string> GenerateCompletionAsync(string systemPrompt, string userPrompt, CancellationToken cancellationToken = default);
}
