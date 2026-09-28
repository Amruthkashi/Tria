// src/services/timelineValidator.ts
// Day-Wise Planner Engine: Durations, Operating Hours, Commute Buffers & Conflict Resolution

export type GenreType =
  | 'Summer & Beach'
  | 'Nightlife'
  | 'Adventure'
  | 'Religious'
  | 'Food & Culinary'
  | 'Shopping'
  | 'Kids & Family'
  | 'Culture & History'
  | 'General';

export interface ExplorePlaceItem {
  id: string;
  name: string;
  genre: GenreType;
  imageUrl: string;
  description: string;
  rating: number;
  estimatedCost: string; // e.g. "Free", "₹500", "$20"
  address: string;
  durationMinutes: number;
  openMinutes: number;
  closeMinutes: number;
}

export interface DayScheduleItem {
  id?: string | number;
  place: ExplorePlaceItem;
  scheduledTime: string; // e.g. "10:00 AM"
  endTime?: string;      // e.g. "11:30 AM"
  startMinutes: number;  // e.g. 600
  endMinutes: number;    // e.g. 690
  travelTimeMinutes?: number; // Travel/commute time to the NEXT consecutive activity
  warnings?: string[];
}

/**
 * Formats minutes into human-readable travel time string (e.g. 15 min, 45 min, 1 hr, 1.5 hr, 2 hr)
 */
