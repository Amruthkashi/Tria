import fs from 'fs';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function run() {
  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // First, let's inspect the latest trips from the database
  const tripsResp = await fetch(`${API_BASE_URL}/api/trips`, { headers });
  if (tripsResp.ok) {
    const trips = await tripsResp.json();
    console.log(`Found ${trips.length} trips.`);
    for (const t of trips.slice(0, 5)) {
      console.log(`Trip: ${t.id} | ${t.title} | ${t.destination} | Status: ${t.status}`);
      if (t.itineraryData) {
        console.log(`  Itinerary days count:`, t.itineraryData.days?.length || t.itineraryData.Days?.length);
        const days = t.itineraryData.days || t.itineraryData.Days || [];
        for (const d of days) {
          const acts = d.activities || d.Activities || [];
          for (const a of acts) {
            const travel = a.travelTimeMinutes ?? a.TravelTimeMinutes;
            const start = a.startTime ?? a.StartTime;
            const end = a.endTime ?? a.EndTime;
            const dur = a.durationMinutes ?? a.DurationMinutes;
            const title = a.title ?? a.Title;
            if (travel > 120 || end === '23:59' || end === '23:59:00') {
              console.log(`  🚨 CORRUPTED ACTIVITY in Day ${d.dayNumber || d.DayNumber}: "${title}" [${start} - ${end}] (${dur}m) travel: ${travel}m`);
            }
          }
        }
      }
    }
  }
}

run().catch(console.error);
