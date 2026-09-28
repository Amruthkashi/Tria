/**
 * src/services/validationApi.ts
 *
 * Frontend service for the Manual Mode AI Itinerary Validation & Fix endpoints.
 * Uses the shared apiClient (auto-attaches Supabase JWT).
 * Never exposes the Gemini API key to the client.
 * Does NOT require a persisted trip ID or saving to Draft.
 */

import apiClient from '@/lib/api';

// ─── REQUEST TYPES ────────────────────────────────────────────────────────────

export interface ManualModeActivityPayload {
  id?: string;
  title: string;
  startTime?: string;   // "HH:mm" 24-hour or "10:30 AM"
  endTime?: string;     // "HH:mm" 24-hour or "12:00 PM"
  durationMinutes?: number;
  latitude?: number;
  longitude?: number;
  openTime?: string;    // venue opening "HH:mm"
  closeTime?: string;   // venue closing "HH:mm"
  category?: string;
  type?: string;
  isBooking?: boolean;
  travelTimeMinutes?: number;
}

export interface ManualModeValidationDayPayload {
  dayNumber: number;
  date?: string;        // YYYY-MM-DD
  activities: ManualModeActivityPayload[];
}

export interface ManualModeValidationPayload {
  destination: string;
  numberOfDays: number;
  startDate?: string;   // YYYY-MM-DD
  endDate?: string;     // YYYY-MM-DD
  days: ManualModeValidationDayPayload[];
  flights?: any[];
  hotel?: any;
  bookings?: any[];
}

export interface ManualModeFixPayload extends ManualModeValidationPayload {
  issues: ManualModeValidationIssue[];
}

// ─── RESPONSE TYPES ───────────────────────────────────────────────────────────

export type ValidationIssueSeverity = 'Error' | 'Warning' | 'Info';

export interface ManualModeValidationIssue {
  day: number;
  severity: ValidationIssueSeverity;
  activity: string;
  nextActivity: string;
  type: string;
  message: string;
}

export interface ManualModeValidationSummary {
  errors: number;
  warnings: number;
  infos: number;
  totalIssues: number;
}

export interface ManualModeValidationResult {
  isValid: boolean;
  issues: ManualModeValidationIssue[];
  summary: ManualModeValidationSummary;
}

export interface ManualModeFixResult {
  success: boolean;
  message: string;
  days: ManualModeValidationDayPayload[];
  changesApplied: string[];
}

// ─── API FUNCTIONS ────────────────────────────────────────────────────────────

/**
 * Calls POST /api/manual-mode/validate with the complete
 * manually-planned itinerary and returns structured AI validation issues.
 * Works with unsaved itineraries directly from Draft Preview.
 */
export async function validateManualItinerary(
  payload: ManualModeValidationPayload
): Promise<ManualModeValidationResult> {
  const response = await apiClient.post<ManualModeValidationResult>(
    '/api/manual-mode/validate',
    payload,
    { timeout: 75000 } // Extended 75s timeout for full itinerary Gemini AI validation
  );
  return response.data;
}

/**
 * Calls POST /api/manual-mode/fix to automatically resolve scheduling issues
 * in an unsaved manual itinerary using AI.
 * Returns the corrected schedule without saving to the database.
 */
export async function fixManualItinerary(
  payload: ManualModeFixPayload
): Promise<ManualModeFixResult> {
  const response = await apiClient.post<ManualModeFixResult>(
    '/api/manual-mode/fix',
    payload,
    { timeout: 75000 } // Extended 75s timeout for AI schedule repair
  );
  return response.data;
}
