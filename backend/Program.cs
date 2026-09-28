using System.Security.Claims;
using System.Text;
using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// 1. Resolve PostgreSQL connection string from Configuration (appsettings + User Secrets + Env Vars)
var rawConnectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Host=localhost;Port=5432;Database=TRIA;Username=postgres;";

var connectionStringBuilder = new NpgsqlConnectionStringBuilder(rawConnectionString);

// Read database password securely from User Secrets ("DbPassword" or "Postgres:Password") or environment variable
var dbPassword = builder.Configuration["DbPassword"]
    ?? builder.Configuration["Postgres:Password"]
    ?? Environment.GetEnvironmentVariable("PGPASSWORD");

if (!string.IsNullOrWhiteSpace(dbPassword) && string.IsNullOrWhiteSpace(connectionStringBuilder.Password))
{
    connectionStringBuilder.Password = dbPassword;
}

// 2. Register EF Core AppDbContext with Npgsql provider
builder.Services.AddDbContext<AppDbContext>(options =>
{
    options.UseNpgsql(connectionStringBuilder.ConnectionString);
    options.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
});

// 3. Register Domain Services & Controllers
builder.Services.AddMemoryCache();
builder.Services.AddScoped<ITripService, TripService>();
builder.Services.AddScoped<ITripMemberService, TripMemberService>();
builder.Services.AddScoped<IGroupMessageService, GroupMessageService>();
builder.Services.AddScoped<ITripLocationService, TripLocationService>();
builder.Services.AddHttpClient<GeminiSemiAiProvider>(client =>
{
    // Configure explicit 120s timeout to comfortably accommodate full multi-day Gemini generations and validations
    client.Timeout = TimeSpan.FromSeconds(120);
});
builder.Services.AddScoped<ISemiAiProvider>(sp => sp.GetRequiredService<GeminiSemiAiProvider>());
builder.Services.AddScoped<IAiCompletionProvider>(sp => sp.GetRequiredService<GeminiSemiAiProvider>());
builder.Services.AddScoped<SemiAiPromptBuilder>();
builder.Services.AddScoped<ISemiAiPlanningService, SemiAiPlanningService>();

// AI Mode Services
builder.Services.AddHttpClient<IPlaceDiscoveryService, PlaceDiscoveryService>();
builder.Services.AddHttpClient<IRoadRoutingService, RoadRoutingService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(5);
});
builder.Services.AddScoped<AiModePromptBuilder>();
builder.Services.AddScoped<IAiModePlanningService, AiModePlanningService>();
builder.Services.AddScoped<AiModeRefinementPromptBuilder>();
builder.Services.AddScoped<IAiModeRefinementService, AiModeRefinementService>();
builder.Services.AddScoped<AiModeChatPromptBuilder>();
builder.Services.AddScoped<IAiModeChatService, AiModeChatService>();

// Manual Mode Validation Service (reuses existing IAiCompletionProvider — no extra Gemini config needed)
builder.Services.AddScoped<IManualModeValidationService, ManualModeValidationService>();

// Final Itinerary Day Validation Service
builder.Services.AddScoped<IFinalItineraryDayValidationService, FinalItineraryDayValidationService>();

// Contextual Itinerary Activity AI Editing Service (Phase 2)
builder.Services.AddScoped<IContextualItineraryAiService, ContextualItineraryAiService>();

builder.Services.AddControllers();

// 4. Configure Supabase JWT Bearer Authentication
var supabaseUrl = builder.Configuration["Supabase:Url"] ?? "https://wbdrqiklwobdlcfushqh.supabase.co";
var supabaseIssuer = $"{supabaseUrl.TrimEnd('/')}/auth/v1";

