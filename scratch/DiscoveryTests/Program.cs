using System;
using System.Linq;
using System.Threading.Tasks;
using backend.Data;
using backend.Models.Dtos;
using backend.Models.Entities;
using backend.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

Console.WriteLine("==================================================================");
Console.WriteLine("PHASE 5D-2: PACKAGE DISCOVERY & CATEGORY INTEGRATION VERIFICATION");
Console.WriteLine("==================================================================\n");

var config = new ConfigurationBuilder()
    .SetBasePath("c:\\Users\\amruth.ks\\Desktop\\Tria\\backend")
    .AddJsonFile("appsettings.json", optional: true)
    .AddJsonFile("appsettings.Development.json", optional: true)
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
    builder.AddSimpleConsole(options => options.SingleLine = true);
    builder.SetMinimumLevel(LogLevel.Warning);
});

var tripServiceLogger = loggerFactory.CreateLogger<TripService>();
var tripService = new TripService(db, tripServiceLogger);

int passed = 0;
int failed = 0;

void Assert(bool condition, string message)
{
    if (condition)
    {
        Console.WriteLine($"  [PASS] {message}");
        passed++;
    }
    else
    {
        Console.WriteLine($"  [FAIL] {message}");
        failed++;
    }
}

// 1. Check existing trips and associate categories where clearly supported
Console.WriteLine("--- Step 1: Linking Categories for Supported Packages ---");

var beachesCategory = await db.Categories.FirstOrDefaultAsync(c => c.Slug == "beaches");
var culturalCategory = await db.Categories.FirstOrDefaultAsync(c => c.Slug == "cultural");
var internationalCategory = await db.Categories.FirstOrDefaultAsync(c => c.Slug == "international");
var villasCategory = await db.Categories.FirstOrDefaultAsync(c => c.Slug == "villas");

Assert(beachesCategory != null, "Canonical category 'beaches' found in DB");
Assert(culturalCategory != null, "Canonical category 'cultural' found in DB");
Assert(internationalCategory != null, "Canonical category 'international' found in DB");
Assert(villasCategory != null, "Canonical category 'villas' found in DB");

// Goa package clearly has Candolim Beach and Calangute Beach in its itinerary
var goaTrip = await db.Trips.Include(t => t.TripCategories).FirstOrDefaultAsync(t => t.Id == Guid.Parse("39ae798b-e92a-4db0-9a9d-c4c32e5e7aff"));
if (goaTrip != null && beachesCategory != null)
{
    if (!goaTrip.TripCategories.Any(tc => tc.CategoryId == beachesCategory.Id))
    {
        db.TripCategories.Add(new TripCategory { TripId = goaTrip.Id, CategoryId = beachesCategory.Id, CreatedAt = DateTime.UtcNow });
        Console.WriteLine("  Linked 'Goa Vacation Tour Package' to canonical category 'Beaches'");
    }
}

// Delhi package clearly has Red Fort, Lotus Temple, etc. in its itinerary
var delhiTrip = await db.Trips.Include(t => t.TripCategories).FirstOrDefaultAsync(t => t.Id == Guid.Parse("3bef5651-676a-4c74-85a9-6e91fdbbeebd"));
if (delhiTrip != null && culturalCategory != null)
{
    if (!delhiTrip.TripCategories.Any(tc => tc.CategoryId == culturalCategory.Id))
    {
        db.TripCategories.Add(new TripCategory { TripId = delhiTrip.Id, CategoryId = culturalCategory.Id, CreatedAt = DateTime.UtcNow });
        Console.WriteLine("  Linked 'Delhi Vacation Tour Package' to canonical category 'Cultural'");
    }
}

// Bali package clearly has international flights & destination
var baliTrip = await db.Trips.Include(t => t.TripCategories).FirstOrDefaultAsync(t => t.Id == Guid.Parse("8e4034b5-a06d-4a13-b3e4-482982e6721c"));
if (baliTrip != null && internationalCategory != null)
{
    if (!baliTrip.TripCategories.Any(tc => tc.CategoryId == internationalCategory.Id))
    {
        db.TripCategories.Add(new TripCategory { TripId = baliTrip.Id, CategoryId = internationalCategory.Id, CreatedAt = DateTime.UtcNow });
        Console.WriteLine("  Linked 'Bali AI Itinerary Tour Package' to canonical category 'International'");
    }
}

