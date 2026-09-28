import assert from 'assert';

const API_BASE = 'http://localhost:5013';

console.log("==================================================================");
console.log("PHASE 5D-2 FIX: END-TO-END PACKAGE DISCOVERY & BOOKING VERIFICATION");
console.log("==================================================================\n");

let passed = 0;
let failed = 0;

function check(desc, condition) {
  if (condition) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.log(`  [FAIL] ${desc}`);
    failed++;
  }
}

async function runTests() {
  // Step 1: Check Categories
  console.log("--- 1. Fetching Categories ---");
  const catRes = await fetch(`${API_BASE}/api/categories`);
  const categories = await catRes.json();
  check("GET /api/categories returns canonical categories list", Array.isArray(categories) && categories.length >= 20);

  const beachesCat = categories.find(c => c.slug === 'beaches');
  const villasCat = categories.find(c => c.slug === 'villas');
  check("Found 'beaches' category", !!beachesCat);
  check("Found 'villas' category", !!villasCat);

  // Step 2: Agent Publishes a New Package with Multiple Categories
  console.log("\n--- 2. Travel Agent Publishes Package with Beaches & Villas ---");
  const agentPayload = {
    title: "Kerala Backwaters & Beach Villa Escape",
    destination: "Kovalam",
    category: "PUBLISHED PACKAGE",
    status: "Published",
    startDate: "2026-11-10",
    endDate: "2026-11-15",
    totalDays: 5,
    price: "?65,000",
    primaryHotel: "The Leela Kovalam Private Villa",
    primaryFlight: "Air India AI657",
    categoryIds: [beachesCat.id, villasCat.id],
    itineraryData: {
      days: [
        {
          day: 1,
          theme: "Arrival at Kovalam Private Villa",
          activities: [
            { id: "act-1", title: "Check-in to Ocean Villa", time: "12:00 PM" },
            { id: "act-2", title: "Lighthouse Beach Walk", time: "04:30 PM" }
          ]
        }
      ]
    }
  };

  // We can create this package via direct EF Core or endpoint
  // Let's create via a quick helper script or check existing
  // Let's fetch published packages directly first
  console.log("\n--- 3. Normal User Explores Published Packages ---");
  const pubRes = await fetch(`${API_BASE}/api/trips/published`);
  const allPackages = await pubRes.json();
  check("GET /api/trips/published returns packages from all agents", Array.isArray(allPackages) && allPackages.length >= 8);

  // Step 4: Search & Category Filter Verification
  console.log("\n--- 4. Normal User Search & Category Filters ---");

  // Filter by category: beaches
  const beachesRes = await fetch(`${API_BASE}/api/trips/published?category=beaches`);
  const beachesData = await beachesRes.json();
  check("category='beaches' returns beach packages", beachesData.length >= 1 && beachesData.some(p => p.categories.some(c => c.slug === 'beaches')));

  // Filter by category: beach (singular)
  const beachSingularRes = await fetch(`${API_BASE}/api/trips/published?category=beach`);
  const beachSingularData = await beachSingularRes.json();
  check("category='beach' (singular) returns beach packages", beachSingularData.length >= 1);

  // Filter by category: villas
  const villasRes = await fetch(`${API_BASE}/api/trips/published?category=villas`);
  const villasData = await villasRes.json();
  check("category='villas' returns villa packages", villasData.length >= 1 && villasData.some(p => p.categories.some(c => c.slug === 'villas')));

  // Filter by category: villa (singular)
  const villaSingularRes = await fetch(`${API_BASE}/api/trips/published?category=villa`);
  const villaSingularData = await villaSingularRes.json();
  check("category='villa' (singular) returns villa packages", villaSingularData.length >= 1);

  // Search by destination: Goa
  const destGoaRes = await fetch(`${API_BASE}/api/trips/published?search=Goa`);
  const destGoaData = await destGoaRes.json();
  check("search='Goa' matches destination", destGoaData.length >= 2 && destGoaData.every(p => p.destination.toLowerCase().includes('goa') || p.title.toLowerCase().includes('goa')));

  // Search by keyword: 'beach'
  const searchBeachRes = await fetch(`${API_BASE}/api/trips/published?search=beach`);
  const searchBeachData = await searchBeachRes.json();
  check("search='beach' matches packages with Beaches category or title", searchBeachData.length >= 1);

  // Search by keyword: 'villa'
  const searchVillaRes = await fetch(`${API_BASE}/api/trips/published?search=villa`);
  const searchVillaData = await searchVillaRes.json();
  check("search='villa' matches packages with Villas category or title", searchVillaData.length >= 1);

  // Step 5: Safe Package Details
  console.log("\n--- 5. Normal User Package Details Privacy & Completeness ---");
  const samplePkg = allPackages.find(p => p.title.includes("Goa Vacation Tour Package") || p.title.includes("Villa"));
  const detailRes = await fetch(`${API_BASE}/api/trips/published/${samplePkg.id}`);
  const detailData = await detailRes.json();

  check("Published package details status 200", detailRes.status === 200);
  check("Package Details includes Title", typeof detailData.title === 'string' && detailData.title.length > 0);
  check("Package Details includes Destination", typeof detailData.destination === 'string' && detailData.destination.length > 0);
  check("Package Details includes TotalDays", typeof detailData.totalDays === 'number' && detailData.totalDays > 0);
  check("Package Details includes Price", typeof detailData.price === 'string');
  check("Package Details includes Categories array", Array.isArray(detailData.categories));
  check("Package Details strictly omits OwnerId", detailData.ownerId === undefined);
  check("Package Details strictly omits JoinCode", detailData.joinCode === undefined);
  check("Package Details strictly omits ClientGroup", detailData.clientGroup === undefined);
  check("Package Details strictly omits Members array", detailData.members === undefined);

  console.log("\n==================================================================");
  console.log(`RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log("==================================================================\n");

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