// Read Supabase JWT Secret securely from User Secrets or environment variable
var supabaseJwtSecret = builder.Configuration["Supabase:JwtSecret"]
    ?? Environment.GetEnvironmentVariable("SUPABASE_JWT_SECRET");

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.Authority = supabaseIssuer;
    options.Audience = "authenticated";
    options.RequireHttpsMetadata = true;

    var tokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = supabaseIssuer,
        ValidateAudience = true,
        ValidAudience = "authenticated",
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromMinutes(2),
        NameClaimType = "sub",
        RoleClaimType = "role"
    };

    // If symmetric JWT Secret is provided (standard Supabase HS256)
    if (!string.IsNullOrWhiteSpace(supabaseJwtSecret))
    {
        tokenValidationParameters.ValidateIssuerSigningKey = true;
        tokenValidationParameters.IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(supabaseJwtSecret));
    }

    options.TokenValidationParameters = tokenValidationParameters;
});

builder.Services.AddAuthorization();

// 5. Configure CORS for mobile / local network development
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

// 6. Add OpenAPI services
builder.Services.AddOpenApi();

var app = builder.Build();

// Development-only AI Mode external API diagnostic CLI runner
if (args.Contains("--diagnostic") || args.Contains("--diagnostics"))
{
    var runner = new AiModeDiagnosticsRunner(app.Configuration);
    var exitCode = await runner.RunAndPrintAsync();
    Environment.Exit(exitCode);
    return;
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseHttpsRedirection();
}

app.UseCors("AllowAll");

// 7. Authentication & Authorization Middleware
app.UseAuthentication();
app.UseAuthorization();

// 7. Map Controllers & Minimal Endpoints
app.MapControllers();

// Diagnostic database connection check endpoint
app.MapGet("/api/health/db", async (AppDbContext db) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync();
        return Results.Ok(new
        {
            status = "Healthy",
            database = "PostgreSQL (TRIA)",
            connected = canConnect,
            timestamp = DateTime.UtcNow
        });
    }
    catch (Exception ex)
    {
        return Results.Problem(
            title: "Database Connection Failed",
            detail: ex.Message,
            statusCode: StatusCodes.Status503ServiceUnavailable
        );
    }
})
.WithName("CheckDbConnection");

// Development-only diagnostic endpoint for AI Mode external APIs
app.MapGet("/api/dev/ai-mode/diagnostics", async (IConfiguration config) =>
{
    var runner = new AiModeDiagnosticsRunner(config);
    var suite = await runner.RunAllAsync();
    return Results.Ok(suite);
})
.WithName("AiModeDiagnostics")
.AllowAnonymous();

// Protected Authentication Test Endpoint (Supabase JWT Validation)
app.MapGet("/api/auth/test", (ClaimsPrincipal user) =>
{
    // Extract Supabase User UUID from the "sub" claim or NameIdentifier
    var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)
              ?? user.FindFirstValue("sub");

    return Results.Ok(new
    {
        authenticated = true,
        userId = userId
    });
})
.RequireAuthorization()
.WithName("TestAuth");

