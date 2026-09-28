// src/services/dateUtils.ts
// Shared date utilities for trip planning, calendars, and timeline calculations

/**
 * Formats a Date object to YYYY-MM-DD using local calendar date (avoids UTC timezone shift)
 */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's date formatted as YYYY-MM-DD
 */
export function getTodayDateString(): string {
  return toLocalDateString(new Date());
}

/**
 * Returns an end date string YYYY-MM-DD for a trip of N days starting from a given date (or today)
 */
export function getDefaultEndDateString(days = 7, fromDate?: Date): string {
  const base = fromDate ? new Date(fromDate) : new Date();
  base.setDate(base.getDate() + (days > 0 ? days - 1 : 6));
  return toLocalDateString(base);
}

/**
 * Parses a date string (YYYY-MM-DD or ISO) into a local Date object.
 * If invalid or null, falls back to the current date (today).
 */
export function parseLocalDate(dateValue: any): Date {
  if (!dateValue) return new Date();
  if (dateValue instanceof Date) return isNaN(dateValue.getTime()) ? new Date() : dateValue;
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    const [year, month, day] = dateValue.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(dateValue);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Parses a date string into a Date object or returns null if not provided or invalid.
 */
export function parseOptionalDate(dateValue: any): Date | null {
  if (!dateValue) return null;
  if (dateValue instanceof Date) return isNaN(dateValue.getTime()) ? null : dateValue;
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    const [year, month, day] = dateValue.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(dateValue);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Checks if a string is a valid YYYY-MM-DD date representation.
 */
export function isValidDateString(dateValue: any): boolean {
  if (typeof dateValue !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return false;
  }
  const [y, m, d] = dateValue.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d &&
    !isNaN(parsed.getTime())
  );
}

export type TripDateCategory = 'Ongoing' | 'Upcoming' | 'Completed';

/**
 * Derives the date-driven category for a trip based on real local calendar date at midnight.
 *
 * Rules:
 *   - Missing or invalid dates: Do NOT attempt calculations; return 'Upcoming'.
 *   - today < startDate           → 'Upcoming'
 *   - startDate <= today <= endDate → 'Ongoing'
 *   - today > endDate             → 'Completed'
 *
 * @param startDate      YYYY-MM-DD string
 * @param endDate        YYYY-MM-DD string (falls back to startDate + totalDays - 1 if missing)
 * @param totalDays      Total duration in days (used if endDate is omitted)
 * @param referenceDate  Optional reference Date (defaults to local now, strip hours)
 */
export function getTripDateCategory(
  startDate?: string | null,
  endDate?: string | null,
  totalDays?: number | null,
  referenceDate?: Date
): TripDateCategory {
  // If startDate is missing or invalid, do not attempt calculation -> default to Upcoming
  if (!isValidDateString(startDate)) {
    return 'Upcoming';
  }

  const [sY, sM, sD] = (startDate as string).split('-').map(Number);
  const start = new Date(sY, sM - 1, sD, 0, 0, 0, 0);

  let effectiveEndDateStr = endDate;
  if (!isValidDateString(effectiveEndDateStr)) {
    if (totalDays && totalDays > 0) {
      effectiveEndDateStr = getDefaultEndDateString(totalDays, start);
    } else {
      effectiveEndDateStr = startDate as string;
    }
  }

  const [eY, eM, eD] = (effectiveEndDateStr as string).split('-').map(Number);
  const end = new Date(eY, eM - 1, eD, 0, 0, 0, 0);

  const today = referenceDate ? new Date(referenceDate) : new Date();
  today.setHours(0, 0, 0, 0);

  if (today < start) return 'Upcoming';
  if (today > end) return 'Completed';
  return 'Ongoing';
}

/**
 * Derives a user-facing trip display status based on the REAL current local calendar date.
 * Draft trips return 'Draft'.
 * Non-draft trips return 'Ongoing', 'Upcoming', or 'Completed' based strictly on dates.
 */
export type TripDisplayStatus =
  | 'Upcoming'
  | 'Ongoing'
  | 'Completed'
  | 'Draft'
  | 'Published'
  | 'Active'
  | 'Saved';

export function getTripDisplayStatus(
  startDate?: string | null,
  endDate?: string | null,
  dbStatus?: string | null,
  totalDays?: number | null,
  referenceDate?: Date
): TripDisplayStatus {
  if (dbStatus === 'Draft') {
    return 'Draft';
  }
  return getTripDateCategory(startDate, endDate, totalDays, referenceDate);
}

/**
 * Sorts Upcoming trips by earliest start date first (ascending).
 * Trips with missing or invalid start dates are placed at the end.
 */
export function sortUpcomingTrips<T extends { startDate?: string | null }>(trips: T[]): T[] {
  return [...trips].sort((a, b) => {
    const aValid = isValidDateString(a.startDate);
    const bValid = isValidDateString(b.startDate);

    if (aValid && bValid) {
      return (a.startDate as string).localeCompare(b.startDate as string);
    }
    if (aValid && !bValid) return -1; // valid comes before missing/invalid
    if (!aValid && bValid) return 1;  // missing/invalid comes after valid
    return 0;
  });
}

/**
 * Sorts Ongoing trips by start date ascending (earliest start date first).
 */
export function sortOngoingTrips<T extends { startDate?: string | null }>(trips: T[]): T[] {
  return [...trips].sort((a, b) => {
    const aValid = isValidDateString(a.startDate);
    const bValid = isValidDateString(b.startDate);

    if (aValid && bValid) {
      return (a.startDate as string).localeCompare(b.startDate as string);
    }
    if (aValid && !bValid) return -1;
    if (!aValid && bValid) return 1;
    return 0;
  });
}

/**
 * Sorts Completed trips by most recently completed first (endDate descending).
 * Falls back to startDate if endDate is missing.
 */
export function sortCompletedTrips<
  T extends { startDate?: string | null; endDate?: string | null; totalDays?: number | null }
>(trips: T[]): T[] {
  return [...trips].sort((a, b) => {
    const endA = isValidDateString(a.endDate)
      ? (a.endDate as string)
      : isValidDateString(a.startDate)
      ? (a.startDate as string)
      : '';
    const endB = isValidDateString(b.endDate)
      ? (b.endDate as string)
      : isValidDateString(b.startDate)
      ? (b.startDate as string)
      : '';

    if (endA && endB) {
      // Descending order (latest end date first)
      return endB.localeCompare(endA);
    }
    if (endA && !endB) return -1;
    if (!endA && endB) return 1;
    return 0;
  });
}

export interface CategorizedTrips<T> {
  ongoing: T[];
  upcoming: T[];
  completed: T[];
  drafts: T[];
}

/**
 * Segregates an array of trips into Ongoing, Upcoming, Completed, and Drafts,
 * correctly sorted according to calendar date rules.
 */
export function categorizeAndSortTrips<
  T extends {
    startDate?: string | null;
    endDate?: string | null;
    status?: string | null;
    totalDays?: number | null;
  }
>(trips: T[], referenceDate?: Date): CategorizedTrips<T> {
  const drafts: T[] = [];
  const ongoingRaw: T[] = [];
  const upcomingRaw: T[] = [];
  const completedRaw: T[] = [];

  for (const trip of trips) {
    if (trip.status === 'Draft') {
      drafts.push(trip);
      continue;
    }

    const category = getTripDateCategory(
      trip.startDate,
      trip.endDate,
      trip.totalDays,
      referenceDate
    );

    if (category === 'Ongoing') {
      ongoingRaw.push(trip);
    } else if (category === 'Completed') {
      completedRaw.push(trip);
    } else {
      upcomingRaw.push(trip);
    }
  }

  return {
    ongoing: sortOngoingTrips(ongoingRaw),
    upcoming: sortUpcomingTrips(upcomingRaw),
    completed: sortCompletedTrips(completedRaw),
    drafts,
  };
}

/**
 * Calculates the current trip day based on local calendar dates.
 *
 * Rules:
 *   - Before trip start date → open Day 1
 *   - During trip → open today's corresponding day (Day 1 for start date, Day 2 for next, etc.)
 *   - After trip end date → open the final day
 *   - Missing/invalid dates → preserve existing default itinerary behavior (Day 1)
 *
 * @param startDate      Trip start date (YYYY-MM-DD or parseable string)
 * @param endDate        Trip end date (YYYY-MM-DD or parseable string)
 * @param totalDays      Total duration in days (optional fallback)
 * @param referenceDate  Reference date (defaults to local now, midnight)
 * @returns 1-indexed day number (>= 1)
 */
export function calculateCurrentTripDay(
  startDate?: string | null,
  endDate?: string | null,
  totalDays?: number | null,
  referenceDate?: Date
): number {
  const startObj = parseOptionalDate(startDate);
  if (!startObj) {
    // Missing or invalid start date -> preserve default (Day 1)
    return 1;
  }

  const startMidnight = new Date(startObj.getFullYear(), startObj.getMonth(), startObj.getDate());
  const refObj = referenceDate ? new Date(referenceDate) : new Date();
  const todayMidnight = new Date(refObj.getFullYear(), refObj.getMonth(), refObj.getDate());

  // Rule 1: Before trip start date -> Day 1
  if (todayMidnight.getTime() < startMidnight.getTime()) {
    return 1;
  }

  // Derive total days or final day
  let finalDay = typeof totalDays === 'number' && totalDays > 0 ? totalDays : 0;

  let endObj = parseOptionalDate(endDate);
  if (!endObj && finalDay > 0) {
    endObj = new Date(startMidnight.getFullYear(), startMidnight.getMonth(), startMidnight.getDate() + finalDay - 1);
  } else if (endObj && finalDay <= 0) {
    const endMidnight = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate());
    const dayDiff = Math.round((endMidnight.getTime() - startMidnight.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    finalDay = Math.max(1, dayDiff);
  } else if (!endObj && finalDay <= 0) {
    finalDay = 1;
  }

  // Rule 3: After trip end date -> open final day
  if (endObj) {
    const endMidnight = new Date(endObj.getFullYear(), endObj.getMonth(), endObj.getDate());
    if (todayMidnight.getTime() > endMidnight.getTime()) {
      return Math.max(1, finalDay);
    }
  }

  // Rule 2: During trip -> open today's corresponding day
  const diffMs = todayMidnight.getTime() - startMidnight.getTime();
  const elapsedDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;

  if (finalDay > 0) {
    return Math.min(Math.max(1, elapsedDays), finalDay);
  }
  return Math.max(1, elapsedDays);
}

