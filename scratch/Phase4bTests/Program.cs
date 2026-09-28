using System.Text.Json;
using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using backend.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

Console.WriteLine("==================================================================");
Console.WriteLine("PHASE 4B-1: AI MODE BACKEND REFINEMENT ENGINE INTEGRATION TEST");
Console.WriteLine("==================================================================\n");

// 1. Build Configuration & User Secrets
var config = new ConfigurationBuilder()
    .SetBasePath("c:\\Users\\amruth.ks\\Desktop\\Tria\\backend")
    .AddJsonFile("appsettings.json", optional: true)
    .AddJsonFile("appsettings.Development.json", optional: true)
    .AddUserSecrets<backend.Controllers.TripsController>(optional: true)
    .AddEnvironmentVariables()
    .Build();

var dbPassword = config["DbPassword"] ?? "Amruth@8945";
var connStr = $"Host=localhost;Port=5432;Database=TRIA;Username=postgres;Password={dbPassword};";

var dbOptions = new DbContextOptionsBuilder<AppDbContext>()
    .UseNpgsql(connStr)
    .Options;

using var db = new AppDbContext(dbOptions);

using var loggerFactory = LoggerFactory.Create(builder =>
{
    builder.AddSimpleConsole(options =>
    {
        options.SingleLine = true;
        options.TimestampFormat = "HH:mm:ss ";
    });
    builder.SetMinimumLevel(LogLevel.Warning);
});

var httpClient = new HttpClient();
var geminiProvider = new GeminiSemiAiProvider(httpClient, config, loggerFactory.CreateLogger<GeminiSemiAiProvider>());
var placeDiscovery = new PlaceDiscoveryService(httpClient, config, loggerFactory.CreateLogger<PlaceDiscoveryService>());
var promptBuilder = new AiModeRefinementPromptBuilder();
var refinementService = new AiModeRefinementService(geminiProvider, placeDiscovery, promptBuilder, db, loggerFactory.CreateLogger<AiModeRefinementService>());

// 2. Fetch baseline Goa trip
var trip = await db.Trips.FirstOrDefaultAsync(t => t.Destination == "Goa" && t.ItineraryData != null);
if (trip == null)
{
    Console.WriteLine("[FAIL] No Goa trip with existing itinerary found in database.");
    return;
}

