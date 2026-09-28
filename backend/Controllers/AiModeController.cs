using System.Security.Claims;
using backend.Models.Dtos;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/ai-mode")]
[Authorize]
public class AiModeController : ControllerBase
{
    private readonly IAiModeChatService _chatService;
    private readonly ILogger<AiModeController> _logger;

    public AiModeController(
        IAiModeChatService chatService,
        ILogger<AiModeController> logger)
    {
        _chatService = chatService;
        _logger = logger;
    }

    /// <summary>
    /// POST /api/ai-mode/chat
    /// Interactive multi-turn conversational AI travel planning intake.
    /// Extracts structured travel profile, suggests verified destinations/places, and calculates readiness.
    /// </summary>
    [HttpPost("chat")]
    [ProducesResponseType(typeof(AiModeChatResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChatAsync(
        [FromBody] AiModeChatRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetUserId(out var userId))
        {
            return Unauthorized(new { message = "Valid authentication token required." });
        }

        if (string.IsNullOrWhiteSpace(request?.Message))
        {
            return BadRequest(new { message = "User message cannot be empty." });
        }

        try
        {
            var response = await _chatService.ProcessChatTurnAsync(request, cancellationToken);
            return Ok(response);
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Invalid AI Mode chat request: {Message}", ex.Message);
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to process AI Mode chat turn for User {UserId}", userId);
            return StatusCode(500, new { message = "An error occurred while processing your travel request." });
        }
    }

    private bool TryGetUserId(out Guid userId)
    {
        userId = Guid.Empty;
        var sub = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value;

        return Guid.TryParse(sub, out userId);
    }
}
