namespace backend.Services;

/// <summary>
/// Specialized Semi-AI provider interface extending the shared IAiCompletionProvider.
/// Preserved for 100% backward compatibility with existing Semi-AI services.
/// </summary>
public interface ISemiAiProvider : IAiCompletionProvider
{
}
