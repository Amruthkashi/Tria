// scratch/test-active-dates.mjs
import assert from 'assert';

function isTripActiveToday(startDateStr, endDateStr) {
  try {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    
    // Normalize string dates to YYYY-MM-DD
    const normalize = (dStr) => {
      const parts = dStr.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
      return dStr;
    };

    const start = normalize(startDateStr);
    const end = normalize(endDateStr);

    return todayStr >= start && todayStr <= end;
  } catch (e) {
    return false;
  }
}

function calculateTripProgress(startDateStr, endDateStr, totalDays) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const start = new Date(startDateStr);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDateStr);
    end.setHours(0, 0, 0, 0);

    const totalDurationDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const resolvedTotal = totalDays || totalDurationDays;

    const diffFromStart = Math.round((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const currentDay = Math.min(resolvedTotal, Math.max(1, diffFromStart + 1));

    const daysRemaining = Math.max(0, Math.round((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));

    const progressPercent = Math.min(100, Math.max(0, Math.round((currentDay / resolvedTotal) * 100)));

    return {
      currentDay,
      totalDays: resolvedTotal,
      dayProgress: `Day ${currentDay} of ${resolvedTotal}`,
      daysLeft: daysRemaining > 0 ? `${daysRemaining} Days remaining` : 'Last Day',
      progressPercent,
    };
  } catch (e) {
    return {
      currentDay: 1,
      totalDays: totalDays || 1,
      dayProgress: `Day 1 of ${totalDays || 1}`,
      daysLeft: 'Active now',
      progressPercent: 10,
    };
  }
}

console.log('--- TEST 1: Current Date & Active Trips ---');
const today = new Date();
console.log('Today is:', today.toISOString().slice(0, 10));

const trips = [
  {
    id: 'trip-1',
    title: 'Goa Luxury Coastal Escape',
    startDate: '2026-09-05',
    endDate: '2026-09-11',
    totalDays: 7,
    status: 'Published',
  },
  {
    id: 'trip-2',
    title: 'Swiss Alps Scenic Express',
    startDate: '2026-10-10',
    endDate: '2026-10-16',
    totalDays: 7,
    status: 'Published',
  },
  {
    id: 'trip-3',
    title: 'Past Summer Vacation',
    startDate: '2026-08-01',
    endDate: '2026-08-07',
    totalDays: 7,
    status: 'Published',
  },
  {
    id: 'trip-4',
    title: 'Draft Trip Running Today',
    startDate: '2026-09-05',
    endDate: '2026-09-11',
    totalDays: 7,
    status: 'Draft',
  }
];

// Active trip filter logic in HomeScreen:
// const publishedTrips = trips.filter(t => t.status === 'Published');
// const activeTrips = publishedTrips.filter(t => isTripActiveToday(t.startDate, t.endDate));
const publishedTrips = trips.filter(t => t.status === 'Published');
const activeTrips = publishedTrips.filter(t => isTripActiveToday(t.startDate, t.endDate));

console.log('Total published trips:', publishedTrips.length);
console.log('Active trips running today:', activeTrips.map(t => t.title));

assert.strictEqual(activeTrips.length, 1);
assert.strictEqual(activeTrips[0].title, 'Goa Luxury Coastal Escape');

const progress = calculateTripProgress(activeTrips[0].startDate, activeTrips[0].endDate, activeTrips[0].totalDays);
console.log('Calculated progress for Goa:', progress);

assert.strictEqual(progress.currentDay, 3);
assert.strictEqual(progress.totalDays, 7);
assert.strictEqual(progress.dayProgress, 'Day 3 of 7');
assert.strictEqual(progress.daysLeft, '4 Days remaining');

console.log('--- TEST 2: Empty State Check (when no trips active) ---');
const futureOnlyTrips = trips.slice(1, 3); // Swiss Alps & Past trip
const activeFutureOnly = futureOnlyTrips.filter(t => t.status === 'Published' && isTripActiveToday(t.startDate, t.endDate));
console.log('Active count with no matching dates:', activeFutureOnly.length);
assert.strictEqual(activeFutureOnly.length, 0);

console.log('\nAll Active Trip Date & Progress assertions passed successfully!');