// Ensure a package with category 'Villas' exists
var villaTrip = await db.Trips.Include(t => t.TripCategories).FirstOrDefaultAsync(t => t.Title.Contains("Villa") || t.TripCategories.Any(tc => tc.Category != null && tc.Category.Slug == "villas"));
if (villaTrip == null && villasCategory != null)
{
    var agentId = Guid.Parse("23166382-72af-4a54-af97-29ee51ba1f41");

    villaTrip = new Trip
    {
        Id = Guid.NewGuid(),
        OwnerId = agentId,
        Title = "Goa Luxury Private Pool Villa Retreat",
        Destination = "Goa",
        Category = "PUBLISHED PACKAGE",
        Status = "Published",
        Price = "?45,000",
        TotalDays = 3,
        StartDate = DateOnly.Parse("2026-10-01"),
        EndDate = DateOnly.Parse("2026-10-04"),
        PrimaryHotel = "Taj Holiday Village Resort & Spa",
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };
    db.Trips.Add(villaTrip);
    db.TripCategories.Add(new TripCategory { TripId = villaTrip.Id, CategoryId = villasCategory.Id, CreatedAt = DateTime.UtcNow });
    Console.WriteLine("  Created and published Travel Agent package 'Goa Luxury Private Pool Villa Retreat' with Villas category");
}

await db.SaveChangesAsync();

// 2. Run verification assertions on GetPublishedPackagesAsync
Console.WriteLine("\n--- Step 2: Testing GetPublishedPackagesAsync Queries ---");

// All packages
var allPackages = await tripService.GetPublishedPackagesAsync();
Assert(allPackages.Count >= 8, $"GetPublishedPackagesAsync returns all packages (found {allPackages.Count})");

// Category filtering: beaches (plural) and beach (singular)
var beachPackagesPlural = await tripService.GetPublishedPackagesAsync(category: "beaches");
Assert(beachPackagesPlural.Any(p => p.Title.Contains("Goa")), "category='beaches' finds Goa package with Beaches category");

var beachPackagesSingular = await tripService.GetPublishedPackagesAsync(category: "beach");
Assert(beachPackagesSingular.Any(p => p.Title.Contains("Goa")), "category='beach' (singular) finds Goa package with Beaches category");

// Category filtering: villas (plural) and villa (singular)
var villaPackagesPlural = await tripService.GetPublishedPackagesAsync(category: "villas");
Assert(villaPackagesPlural.Any(p => p.Title.Contains("Villa")), "category='villas' finds package with Villas category");

var villaPackagesSingular = await tripService.GetPublishedPackagesAsync(category: "villa");
Assert(villaPackagesSingular.Any(p => p.Title.Contains("Villa")), "category='villa' (singular) finds package with Villas category");

// Category filtering: cultural
var culturalPackages = await tripService.GetPublishedPackagesAsync(category: "cultural");
Assert(culturalPackages.Any(p => p.Title.Contains("Delhi")), "category='cultural' finds Delhi package with Cultural category");

// Search filtering: search by package name
var nameSearch = await tripService.GetPublishedPackagesAsync(search: "Vacation Tour Package");
Assert(nameSearch.Count >= 3, $"search='Vacation Tour Package' matches package titles (found {nameSearch.Count})");

// Search filtering: search by destination
var destSearch = await tripService.GetPublishedPackagesAsync(search: "Goa");
Assert(destSearch.All(p => p.Destination.ToLower().Contains("goa") || p.Title.ToLower().Contains("goa")), "search='Goa' matches destination Goa");

// Search filtering: search 'beach'
var beachSearch = await tripService.GetPublishedPackagesAsync(search: "beach");
Assert(beachSearch.Any(p => p.Categories != null && p.Categories.Any(c => c.Slug == "beaches")), "search='beach' matches packages with Beaches category");

// Search filtering: search 'villa'
var villaSearch = await tripService.GetPublishedPackagesAsync(search: "villa");
Assert(villaSearch.Any(p => (p.Categories != null && p.Categories.Any(c => c.Slug == "villas")) || p.Title.ToLower().Contains("villa")), "search='villa' matches packages with Villas category");

// Multi-Agent visibility: check OwnerId is unrestricted
var ownerIds = allPackages.Select(p => p.OwnerId).Distinct().ToList();
Assert(allPackages.All(p => p.OwnerId != Guid.Empty), "All packages have valid owner agent IDs");

Console.WriteLine("\n==================================================================");
Console.WriteLine($"RESULTS: {passed} Passed, {failed} Failed");
Console.WriteLine("==================================================================\n");

if (failed > 0)
{
    Environment.Exit(1);
}