export function formatTravelTime(minutes?: number): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} min`;
  const hrs = minutes / 60;
  return hrs % 1 === 0 ? `${hrs} hr` : `${hrs.toFixed(1).replace('.0', '')} hr`;
}

/**
 * Checks whether an activity represents a transport/transit leg
 */
export function isTransportActivity(act: any): boolean {
  if (!act) return false;
  const type = (act.activityType || act.type || '').toString().toLowerCase();
  const title = (act.title || act.name || '').toString().toLowerCase();
  if (type === 'transport' || type === 'travel') return true;
  if (/^(travel\s+to|return\s+from|transit\s+to|commute\s+to|drive\s+to)\b/i.test(title)) return true;
  return false;
}

export interface TimelineValidationReport {
  conflicts: { [placeId: string]: string[] }; // Warnings mapped by place ID or item key
  conflictsFixed: string[];                   // Log of auto-shifted items
  hasErrors: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. TIME MATH & CONVERSIONS (15-Minute Snapping)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parses time string like "09:00 AM", "14:30", "1:15 PM" to minutes from midnight
 */
export function parseTimeToMinutes(time: string): number {
  if (!time) return 540; // 09:00 AM default
  const upper = time.trim().toUpperCase();
  const isPM = upper.includes('PM');
  const isAM = upper.includes('AM');
  const cleaned = upper.replace(/[APM\s]/g, '');
  const parts = cleaned.split(':');
  let hours = parseInt(parts[0], 10) || 9;
  const minutes = parts.length > 1 ? parseInt(parts[1], 10) || 0 : 0;
  if (isPM && hours !== 12) hours += 12;
  if (isAM && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

/**
 * Converts minutes from midnight to human readable format "09:00 AM"
 */
export function minutesToTimeString(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  let hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  if (hours === 0) hours = 12;
  if (hours > 12) hours -= 12;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Snaps minutes to the nearest 15-minute interval
 */
export function snapTo15Minutes(minutes: number): number {
  return Math.round(minutes / 15) * 15;
}

/**
 * Generates an array of 15-minute time slots between start and end minutes
 */
export function generate15MinTimeSlots(
  startMinutes = 540, // 09:00 AM
  endMinutes = 1380   // 11:00 PM
): { label: string; minutes: number }[] {
  const slots: { label: string; minutes: number }[] = [];
  for (let m = startMinutes; m <= endMinutes; m += 15) {
    slots.push({
      label: minutesToTimeString(m),
      minutes: m,
    });
  }
  return slots;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. GENRE DETECTION & DURATION SPECIFICATION (Section 1)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Detects place genre using keywords from title, category, and description
 */
export function detectGenre(
  name: string,
  category?: string,
  description?: string
): GenreType {
  const text = `${name} ${category || ''} ${description || ''}`.toLowerCase();

  // 1. Summer & Beach (beach, coast, bay, summer)
  if (
    text.includes('beach') ||
    text.includes('coast') ||
    text.includes('bay') ||
    text.includes('summer') ||
    text.includes('cove') ||
    text.includes('shore')
  ) {
    return 'Summer & Beach';
  }

  // 2. Nightlife & Clubs (nightlife, club, bar, lounge, izakaya, pub, party)
  if (
    text.includes('nightlife') ||
    text.includes('club') ||
    text.includes('bar') ||
    text.includes('lounge') ||
    text.includes('izakaya') ||
    text.includes('pub') ||
    text.includes('brewery') ||
    text.includes('disco')
  ) {
    return 'Nightlife';
  }

  // 3. Adventure & Sports (adventure, zipline, trekking, rafting, safari, skydiving, theme park)
  if (
    text.includes('adventure') ||
    text.includes('zipline') ||
    text.includes('trekking') ||
    text.includes('trek') ||
    text.includes('hiking') ||
    text.includes('rafting') ||
    text.includes('safari') ||
    text.includes('skydiving') ||
    text.includes('theme park') ||
    text.includes('water sports') ||
    text.includes('scuba') ||
    text.includes('surfing') ||
    text.includes('kayak')
  ) {
    return 'Adventure';
  }

  // 4. Religious Sites (temple, shrine, church, mosque, monastery, cathedral)
  if (
    text.includes('temple') ||
    text.includes('shrine') ||
    text.includes('church') ||
    text.includes('mosque') ||
    text.includes('monastery') ||
    text.includes('cathedral') ||
    text.includes('basilica') ||
    text.includes('gurudwara') ||
    text.includes('ashram') ||
    text.includes('synagogue')
  ) {
    return 'Religious';
  }

  // 5. Food & Dining (food, restaurant, cafe, dining, culinary, lunch, dinner)
  if (
    text.includes('food') ||
    text.includes('restaurant') ||
    text.includes('cafe') ||
    text.includes('dining') ||
    text.includes('culinary') ||
    text.includes('lunch') ||
    text.includes('dinner') ||
    text.includes('bakery') ||
    text.includes('bistro') ||
    text.includes('eatery') ||
    text.includes('brasserie')
  ) {
    return 'Food & Culinary';
  }

  // 6. Shopping & Markets (shopping, market, mall, bazaar, shopping street)
  if (
    text.includes('shopping') ||
    text.includes('market') ||
    text.includes('mall') ||
    text.includes('bazaar') ||
    text.includes('shopping street') ||
    text.includes('souk') ||
    text.includes('arcade') ||
    text.includes('store')
  ) {
    return 'Shopping';
  }

  // 7. Kids & Family (family, playground, zoo, aquarium)
  if (
    text.includes('family') ||
    text.includes('playground') ||
    text.includes('zoo') ||
    text.includes('aquarium') ||
    text.includes('amusement') ||
    text.includes('planetarium') ||
    text.includes('botanical') ||
    text.includes('kid')
  ) {
    return 'Kids & Family';
  }

  // 8. Culture & History (museum, palace, historic, memorial, gallery, fort)
  if (
    text.includes('museum') ||
    text.includes('palace') ||
    text.includes('historic') ||
    text.includes('memorial') ||
    text.includes('gallery') ||
    text.includes('fort') ||
    text.includes('heritage') ||
    text.includes('monument') ||
    text.includes('ruins') ||
    text.includes('castle')
  ) {
    return 'Culture & History';
  }

  return 'General';
}

/**
 * Returns required duration in minutes based on genre
 */
export function getGenreDurationMinutes(genre: GenreType): number {
  switch (genre) {
    case 'Summer & Beach':
    case 'Nightlife':
      return 120; // 2 hrs
    case 'Adventure':
      return 90; // 1.5 hrs
    case 'Religious':
    case 'Food & Culinary':
    case 'Shopping':
    case 'Kids & Family':
    case 'Culture & History':
    case 'General':
    default:
      return 60; // 1 hr
  }
}

/**
 * Returns human readable label for genre duration
 */
export function getGenreDurationLabel(genre: GenreType): string {
  const mins = getGenreDurationMinutes(genre);
  if (mins === 120) return '2 hrs';
  if (mins === 90) return '1.5 hrs';
  return '1 hr';
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. OPERATING HOURS RESTRICTIONS BY GENRE (Section 2)
// ─────────────────────────────────────────────────────────────────────────────

export interface OperatingHours {
  openMinutes: number;
  closeMinutes: number;
  openTime: string;
  closeTime: string;
}

/**
 * Returns opening and closing times by genre
 */
export function getOperatingHours(genre: GenreType): OperatingHours {
  switch (genre) {
    case 'Summer & Beach':
      return { openMinutes: 360, closeMinutes: 1200, openTime: '06:00 AM', closeTime: '08:00 PM' };
    case 'Religious':
      return { openMinutes: 480, closeMinutes: 1020, openTime: '08:00 AM', closeTime: '05:00 PM' };
    case 'Culture & History':
      return { openMinutes: 540, closeMinutes: 1020, openTime: '09:00 AM', closeTime: '05:00 PM' };
    case 'Adventure':
      return { openMinutes: 540, closeMinutes: 1080, openTime: '09:00 AM', closeTime: '06:00 PM' };
    case 'Kids & Family':
      return { openMinutes: 540, closeMinutes: 1200, openTime: '09:00 AM', closeTime: '08:00 PM' };
    case 'Shopping':
      return { openMinutes: 600, closeMinutes: 1260, openTime: '10:00 AM', closeTime: '09:00 PM' };
    case 'Food & Culinary':
      return { openMinutes: 660, closeMinutes: 1320, openTime: '11:00 AM', closeTime: '10:00 PM' };
    case 'Nightlife':
      // 11:00 PM (1380) to 01:00 AM (1500, wraps past midnight)
      return { openMinutes: 1380, closeMinutes: 1500, openTime: '11:00 PM', closeTime: '01:00 AM' };
    case 'General':
    default:
      return { openMinutes: 540, closeMinutes: 1260, openTime: '09:00 AM', closeTime: '09:00 PM' };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SUGGESTED ATTIRE RULES (Section 7)
// ─────────────────────────────────────────────────────────────────────────────

export function getSuggestedAttire(genre: string): string {
  switch (genre) {
    case 'Religious':
      return 'Modest clothing, shoulders & knees covered';
    case 'Adventure':
      return 'Comfortable activewear, sturdy athletic shoes';
    case 'Summer & Beach':
      return 'Swimwear, light breathable clothes, sunscreen, hat';
    case 'Nightlife':
      return 'Smart casual, neat footwear';
    case 'Culture & History':
      return 'Smart casual, comfortable walking shoes';
    case 'Shopping':
      return 'Comfortable walking shoes, layered clothing';
    case 'Food & Culinary':
      return 'Casual, relaxed dining attire';
    case 'Kids & Family':
      return 'Casual, comfortable family-friendly clothing';
    default:
      return 'Casual comfortable walking attire';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. CONFLICT DETECTION ENGINE (Section 3.A & 3.B)
// ─────────────────────────────────────────────────────────────────────────────

export interface TimelineValidationOptions {
  isArrivalDay?: boolean;
  isDepartureDay?: boolean;
  flightArrivalMinutes?: number;   // e.g. 615 for 10:15 AM
  flightDepartureMinutes?: number; // e.g. 1080 for 06:00 PM
  hasFlight?: boolean;
  hasHotel?: boolean;
}

/**
 * Validates a day's schedule of places for:
 * 1. Overlaps: PlaceA.startMinutes < PlaceB.endMinutes && PlaceB.startMinutes < PlaceA.endMinutes
 * 2. Agent-specified travel time: Activity A end + Travel time <= Activity B start
 * 3. Operating hours: Outside openMinutes or closeMinutes
 * 4. Flight/Luggage constraints if real flight data present
 * 5. Chronological order & day boundary / invalid schedule constraints
 * 6. Overloaded day (> 6 activities)
 *
 * NOTE: Does NOT invent travel time or emit arbitrary 30-min buffer warnings when no travel time is specified.
 */
export function validateDayTimeline(
  items: DayScheduleItem[],
  options: TimelineValidationOptions = {}
): TimelineValidationReport {
  const conflicts: { [placeId: string]: string[] } = {};
  const conflictsFixed: string[] = [];

  // Initialize empty warning list for all items
  for (const item of items) {
    const key = String(item.id || item.place.id);
    conflicts[key] = [];
  }

  // 1. Chronological order check on the raw array order
  for (let i = 0; i < items.length - 1; i++) {
    const current = items[i];
    const next = items[i + 1];
    if (next.startMinutes < current.startMinutes) {
      const keyNext = String(next.id || next.place.id);
      const msg = `⚠️ Scheduled out of chronological order: Starts at ${next.scheduledTime}, before preceding "${current.place.name}" (${current.scheduledTime})`;
      if (!conflicts[keyNext].includes(msg)) conflicts[keyNext].push(msg);
    }
  }

  // 2. Overloaded day check (> 6 activities)
  if (items.length > 6) {
    for (let i = 6; i < items.length; i++) {
      const key = String(items[i].id || items[i].place.id);
      const msg = `⚠️ Overloaded day: ${items.length} activities scheduled (recommended maximum is 6)`;
      if (!conflicts[key].includes(msg)) conflicts[key].push(msg);
    }
  }

  // Sort chronologically by startMinutes for overlap & travel analysis
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes);

  // 3. Check individual place validity: operating hours, flight buffers, day boundaries
  for (const item of sorted) {
    const key = String(item.id || item.place.id);

    // Timing validity & day boundaries
    if (item.endMinutes <= item.startMinutes) {
      conflicts[key].push('⚠️ Invalid timing: End time must be after start time');
    }
    if ((item.place.durationMinutes || 0) <= 0) {
      conflicts[key].push('⚠️ Invalid duration: Duration must be greater than 0');
    }

    const isNightlife = item.place.genre === 'Nightlife';
    if (!isNightlife && (item.startMinutes < 0 || item.endMinutes > 1440)) {
      conflicts[key].push('⚠️ Day boundary conflict: Schedule extends past midnight');
    }

    // Operating hours check
    const { openMinutes, closeMinutes, openTime, closeTime } = getOperatingHours(item.place.genre);
    let outOfHours = false;

    if (isNightlife) {
      if (item.startMinutes < openMinutes && item.startMinutes >= 120) {
        outOfHours = true;
      }
    } else {
      if (item.startMinutes < openMinutes || item.endMinutes > closeMinutes) {
        outOfHours = true;
      }
    }

    if (outOfHours) {
      conflicts[key].push(`⚠️ Outside operating hours (${openTime} – ${closeTime})`);
    }

    // Flight arrival day check (Flight Landing Time + 105 mins buffer)
    if (options.hasFlight && options.isArrivalDay && options.flightArrivalMinutes !== undefined) {
      const earliestValid = options.flightArrivalMinutes + 105; // 60m customs + 45m transit
      if (item.startMinutes < earliestValid) {
        conflicts[key].push(
          `⚠️ Flight lands at ${minutesToTimeString(options.flightArrivalMinutes)}. Requires transit buffer until ${minutesToTimeString(earliestValid)}`
        );
      }
    }

    // Flight departure day check (takeoff - 165 mins buffer)
    if (options.hasFlight && options.isDepartureDay && options.flightDepartureMinutes !== undefined) {
      const latestValid = options.flightDepartureMinutes - 165; // 45m transit + 120m security
      if (item.endMinutes > latestValid) {
        conflicts[key].push(
          `⚠️ Flight departs at ${minutesToTimeString(options.flightDepartureMinutes)}. Must finish by ${minutesToTimeString(latestValid)} for airport transit & security`
        );
      }
    }
  }

  // 4. Check Overlaps between all activity pairs
  for (let i = 0; i < sorted.length; i++) {
    const itemA = sorted[i];
    const keyA = String(itemA.id || itemA.place.id);

    for (let j = i + 1; j < sorted.length; j++) {
      const itemB = sorted[j];
      const keyB = String(itemB.id || itemB.place.id);

      // Same-Time Overlap Detection:
      // PlaceA.startMinutes < PlaceB.endMinutes && PlaceB.startMinutes < PlaceA.endMinutes
      const hasOverlap =
        itemA.startMinutes < itemB.endMinutes && itemB.startMinutes < itemA.endMinutes;

      if (hasOverlap) {
        const msgA = `⚠️ Overlaps with ${itemB.place.name}`;
        const msgB = `⚠️ Overlaps with ${itemA.place.name}`;
        if (!conflicts[keyA].includes(msgA)) conflicts[keyA].push(msgA);
        if (!conflicts[keyB].includes(msgB)) conflicts[keyB].push(msgB);
      }
    }
  }

  // 5. Check Agent-Specified Travel Time between consecutive activities:
  // Activity A end time + Travel time <= Activity B start time
  for (let i = 0; i < sorted.length - 1; i++) {
    const itemA = sorted[i];
    const itemB = sorted[i + 1];
    const keyB = String(itemB.id || itemB.place.id);

    if (itemA.travelTimeMinutes != null && itemA.travelTimeMinutes > 0) {
      const requiredStart = itemA.endMinutes + itemA.travelTimeMinutes;
      if (itemB.startMinutes < requiredStart) {
        const availableGap = Math.max(0, itemB.startMinutes - itemA.endMinutes);
        const travelLabel = formatTravelTime(itemA.travelTimeMinutes);
        const travelMsg = `⚠️ Insufficient travel time: ${travelLabel} travel required from "${itemA.place.name}" (only ${availableGap} min gap available)`;
        if (!conflicts[keyB].includes(travelMsg)) {
          conflicts[keyB].push(travelMsg);
        }
      }
    }
  }

  const hasErrors = Object.values(conflicts).some((warnings) => warnings.length > 0);

  return {
    conflicts,
    conflictsFixed,
    hasErrors,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. AUTO-SHIFT & SMART SCHEDULING ALGORITHM (Section 3.C)
// ─────────────────────────────────────────────────────────────────────────────

export interface AutoShiftResult {
  resolvedItems: DayScheduleItem[];
  unscheduledPool: DayScheduleItem[];
  log: string[];
}

/**
 * Automatically shifts conflicting places forward in 15-minute increments
 * to resolve overlaps and satisfy 30-minute travel buffers & operating hours.
 */
export function autoShiftAndResolveConflicts(
  items: DayScheduleItem[],
  options: TimelineValidationOptions = {}
): AutoShiftResult {
  if (items.length === 0) {
    return { resolvedItems: [], unscheduledPool: [], log: [] };
  }

  const log: string[] = [];
  const unscheduledPool: DayScheduleItem[] = [];

  // Determine earliest allowable start time for the day
  let dayEarliest = 540; // 09:00 AM default
  if (options.hasFlight && options.isArrivalDay && options.flightArrivalMinutes !== undefined) {
    dayEarliest = snapTo15Minutes(options.flightArrivalMinutes + 105);
  }

  // Determine latest allowable end time for the day
  let dayCutoff = 1380; // 11:00 PM default
  if (options.hasFlight && options.isDepartureDay && options.flightDepartureMinutes !== undefined) {
    dayCutoff = snapTo15Minutes(options.flightDepartureMinutes - 165);
  }

  // Sort places chronologically
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes);
  const scheduled: DayScheduleItem[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = { ...sorted[i] };
    const dur = current.place.durationMinutes || 60;
    const { openMinutes, closeMinutes } = getOperatingHours(current.place.genre);

    // Initial desired start time snapped to 15 mins
    let proposedStart = snapTo15Minutes(current.startMinutes);

    // If there is a previous scheduled place, must start at least previous.end + (prev.travelTimeMinutes || 0)
    if (scheduled.length > 0) {
      const prev = scheduled[scheduled.length - 1];
      const travelBuffer =
        prev.travelTimeMinutes != null && prev.travelTimeMinutes > 0
          ? prev.travelTimeMinutes
          : 0;
      const earliestAllowed = snapTo15Minutes(prev.endMinutes + travelBuffer);
      if (proposedStart < earliestAllowed) {
        proposedStart = earliestAllowed;
      }
    }

    // Must be >= day earliest
    if (proposedStart < dayEarliest) {
      proposedStart = dayEarliest;
    }

    // Must respect operating hours openMinutes
    if (proposedStart < openMinutes && current.place.genre !== 'Nightlife') {
      proposedStart = snapTo15Minutes(openMinutes);
    }

    // Scan forward in 15-minute increments until a valid slot is found
    let foundSlot = false;

    while (proposedStart + dur <= dayCutoff) {
      // Check operating hours
      let withinHours = false;
      if (current.place.genre === 'Nightlife') {
        withinHours = proposedStart >= openMinutes || proposedStart <= 60;
      } else {
        withinHours = proposedStart >= openMinutes && proposedStart + dur <= closeMinutes;
      }

      if (withinHours) {
        foundSlot = true;
        break;
      }

      // If outside operating hours because it's too early, jump to openMinutes
      if (proposedStart < openMinutes) {
        proposedStart = snapTo15Minutes(openMinutes);
      } else {
        // If past closing hours, cannot fit today in operating hours
        break;
      }
    }

    if (foundSlot && proposedStart + dur <= dayCutoff) {
      const oldTime = current.scheduledTime;
      const newTime = minutesToTimeString(proposedStart);
      const newEndTime = minutesToTimeString(proposedStart + dur);

      if (oldTime !== newTime) {
        log.push(
          `Shifted "${current.place.name}" from ${oldTime} to ${newTime} to accommodate travel buffer and operating hours.`
        );
      }

      current.startMinutes = proposedStart;
      current.endMinutes = proposedStart + dur;
      current.scheduledTime = newTime;
      current.endTime = newEndTime;
      current.warnings = [];

      scheduled.push(current);
    } else {
      // Cannot fit before day cutoff or within operating hours -> Move to unscheduled pool
      log.push(
        `Moved "${current.place.name}" to Unscheduled Spots (could not fit before cutoff ${minutesToTimeString(dayCutoff)}).`
      );
      unscheduledPool.push(current);
    }
  }

  return {
    resolvedItems: scheduled,
    unscheduledPool,
    log,
  };
}

export interface ExistingActivitySchedule {
  startMinutes?: number;
  endMinutes?: number;
  durationMinutes?: number;
  time?: string;
  endTime?: string;
}

/**
 * Calculates the first available free slot of the day, respecting
 * existing day activities, 30-minute commute buffers, and operating hours.
 */
export function calculateFirstFreeSlot(
  activities: ExistingActivitySchedule[],
  durMin: number,
  openMinutes: number = 540, // 09:00 AM
  closeMinutes: number = 1260, // 09:00 PM
  genre: GenreType = 'General'
): string {
  const sorted = [...activities]
    .map((a) => {
      const s = a.startMinutes ?? (a.time ? parseTimeToMinutes(a.time) : 540);
      const d = a.durationMinutes ?? 60;
      const e = a.endMinutes ?? s + d;
      return { startMin: s, endMin: e };
    })
    .sort((a, b) => a.startMin - b.startMin);

  const BUFFER = 30; // 30-minute commute buffer per spec

  // Nightlife starts in the evening
  if (genre === 'Nightlife') {
    const nightOpen = Math.max(openMinutes, 1140); // 7:00 PM
    if (sorted.length === 0) {
      return minutesToTimeString(nightOpen);
    }
    const last = sorted[sorted.length - 1];
    const candidate = snapTo15Minutes(Math.max(nightOpen, last.endMin + BUFFER));
    return minutesToTimeString(candidate);
  }

  // 1. If day has no activities: default to 10:00 AM (or openMinutes if place opens later)
  if (sorted.length === 0) {
    const defaultStart = Math.max(openMinutes, 600); // 10:00 AM
    return minutesToTimeString(snapTo15Minutes(defaultStart));
  }

  // 2. Check if place fits before the first activity
  const first = sorted[0];
  const earliestStart = Math.max(openMinutes, 540); // 09:00 AM
  if (earliestStart + durMin + BUFFER <= first.startMin) {
    // Prefer 10:00 AM if it fits comfortably
    const preferredStart = Math.max(earliestStart, 600);
    if (preferredStart + durMin + BUFFER <= first.startMin) {
      return minutesToTimeString(snapTo15Minutes(preferredStart));
    }
    return minutesToTimeString(snapTo15Minutes(earliestStart));
  }

  // 3. Check gaps between existing activities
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

  // If candidate + dur exceeds closeMinutes, fallback to clamping within operating hours
  if (candidate + durMin > closeMinutes && openMinutes + durMin <= closeMinutes) {
    candidate = Math.max(openMinutes, closeMinutes - durMin);
  }

  return minutesToTimeString(snapTo15Minutes(candidate));
}



