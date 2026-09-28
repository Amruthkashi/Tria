using backend.Models.Dtos;

namespace backend.Services;

public interface IAiModeChatService
{
    Task<AiModeChatResponse> ProcessChatTurnAsync(
        AiModeChatRequest request,
        CancellationToken cancellationToken = default);
}
