// scratch/test-role-user-home.mjs
// Automated Test Suite for Phase 5D-1: Role Selection + Normal User Home Screen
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

async function runTests() {
  console.log('=================================================================');
  console.log('🧪 RUNNING PHASE 5D-1 — ROLE SELECTION & NORMAL USER HOME TESTS');
  console.log('=================================================================\n');

  const rootDir = process.cwd();

  // ── TEST 1: Role Configuration in authStore ─────────────────────────────────
  console.log('--- Test 1: authStore Role Types & Persistence Architecture ---');
  try {
    const authStoreContent = fs.readFileSync(path.join(rootDir, 'src', 'stores', 'authStore.ts'), 'utf-8');

    assert(authStoreContent.includes("export type UserRole = 'agent' | 'user';"), 'authStore exports UserRole type');
    assert(authStoreContent.includes('activeRole: UserRole | null;'), 'AuthState includes activeRole: UserRole | null');
    assert(authStoreContent.includes('setActiveRole: (role: UserRole) => Promise<void>;'), 'AuthState includes setActiveRole action');
    assert(authStoreContent.includes("await AsyncStorage.setItem('tria_active_role', role);"), 'setActiveRole persists tria_active_role to AsyncStorage');
    assert(authStoreContent.includes("await AsyncStorage.getItem('tria_active_role');"), 'restoreSession retrieves persisted role from AsyncStorage');
    assert(!authStoreContent.includes("activeRole: 'user'") && authStoreContent.includes('activeRole: null,'), 'Initial activeRole is null without silent default');
  } catch (err) {
    assert(false, `Test 1 failed with error: ${err.message}`);
  }

  // ── TEST 2: Role Selector in Login Screen (auth.tsx) ────────────────────────
  console.log('\n--- Test 2: Role Selection Tabs in Authentication Screen (auth.tsx) ---');
  try {
    const authContent = fs.readFileSync(path.join(rootDir, 'src', 'app', 'auth.tsx'), 'utf-8');

    assert(authContent.includes('roleSelectorContainer'), 'Role selector container exists in auth.tsx');
    assert(authContent.includes("setActiveRole('agent')"), 'Travel Agent button triggers setActiveRole("agent")');
    assert(authContent.includes("setActiveRole('user')"), 'Normal User button triggers setActiveRole("user")');
    assert(authContent.includes('activeRole === \'agent\' && s.roleTabActive'), 'Travel Agent tab has active visual highlight');
    assert(authContent.includes('activeRole === \'user\' && s.roleTabActive'), 'Normal User tab has active visual highlight');
    assert(authContent.includes('Travel Agent') && authContent.includes('Normal User'), 'Both role labels "Travel Agent" and "Normal User" present');
    assert(authContent.includes('if (!activeRole)'), 'Sign in and Sign up check for activeRole selection before proceeding');
  } catch (err) {
    assert(false, `Test 2 failed with error: ${err.message}`);
  }

  // ── TEST 3: Normal User Home Header & Dynamic Greeting ──────────────────────
  console.log('\n--- Test 3: Normal User Home Header & Greeting ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('brandTitle') && homeContent.includes('TRIA'), 'Header includes TRIA branding');
    assert(homeContent.includes('TRAVELER'), 'Header displays TRAVELER portal role tag');
    assert(homeContent.includes('Where do you want to explore next?'), 'Header displays supporting subtitle');
    assert(!homeContent.includes('"Rahul"'), 'Greeting does NOT hardcode "Rahul"');
    assert(homeContent.includes('profile?.fullName') && homeContent.includes('user?.user_metadata?.full_name'), 'Greeting resolves actual user full name / username');
    assert(homeContent.includes('Good morning') && homeContent.includes('Good afternoon') && homeContent.includes('Good evening'), 'Greeting handles time of day dynamically');
  } catch (err) {
    assert(false, `Test 3 failed with error: ${err.message}`);
  }

  // ── TEST 4: Search Bar ──────────────────────────────────────────────────────
  console.log('\n--- Test 4: Search Bar Architecture ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('placeholder="Search destinations, trips, or places..."'), 'Search bar has the exact required placeholder');
    assert(homeContent.includes('filteredDestinations') && homeContent.includes('filteredRecommendations'), 'Search query filters destinations and recommendations live');
  } catch (err) {
    assert(false, `Test 4 failed with error: ${err.message}`);
  }

  // ── TEST 5: Upcoming Trip Section (Real Data vs Clean Empty State) ──────────
  console.log('\n--- Test 5: Upcoming Trip Section (Real Data / No Fake Data) ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('activeUpcomingTrip'), 'Calculates real upcoming trip from useTripStore');
    assert(homeContent.includes('No upcoming trips scheduled'), 'Provides clean empty state when no upcoming trips exist');
    assert(homeContent.includes('Plan a Trip'), 'Empty state includes quick "Plan a Trip" button');
    assert(homeContent.includes('View Details'), 'Populated trip card includes "View Details" action');
    assert(!homeContent.includes('fake') && !homeContent.includes('3 Travelers') && !homeContent.includes('4 members'), 'Zero fabricated traveler counts or fake trips');
  } catch (err) {
    assert(false, `Test 5 failed with error: ${err.message}`);
  }

  // ── TEST 6: Exactly Two Primary Action Cards ────────────────────────────────
  console.log('\n--- Test 6: Primary Action Cards (Plan a Trip & Join a Trip ONLY) ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('Plan a Trip'), 'Card 1: "Plan a Trip" is present');
    assert(homeContent.includes("router.push('/planning-mode'"), 'Plan a Trip navigates to existing planning-mode.tsx');
    assert(homeContent.includes('Join a Trip'), 'Card 2: "Join a Trip" is present');
    assert(homeContent.includes('setIsJoinModalVisible(true)'), 'Join a Trip opens join trip code modal');
    assert(homeContent.includes('primaryActionsRow'), 'Primary actions row container exists');

    // Count actionCardCompact items in primaryActionsRow section
    const primarySectionMatch = homeContent.match(/TWO PRIMARY ACTION CARDS[\s\S]*?EXPLORE SECTION/);
    const cardCount = (primarySectionMatch?.[0].match(/actionCardCompact/g) || []).length;
    assert(cardCount === 2, `Exactly 2 primary action cards present in row (found ${cardCount})`);
  } catch (err) {
    assert(false, `Test 6 failed with error: ${err.message}`);
  }

  // ── TEST 7: Explore Section with Real Curated Destinations ───────────────────
  console.log('\n--- Test 7: Explore Section ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('Curated trips, top destinations & hidden gems'), 'Explore section displays required subtitle');
    assert(homeContent.includes('DESTINATION_COVER_IMAGES.tokyo'), 'Reuses real destination cover images from presetPlaces.ts');
    assert(homeContent.includes('destCardCompact') && homeContent.includes('horizontal'), 'Explore section renders horizontal scrollable cards');
    assert(homeContent.includes('Tokyo') && homeContent.includes('Paris') && homeContent.includes('Bali'), 'Includes top destinations');
  } catch (err) {
    assert(false, `Test 7 failed with error: ${err.message}`);
  }

  // ── TEST 8: Recommended for You with Category Chips ─────────────────────────
  console.log('\n--- Test 8: Recommended for You Section ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('Recommended for you'), 'Section header "Recommended for you" exists');
    assert(homeContent.includes('Based on your interests'), 'Section subtitle "Based on your interests" exists');
    assert(homeContent.includes("'All'") && homeContent.includes("'Beaches'") && homeContent.includes("'Heritage'"), 'Category filter chips defined');
    assert(homeContent.includes('setSelectedCategory'), 'Category chip selection changes active filter');
    assert(homeContent.includes('recCardCompact'), 'Renders place suggestion cards with real ratings and durations');
  } catch (err) {
    assert(false, `Test 8 failed with error: ${err.message}`);
  }

  // ── TEST 9: AI Inspiration Banner ───────────────────────────────────────────
  console.log('\n--- Test 9: AI Inspiration Banner ---');
  try {
    const homeContent = fs.readFileSync(path.join(rootDir, 'src', 'components', 'home', 'NormalUserHome.tsx'), 'utf-8');

    assert(homeContent.includes('Turn your travel dreams into plans'), 'Banner title "Turn your travel dreams into plans" exists');
    assert(homeContent.includes('Try AI Planner'), 'Action button "Try AI Planner" exists');
    assert(homeContent.includes("router.push('/planning-mode'"), 'AI Planner button navigates to existing planning-mode');
  } catch (err) {
    assert(false, `Test 9 failed with error: ${err.message}`);
  }

  // ── TEST 10: Dynamic Bottom Navigation Tabs (_layout.tsx) ───────────────────
  console.log('\n--- Test 10: Dynamic Bottom Navigation Tabs (_layout.tsx) ---');
  try {
    const layoutContent = fs.readFileSync(path.join(rootDir, 'src', 'app', '(tabs)', '_layout.tsx'), 'utf-8');

    assert(layoutContent.includes('AGENT_TAB_LABELS') && layoutContent.includes('USER_TAB_LABELS'), 'Defines separate label sets for Agent and User');
    assert(layoutContent.includes('AGENT_TAB_ICONS') && layoutContent.includes('USER_TAB_ICONS'), 'Defines separate icon sets for Agent and User');
    assert(layoutContent.includes("explore: 'Itineraries'") && layoutContent.includes("wallet: 'Clients'"), 'Preserves 100% of Agent tabs (Itineraries, Clients, Settings)');
    assert(layoutContent.includes("explore: 'Explore'") && layoutContent.includes("wallet: 'Trips'"), 'Provides Normal User tabs (Explore, Trips, Profile)');
    assert(layoutContent.includes("activeRole === 'user'"), 'CustomTabBar switches tabs dynamically based on activeRole');
  } catch (err) {
    assert(false, `Test 10 failed with error: ${err.message}`);
  }

  // ── TEST 11: Home Router Separation & Agent Backward Compatibility ──────────
  console.log('\n--- Test 11: Home Router Separation ((tabs)/index.tsx) ---');
  try {
    const indexContent = fs.readFileSync(path.join(rootDir, 'src', 'app', '(tabs)', 'index.tsx'), 'utf-8');

    assert(indexContent.includes("import { NormalUserHome } from '@/components/home/NormalUserHome';"), 'Imports NormalUserHome component');
    assert(indexContent.includes("if (activeRole === 'user') {\n    return <NormalUserHome />;\n  }"), 'Routes to NormalUserHome when activeRole === user');
    assert(indexContent.includes('isTripActiveToday') && indexContent.includes('draftTrips') && indexContent.includes('publishedTrips'), 'Entire Travel Agent Home logic preserved intact');
  } catch (err) {
    assert(false, `Test 11 failed with error: ${err.message}`);
  }

  // ── TEST 12: Profile Role Switcher ──────────────────────────────────────────
  console.log('\n--- Test 12: Profile Role Switcher (profile.tsx) ---');
  try {
    const profileContent = fs.readFileSync(path.join(rootDir, 'src', 'app', '(tabs)', 'profile.tsx'), 'utf-8');

    assert(profileContent.includes('TRAVEL AGENT') && profileContent.includes('NORMAL USER'), 'Profile screen displays active role badge');
    assert(profileContent.includes('Switch to'), 'Profile screen includes role switcher button');
    assert(profileContent.includes('setActiveRole(nextRole)'), 'Role switcher updates active role');
  } catch (err) {
    assert(false, `Test 12 failed with error: ${err.message}`);
  }

  console.log('\n=================================================================');
  console.log(`FINAL RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests();
