using System.Security.Claims;
using backend.Models.Dtos;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/manual-mode")]
[Authorize]
public class ManualModeController : ControllerBase
{
    private readonly IManualModeValidationService _validationService;
    private readonly ILogger<ManualModeController> _logger;

    public ManualModeController(
        IManualModeValidationService validationService,
        ILogger<ManualModeController> logger)
    {
        _validationService = validationService;
        _logger = logger;
    }

    /// <summary>
    /// POST /api/manual-mode/validate
    /// Validates an unsaved manually-planned travel itinerary using AI.
    /// Does not require a persisted Trip ID or database record.
    /// Requires authenticated Supabase JWT.
    /// </summary>
    [HttpPost("validate")]
    [ProducesResponseType(typeof(ManualModeValidationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> Validate(
        [FromBody] ManualModeValidationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        if (request == null || request.Days == null || request.Days.Count == 0)
        {
            return BadRequest(new { error = "At least one day with activities is required for validation." });
        }

        if (string.IsNullOrWhiteSpace(request.Destination))
        {
            return BadRequest(new { error = "Destination is required for validation." });
        }

        try
        {
            var result = await _validationService.ValidateAsync(request, cancellationToken);
            return Ok(result);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            _logger.LogInformation("Manual Mode validation request was cancelled by client.");
            return StatusCode(499, new { error = "Request was cancelled by client." });
        }
        catch (TimeoutException ex)
        {
            _logger.LogWarning("Manual Mode validation timed out: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status504GatewayTimeout, new { error = ex.Message });
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("Manual Mode validation service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during Manual Mode validation: {Message}", ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error during Manual Mode AI validation");
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred during itinerary validation." });
        }
    }

    /// <summary>
    /// POST /api/manual-mode/fix
    /// Automatically resolves scheduling issues in an unsaved manual itinerary using AI.
    /// Returns the corrected schedule without saving to the database.
    /// Requires authenticated Supabase JWT.
    /// </summary>
    [HttpPost("fix")]
    [ProducesResponseType(typeof(ManualModeFixResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> Fix(
        [FromBody] ManualModeFixRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        if (request == null || request.Days == null || request.Days.Count == 0)
        {
            return BadRequest(new { error = "At least one day with activities is required for fixing." });
        }

        if (string.IsNullOrWhiteSpace(request.Destination))
        {
            return BadRequest(new { error = "Destination is required for fixing." });
        }

        try
        {
            var result = await _validationService.FixAsync(request, cancellationToken);
            return Ok(result);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            _logger.LogInformation("Manual Mode fix request was cancelled by client.");
            return StatusCode(499, new { error = "Request was cancelled by client." });
        }
        catch (TimeoutException ex)
        {
            _logger.LogWarning("Manual Mode fix timed out: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status504GatewayTimeout, new { error = ex.Message });
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("Manual Mode fix service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during Manual Mode fix: {Message}", ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error during Manual Mode AI fix");
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while fixing the itinerary." });
        }
    }

    private Guid? GetAuthenticatedUserId()
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier)
               ?? User.FindFirstValue("sub");

        return Guid.TryParse(sub, out var userId) ? userId : null;
    }
}
