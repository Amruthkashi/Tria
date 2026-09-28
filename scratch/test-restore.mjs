import { execSync } from 'child_process';
import pg from 'pg';

const client = new pg.Client({
  connectionString: 'Host=localhost;Port=5432;Database=TRIA;Username=postgres;Password=Amruth@8945;',
});

await client.connect();

const res = await client.query('SELECT id, title, status, destination, total_days, itinerary_data FROM trips ORDER BY created_at DESC');

console.log(`Loaded ${res.rows.length} trips from PostgreSQL`);

// Current implementation of restoreItineraryFromData from tripApi.ts
function currentRestore(itineraryData) {
  if (!itineraryData) return {};
  let data = itineraryData;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return {}; }
  }
  const restored = {};
  if (data.days && Array.isArray(data.days)) {
    data.days.forEach((dayObj, index) => {
      const dNum = Number(dayObj.day ?? dayObj.dayNumber ?? dayObj.dayIndex ?? index + 1);
      const rawActivities = dayObj.activities || dayObj.items || dayObj.places || [];
      if (!Array.isArray(rawActivities)) return;
      const dayActivities = [];
      rawActivities.forEach((item, idx) => {
        if ((item.type === 'booking' || item.type === 'free_slot') && !item.activity) return;
        if (item.activity && typeof item.activity === 'object') {
          const act = item.activity;
          dayActivities.push({ id: act.id, title: act.title || item.title || 'Activity' });
          return;
        }
        dayActivities.push({ id: item.id, title: item.title || item.name || 'Activity' });
      });
      restored[dNum] = dayActivities;
    });
    return restored;
  }
  if (typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data).filter((k) => !isNaN(Number(k)));
    if (keys.length > 0) {
      keys.forEach((key) => {
        const dNum = Number(key);
        if (Array.isArray(data[key])) restored[dNum] = data[key];
      });
      return restored;
    }
  }
  return restored;
}

for (const row of res.rows) {
  const restored = currentRestore(row.itinerary_data);
  let totalAct = 0;
  for (const day in restored) {
    totalAct += restored[day].length;
  }
  console.log(`Trip: "${row.title}" (${row.status}) -> Restored days: ${Object.keys(restored).length}, Total activities: ${totalAct}`);
}

await client.end();