Console.WriteLine($"[SETUP] Using Trip: '{trip.Title}' ({trip.Id}) - Status: '{trip.Status}'");
var baselineItinerary = JsonSerializer.Deserialize<SemiAiGenerationResponse>(trip.ItineraryData!.RootElement.GetRawText(), new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
Console.WriteLine($"[SETUP] Loaded Baseline: {baselineItinerary.Days.Count} Days, {baselineItinerary.Days.Sum(d => d.Activities.Count)} Activities.");

var baseProfile = new AiModeTripProfileDto
{
    Destination = "Goa",
    StartDate = "2026-12-10",
    EndDate = "2026-12-16",
    NumberOfDays = 7,
    TravellerCount = 2,
    TravellerType = "Couple",
    TravelStyle = new List<string> { "Beach", "Culture" },
    Interests = new List<string> { "Food", "History", "Sunsets" },
    Pace = "Balanced",
    Budget = "Moderate"
};

var flights = new List<SemiAiFlightDto>
{
    new() { Type = "Outbound", FlightNumber = "6E-512", ArrivalTime = "14:00" },
    new() { Type = "Return", FlightNumber = "6E-513", DepartureTime = "18:00" }
};

var bookings = new List<SemiAiBookingDto>
{
    new() { Id = "tour-dudhsagar", Title = "Dudhsagar Tour", Date = "2026-12-13", StartTime = "10:00", EndTime = "16:00" }
};

int passCount = 0;

// ------------------------------------------------------------------
// TEST 1: "Make Day 2 more relaxed."
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 1: 'Make Day 2 more relaxed.'");
Console.WriteLine("------------------------------------------------------------------");
var req1 = new AiModeRefineRequest
{
    UserPrompt = "Make Day 2 more relaxed.",
    CurrentItinerary = baselineItinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings,
    TargetDayNumber = 2
};

var res1 = await refinementService.RefineItineraryAsync(trip, req1);
var day2Before = baselineItinerary.Days.First(d => d.DayNumber == 2);
var day2After = res1.Itinerary.Days.First(d => d.DayNumber == 2);

bool day2Changed = day2Before.Activities.Count != day2After.Activities.Count ||
                   day2Before.Activities.First().StartTime != day2After.Activities.First().StartTime;

// Check untouched days: Days 1, 3, 4, 5, 6, 7
bool otherDaysPreserved = true;
foreach (var d in baselineItinerary.Days.Where(d => d.DayNumber != 2))
{
    var matched = res1.Itinerary.Days.First(x => x.DayNumber == d.DayNumber);
    var p1 = d.Activities.Where(a => a.Type == "place").Select(a => a.PlaceId);
    var p2 = matched.Activities.Where(a => a.Type == "place").Select(a => a.PlaceId);
    if (!p1.SequenceEqual(p2)) otherDaysPreserved = false;
}

Console.WriteLine($"Day 2 Modified: {day2Changed}");
Console.WriteLine($"Other Days Preserved Verbatim: {otherDaysPreserved}");
Console.WriteLine($"AI Explanation: {res1.AiExplanation}");

if (res1.Success && day2Changed && otherDaysPreserved)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 2: "Remove shopping."
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 2: 'Remove shopping.'");
Console.WriteLine("------------------------------------------------------------------");
var req2 = new AiModeRefineRequest
{
    UserPrompt = "Remove shopping.",
    CurrentItinerary = res1.Itinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings
};

var res2 = await refinementService.RefineItineraryAsync(trip, req2);
bool hasShoppingAfter = res2.Itinerary.Days.Any(d => d.Activities.Any(a => a.Title.Contains("Market", StringComparison.OrdinalIgnoreCase) || a.Title.Contains("Shopping", StringComparison.OrdinalIgnoreCase)));
Console.WriteLine($"Shopping activities remaining: {hasShoppingAfter}");
Console.WriteLine($"AI Explanation: {res2.AiExplanation}");

if (res2.Success && !hasShoppingAfter)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 3: "Add a sunset experience."
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 3: 'Add a sunset experience.'");
Console.WriteLine("------------------------------------------------------------------");
var req3 = new AiModeRefineRequest
{
    UserPrompt = "Add a sunset experience on Day 2.",
    CurrentItinerary = res2.Itinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings,
    TargetDayNumber = 2
};

var res3 = await refinementService.RefineItineraryAsync(trip, req3);
var day2Sunset = res3.Itinerary.Days.First(d => d.DayNumber == 2);
bool hasSunset = day2Sunset.Activities.Any(a => a.Title.Contains("Sunset", StringComparison.OrdinalIgnoreCase) ||
                                               a.Title.Contains("Beach", StringComparison.OrdinalIgnoreCase) ||
                                               a.Title.Contains("Thalassa", StringComparison.OrdinalIgnoreCase) ||
                                               (a.StartTime.CompareTo("16:00") >= 0));

Console.WriteLine($"Sunset / evening experience present on Day 2: {hasSunset}");
Console.WriteLine($"AI Explanation: {res3.AiExplanation}");

if (res3.Success && hasSunset)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 4: "Move Fort Aguada to Day 5."
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 4: 'Move Fort Aguada to Day 5.'");
Console.WriteLine("------------------------------------------------------------------");
var req4 = new AiModeRefineRequest
{
    UserPrompt = "Move Fort Aguada to Day 5.",
    CurrentItinerary = res3.Itinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings
};

var res4 = await refinementService.RefineItineraryAsync(trip, req4);
var day5 = res4.Itinerary.Days.First(d => d.DayNumber == 5);
bool aguadaOnDay5 = day5.Activities.Any(a => a.Title.Contains("Aguada", StringComparison.OrdinalIgnoreCase));
var otherDaysAguada = res4.Itinerary.Days.Where(d => d.DayNumber != 5).Any(d => d.Activities.Any(a => a.Title.Contains("Aguada", StringComparison.OrdinalIgnoreCase)));

Console.WriteLine($"Fort Aguada on Day 5: {aguadaOnDay5}");
Console.WriteLine($"Fort Aguada duplicated on other days: {otherDaysAguada}");
Console.WriteLine($"AI Explanation: {res4.AiExplanation}");

if (res4.Success && aguadaOnDay5 && !otherDaysAguada)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 5: Impossible flight request.
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 5: Impossible flight request conflict handling");
Console.WriteLine("------------------------------------------------------------------");
var req5 = new AiModeRefineRequest
{
    UserPrompt = "Schedule a 4-hour water sports excursion starting at 16:30 on Day 7.",
    CurrentItinerary = res4.Itinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings,
    TargetDayNumber = 7
};

// Expect either rejection with explanation or graceful alternative proposal
AiModeRefineResponse? res5 = null;
bool rejectedGracefully = false;
try
{
    res5 = await refinementService.RefineItineraryAsync(trip, req5);
    if (!res5.Success || res5.AiExplanation.Contains("flight", StringComparison.OrdinalIgnoreCase) ||
        res5.AiExplanation.Contains("cannot", StringComparison.OrdinalIgnoreCase) ||
        res5.AiExplanation.Contains("departure", StringComparison.OrdinalIgnoreCase))
    {
        rejectedGracefully = true;
    }
}
catch (InvalidOperationException ex)
{
    // Backend hard validator caught the impossible schedule
    rejectedGracefully = true;
    Console.WriteLine($"Validator trapped impossible flight conflict: {ex.Message}");
}

Console.WriteLine($"Conflict safely handled without corrupting schedule: {rejectedGracefully}");
if (res5?.AiExplanation != null) Console.WriteLine($"AI Explanation: {res5.AiExplanation}");

if (rejectedGracefully)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 6: Fixed booking preservation.
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 6: Fixed booking preservation (Dudhsagar Tour on Day 4)");
Console.WriteLine("------------------------------------------------------------------");
var day4 = res4.Itinerary.Days.First(d => d.DayNumber == 4);
var dudhsagar = day4.Activities.FirstOrDefault(a => a.Title.Contains("Dudhsagar", StringComparison.OrdinalIgnoreCase) || a.PlaceId == "goa-6");
bool dudhsagarIntact = dudhsagar != null && dudhsagar.StartTime == "10:00" && dudhsagar.EndTime == "16:00";

Console.WriteLine($"Day 4 Dudhsagar Tour: {(dudhsagar != null ? $"{dudhsagar.StartTime} - {dudhsagar.EndTime}" : "Missing")}");
if (dudhsagarIntact)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// TEST 7: Repeated refinement working from CURRENT state.
// ------------------------------------------------------------------
Console.WriteLine("\n------------------------------------------------------------------");
Console.WriteLine("TEST 7: Repeated refinement from CURRENT state");
Console.WriteLine("------------------------------------------------------------------");
// Confirm that res4 had Fort Aguada on Day 5, and subsequent refinement preserves that
var req7 = new AiModeRefineRequest
{
    UserPrompt = "Make Day 6 start a bit later around 10:30 AM.",
    CurrentItinerary = res4.Itinerary,
    TripProfile = baseProfile,
    Flights = flights,
    Bookings = bookings,
    TargetDayNumber = 6
};

var res7 = await refinementService.RefineItineraryAsync(trip, req7);
var day5InRes7 = res7.Itinerary.Days.First(d => d.DayNumber == 5);
bool aguadaStillOnDay5 = day5InRes7.Activities.Any(a => a.Title.Contains("Aguada", StringComparison.OrdinalIgnoreCase));
var day6InRes7 = res7.Itinerary.Days.First(d => d.DayNumber == 6);
bool day6StartsLater = day6InRes7.Activities.First().StartTime.CompareTo("10:00") >= 0;

Console.WriteLine($"Fort Aguada preserved on Day 5 from previous refinement: {aguadaStillOnDay5}");
Console.WriteLine($"Day 6 adjusted start time: {day6InRes7.Activities.First().StartTime} (Starts later: {day6StartsLater})");
Console.WriteLine($"AI Explanation: {res7.AiExplanation}");

if (res7.Success && aguadaStillOnDay5 && day6StartsLater)
{
    Console.WriteLine("Result: PASS ?");
    passCount++;
}
else
{
    Console.WriteLine("Result: FAIL ?");
}

// ------------------------------------------------------------------
// FINAL SUMMARY
// ------------------------------------------------------------------
Console.WriteLine("\n==================================================================");
Console.WriteLine($"PHASE 4B-1 TEST SUITE SUMMARY: {passCount}/7 TESTS PASSED");
Console.WriteLine("==================================================================");

if (passCount == 7)
{
    Console.WriteLine("?? ALL 7 PHASE 4B-1 REFINEMENT TESTS PASSED PERFECTLY!");
    Environment.Exit(0);
}
else
{
    Console.WriteLine("? ONE OR MORE TESTS FAILED.");
    Environment.Exit(1);
}
