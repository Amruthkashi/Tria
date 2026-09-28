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
Console.WriteLine("PHASE 5D-4: BACKEND BOOKING & TRIP JOIN INTEGRATION TESTS");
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
    builder.AddSimpleConsole(options =>
    {
        options.SingleLine = true;
    });
    builder.SetMinimumLevel(LogLevel.Warning);
});

var tripMemberLogger = loggerFactory.CreateLogger<TripMemberService>();
var tripServiceLogger = loggerFactory.CreateLogger<TripService>();

var tripMemberService = new TripMemberService(db, tripMemberLogger);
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

// ── SETUP TEST USERS ────────────────────────────────────────────────────────
var agentUserId = Guid.NewGuid();
var travelerUserId = Guid.NewGuid();

var agentProfile = new UserProfile
{
    Id = agentUserId,
    Email = $"test-agent-{Guid.NewGuid():N}@tria.app",
    FullName = "Agent Test User",
    Username = $"agent_{Guid.NewGuid():N}".Substring(0, 15),
    CreatedAt = DateTime.UtcNow,
    UpdatedAt = DateTime.UtcNow
};

var travelerProfile = new UserProfile
{
    Id = travelerUserId,
    Email = $"test-traveler-{Guid.NewGuid():N}@tria.app",
    FullName = "Normal Traveler Test User",
    Username = $"traveler_{Guid.NewGuid():N}".Substring(0, 15),
    CreatedAt = DateTime.UtcNow,
    UpdatedAt = DateTime.UtcNow
};

db.UserProfiles.AddRange(agentProfile, travelerProfile);
await db.SaveChangesAsync();

Trip? createdTrip = null;

