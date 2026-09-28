// src/services/flightPnrService.ts
// Live Flight PNR Service querying mockapi.io and fallback cache

import axios from 'axios';
import { getTodayDateString } from './dateUtils';

const MOCKAPI_FLIGHTS_URL = 'https://6a4236f27602860e652113bd.mockapi.io/api/v1/Flights';

export interface FlightLeg {
  leg: number;
  flight: string;
  from: string;
  to: string;
  dep: string;
  arr: string;
  date: string;
  type?: 'Outbound' | 'Return';
}

export interface ReturnFlightData {
  pnr?: string;
  flight_number?: string;
  flightNumber?: string;
  from: string;
  to: string;
  via?: string;
  departure: string;
  arrival: string;
  duration?: string;
  layover_duration?: string;
  seat?: string;
  status?: string;
}

export interface FlightPnrRecord {
  id?: string;
  pnr: string;
  passenger_name?: string;
  passengerName?: string;
  flight_type?: string;
  airline: string;
  flight_number?: string;
  from: string;
  to: string;
  via?: string;
  departure: string;
  arrival: string;
  duration?: string;
  layover_duration?: string;
  seat?: string;
  class?: string;
  status?: string;
  meal_preference?: string;
  baggage_allowance?: string;
  passport_required?: boolean;
  stay_duration?: string;
  return_flight?: ReturnFlightData | null;
  returnFlight?: ReturnFlightData | null;
  itinerary?: FlightLeg[];
}

export interface NormalizedFlightResult {
  pnr: string;
  passengerName: string;
  flightType: string;
  airline: string;
  flightNumber: string;
  from: string;
  to: string;
  destinationCity: string;
  originCity: string;
  via?: string;
  departure: string;
  arrival: string;
  departureTime: string;
  arrivalTime: string;
  departureDate: string;
  arrivalDate: string;
  duration: string;
  layoverDuration?: string;
  seat: string;
  class: string;
  status: string;
  mealPreference: string;
  baggageAllowance: string;
  passportRequired: boolean;
  stayDuration?: string;
  stayDays: number;
  returnFlight: {
    pnr: string;
    airline: string;
    flightNumber: string;
    from: string;
    to: string;
    via?: string;
    departure: string;
    arrival: string;
    departureTime: string;
    arrivalTime: string;
    departureDate: string;
    arrivalDate: string;
    duration: string;
    seat: string;
    status: string;
  } | null;
  itinerary: FlightLeg[];
}

/**
 * Extracts clean city name from string like "London (LHR)" -> "London", "Mumbai (BOM)" -> "Mumbai"
 */
export function extractCityName(locationStr?: string): string {
  if (!locationStr) return '';
  return locationStr.split('(')[0].trim();
}

/**
 * Parses date string like "2026-08-01 10:00" -> { date: "2026-08-01", time: "10:00 AM" }
 */
