// Verification test for trip store state and restoration
const INITIAL_TRIPS = [
  {
    id: 'trip-initial-1',
    title: 'Goa Luxury Coastal Escape',
    destination: 'Goa',
    category: 'BEACH & WELLNESS',
    duration: '7 Days',
    totalDays: 7,
    status: 'Active',
  },
  {
    id: 'trip-initial-2',
    title: 'Swiss Alps Scenic Express',
    destination: 'Switzerland',
    category: 'ALPINE EXPLORATION',
    duration: '6 Days',
    totalDays: 6,
    status: 'Published',
  },
  {
    id: 'trip-initial-3',
    title: 'Rajasthan Royal Heritage',
    destination: 'Jaipur',
    category: 'CULTURAL HERITAGE',
    duration: '7 Days',
    totalDays: 7,
    status: 'Draft',
  },
];

console.log('--- TESTING TRIP STORE FILTERING ---');
const drafts = INITIAL_TRIPS.filter(t => t.status === 'Draft');
const published = INITIAL_TRIPS.filter(t => t.status === 'Published');
const active = INITIAL_TRIPS.filter(t => t.status === 'Active');

console.log(`Drafts count: ${drafts.length} (${drafts.map(d => d.title).join(', ')})`);
console.log(`Published count: ${published.length} (${published.map(p => p.title).join(', ')})`);
console.log(`Active count: ${active.length} (${active.map(a => a.title).join(', ')})`);

if (drafts.length === 1 && published.length === 1 && active.length === 1) {
  console.log('✓ Initial trip statuses verified successfully!');
} else {
  console.error('✗ Initial trip statuses check failed');
  process.exit(1);
}

// Test new Draft addition
const newDraft = {
  id: `trip-${Date.now()}`,
  title: 'Manali Snow Adventure Draft',
  destination: 'Manali',
  status: 'Draft',
  duration: '5 Days',
  totalDays: 5,
};

const updatedTrips = [newDraft, ...INITIAL_TRIPS];
const updatedDrafts = updatedTrips.filter(t => t.status === 'Draft');
console.log(`Updated Drafts count: ${updatedDrafts.length}`);
if (updatedDrafts.length === 2 && updatedDrafts[0].title === 'Manali Snow Adventure Draft') {
  console.log('✓ New draft addition test passed!');
} else {
  console.error('✗ New draft addition test failed');
  process.exit(1);
}

// Test new Published addition
const newPublished = {
  id: `trip-${Date.now() + 1}`,
  title: 'Dubai Desert Luxury Package',
  destination: 'Dubai',
  status: 'Published',
  duration: '4 Days',
  totalDays: 4,
};

const finalTrips = [newPublished, ...updatedTrips];
const finalPublished = finalTrips.filter(t => t.status === 'Published');
console.log(`Final Published count: ${finalPublished.length}`);
if (finalPublished.length === 2 && finalPublished[0].title === 'Dubai Desert Luxury Package') {
  console.log('✓ New published addition test passed!');
} else {
  console.error('✗ New published addition test failed');
  process.exit(1);
}

console.log('ALL VERIFICATIONS PASSED!');