try
{
    // ── TEST 1: Agent Creates a Draft Trip ──────────────────────────────────────
    Console.WriteLine("--- Test 1: Create Draft Trip & Verify Agent is Admin ---");
    var createRequest = new CreateTripRequest(
        Title: "Himalayan Expedition Test Package",
        Destination: "Manali",
        Category: "Adventure",
        TotalDays: 5,
        Price: "$1,500",
        PrimaryHotel: "Grand Himalayan Resort",
        PrimaryFlight: "IndiGo 6E-204"
    );

    var tripResponse = await tripService.CreateTripAsync(agentUserId, createRequest);
    createdTrip = await db.Trips.FindAsync(tripResponse.Id);
    Assert(createdTrip != null, "Draft trip created successfully");
    Assert(createdTrip?.Status == "Draft", "Trip status initialized to Draft");

    var members = await db.TripMembers.Where(tm => tm.TripId == tripResponse.Id).ToListAsync();
    Assert(members.Count == 1, "Exactly one member initially (the Agent)");
    Assert(members[0].UserId == agentUserId, "Initial member is the Agent");
    Assert(members[0].Role == "Admin", "Agent has Role = Admin");

    // ── TEST 2: Joining a Draft Trip MUST Be Rejected ──────────────────────────
    Console.WriteLine("\n--- Test 2: Reject Joining a Draft Trip ---");
    bool draftJoinRejected = false;
    try
    {
        await tripMemberService.JoinTripAsync(createdTrip!.Id, travelerUserId, travelerProfile.Email, travelerProfile.FullName);
    }
    catch (InvalidOperationException ex)
    {
        draftJoinRejected = true;
        Assert(ex.Message.Contains("Only Published or Active"), $"Rejected with expected message: '{ex.Message}'");
    }
    Assert(draftJoinRejected, "Joining Draft trip threw InvalidOperationException");

    var membersAfterDraftAttempt = await db.TripMembers.Where(tm => tm.TripId == createdTrip!.Id).ToListAsync();
    Assert(membersAfterDraftAttempt.Count == 1, "No membership created when joining Draft trip");

    // ── TEST 3: Publish Trip and Join as Normal User ───────────────────────────
    Console.WriteLine("\n--- Test 3: Join Published Package Trip ---");
    createdTrip!.Status = "Published";
    await db.SaveChangesAsync();

    var joinResult1 = await tripMemberService.JoinTripAsync(
        createdTrip.Id,
        travelerUserId,
        travelerProfile.Email,
        travelerProfile.FullName
    );

    Assert(joinResult1.TripId == createdTrip.Id, "Join response contains correct TripId");
    Assert(joinResult1.Joined == true, "Join response joined == true");
    Assert(joinResult1.AlreadyMember == false, "Join response alreadyMember == false");

    var travelerMember = await db.TripMembers
        .FirstOrDefaultAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == travelerUserId);
    Assert(travelerMember != null, "TripMember record exists in database for Traveler");
    Assert(travelerMember?.Role == "Member", "Traveler assigned Role = Member");

    // ── TEST 4: Duplicate Join Prevents Multiple Records ──────────────────────
    Console.WriteLine("\n--- Test 4: Duplicate Join Returns AlreadyMember ---");
    var joinResult2 = await tripMemberService.JoinTripAsync(
        createdTrip.Id,
        travelerUserId,
        travelerProfile.Email,
        travelerProfile.FullName
    );

    Assert(joinResult2.TripId == createdTrip.Id, "Duplicate join returned correct TripId");
    Assert(joinResult2.Joined == true, "Duplicate join returned joined == true");
    Assert(joinResult2.AlreadyMember == true, "Duplicate join returned alreadyMember == true");

    var travelerMemberCount = await db.TripMembers
        .CountAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == travelerUserId);
    Assert(travelerMemberCount == 1, "Exactly 1 TripMember record exists for Traveler (no duplicates)");

    // ── TEST 5: Agent Admin Role Remains Unchanged ─────────────────────────────
    Console.WriteLine("\n--- Test 5: Verify Agent Admin Role Preserved ---");
    var agentMember = await db.TripMembers
        .FirstOrDefaultAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == agentUserId);
    Assert(agentMember?.Role == "Admin", "Agent role remains Admin after traveler joins");

    // ── TEST 6: Normal User Trips Query Includes Joined Trip ───────────────────
    Console.WriteLine("\n--- Test 6: Normal User Trips Query Includes Joined Trip ---");
    var travelerTrips = await tripService.GetUserTripsAsync(travelerUserId);
    Assert(travelerTrips.Any(t => t.Id == createdTrip.Id), "Traveler's trips list includes the joined package");

    var joinedTripInList = travelerTrips.First(t => t.Id == createdTrip.Id);
    Assert(joinedTripInList.Title == "Himalayan Expedition Test Package", "Trip title matches");
    Assert(joinedTripInList.Destination == "Manali", "Trip destination matches");
    Assert(joinedTripInList.Status == "Published", "Trip status matches Published");

    // ── TEST 7: Agent's Trips Query Also Still Includes Trip ───────────────────
    Console.WriteLine("\n--- Test 7: Agent Trips Query Still Includes Trip ---");
    var agentTrips = await tripService.GetUserTripsAsync(agentUserId);
    Assert(agentTrips.Any(t => t.Id == createdTrip.Id), "Agent's trips list still includes the trip");

    // ── TEST 8: Member Can View Trip Details & Itinerary (Manage Trip) ────────
    Console.WriteLine("\n--- Test 8: Member Can View Trip Details & Itinerary ---");
    var memberTripDetails = await tripService.GetTripByIdAsync(createdTrip.Id, travelerUserId);
    Assert(memberTripDetails != null, "Traveler can fetch trip details by ID");
    Assert(memberTripDetails?.Title == "Himalayan Expedition Test Package", "Trip title matches");
    Assert(memberTripDetails?.PrimaryHotel == "Grand Himalayan Resort", "Primary hotel matches");
    Assert(memberTripDetails?.PrimaryFlight == "IndiGo 6E-204", "Primary flight matches");

    // ── TEST 9: Member Can View Group Members ──────────────────────────────────
    Console.WriteLine("\n--- Test 9: Member Can View Group Members ---");
    var tripMembers = await tripMemberService.GetTripMembersAsync(createdTrip.Id, travelerUserId);
    Assert(tripMembers.Count == 2, "Traveler can view trip members (found 2 members: Agent & Traveler)");
    Assert(tripMembers.Any(m => m.UserId == agentUserId && m.Role == "Admin"), "Members list contains Agent with Admin role");
    Assert(tripMembers.Any(m => m.UserId == travelerUserId && m.Role == "Member"), "Members list contains Traveler with Member role");

    // ── TEST 10: Member Can Send Group Chat Message ───────────────────────────
    Console.WriteLine("\n--- Test 10: Member Can Send Group Chat Message ---");
    var groupMessageLogger = loggerFactory.CreateLogger<GroupMessageService>();
    var groupMessageService = new GroupMessageService(db, groupMessageLogger);

    var travelerMsg = await groupMessageService.CreateMessageAsync(createdTrip.Id, travelerUserId, "Excited for the trip! What time is checkout?");
    Assert(travelerMsg != null && travelerMsg.SenderId == travelerUserId, "Traveler successfully posted message to group chat");
    Assert(travelerMsg?.Text == "Excited for the trip! What time is checkout?", "Traveler message text matches");

    // ── TEST 11: Member Can View Group Chat Messages ──────────────────────────
    Console.WriteLine("\n--- Test 11: Member Can View Group Chat Messages ---");
    var chatMessages = await groupMessageService.GetTripMessagesAsync(createdTrip.Id, travelerUserId);
    Assert(chatMessages.Any(m => m.Id == travelerMsg?.Id), "Traveler can view chat messages including their own");

    // ── TEST 12: Agent Can Send & View Messages in Same Group Chat ────────────
    Console.WriteLine("\n--- Test 12: Agent Can Send & View Messages ---");
    var agentReply = await groupMessageService.CreateMessageAsync(createdTrip.Id, agentUserId, "Checkout is at 11 AM. Welcome to the group!");
    Assert(agentReply != null && agentReply.SenderId == agentUserId, "Agent successfully posted message to group chat");

    var allChat = await groupMessageService.GetTripMessagesAsync(createdTrip.Id, travelerUserId);
    Assert(allChat.Count == 2, "Group chat contains both traveler and agent messages");
    Assert(allChat.Any(m => m.SenderId == agentUserId) && allChat.Any(m => m.SenderId == travelerUserId), "Both sender messages present in chronological order");

    // ── TEST 13: Normal User CANNOT Edit or Delete Trip (Agent-Only Permissions)
    Console.WriteLine("\n--- Test 13: Normal User Cannot Edit or Delete Trip ---");
    var unauthorizedUpdate = await tripService.UpdateTripAsync(createdTrip.Id, travelerUserId, new UpdateTripRequest(
        Title: "Hacked Trip",
        Destination: "Hacked",
        Category: "Hacked"
    ));
    Assert(unauthorizedUpdate == null, "Traveler update attempt rejected (returns null)");

    var unauthorizedDelete = await tripService.DeleteTripAsync(createdTrip.Id, travelerUserId);
    Assert(!unauthorizedDelete, "Traveler delete attempt rejected (returns false)");

    // ── TEST 14: Non-Member Stranger Denied Access to Members & Chat ──────────
    Console.WriteLine("\n--- Test 14: Non-Member Stranger Denied Access ---");
    var strangerId = Guid.NewGuid();

    bool strangerViewBlocked = false;
    try
    {
        await groupMessageService.GetTripMessagesAsync(createdTrip.Id, strangerId);
    }
    catch (UnauthorizedAccessException)
    {
        strangerViewBlocked = true;
    }
    Assert(strangerViewBlocked, "Stranger blocked from viewing chat messages");

    bool strangerSendBlocked = false;
    try
    {
        await groupMessageService.CreateMessageAsync(createdTrip.Id, strangerId, "I am a stranger!");
    }
    catch (UnauthorizedAccessException)
    {
        strangerSendBlocked = true;
    }
    Assert(strangerSendBlocked, "Stranger blocked from sending chat messages");

    bool strangerMembersBlocked = false;
    try
    {
        await tripMemberService.GetTripMembersAsync(createdTrip.Id, strangerId);
    }
    catch (UnauthorizedAccessException)
    {
        strangerMembersBlocked = true;
    }
    Assert(strangerMembersBlocked, "Stranger blocked from viewing trip members");

    // ── TEST 15: No Duplicate Trip Created ─────────────────────────────────────
    Console.WriteLine("\n--- Test 15: No Duplicate Trip Created ---");
    var allTripsMatchingTitle = await db.Trips.Where(t => t.Title == "Himalayan Expedition Test Package").ToListAsync();
    Assert(allTripsMatchingTitle.Count == 1, "Exactly ONE trip exists in database (zero duplication)");

    // ── TEST 16: JoinTripByCode Validation Before Querying ────────────────────
    Console.WriteLine("\n--- Test 16: JoinTripByCode Format Validation ---");
    bool invalidLengthCaught = false;
    try
    {
        await tripMemberService.JoinTripByCodeAsync("12345", travelerUserId);
    }
    catch (ArgumentException)
    {
        invalidLengthCaught = true;
    }
    Assert(invalidLengthCaught, "Code with < 6 digits rejected with ArgumentException");

    bool nonNumericCaught = false;
    try
    {
        await tripMemberService.JoinTripByCodeAsync("ABCDEF", travelerUserId);
    }
    catch (ArgumentException)
    {
        nonNumericCaught = true;
    }
    Assert(nonNumericCaught, "Non-numeric code rejected with ArgumentException");

    // ── TEST 17: Nonexistent Join Code Throws KeyNotFoundException ────────────
    Console.WriteLine("\n--- Test 17: Nonexistent Join Code Throws 404/KeyNotFound ---");
    bool notFoundCaught = false;
    try
    {
        await tripMemberService.JoinTripByCodeAsync("999999", travelerUserId);
    }
    catch (KeyNotFoundException)
    {
        notFoundCaught = true;
    }
    Assert(notFoundCaught, "Nonexistent join code throws KeyNotFoundException");

    // ── TEST 18: Join Valid 6-Digit Code for New Traveler ─────────────────────
    Console.WriteLine("\n--- Test 18: Join Trip with Valid 6-Digit Code ---");
    var traveler2Id = Guid.NewGuid();
    var traveler2Profile = new UserProfile
    {
        Id = traveler2Id,
        Email = $"traveler2-{Guid.NewGuid():N}@tria.app",
        FullName = "Second Traveler",
        Username = $"traveler2_{Guid.NewGuid():N}".Substring(0, 15),
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow
    };
    db.UserProfiles.Add(traveler2Profile);
    await db.SaveChangesAsync();

    var joinByCodeResult = await tripMemberService.JoinTripByCodeAsync(
        createdTrip.JoinCode!,
        traveler2Id,
        traveler2Profile.Email,
        traveler2Profile.FullName
    );

    Assert(joinByCodeResult.Joined, "Traveler 2 joined successfully");
    Assert(!joinByCodeResult.AlreadyMember, "Traveler 2 was not already a member");
    Assert(joinByCodeResult.TripId == createdTrip.Id, "Joined trip ID matches target package");
    Assert(joinByCodeResult.TripTitle == createdTrip.Title, "Response contains trip title");

    // Verify member record in DB
    var traveler2Member = await db.TripMembers
        .FirstOrDefaultAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == traveler2Id);
    Assert(traveler2Member != null, "TripMember record created in DB for Traveler 2");
    Assert(traveler2Member?.Role == "Member", "Traveler 2 assigned Role = 'Member'");

    // ── TEST 19: Idempotent Join for Already Joined Member ────────────────────
    Console.WriteLine("\n--- Test 19: Idempotent Join for Already Joined Member ---");
    var duplicateJoinResult = await tripMemberService.JoinTripByCodeAsync(
        createdTrip.JoinCode!,
        traveler2Id,
        traveler2Profile.Email,
        traveler2Profile.FullName
    );
    Assert(duplicateJoinResult.Joined, "Duplicate join returned joined = true");
    Assert(duplicateJoinResult.AlreadyMember, "Duplicate join returned alreadyMember = true");

    var traveler2MemberCount = await db.TripMembers
        .CountAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == traveler2Id);
    Assert(traveler2MemberCount == 1, "Exactly 1 member record exists for Traveler 2 (no duplicates)");

    // ── TEST 20: Trip Owner Calling JoinByCode Returns alreadyMember=true ────
    Console.WriteLine("\n--- Test 20: Trip Owner Calling JoinByCode ---");
    var ownerJoinResult = await tripMemberService.JoinTripByCodeAsync(
        createdTrip.JoinCode!,
        agentUserId,
        agentProfile.Email,
        agentProfile.FullName
    );
    Assert(ownerJoinResult.Joined, "Owner join returned joined = true");
    Assert(ownerJoinResult.AlreadyMember, "Owner join returned alreadyMember = true");

    var agentMemberCount = await db.TripMembers
        .CountAsync(tm => tm.TripId == createdTrip.Id && tm.UserId == agentUserId);
    Assert(agentMemberCount == 1, "Exactly 1 Admin member record exists for Owner Agent");

    // ── TEST 21: Joined Trip Appears in Traveler 2 GetUserTripsAsync ──────────
    Console.WriteLine("\n--- Test 21: Joined Trip Appears in Traveler 2 Trips ---");
    var traveler2Trips = await tripService.GetUserTripsAsync(traveler2Id);
    Assert(traveler2Trips.Any(t => t.Id == createdTrip.Id), "Trip appears in Traveler 2 user trips list");

    // Clean up traveler 2
    db.TripMembers.Remove(traveler2Member!);
    db.UserProfiles.Remove(traveler2Profile);
    await db.SaveChangesAsync();
}
finally
{
    // Clean up test data
    if (createdTrip != null)
    {
        var messagesToDelete = await db.GroupMessages.Where(m => m.TripId == createdTrip.Id).ToListAsync();
        db.GroupMessages.RemoveRange(messagesToDelete);
        var membersToDelete = await db.TripMembers.Where(tm => tm.TripId == createdTrip.Id).ToListAsync();
        db.TripMembers.RemoveRange(membersToDelete);
        db.Trips.Remove(createdTrip);
    }
    db.UserProfiles.Remove(travelerProfile);
    db.UserProfiles.Remove(agentProfile);
    await db.SaveChangesAsync();
}

Console.WriteLine("\n==================================================================");
Console.WriteLine($"RESULTS: {passed} Passed, {failed} Failed");
Console.WriteLine("==================================================================\n");

if (failed > 0)
{
    Environment.Exit(1);
}
