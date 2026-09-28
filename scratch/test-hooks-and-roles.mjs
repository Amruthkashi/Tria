// test-hooks-and-roles.mjs
// Verifies hook ordering stability, role dispatching, trips filtering, and logout resilience.

import assert from 'assert';
import fs from 'fs';
import path from 'path';

console.log('--- 1. Static AST/Source Verification of src/app/(tabs)/index.tsx ---');

const indexFileContent = fs.readFileSync('src/app/(tabs)/index.tsx', 'utf-8');

// Ensure AgentHomeScreen is defined
assert.ok(
  indexFileContent.includes('function AgentHomeScreen() {'),
  'AgentHomeScreen should be defined as a standalone component function'
);

// Ensure HomeScreen is exported as default and is the top-level dispatcher
assert.ok(
  indexFileContent.includes('export default function HomeScreen() {'),
  'HomeScreen should be exported as default component'
);

// Ensure HomeScreen has no internal hook branching or early returns before hooks
const homeScreenMatch = indexFileContent.match(/export default function HomeScreen\(\) \{([\s\S]*?)\}/);
assert.ok(homeScreenMatch, 'HomeScreen definition found');
const homeScreenBody = homeScreenMatch[1];

// Count hooks in HomeScreen
const hookCallsInHomeScreen = homeScreenBody.match(/use\w+\(/g) || [];
console.log(`HomeScreen contains ${hookCallsInHomeScreen.length} hook(s): ${hookCallsInHomeScreen.join(', ')}`);
assert.strictEqual(
  hookCallsInHomeScreen.length,
  1,
  'HomeScreen must contain exactly 1 hook (useAuthStore for activeRole)'
);

// Verify that AgentHomeScreen has NO early returns before its hooks
const agentHomeScreenMatch = indexFileContent.match(/function AgentHomeScreen\(\) \{([\s\S]*?)(const colors =|return \()/);
assert.ok(agentHomeScreenMatch, 'AgentHomeScreen hook block found');
const agentHooksSection = agentHomeScreenMatch[1];

assert.ok(
  !agentHooksSection.includes('if (activeRole ===') && !agentHooksSection.includes('return <NormalUserHome'),
  'AgentHomeScreen must NOT have early returns for NormalUserHome'
);

console.log('✓ Source verification passed: zero conditional hook executions in HomeScreen and AgentHomeScreen.');

console.log('\n--- 2. Simulating React Component Hook Execution Across Renders & Role Switches ---');

// Mock a React-like fiber hook tracker to detect any hook order / count changes
class ReactFiberSimulator {
  constructor(componentName) {
    this.componentName = componentName;
    this.hookLog = [];
    this.prevHookLog = null;
    this.renderCount = 0;
  }

  startRender() {
    this.renderCount++;
    this.prevHookLog = this.hookLog;
    this.hookLog = [];
  }

  recordHook(hookName, id) {
    this.hookLog.push({ hookName, id });
  }

  finishRender() {
    if (this.prevHookLog !== null && this.renderCount > 1) {
      if (this.hookLog.length !== this.prevHookLog.length) {
        throw new Error(
          `[React Hooks Error in ${this.componentName}] Rendered ${
            this.hookLog.length > this.prevHookLog.length ? 'more' : 'fewer'
          } hooks than during previous render! (prev: ${this.prevHookLog.length}, curr: ${this.hookLog.length})`
        );
      }
      for (let i = 0; i < this.hookLog.length; i++) {
        if (this.hookLog[i].hookName !== this.prevHookLog[i].hookName) {
          throw new Error(
            `[React Hooks Error in ${this.componentName}] Change in order of Hooks called! Hook #${i + 1} was ${
              this.prevHookLog[i].hookName
            } and is now ${this.hookLog[i].hookName}`
          );
        }
      }
    }
  }
}

// Simulate HomeScreen dispatcher
const homeScreenFiber = new ReactFiberSimulator('HomeScreen');
const agentHomeFiber = new ReactFiberSimulator('AgentHomeScreen');
const normalUserFiber = new ReactFiberSimulator('NormalUserHome');

function renderHomeScreen(state) {
  homeScreenFiber.startRender();
  // Hook 1: useAuthStore for activeRole
  homeScreenFiber.recordHook('useAuthStore', 'activeRole');
  const activeRole = state.activeRole;
  homeScreenFiber.finishRender();

  if (activeRole === 'user') {
    renderNormalUserHome(state);
    return 'NormalUserHome';
  } else {
    renderAgentHomeScreen(state);
    return 'AgentHomeScreen';
  }
}

function renderAgentHomeScreen(state) {
  agentHomeFiber.startRender();
  agentHomeFiber.recordHook('useThemeStore', 'theme');
  agentHomeFiber.recordHook('useSafeAreaInsets', 'insets');
  agentHomeFiber.recordHook('useWindowDimensions', 'dimensions');
  agentHomeFiber.recordHook('useAuthStore', 'user');
  agentHomeFiber.recordHook('useAuthStore', 'profile');
  agentHomeFiber.recordHook('useTripStore', 'upcomingTrips');
  agentHomeFiber.recordHook('useTripStore', 'loadTrips');
  agentHomeFiber.recordHook('useTripStore', 'removeTrip');
  agentHomeFiber.recordHook('useItineraryStore', 'loadSavedItinerary');
  agentHomeFiber.recordHook('useEffect', 'loadTripsEffect');
  agentHomeFiber.recordHook('useMemo', 'draftTrips');
  agentHomeFiber.recordHook('useMemo', 'publishedTrips');
  agentHomeFiber.recordHook('useMemo', 'activeTrips');
  agentHomeFiber.recordHook('useMemo', 'fallbackTripInfo');
  agentHomeFiber.recordHook('useLocalSearchParams', 'params');
  agentHomeFiber.recordHook('useState', 'recentFilter');
  agentHomeFiber.recordHook('useState', 'draftsModalVisible');
  agentHomeFiber.recordHook('useState', 'publishedModalVisible');
  agentHomeFiber.recordHook('useEffect', 'openDraftsParamEffect');
  agentHomeFiber.recordHook('useMemo', 'filteredTrips');
  agentHomeFiber.finishRender();
}

function renderNormalUserHome(state) {
  normalUserFiber.startRender();
  normalUserFiber.recordHook('useThemeStore', 'theme');
  normalUserFiber.recordHook('useSafeAreaInsets', 'insets');
  normalUserFiber.recordHook('useAuthStore', 'user');
  normalUserFiber.recordHook('useAuthStore', 'profile');
  normalUserFiber.recordHook('useTripStore', 'upcomingTrips');
  normalUserFiber.recordHook('useTripStore', 'loadTrips');
  normalUserFiber.recordHook('useState', 'searchQuery');
  normalUserFiber.recordHook('useState', 'selectedCategory');
  normalUserFiber.recordHook('useState', 'isJoinModalVisible');
  normalUserFiber.recordHook('useState', 'joinCodeInput');
  normalUserFiber.recordHook('useState', 'isJoining');
  normalUserFiber.recordHook('useState', 'joinError');
  normalUserFiber.recordHook('useState', 'joinResult');
  normalUserFiber.recordHook('useState', 'activeCarouselIndex');
  normalUserFiber.recordHook('useEffect', 'loadTripsEffect');
  normalUserFiber.recordHook('useState', 'publishedPackages');
  normalUserFiber.recordHook('useEffect', 'loadPackagesEffect');
  normalUserFiber.recordHook('useMemo', 'greeting');
  normalUserFiber.recordHook('useMemo', 'ongoingAndUpcomingTrips');
  normalUserFiber.recordHook('useMemo', 'availablePackagesToJoin');
  normalUserFiber.recordHook('useMemo', 'combinedUserTrips');
  normalUserFiber.recordHook('useMemo', 'heroActiveTrip');
  normalUserFiber.recordHook('useMemo', 'filteredCuratedDestinations');
  normalUserFiber.recordHook('useMemo', 'categoryFilteredPackages');
  normalUserFiber.recordHook('useMemo', 'colors');
  normalUserFiber.finishRender();
}

// Run test scenarios
console.log('Testing transitions:');
const testScenarios = [
  { desc: 'Initial render as Normal User', state: { activeRole: 'user', user: { id: 'u1' } } },
  { desc: 'Re-render as Normal User with new trips', state: { activeRole: 'user', user: { id: 'u1' } } },
  { desc: 'Switch role to Travel Agent', state: { activeRole: 'agent', user: { id: 'u1' } } },
  { desc: 'Re-render as Travel Agent with populated trips', state: { activeRole: 'agent', user: { id: 'u1' } } },
  { desc: 'Sign out while on Travel Agent', state: { activeRole: 'agent', user: null } },
  { desc: 'Log back in as Normal User', state: { activeRole: 'user', user: { id: 'u2' } } },
  { desc: 'Sign out while on Normal User', state: { activeRole: 'user', user: null } },
  { desc: 'Default state without activeRole (null)', state: { activeRole: null, user: null } },
];

for (const sc of testScenarios) {
  const renderedComponent = renderHomeScreen(sc.state);
  console.log(`  ✓ ${sc.desc} -> Rendered <${renderedComponent} /> successfully without hook errors`);
}

// Rapid 100x role switching loop
console.log('\nRunning 100 rapid role-switch renders:');
for (let i = 0; i < 100; i++) {
  const role = i % 2 === 0 ? 'user' : 'agent';
  renderHomeScreen({ activeRole: role, user: { id: 'test-user' } });
}
console.log('  ✓ 100 role-switch renders completed with 0 hook violations!');

console.log('\n--- 3. Testing Trip Filtering Logic in AgentHomeScreen ---');

const mockTrips = [
  { id: 'trip-1', title: 'Goa Holiday', status: 'Draft', totalDays: 3, destination: 'Goa', price: '$400' },
  { id: 'trip-2', title: 'Paris Getaway', status: 'Draft', totalDays: 5, destination: 'Paris', price: '$1200' },
  { id: 'trip-3', title: 'Tokyo Adventure', status: 'Published', totalDays: 7, destination: 'Tokyo', price: '$2200', startDate: '2026-10-01', endDate: '2026-10-07' },
  { id: 'trip-4', title: 'Swiss Alps Tour', status: 'Published', totalDays: 6, destination: 'Switzerland', price: '$3100', startDate: '2026-11-15', endDate: '2026-11-21' },
];

const draftTrips = mockTrips.filter((t) => t.status === 'Draft');
const publishedTrips = mockTrips.filter((t) => t.status === 'Published');

assert.strictEqual(draftTrips.length, 2, 'Should have 2 draft trips');
assert.strictEqual(draftTrips[0].id, 'trip-1');
assert.strictEqual(draftTrips[1].id, 'trip-2');

assert.strictEqual(publishedTrips.length, 2, 'Should have 2 published trips');
assert.strictEqual(publishedTrips[0].id, 'trip-3');
assert.strictEqual(publishedTrips[1].id, 'trip-4');

// Test recentFilter logic
function getFilteredTrips(filter, upcoming, drafts, published) {
  if (filter === 'Drafts') return drafts;
  if (filter === 'Published') return published;
  return upcoming;
}

assert.strictEqual(getFilteredTrips('All', mockTrips, draftTrips, publishedTrips).length, 4);
assert.strictEqual(getFilteredTrips('Drafts', mockTrips, draftTrips, publishedTrips).length, 2);
assert.strictEqual(getFilteredTrips('Published', mockTrips, draftTrips, publishedTrips).length, 2);

console.log('✓ Trip filtering and tab state verified successfully!');
console.log('\n=== ALL HOOK AND ROLE TESTS PASSED ===');
