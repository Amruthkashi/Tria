// scratch/test-free-slot.mjs

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toUpperCase() : null;

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

function minutesToTimeString(minutes) {
  const norm = ((minutes % 1440) + 1440) % 1440;
  let h = Math.floor(norm / 60);
  const m = norm % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;

  const mm = m < 10 ? `0${m}` : `${m}`;
  const hh = h < 10 ? `0${h}` : `${h}`;
  return `${hh}:${mm} ${ampm}`;
}

function snapTo15Minutes(minutes) {
  return Math.round(minutes / 15) * 15;
}

function calculateFirstFreeSlot(
  activities,
  durMin,
  openMinutes = 540, // 9:00 AM
  closeMinutes = 1260, // 9:00 PM
  genre = 'General'
) {
  const sorted = [...activities]
    .map((a) => {
      const s = a.startMinutes ?? parseTimeToMinutes(a.time);
      const d = a.durationMinutes ?? 60;
      const e = a.endMinutes ?? s + d;
      return { ...a, startMin: s, endMin: e };
    })
    .sort((a, b) => a.startMin - b.startMin);

  const BUFFER = 30; // 30 min commute buffer

  // Nightlife
  if (genre === 'Nightlife') {
    const nightOpen = Math.max(openMinutes, 1140); // 7:00 PM
    if (sorted.length === 0) {
      return minutesToTimeString(nightOpen);
    }
    const last = sorted[sorted.length - 1];
    const candidate = snapTo15Minutes(Math.max(nightOpen, last.endMin + BUFFER));
    return minutesToTimeString(candidate);
  }

  // 1. If empty day: default to 10:00 AM (or openMinutes if later)
  if (sorted.length === 0) {
    const defaultStart = Math.max(openMinutes, 600); // 10:00 AM
    return minutesToTimeString(snapTo15Minutes(defaultStart));
  }

  // 2. Check room before the first activity
  const first = sorted[0];
  const earliestStart = Math.max(openMinutes, 540); // 9:00 AM
  if (earliestStart + durMin + BUFFER <= first.startMin) {
    // Prefer 10:00 AM if it fits
    const preferredStart = Math.max(earliestStart, 600);
    if (preferredStart + durMin + BUFFER <= first.startMin) {
      return minutesToTimeString(snapTo15Minutes(preferredStart));
    }
    return minutesToTimeString(snapTo15Minutes(earliestStart));
  }

  // 3. Check gaps between activities
  for (let i = 0; i < sorted.length - 1; i++) {
    const currentEnd = sorted[i].endMin;
    const nextStart = sorted[i + 1].startMin;
    const gapStart = snapTo15Minutes(Math.max(currentEnd + BUFFER, openMinutes));
    const gapEnd = nextStart - BUFFER;

    if (gapStart + durMin <= gapEnd && gapStart + durMin <= closeMinutes) {
      return minutesToTimeString(gapStart);
    }
  }

  // 4. Place after the last activity
  const last = sorted[sorted.length - 1];
  let candidate = snapTo15Minutes(Math.max(last.endMin + BUFFER, openMinutes));

  if (candidate + durMin > closeMinutes && openMinutes + durMin <= closeMinutes) {
    candidate = Math.max(openMinutes, closeMinutes - durMin);
  }

  return minutesToTimeString(snapTo15Minutes(candidate));
}

// Test cases:
console.log('Case 1 (Empty Day, 90m):', calculateFirstFreeSlot([], 90));
// Expected: 10:00 AM

console.log('Case 2 (Activity 10:00 AM - 11:30 AM, 90m):', 
  calculateFirstFreeSlot([{ time: '10:00 AM', startMinutes: 600, endMinutes: 690, durationMinutes: 90 }], 90)
);
// Expected: 690 + 30 = 720 = 12:00 PM

console.log('Case 3 (Activities at 10:00 AM - 11:00 AM and 03:00 PM - 04:00 PM, 60m):', 
  calculateFirstFreeSlot([
    { time: '10:00 AM', startMinutes: 600, endMinutes: 660, durationMinutes: 60 },
    { time: '03:00 PM', startMinutes: 900, endMinutes: 960, durationMinutes: 60 }
  ], 60)
);
// Expected: 660 + 30 = 690 = 11:30 AM (fits in gap before 3 PM - 30m = 2:30 PM = 870)

console.log('Case 4 (Activity at 02:00 PM - 03:30 PM, 90m - room in morning):', 
  calculateFirstFreeSlot([
    { time: '02:00 PM', startMinutes: 840, endMinutes: 930, durationMinutes: 90 }
  ], 90)
);
// Expected: 10:00 AM (10:00 + 90m = 11:30 AM + 30m = 12:00 PM <= 2:00 PM)

console.log('Case 5 (Nightlife genre, 120m):', 
  calculateFirstFreeSlot([
    { time: '10:00 AM', startMinutes: 600, endMinutes: 690, durationMinutes: 90 }
  ], 120, 1140, 1440, 'Nightlife')
);
// Expected: 07:00 PM