export function parseFlightDateTime(raw?: string): { date: string; time: string } {
  if (!raw) return { date: getTodayDateString(), time: '08:00 AM' };
  const trimmed = raw.trim();
  const parts = trimmed.split(' ');
  const datePart = parts[0] || getTodayDateString();
  const timeRaw = parts.length > 1 ? parts[1] : parts[0];

  if (timeRaw.includes(':')) {
    const [hStr, mStr] = timeRaw.split(':');
    let h = parseInt(hStr, 10) || 8;
    const m = parseInt(mStr, 10) || 0;
    const period = h >= 12 ? 'PM' : 'AM';
    if (h === 0) h = 12;
    if (h > 12) h -= 12;
    return {
      date: datePart,
      time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`,
    };
  }

  return { date: datePart, time: '08:00 AM' };
}

/**
 * Calculates number of days between two dates inclusive
 */
export function calculateDaysBetween(startDateStr: string, endDateStr: string): number {
  try {
    const s = new Date(startDateStr);
    const e = new Date(endDateStr);
    const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 4;
  } catch {
    return 4;
  }
}

/**
 * Normalize raw Flight API record to structured frontend format
 */
export function normalizeFlightRecord(data: FlightPnrRecord): NormalizedFlightResult {
  const outboundDT = parseFlightDateTime(data.departure);
  const arrivalDT = parseFlightDateTime(data.arrival);

  const rawReturn = data.return_flight || data.returnFlight;
  let returnNormalized = null;

  if (rawReturn) {
    const returnDepDT = parseFlightDateTime(rawReturn.departure);
    const returnArrDT = parseFlightDateTime(rawReturn.arrival);

    returnNormalized = {
      pnr: rawReturn.pnr || `${data.pnr}R`,
      airline: data.airline || 'Air India',
      flightNumber: rawReturn.flight_number || rawReturn.flightNumber || data.flight_number || '',
      from: rawReturn.from || data.to,
      to: rawReturn.to || data.from,
      via: rawReturn.via,
      departure: rawReturn.departure,
      arrival: rawReturn.arrival,
      departureTime: returnDepDT.time,
      arrivalTime: returnArrDT.time,
      departureDate: returnDepDT.date,
      arrivalDate: returnArrDT.date,
      duration: rawReturn.duration || '12h 30m',
      seat: rawReturn.seat || data.seat || '18B',
      status: rawReturn.status || 'Confirmed',
    };
  }

  const destCity = extractCityName(data.to);
  const originCity = extractCityName(data.from);

  // Calculate stay days
  let stayDays = 4;
  if (data.stay_duration) {
    const match = data.stay_duration.match(/(\d+)/);
    if (match) stayDays = parseInt(match[1], 10) + 1; // e.g. "3 days in London" means 4 days itinerary
  } else if (returnNormalized?.departureDate && outboundDT.date) {
    stayDays = calculateDaysBetween(outboundDT.date, returnNormalized.departureDate);
  }

  return {
    pnr: data.pnr,
    passengerName: data.passenger_name || data.passengerName || 'Valued Traveler',
    flightType: data.flight_type || 'Connecting - International',
    airline: data.airline,
    flightNumber: data.flight_number || '',
    from: data.from,
    to: data.to,
    destinationCity: destCity,
    originCity,
    via: data.via,
    departure: data.departure,
    arrival: data.arrival,
    departureTime: outboundDT.time,
    arrivalTime: arrivalDT.time,
    departureDate: outboundDT.date,
    arrivalDate: arrivalDT.date,
    duration: data.duration || '12h 30m',
    layoverDuration: data.layover_duration,
    seat: data.seat || '14A',
    class: data.class || 'Economy',
    status: data.status || 'Confirmed',
    mealPreference: data.meal_preference || 'Standard',
    baggageAllowance: data.baggage_allowance || '30 kg',
    passportRequired: Boolean(data.passport_required),
    stayDuration: data.stay_duration,
    stayDays,
    returnFlight: returnNormalized,
    itinerary: Array.isArray(data.itinerary) ? data.itinerary : [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// LOCAL FALLBACK CACHE (Ensures 100% offline & instant support for demo PNRs)
// ─────────────────────────────────────────────────────────────────────────────
const LOCAL_FALLBACK_FLIGHTS: FlightPnrRecord[] = [
  {
    pnr: 'LHR011',
    passenger_name: 'Kavitha Murthy',
    flight_type: 'Connecting - International',
    airline: 'Air India',
    flight_number: 'AI112, BA208',
    from: 'Mumbai (BOM)',
    to: 'London (LHR)',
    via: 'Delhi (DEL)',
    departure: '2026-08-01 10:00',
    arrival: '2026-08-01 22:30',
    duration: '12h 30m (incl. layover)',
    layover_duration: '2h at Delhi',
    seat: '18B',
    class: 'Economy',
    status: 'Confirmed',
    meal_preference: 'Veg',
    baggage_allowance: '30 kg',
    passport_required: true,
    stay_duration: '3 days in London',
    return_flight: {
      pnr: 'LHR011R',
      flight_number: 'BA208, AI112',
      from: 'London (LHR)',
      to: 'Mumbai (BOM)',
      via: 'Delhi (DEL)',
      departure: '2026-08-04 09:00',
      arrival: '2026-08-04 23:30',
      duration: '14h 30m (incl. layover)',
      layover_duration: '2h at Delhi',
      seat: '18B',
      status: 'Confirmed',
    },
    itinerary: [
      {
        leg: 1,
        flight: 'AI112',
        from: 'Mumbai',
        to: 'Delhi',
        dep: '10:00',
        arr: '12:15',
        date: '2026-08-01',
        type: 'Outbound',
      },
      {
        leg: 2,
        flight: 'BA208',
        from: 'Delhi',
        to: 'London',
        dep: '14:15',
        arr: '19:30',
        date: '2026-08-01',
        type: 'Outbound',
      },
      {
        leg: 3,
        flight: 'BA208',
        from: 'London',
        to: 'Delhi',
        dep: '09:00',
        arr: '22:00',
        date: '2026-08-04',
        type: 'Return',
      },
      {
        leg: 4,
        flight: 'AI112',
        from: 'Delhi',
        to: 'Mumbai',
        dep: '23:59',
        arr: '02:15',
        date: '2026-08-05',
        type: 'Return',
      },
    ],
  },
  {
    pnr: 'LHR001',
    passenger_name: 'Arjun Sharma',
    flight_type: 'Connecting - International',
    airline: 'Air India',
    flight_number: 'AI111, BA207',
    from: 'Mumbai (BOM)',
    to: 'London (LHR)',
    via: 'Delhi (DEL)',
    departure: '2026-07-01 08:00',
    arrival: '2026-07-01 20:30',
    duration: '12h 30m (incl. layover)',
    layover_duration: '2h at Delhi',
    seat: '14A',
    class: 'Economy',
    status: 'Confirmed',
    meal_preference: 'Veg',
    baggage_allowance: '30 kg',
    passport_required: true,
    stay_duration: '4 days in London',
    return_flight: {
      pnr: 'LHR001R',
      flight_number: 'BA207, AI111',
      from: 'London (LHR)',
      to: 'Mumbai (BOM)',
      departure: '2026-07-05 09:00',
      arrival: '2026-07-05 21:00',
      seat: '14A',
      status: 'Confirmed',
    },
    itinerary: [
      {
        leg: 1,
        flight: 'AI111',
        from: 'Mumbai',
        to: 'Delhi',
        dep: '08:00',
        arr: '10:15',
        date: '2026-07-01',
        type: 'Outbound',
      },
      {
        leg: 2,
        flight: 'BA207',
        from: 'Delhi',
        to: 'London',
        dep: '12:15',
        arr: '17:30',
        date: '2026-07-01',
        type: 'Outbound',
      },
    ],
  },
];

/**
 * Fetch and lookup flight details by PNR from mockapi.io with local fallback
 */
export async function lookupFlightByPNR(
  pnrCode: string
): Promise<NormalizedFlightResult | null> {
  const cleanPNR = pnrCode.trim().toUpperCase();
  if (!cleanPNR) return null;

  try {
    // 1. Fetch from live mockapi.io endpoint with a 4s timeout
    const response = await axios.get<FlightPnrRecord[]>(MOCKAPI_FLIGHTS_URL, {
      timeout: 4000,
    });

    if (Array.isArray(response.data)) {
      const match = response.data.find(
        (f) =>
          f.pnr?.toUpperCase() === cleanPNR ||
          f.return_flight?.pnr?.toUpperCase() === cleanPNR
      );

      if (match) {
        return normalizeFlightRecord(match);
      }
    }
  } catch (err) {
    console.log('MockAPI lookup error or timeout, checking local fallback cache...');
  }

  // 2. Fallback to local cache
  const localMatch = LOCAL_FALLBACK_FLIGHTS.find(
    (f) =>
      f.pnr.toUpperCase() === cleanPNR ||
      f.return_flight?.pnr?.toUpperCase() === cleanPNR
  );

  if (localMatch) {
    return normalizeFlightRecord(localMatch);
  }

  return null;
}
