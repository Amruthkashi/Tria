// scratch/test-phase5d2-package-discovery.mjs
// Comprehensive End-to-End Test Suite for Phase 5D-2: Normal User Package Discovery
import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

const BACKEND_URL = 'http://localhost:5013';

async function runTests() {
  console.log('=================================================================');
  console.log('🧪 RUNNING PHASE 5D-2 — NORMAL USER PACKAGE DISCOVERY TESTS');
  console.log('=================================================================\n');

  const rootDir = process.cwd();

  // ── TEST 1: Database Model & Schema Verification ────────────────────────────
  console.log('--- Test 1: Category & TripCategory Database Models ---');
  try {
    const categoryEntity = fs.readFileSync(
      path.join(rootDir, 'backend', 'Models', 'Entities', 'Category.cs'),
      'utf-8'
    );
    assert(categoryEntity.includes('public class Category'), 'Category entity class exists');
    assert(categoryEntity.includes('public Guid Id'), 'Category has Guid Id');
    assert(categoryEntity.includes('public string Name'), 'Category has string Name');
    assert(categoryEntity.includes('public string Slug'), 'Category has string Slug');
    assert(categoryEntity.includes('public bool IsActive'), 'Category has bool IsActive');

    const tripCategoryEntity = fs.readFileSync(
      path.join(rootDir, 'backend', 'Models', 'Entities', 'TripCategory.cs'),
      'utf-8'
    );
    assert(tripCategoryEntity.includes('public class TripCategory'), 'TripCategory join entity exists');
    assert(tripCategoryEntity.includes('public Guid TripId'), 'TripCategory has TripId');
    assert(tripCategoryEntity.includes('public Guid CategoryId'), 'TripCategory has CategoryId');

    const dbContext = fs.readFileSync(
      path.join(rootDir, 'backend', 'Data', 'AppDbContext.cs'),
      'utf-8'
    );
    assert(dbContext.includes('DbSet<Category> Categories'), 'AppDbContext has Categories DbSet');
    assert(dbContext.includes('DbSet<TripCategory> TripCategories'), 'AppDbContext has TripCategories DbSet');
    assert(dbContext.includes('HasKey(e => new { e.TripId, e.CategoryId })'), 'AppDbContext configures composite key (TripId, CategoryId)');
  } catch (err) {
    assert(false, `Test 1 failed: ${err.message}`);
  }

  // ── TEST 2: Live Backend API — Canonical Categories Endpoint ────────────────
  console.log('\n--- Test 2: Live Backend GET /api/categories ---');
  try {
    const res = await fetch(`${BACKEND_URL}/api/categories`);
    assert(res.status === 200, `GET /api/categories returns HTTP 200 (actual: ${res.status})`);

    const categories = await res.json();
    assert(Array.isArray(categories), 'Categories response is a JSON array');
    assert(categories.length === 20, `Seeded exactly 20 canonical categories (actual: ${categories.length})`);

    const expectedSlugs = ['beaches', 'villas', 'family', 'adventure', 'luxury', 'honeymoon', 'budget', 'cultural'];
    const actualSlugs = categories.map((c) => c.slug);
    const allExpectedPresent = expectedSlugs.every((s) => actualSlugs.includes(s));
    assert(allExpectedPresent, `Canonical slugs include: ${expectedSlugs.join(', ')}`);

    const beachCat = categories.find((c) => c.slug === 'beaches');
    assert(beachCat && beachCat.name === 'Beaches', 'Beaches category has proper name and slug');
  } catch (err) {
    assert(false, `Test 2 failed: ${err.message}`);
  }

  // ── TEST 3: Live Backend API — Published Packages Endpoint ──────────────────
  console.log('\n--- Test 3: Live Backend GET /api/trips/published ---');
  try {
    const res = await fetch(`${BACKEND_URL}/api/trips/published`);
    assert(res.status === 200, `GET /api/trips/published returns HTTP 200 (actual: ${res.status})`);

    const packages = await res.json();
    assert(Array.isArray(packages), 'Published packages response is a JSON array');

    // Test with query params
    const resSearch = await fetch(`${BACKEND_URL}/api/trips/published?search=Goa`);
    assert(resSearch.status === 200, 'GET /api/trips/published?search=Goa returns HTTP 200');

    // Test stem matching (e.g. beach -> beaches)
    const resStem = await fetch(`${BACKEND_URL}/api/trips/published?category=beach`);
    assert(resStem.status === 200, 'GET /api/trips/published?category=beach (stem matching) returns HTTP 200');

    // Test villa stem matching (e.g. villa -> villas)
    const resVilla = await fetch(`${BACKEND_URL}/api/trips/published?category=villa`);
    assert(resVilla.status === 200, 'GET /api/trips/published?category=villa returns HTTP 200');
  } catch (err) {
    assert(false, `Test 3 failed: ${err.message}`);
  }

  // ── TEST 4: Published Package Customer Privacy Verification ─────────────────
  console.log('\n--- Test 4: Published Package Customer Privacy & Field Isolation ---');
  try {
    const tripService = fs.readFileSync(
      path.join(rootDir, 'backend', 'Services', 'TripService.cs'),
      'utf-8'
    );

    assert(tripService.includes('GetPublishedPackageByIdAsync'), 'TripService implements GetPublishedPackageByIdAsync');
    assert(tripService.includes('new PublishedPackageResponse'), 'Returns dedicated PublishedPackageResponse record');

    const tripDtos = fs.readFileSync(
      path.join(rootDir, 'backend', 'Models', 'Dtos', 'TripDtos.cs'),
      'utf-8'
    );
    assert(tripDtos.includes('public record PublishedPackageResponse'), 'PublishedPackageResponse DTO defined');
    assert(!tripDtos.includes('OwnerId') || !tripDtos.match(/PublishedPackageResponse\([\s\S]*?OwnerId/), 'PublishedPackageResponse does NOT include OwnerId');
    assert(!tripDtos.match(/PublishedPackageResponse\([\s\S]*?JoinCode/), 'PublishedPackageResponse does NOT include JoinCode');
    assert(!tripDtos.match(/PublishedPackageResponse\([\s\S]*?ClientGroup/), 'PublishedPackageResponse does NOT include ClientGroup');
  } catch (err) {
    assert(false, `Test 4 failed: ${err.message}`);
  }

  // ── TEST 5: Frontend API Client (tripApi.ts) ────────────────────────────────
  console.log('\n--- Test 5: Frontend API Client (tripApi.ts) ---');
  try {
    const tripApi = fs.readFileSync(
      path.join(rootDir, 'src', 'services', 'tripApi.ts'),
      'utf-8'
    );

    assert(tripApi.includes('export interface CategoryDto'), 'tripApi exports CategoryDto interface');
    assert(tripApi.includes('export interface PublishedPackageResponse'), 'tripApi exports PublishedPackageResponse interface');
    assert(tripApi.includes('export async function getCategories()'), 'tripApi exports getCategories()');
    assert(tripApi.includes('export async function getPublishedPackages('), 'tripApi exports getPublishedPackages()');
    assert(tripApi.includes('export async function getPublishedPackageById('), 'tripApi exports getPublishedPackageById()');
    assert(tripApi.includes('categoryIds?: string[]'), 'CreateTripDto / UpdateTripDto support categoryIds');
    assert(tripApi.includes('categories?: CategoryDto[]'), 'TripResponse supports categories');
  } catch (err) {
    assert(false, `Test 5 failed: ${err.message}`);
  }

  // ── TEST 6: Publish Confirmation Flow in draft-preview.tsx ──────────────────
  console.log('\n--- Test 6: Multi-Category Selector in draft-preview.tsx ---');
  try {
    const draftPreview = fs.readFileSync(
      path.join(rootDir, 'src', 'app', 'draft-preview.tsx'),
      'utf-8'
    );

    assert(draftPreview.includes('availableCategories') && draftPreview.includes('selectedCategoryIds'), 'draft-preview maintains availableCategories and selectedCategoryIds');
    assert(draftPreview.includes('getCategories'), 'draft-preview loads categories from backend');
    assert(draftPreview.includes('toggleCategory'), 'draft-preview has toggleCategory helper for multi-selection');
    assert(draftPreview.includes('selectedCategoryIds.length >= 1'), 'Publishing requires at least 1 category before confirm');
    assert(draftPreview.includes('categoryChipsContainer'), 'draft-preview renders category chips in Publish modal');
    assert(draftPreview.includes('categoryIds: selectedCategoryIds'), 'draft-preview passes categoryIds when confirming publish');
    // Ensure draft save does not enforce categories
    assert(!draftPreview.match(/handleConfirmMoveToDraft[\s\S]*?selectedCategoryIds\.length >= 1/), 'Draft saving does NOT force category selection');
  } catch (err) {
    assert(false, `Test 6 failed: ${err.message}`);
  }

  // ── TEST 7: Explore Screen (explore.tsx) ─────────────────────────────────────
  console.log('\n--- Test 7: Explore Package Discovery Screen (explore.tsx) ---');
  try {
    const exploreContent = fs.readFileSync(
      path.join(rootDir, 'src', 'app', '(tabs)', 'explore.tsx'),
      'utf-8'
    );

    assert(exploreContent.includes('getPublishedPackages'), 'explore.tsx loads real packages via getPublishedPackages');
    assert(exploreContent.includes('getCategories'), 'explore.tsx loads canonical categories via getCategories');
    assert(exploreContent.includes('searchQuery') && exploreContent.includes('setSearchQuery'), 'explore.tsx has search state');
    assert(exploreContent.includes('selectedCategorySlug'), 'explore.tsx has category filter state');
    assert(exploreContent.includes('renderCategoryPill'), 'explore.tsx renders horizontal category pills');
    assert(exploreContent.includes('renderPackageCard'), 'explore.tsx renders real package cards');
    assert(exploreContent.includes('/package-details'), 'Tapping a card navigates to /package-details');
    assert(exploreContent.includes('RefreshControl'), 'explore.tsx supports pull-to-refresh');
    assert(exploreContent.includes('renderEmptyState') && exploreContent.includes('No Packages Found'), 'explore.tsx provides clean empty state');
    assert(!exploreContent.includes('fake') && !exploreContent.includes('mockPackages'), 'explore.tsx uses ZERO fake packages');
  } catch (err) {
    assert(false, `Test 7 failed: ${err.message}`);
  }

  // ── TEST 8: Package Details Screen (package-details.tsx) ────────────────────
  console.log('\n--- Test 8: Customer Package Details Screen (package-details.tsx) ---');
  try {
    const detailsContent = fs.readFileSync(
      path.join(rootDir, 'src', 'app', 'package-details.tsx'),
      'utf-8'
    );

    assert(detailsContent.includes('getPublishedPackageById'), 'package-details fetches package data via getPublishedPackageById');
    assert(detailsContent.includes('restoreItineraryFromData'), 'package-details restores day-by-day itinerary');
    assert(detailsContent.includes('heroImage') && detailsContent.includes('coverUri'), 'package-details renders cover image header');
    assert(detailsContent.includes('packageData.destination') && detailsContent.includes('packageData.title'), 'package-details displays title and destination');
    assert(detailsContent.includes('packageData.price'), 'package-details displays package price');
    assert(detailsContent.includes('categoryChip') && detailsContent.includes('categories.map'), 'package-details displays category chips');
    assert(detailsContent.includes('Join / Book This Trip'), 'package-details displays prominent [ Join / Book This Trip ] button');
    assert(detailsContent.includes('Booking Coming Soon'), 'Tapping book button displays clear upcoming phase message');
    assert(!detailsContent.includes('joinCode') && !detailsContent.includes('clientGroup'), 'package-details strictly excludes private join codes & client groups');
  } catch (err) {
    assert(false, `Test 8 failed: ${err.message}`);
  }

  // ── TEST 9: Normal User Home Connectivity (NormalUserHome.tsx) ──────────────
  console.log('\n--- Test 9: NormalUserHome Navigation to Explore ---');
  try {
    const homeContent = fs.readFileSync(
      path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'),
      'utf-8'
    );

    assert(homeContent.includes("router.push('/(tabs)/explore'"), 'Top right search circle navigates to Explore');
    assert(homeContent.includes("pathname: '/(tabs)/explore'") && homeContent.includes('onSubmitEditing'), 'Search bar input submission navigates to Explore with search query');
    assert(homeContent.includes("pathname: '/(tabs)/explore'") && homeContent.includes('selectedCategory'), 'Category filter pills navigate to Explore with selected category');
  } catch (err) {
    assert(false, `Test 9 failed: ${err.message}`);
  }

  // ── SUMMARY ─────────────────────────────────────────────────────────────────
  console.log('\n=================================================================');
  console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
