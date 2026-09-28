import pg from './node_modules/pg/esm/index.mjs';

const pool = new pg.Pool({ host: 'localhost', port: 5432, user: 'postgres', password: '', database: 'TRIA' });

async function main() {
  const res = await pool.query('SELECT "Id", "Title", "Destination", "Status", "UpdatedAt", "CreatedAt", "ItineraryData" FROM "Trips" ORDER BY COALESCE("UpdatedAt", "CreatedAt") DESC LIMIT 10');
  for (const r of res.rows) {
    console.log(`TRIP: ${r.Id} | ${r.Title} | ${r.Destination} | ${r.UpdatedAt || r.CreatedAt}`);
    if (r.ItineraryData) {
      const data = typeof r.ItineraryData === 'string' ? JSON.parse(r.ItineraryData) : r.ItineraryData;
      const days = data.days || data.Days || [];
      for (const d of days) {
        console.log(`  Day ${d.dayNumber || d.DayNumber}:`);
        for (const a of (d.activities || d.Activities || [])) {
          const travel = a.travelTimeMinutes ?? a.TravelTimeMinutes;
          const start = a.startTime ?? a.StartTime;
          const end = a.endTime ?? a.EndTime;
          const dur = a.durationMinutes ?? a.DurationMinutes;
          const title = a.title ?? a.Title;
          console.log(`    - ${title} [${start} - ${end}] (${dur}m) [travel: ${travel}m]`);
        }
      }
    }
  }
  await pool.end();
}

main().catch(console.error);
