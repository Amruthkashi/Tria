// scratch/analyze-phase6-audit.mjs
import fs from 'fs';

const data = JSON.parse(fs.readFileSync('C:/Users/amruth.ks/.gemini/antigravity/brain/e09c7993-9b96-4f7e-9830-d012a2316b03/scratch/phase6-audit-raw.json', 'utf8'));

for (const entry of data) {
  console.log('================================================================');
  console.log(`EVALUATION FOR: ${entry.profile.name}`);
  console.log(`Destination: ${entry.profile.destination}, Days: ${entry.profile.numberOfDays}, Type: ${entry.profile.travelerType}`);
  console.log(`Pace: ${entry.profile.pace}, Budget: ${entry.profile.budgetTier}`);
  console.log(`Vibe: ${entry.profile.travelStyle.join(', ')}`);
  console.log(`Interests: ${entry.profile.interests?.join(', ') || 'N/A'}`);
  console.log(`Must-Visit: ${entry.profile.mustVisitPlaces?.join(', ') || 'None'}`);
  console.log(`Avoid: ${entry.profile.thingsToAvoid?.join(', ') || 'None'}`);
  console.log(`Dietary: ${entry.profile.dietaryPreferences?.join(', ') || 'Standard'}`);
  console.log('----------------------------------------------------------------');
  console.log('TELEMETRY:');
  console.log(`  Roundtrip: ${entry.roundtripMs}ms, Discovery: ${entry.telemetry.discoveryMs}ms, Planning: ${entry.telemetry.planningMs}ms, Routing: ${entry.telemetry.routingMs}ms, TotalBackend: ${entry.telemetry.totalBackendMs}ms, Repairs: ${entry.telemetry.repairs}`);
  console.log(`  Tokens: Prompt=${entry.telemetry.promptTokens}, Output=${entry.telemetry.outputTokens}, Thinking=${entry.telemetry.thinkingTokens}`);
  console.log('ACTIVITY STATS:');
  console.log(`  Total Activities: ${entry.counts.totalActivities}`);
  console.log(`  Places: ${entry.counts.placeActivities}, Meals: ${entry.counts.mealActivities}, Breaks: ${entry.counts.breakActivities}, Transport: ${entry.counts.transportActivities}`);

  console.log('\nDAILY ITINERARY SUMMARY:');
  for (const d of entry.days) {
    console.log(`  Day ${d.dayNumber}: ${d.title || 'Day ' + d.dayNumber} (${d.activities.length} activities)`);
    for (const a of d.activities) {
      const road = a.travelTimeMinutes ? ` [${a.travelTimeMinutes}m, ${a.travelDistanceKm || 0}km]` : '';
      console.log(`    - [${a.startTime}-${a.endTime}] (${a.type}) ${a.title} (ID: ${a.placeId || 'null'})${road}`);
    }
  }

  // Audit 15 Dimensions
  console.log('\nAUDIT CHECKS:');
  // Must Visit Check
  if (entry.profile.mustVisitPlaces?.length) {
    for (const mv of entry.profile.mustVisitPlaces) {
      const found = entry.allActivities.some(a => a.title.toLowerCase().includes(mv.toLowerCase()) || (a.location && a.location.toLowerCase().includes(mv.toLowerCase())));
      console.log(`  - Must Visit "${mv}": ${found ? 'INCLUDED' : 'NOT INCLUDED'}`);
    }
  } else {
    console.log('  - Must Visit: None requested');
  }

  // Avoid Check
  if (entry.profile.thingsToAvoid?.length) {
    for (const avoid of entry.profile.thingsToAvoid) {
      const found = entry.allActivities.some(a => a.title.toLowerCase().includes(avoid.toLowerCase()) || (a.location && a.location.toLowerCase().includes(avoid.toLowerCase())));
      console.log(`  - Avoid "${avoid}": ${found ? 'VIOLATION DETECTED' : 'SUCCESSFULLY AVOIDED'}`);
    }
  } else {
    console.log('  - Avoid: None requested');
  }

  // Dietary Check
  if (entry.profile.dietaryPreferences?.length) {
    console.log(`  - Dietary (${entry.profile.dietaryPreferences.join(', ')}):`);
    const meals = entry.allActivities.filter(a => a.type === 'meal' || a.title.toLowerCase().includes('lunch') || a.title.toLowerCase().includes('dinner') || a.title.toLowerCase().includes('breakfast'));
    for (const m of meals) {
      console.log(`      * ${m.title} (placeId: ${m.placeId || 'null'}, location: ${m.location})`);
    }
  }

  // Pace Check
  const placesPerDay = (entry.counts.placeActivities / entry.counts.totalDays).toFixed(1);
  const totalPerDay = (entry.counts.totalActivities / entry.counts.totalDays).toFixed(1);
  console.log(`  - Pace Density: ${placesPerDay} places/day, ${totalPerDay} total stops/day (Requested: ${entry.profile.pace})`);

  // Routing / Travel Time Check
  const routedLegs = entry.allActivities.filter(a => a.travelTimeMinutes > 0);
  console.log(`  - Routed Legs: ${routedLegs.length} legs with real road travel time`);

  // Chronological / Overlap Check
  let overlaps = 0;
  for (const d of entry.days) {
    for (let i = 0; i < d.activities.length - 1; i++) {
      const curEnd = d.activities[i].endTime;
      const nextStart = d.activities[i + 1].startTime;
      if (curEnd > nextStart) {
        overlaps++;
        console.log(`      ! Overlap on Day ${d.dayNumber}: ${d.activities[i].title} (${curEnd}) overlaps ${d.activities[i + 1].title} (${nextStart})`);
      }
    }
  }
  console.log(`  - Schedule Overlaps: ${overlaps}`);
  console.log('\n');
}