// Protected User Profile Sync Endpoint (Supabase Auth -> PostgreSQL user_profiles)
app.MapPost("/api/auth/sync", async (ClaimsPrincipal user, HttpContext context, AppDbContext db) =>
{
    // 1. Extract Supabase User UUID strictly from the authenticated JWT "sub" claim
    var userIdStr = user.FindFirstValue(ClaimTypes.NameIdentifier)
                 ?? user.FindFirstValue("sub");

    if (string.IsNullOrWhiteSpace(userIdStr) || !Guid.TryParse(userIdStr, out var userId))
    {
        return Results.Unauthorized();
    }

    // Optional request body parsing (resilient to empty or omitted body)
    SyncProfileRequest? request = null;
    if (context.Request.HasJsonContentType())
    {
        try
        {
            request = await context.Request.ReadFromJsonAsync<SyncProfileRequest>();
        }
        catch { /* ignore json parse errors */ }
    }

    // 2. Extract email and optional metadata from claims
    var claimEmail = user.FindFirstValue(ClaimTypes.Email)
                  ?? user.FindFirstValue("email")
                  ?? string.Empty;

    var claimUsername = user.FindFirstValue("username")
                     ?? user.FindFirstValue("preferred_username");

    var claimFullName = user.FindFirstValue("full_name")
                     ?? user.FindFirstValue("name");

    var claimAvatarUrl = user.FindFirstValue("avatar_url")
                      ?? user.FindFirstValue("picture");

    // Check user_metadata JSON claim if present in Supabase token
    var userMetadataClaim = user.FindFirstValue("user_metadata");
    if (!string.IsNullOrWhiteSpace(userMetadataClaim))
    {
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(userMetadataClaim);
            var root = doc.RootElement;
            if (string.IsNullOrWhiteSpace(claimUsername) && root.TryGetProperty("username", out var uProp))
                claimUsername = uProp.GetString();
            if (string.IsNullOrWhiteSpace(claimFullName) && root.TryGetProperty("full_name", out var fnProp))
                claimFullName = fnProp.GetString();
            if (string.IsNullOrWhiteSpace(claimAvatarUrl) && root.TryGetProperty("avatar_url", out var avProp))
                claimAvatarUrl = avProp.GetString();
        }
        catch { /* ignore json parse errors */ }
    }

    // 3. Resolve preferred values (Request body > Claims > Fallback)
    var finalUsername = request?.Username ?? claimUsername;
    var finalFullName = request?.FullName ?? claimFullName;
    var finalAvatarUrl = request?.AvatarUrl ?? claimAvatarUrl;

    // 4. Query PostgreSQL for existing profile
    var profile = await db.UserProfiles.FirstOrDefaultAsync(p => p.Id == userId);

    if (profile != null)
    {
        // Profile exists -> update any newly provided metadata safely
        bool isUpdated = false;

        if (!string.IsNullOrWhiteSpace(claimEmail) && profile.Email != claimEmail)
        {
            profile.Email = claimEmail;
            isUpdated = true;
        }
        if (!string.IsNullOrWhiteSpace(finalUsername) && profile.Username != finalUsername)
        {
            profile.Username = finalUsername;
            isUpdated = true;
        }
        if (!string.IsNullOrWhiteSpace(finalFullName) && profile.FullName != finalFullName)
        {
            profile.FullName = finalFullName;
            isUpdated = true;
        }
        if (!string.IsNullOrWhiteSpace(finalAvatarUrl) && profile.AvatarUrl != finalAvatarUrl)
        {
            profile.AvatarUrl = finalAvatarUrl;
            isUpdated = true;
        }

        if (isUpdated)
        {
            profile.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        return Results.Ok(new UserProfileResponse(
            profile.Id,
            profile.Email,
            profile.Username,
            profile.FullName,
            profile.AvatarUrl,
            profile.CreatedAt,
            profile.UpdatedAt
        ));
    }

    // 5. Create new UserProfile with Supabase UUID as primary key
    var newProfile = new UserProfile
    {
        Id = userId,
        Email = !string.IsNullOrWhiteSpace(claimEmail) ? claimEmail : $"{userId}@auth.supabase",
        Username = finalUsername,
        FullName = finalFullName,
        AvatarUrl = finalAvatarUrl,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };

    db.UserProfiles.Add(newProfile);
    await db.SaveChangesAsync();

    return Results.Ok(new UserProfileResponse(
        newProfile.Id,
        newProfile.Email,
        newProfile.Username,
        newProfile.FullName,
        newProfile.AvatarUrl,
        newProfile.CreatedAt,
        newProfile.UpdatedAt
    ));
})
.RequireAuthorization()
.WithName("SyncUserProfile");

// Apply pending EF Core database migrations and ensure canonical categories exist
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    try
    {
        logger.LogInformation("Applying pending EF Core database migrations...");
        db.Database.Migrate();
        logger.LogInformation("Database migrations successfully applied.");
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Failed to apply database migrations automatically on startup.");
    }
}

app.Run();

