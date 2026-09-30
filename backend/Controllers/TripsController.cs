using System.Security.Claims;
using backend.Models.Dtos;
using backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TripsController : ControllerBase
{
    private readonly ITripService _tripService;
    private readonly ITripMemberService _tripMemberService;
    private readonly IGroupMessageService _groupMessageService;
    private readonly ISemiAiPlanningService _semiAiPlanningService;
    private readonly IAiModePlanningService _aiModePlanningService;
    private readonly IAiModeRefinementService _aiModeRefinementService;
    private readonly IManualModeValidationService _manualModeValidationService;
    private readonly IRoadRoutingService _roadRoutingService;
    private readonly ITripLocationService _tripLocationService;
    private readonly IPlaceDiscoveryService _placeDiscoveryService;
    private readonly IContextualItineraryAiService _contextualAiService;
    private readonly backend.Data.AppDbContext _db;
    private readonly ILogger<TripsController> _logger;
    private static readonly System.Text.Json.JsonSerializerOptions s_jsonCamelCase = new()
    {
        PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public TripsController(
        ITripService tripService,
        ITripMemberService tripMemberService,
        IGroupMessageService groupMessageService,
        ISemiAiPlanningService semiAiPlanningService,
        IAiModePlanningService aiModePlanningService,
        IAiModeRefinementService aiModeRefinementService,
        IManualModeValidationService manualModeValidationService,
        IRoadRoutingService roadRoutingService,
        ITripLocationService tripLocationService,
        IPlaceDiscoveryService placeDiscoveryService,
        IContextualItineraryAiService contextualAiService,
        backend.Data.AppDbContext db,
        ILogger<TripsController> logger)
    {
        _tripService = tripService;
        _tripMemberService = tripMemberService;
        _groupMessageService = groupMessageService;
        _semiAiPlanningService = semiAiPlanningService;
        _aiModePlanningService = aiModePlanningService;
        _aiModeRefinementService = aiModeRefinementService;
        _manualModeValidationService = manualModeValidationService;
        _roadRoutingService = roadRoutingService;
        _tripLocationService = tripLocationService;
        _placeDiscoveryService = placeDiscoveryService;
        _contextualAiService = contextualAiService;
        _db = db;
        _logger = logger;
    }

    /// <summary>
    /// POST /api/trips
    /// Creates a new draft trip owned by the authenticated Supabase user.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(TripResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Create([FromBody] CreateTripRequest request, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var createdTrip = await _tripService.CreateTripAsync(userId.Value, request, cancellationToken);
            return CreatedAtAction(nameof(GetById), new { id = createdTrip.Id }, createdTrip);
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Invalid trip creation request: {Message}", ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("Trip creation precondition failed: {Message}", ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error creating trip for User {UserId}", userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while creating the trip." });
        }
    }

    /// <summary>
    /// GET /api/trips
    /// Retrieves all trips owned by the authenticated Supabase user.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<TripResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var trips = await _tripService.GetUserTripsAsync(userId.Value, cancellationToken);
            return Ok(trips);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving trips for User {UserId}", userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while retrieving trips." });
        }
    }

    /// <summary>
    /// GET /api/trips/published
    /// Public discovery endpoint for Normal Users to browse Published/Active travel packages.
    /// Supports optional keyword search and category slug filtering.
    /// </summary>
    [HttpGet("published")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(IReadOnlyList<PublishedPackageResponse>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPublishedPackages(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] Guid? userId,
        CancellationToken cancellationToken)
    {
        try
        {
            var requestingUserId = userId ?? GetAuthenticatedUserId();
            var packages = await _tripService.GetPublishedPackagesAsync(search, category, requestingUserId, cancellationToken);
            return Ok(packages);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving published packages");
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while retrieving published packages." });
        }
    }

    /// <summary>
    /// GET /api/trips/published/{id}
    /// Public details endpoint for Normal Users to inspect a published package.
    /// Strictly excludes private Agent details, owner information, and group member data.
    /// </summary>
    [HttpGet("published/{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PublishedPackageResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPublishedPackageById(
        Guid id,
        [FromQuery] Guid? userId,
        CancellationToken cancellationToken)
    {
        try
        {
            var requestingUserId = userId ?? GetAuthenticatedUserId();
            var package = await _tripService.GetPublishedPackageByIdAsync(id, requestingUserId, cancellationToken);
            if (package == null)
            {
                return NotFound(new { error = "Published package not found." });
            }

            return Ok(package);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving published package {TripId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while retrieving published package." });
        }
    }

    /// <summary>
    /// GET /api/trips/{id}
    /// Retrieves a single trip by ID if owned by the authenticated Supabase user.
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(TripResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var trip = await _tripService.GetTripByIdAsync(id, userId.Value, cancellationToken);
            if (trip == null)
            {
                return NotFound(new { error = "Trip not found." });
            }

            return Ok(trip);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving Trip {TripId} for User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while retrieving the trip." });
        }
    }

    /// <summary>
    /// PUT /api/trips/{id}
    /// Updates an existing trip owned by the authenticated Supabase user.
    /// </summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(TripResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateTripRequest request, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var updatedTrip = await _tripService.UpdateTripAsync(id, userId.Value, request, cancellationToken);
            if (updatedTrip == null)
            {
                return NotFound(new { error = "Trip not found." });
            }

            return Ok(updatedTrip);
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("Unauthorized attempt to update Trip {TripId} by User {UserId}: {Message}", id, userId, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Invalid trip update request for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error updating Trip {TripId} for User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while updating the trip." });
        }
    }

    /// <summary>
    /// DELETE /api/trips/{id}
    /// Deletes an existing trip owned by the authenticated Supabase user.
    /// </summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var deleted = await _tripService.DeleteTripAsync(id, userId.Value, cancellationToken);
            if (!deleted)
            {
                return NotFound(new { error = "Trip not found." });
            }

            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("Unauthorized attempt to delete Trip {TripId} by User {UserId}: {Message}", id, userId, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error deleting Trip {TripId} for User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An error occurred while deleting the trip." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/semi-ai/generate
    /// Generates and persists a draft AI itinerary using user-selected places and trip context.
    /// </summary>
    [HttpPost("{id:guid}/semi-ai/generate")]
    [ProducesResponseType(typeof(SemiAiGenerationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> GenerateSemiAiItinerary(
        Guid id,
        [FromBody] SemiAiGenerationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var trip = await _db.Trips.FindAsync(new object[] { id }, cancellationToken);
        if (trip == null)
        {
            return NotFound(new { error = $"Trip {id} not found." });
        }

        if (trip.OwnerId != userId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "You do not have permission to modify this trip." });
        }

        try
        {
            var response = await _semiAiPlanningService.GenerateItineraryAsync(trip, request, cancellationToken);

            // Persist generated itinerary as Draft to database
            trip.ItineraryData = System.Text.Json.JsonDocument.Parse(System.Text.Json.JsonSerializer.Serialize(response, s_jsonCamelCase));
            trip.Status = "Draft";
            trip.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(cancellationToken);

            _logger.LogInformation("Successfully generated and persisted Semi-AI itinerary for Trip {TripId}", id);
            return Ok(response);
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("Semi-AI service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during Semi-AI generation for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("Semi-AI generation precondition failed for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error generating Semi-AI itinerary for Trip {TripId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred during AI itinerary generation." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/ai-mode/generate
    /// Generates and persists a draft AI itinerary using conversational trip profile preferences and real place discovery.
    /// </summary>
    [HttpPost("{id:guid}/ai-mode/generate")]
    [ProducesResponseType(typeof(SemiAiGenerationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> GenerateAiModeItinerary(
        Guid id,
        [FromBody] AiModeGenerationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var trip = await _db.Trips.FindAsync(new object[] { id }, cancellationToken);
        if (trip == null)
        {
            return NotFound(new { error = $"Trip {id} not found." });
        }

        if (trip.OwnerId != userId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "You do not have permission to modify this trip." });
        }

        try
        {
            var response = await _aiModePlanningService.GenerateItineraryAsync(trip, request, cancellationToken);

            // Persist generated itinerary as Draft to database
            trip.ItineraryData = System.Text.Json.JsonDocument.Parse(System.Text.Json.JsonSerializer.Serialize(response, s_jsonCamelCase));
            trip.Status = "Draft";
            trip.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(cancellationToken);

            _logger.LogInformation("Successfully generated and persisted AI Mode itinerary for Trip {TripId}", id);
            return Ok(response);
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("AI Mode service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during AI Mode generation for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("AI Mode generation precondition failed for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error generating AI Mode itinerary for Trip {TripId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred during AI itinerary generation." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/ai-mode/refine
    /// Intelligently refines an existing AI Mode draft itinerary using conversational requests.
    /// </summary>
    [HttpPost("{id:guid}/ai-mode/refine")]
    [ProducesResponseType(typeof(AiModeRefineResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> RefineAiModeItinerary(
        Guid id,
        [FromBody] AiModeRefineRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var trip = await _db.Trips.FindAsync(new object[] { id }, cancellationToken);
        if (trip == null)
        {
            return NotFound(new { error = $"Trip {id} not found." });
        }

        if (trip.OwnerId != userId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "You do not have permission to modify this trip." });
        }

        if (!trip.Status.Equals("Draft", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { error = "Only draft itineraries can be refined." });
        }

        try
        {
            var response = await _aiModeRefinementService.RefineItineraryAsync(trip, request, cancellationToken);
            return Ok(response);
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("AI Mode refinement service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during AI Mode refinement for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("AI Mode refinement precondition failed for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error refining AI Mode itinerary for Trip {TripId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred during AI itinerary refinement." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/manual-mode/validate
    /// Validates a manually-planned itinerary using AI and returns structured issues.
    /// The itinerary is never modified — validation only.
    /// </summary>
    [HttpPost("{id:guid}/manual-mode/validate")]
    [ProducesResponseType(typeof(ManualModeValidationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status500InternalServerError)]
    public async Task<IActionResult> ValidateManualItinerary(
        Guid id,
        [FromBody] ManualModeValidationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var trip = await _db.Trips.FindAsync(new object[] { id }, cancellationToken);
        if (trip == null)
        {
            return NotFound(new { error = $"Trip {id} not found." });
        }

        if (trip.OwnerId != userId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "You do not have permission to validate this trip." });
        }

        if (request == null || request.Days == null || request.Days.Count == 0)
        {
            return BadRequest(new { error = "At least one day with activities is required for validation." });
        }

        try
        {
            var result = await _manualModeValidationService.ValidateAsync(request, cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("not configured", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("Manual Mode validation service unavailable: {Message}", ex.Message);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = ex.Message });
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Validation error during Manual Mode validation for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error during Manual Mode AI validation for Trip {TripId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred during itinerary validation." });
        }
    }

    /// <summary>
    /// GET /api/trips/{id}/members
    /// Retrieves all members belonging to the package trip group if owned by the authenticated user.
    /// </summary>
    [HttpGet("{id:guid}/members")]
    [ProducesResponseType(typeof(IReadOnlyList<TripMemberDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMembers(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var members = await _tripMemberService.GetTripMembersAsync(id, userId.Value, cancellationToken);
            return Ok(members);
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found when querying members: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to view members for Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving members for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while retrieving members." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/join
    /// Joins the authenticated user into a Published or Active trip package group.
    /// Request body does not accept or trust any UserId; user identity is derived strictly from the authenticated JWT.
    /// </summary>
    [HttpPost("{id:guid}/join")]
    [ProducesResponseType(typeof(JoinTripResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> JoinTrip(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var userEmail = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email");
        var userFullName = User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue("name") ?? User.FindFirstValue("full_name");

        try
        {
            var result = await _tripMemberService.JoinTripAsync(id, userId.Value, userEmail, userFullName, cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found when joining: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("Cannot join Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error joining Trip {TripId} for User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while joining the trip." });
        }
    }

    /// <summary>
    /// POST /api/trips/join-by-code
    /// Joins the authenticated user into a Published or Active trip package group using its 6-digit numeric Join Code.
    /// User identity is derived strictly from the authenticated JWT.
    /// </summary>
    [HttpPost("join-by-code")]
    [ProducesResponseType(typeof(JoinTripResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> JoinTripByCode([FromBody] JoinTripByCodeRequest request, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        var normalizedCode = request?.Code?.Trim();
        if (string.IsNullOrEmpty(normalizedCode) || normalizedCode.Length != 6 || !normalizedCode.All(char.IsDigit))
        {
            return BadRequest(new { error = "Join code must be exactly 6 numeric digits." });
        }

        var userEmail = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email");
        var userFullName = User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue("name") ?? User.FindFirstValue("full_name");

        try
        {
            var result = await _tripMemberService.JoinTripByCodeAsync(normalizedCode, userId.Value, userEmail, userFullName, cancellationToken);
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip with join code '{Code}' not found: {Message}", normalizedCode, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning("Cannot join trip with join code '{Code}': {Message}", normalizedCode, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error joining Trip with code '{Code}' for User {UserId}", normalizedCode, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while joining the trip." });
        }
    }


    /// <summary>
    /// GET /api/trips/{id}/messages
    /// Retrieves all group messages for a package trip if owned by the authenticated user.
    /// </summary>
    [HttpGet("{id:guid}/messages")]
    [ProducesResponseType(typeof(IReadOnlyList<GroupMessageDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMessages(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var messages = await _groupMessageService.GetTripMessagesAsync(id, userId.Value, cancellationToken);
            return Ok(messages);
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found when querying messages: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to view messages for Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving messages for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while retrieving messages." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/messages
    /// Sends a new group message in a package trip from the authenticated owner.
    /// </summary>
    [HttpPost("{id:guid}/messages")]
    [ProducesResponseType(typeof(GroupMessageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SendMessage(Guid id, [FromBody] CreateGroupMessageRequest request, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        if (request == null || string.IsNullOrWhiteSpace(request.Text))
        {
            return BadRequest(new { error = "Message text cannot be empty or whitespace." });
        }

        try
        {
            var message = await _groupMessageService.CreateMessageAsync(id, userId.Value, request.Text, cancellationToken);
            return StatusCode(StatusCodes.Status201Created, message);
        }
        catch (ArgumentException ex)
        {
            _logger.LogWarning("Invalid message payload for Trip {TripId}: {Message}", id, ex.Message);
            return BadRequest(new { error = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found when sending message: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to send message for Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error sending message for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while sending message." });
        }
    }

    /// <summary>
    /// POST /api/trips/{id}/location
    /// Saves or updates the authenticated member's current location for this trip.
    /// Identity is strictly derived from the authenticated JWT; never accepts UserId from client.
    /// </summary>
    [HttpPost("{id:guid}/location")]
    [ProducesResponseType(typeof(TripMemberLocationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateLocation(Guid id, [FromBody] UpdateTripLocationRequest request, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        if (request == null)
        {
            return BadRequest(new { error = "Location request body is required." });
        }

        if (request.Latitude < -90.0 || request.Latitude > 90.0 || request.Longitude < -180.0 || request.Longitude > 180.0)
        {
            return BadRequest(new { error = "Invalid coordinates. Latitude must be between -90 and 90, Longitude between -180 and 180." });
        }

        try
        {
            var result = await _tripLocationService.UpdateLocationAsync(id, userId.Value, request.Latitude, request.Longitude, cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found while updating location: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to share location in Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error updating location for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while updating location." });
        }
    }

    /// <summary>
    /// GET /api/trips/{id}/locations
    /// Retrieves all last shared locations for members of this trip.
    /// Strictly authorized for the trip owner and confirmed trip members.
    /// </summary>
    [HttpGet("{id:guid}/locations")]
    [ProducesResponseType(typeof(IReadOnlyList<TripMemberLocationDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetLocations(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var locations = await _tripLocationService.GetTripLocationsAsync(id, userId.Value, cancellationToken);
            return Ok(locations);
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found while retrieving locations: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to view locations for Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error retrieving locations for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while retrieving locations." });
        }
    }

    /// <summary>
    /// DELETE /api/trips/{id}/location
    /// Stops location sharing for the authenticated member by removing their location record from this trip.
    /// </summary>
    [HttpDelete("{id:guid}/location")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StopSharingLocation(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetAuthenticatedUserId();
        if (userId == null)
        {
            return Unauthorized(new { error = "Invalid or missing authenticated user token." });
        }

        try
        {
            var stopped = await _tripLocationService.StopSharingLocationAsync(id, userId.Value, cancellationToken);
            return Ok(new { success = true, stopped, message = "Location sharing stopped." });
        }
        catch (KeyNotFoundException ex)
        {
            _logger.LogWarning("Trip {TripId} not found while stopping location sharing: {Message}", id, ex.Message);
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            _logger.LogWarning("User {UserId} unauthorized to stop sharing location for Trip {TripId}: {Message}", userId, id, ex.Message);
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error stopping location sharing for Trip {TripId} by User {UserId}", id, userId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { error = "An unexpected error occurred while stopping location sharing." });
        }
    }

    /// <summary>
    /// POST /api/trips/routing/batch
    /// Computes road route distances and durations for a batch of coordinate pairs.
    /// Uses real Google Routes data with memory caching, and clearly flagged estimates on fallback.
    /// </summary>
    [HttpPost("routing/batch")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(RoutingBatchResultDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ComputeBatchRoutes(
        [FromBody] List<RouteLegDto> legs,
        CancellationToken cancellationToken)
    {
        if (legs == null || legs.Count == 0)
        {
            return Ok(new RoutingBatchResultDto());
        }

        var result = await _roadRoutingService.ComputeBatchRoutesAsync(legs, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// GET /api/trips/places/discover
    /// Discovers a rich pool of verified, categorized places for Semi-AI and Manual Mode.
    /// Free public endpoint (AllowAnonymous).
    /// </summary>
    [HttpGet("places/discover")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<DiscoveredPlaceDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> DiscoverPlaces(
        [FromQuery] string destination,
        [FromQuery] int numberOfDays = 3,
        [FromQuery] string? category = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(destination))
        {
            return BadRequest(new { message = "Destination parameter is required." });
        }

        try
        {
            var places = await _placeDiscoveryService.DiscoverPlacesForExploreAsync(
                destination,
                numberOfDays,
                category,
                cancellationToken);

            return Ok(places);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to discover places for destination '{Destination}'", destination);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to discover places." });
        }
    }

    /// <summary>
    /// GET /api/trips/places/photo
    /// Serves or redirects to a Google Places (New) photo resource URL using server-side credentials.
    /// Emits HTTP 302 Temporary Redirect to the public Google CDN URI without exposing the API key.
    /// </summary>
    [HttpGet("places/photo")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPlacePhoto(
        [FromQuery] string name,
        [FromQuery] int maxHeight = 600,
        [FromQuery] int maxWidth = 800,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(name) || !name.StartsWith("places/", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Invalid photo resource name." });
        }

        try
        {
            var photoUri = await _placeDiscoveryService.GetGooglePlacePhotoUriAsync(
                name, maxHeight, maxWidth, cancellationToken);

            if (string.IsNullOrWhiteSpace(photoUri))
            {
                return NotFound(new { message = "Photo not found or inaccessible." });
            }

            return Redirect(photoUri);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to resolve photo for resource {Name}", name);
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Failed to retrieve photo." });
        }
    }

    /// <summary>
    /// GET /api/trips/places/autocomplete/destinations
    /// Autocompletes destination city/country suggestions using Google Places API (New) server-side.
    /// </summary>
    [HttpGet("places/autocomplete/destinations")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<DestinationAutocompleteResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> AutocompleteDestinations(
        [FromQuery] string input,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(input) || input.Trim().Length < 2)
        {
            return Ok(new List<DestinationAutocompleteResultDto>());
        }

        try
        {
            var results = await _placeDiscoveryService.AutocompleteDestinationsAsync(input.Trim(), cancellationToken);
            return Ok(results);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to autocomplete destinations for input '{Input}'", input);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to autocomplete destinations." });
        }
    }

    /// <summary>
    /// GET /api/trips/places/autocomplete/hotels
    /// Searches and autocompletes hotels using Google Places API (New) server-side.
    /// </summary>
    [HttpGet("places/autocomplete/hotels")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(List<HotelSearchResultDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SearchHotels(
        [FromQuery] string query,
        [FromQuery] string? destination = null,
        [FromQuery] int count = 10,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(query))
        {
            return Ok(new List<HotelSearchResultDto>());
        }

        try
        {
            var results = await _placeDiscoveryService.SearchHotelsAsync(query.Trim(), destination?.Trim(), count, cancellationToken);
            return Ok(results);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to search hotels for query '{Query}' in '{Destination}'", query, destination);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to search hotels." });
        }
    }

    /// <summary>
    /// POST /api/trips/contextual-ai/activity
    /// Processes a contextual natural-language edit or alternative request for a specific itinerary activity.
    /// </summary>
    [HttpPost("contextual-ai/activity")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ContextualActivityAiResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ContextualActivityAi(
        [FromBody] ContextualActivityAiRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.SelectedActivity))
        {
            return BadRequest(new { message = "Selected activity information is required." });
        }

        try
        {
            var response = await _contextualAiService.ProcessContextualRequestAsync(request, cancellationToken);
            return Ok(response);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to process contextual AI request for activity '{Activity}'", request.SelectedActivity);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to process contextual AI request." });
        }
    }

    /// <summary>
    /// POST /api/trips/contextual-ai/replace-activity
    /// Replaces the selected itinerary activity with a verified discovered place and recalculates
    /// the affected day's timeline.
    /// </summary>
    [HttpPost("contextual-ai/replace-activity")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ContextualActivityReplaceResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ReplaceContextualActivity(
        [FromBody] ContextualActivityReplaceRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.TargetActivityId))
        {
            return BadRequest(new { message = "Target activity is required." });
        }

        var isReplace = string.IsNullOrWhiteSpace(request.ActionType) ||
                        string.Equals(request.ActionType, "replace", StringComparison.OrdinalIgnoreCase);
        if (isReplace && request.ReplacementPlace == null)
        {
            return BadRequest(new { message = "Replacement place is required for replacement action." });
        }

        try
        {
            var response = await _contextualAiService.ReplaceActivityAsync(request, cancellationToken);
            return Ok(response);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to replace contextual activity '{Activity}'", request.TargetActivityId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to replace activity." });
        }
    }

    /// <summary>
    /// POST /api/trips/contextual-ai/undo
    /// Restores the complete day's activities from an authoritative server-persisted undo snapshot.
    /// Does not accept client-supplied activity data.
    /// </summary>
    [HttpPost("contextual-ai/undo")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ContextualActivityUndoResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UndoContextualActivity(
        [FromBody] ContextualActivityUndoRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.UndoSnapshotId))
        {
            return BadRequest(new { message = "UndoSnapshotId is required." });
        }

        try
        {
            var response = await _contextualAiService.UndoActivityChangeAsync(request, cancellationToken);
            if (!response.Success)
            {
                return BadRequest(response);
            }
            return Ok(response);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to undo contextual activity change for snapshot '{SnapshotId}'", request.UndoSnapshotId);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "Failed to undo activity change." });
        }
    }

    /// <summary>
    /// Extracts the Supabase User UUID strictly from the authenticated JWT "sub" claim.
    /// </summary>
    private Guid? GetAuthenticatedUserId()
    {
        var sub = User.FindFirstValue(ClaimTypes.NameIdentifier)
               ?? User.FindFirstValue("sub");

        return Guid.TryParse(sub, out var userId) ? userId : null;
    }
}
