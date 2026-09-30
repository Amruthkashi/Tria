import apiClient from '@/lib/api';
import type { SavedTrip } from '@/stores/tripStore';
import type { ActivityItem } from '@/stores/itineraryStore';
import { getDestinationCoverImage } from './presetPlaces';
import {
  parseTimeToMinutes,
  minutesToTimeString,
  detectGenre,
  getSuggestedAttire,
  GenreType,
} from './timelineValidator';

// ─── BACKEND DTO TYPES ───────────────────────────────────────────────────────

export type TripStatus = 'Draft' | 'Saved' | 'Published' | 'Active' | 'Archived';

/**
 * Corresponds to backend CategoryDto record returned from GET /api/categories.
 */
export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

/**
 * Corresponds to backend TripResponse record returned from ASP.NET Core API.
 */
export interface TripResponse {
  id: string;
  ownerId: string;
  title: string;
  destination: string;
  category: string | null;
  status: TripStatus;
  startDate: string | null; // Format: YYYY-MM-DD
  endDate: string | null;   // Format: YYYY-MM-DD
  totalDays: number;
  price: string | null;
  clientGroup: string | null;
  coverImageUrl: string | null;
  primaryHotel: string | null;
  primaryFlight: string | null;
  itineraryData: Record<string, any> | null;
  createdAt: string;       // ISO 8601 UTC
  updatedAt: string;       // ISO 8601 UTC
  joinCode?: string | null;
  categories?: CategoryDto[];
  memberCount?: number;
}

/**
 * Corresponds to backend PublishedPackageResponse record for Normal Users.
 * Strictly customer-facing; excludes private management/owner fields.
 */
export interface PublishedPackageResponse {
  id: string;
  title: string;
  destination: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  totalDays: number;
  price: string | null;
  coverImageUrl: string | null;
  primaryHotel: string | null;
  primaryFlight: string | null;
  itineraryData: Record<string, any> | null;
  categories: CategoryDto[];
  isAlreadyMember?: boolean;
  isExpired?: boolean;
  /** Public-safe name of the Travel Agent who created this package. Never contains OwnerId. */
  creatorName?: string | null;
}

/**
 * Safe response payload after joining a trip package group.
 */
export interface JoinTripResponse {
  tripId: string;
  joined: boolean;
  alreadyMember: boolean;
  tripTitle?: string | null;
  destination?: string | null;
}

/**
 * Corresponds to backend TripMemberDto record returned from GET /api/trips/{id}/members.
 */
export interface TripMemberDto {
  id: string;
  userId: string;
  fullName?: string | null;
  username?: string | null;
  email: string;
  avatarUrl?: string | null;
  role: string;
  joinedAt: string;
}

/**
 * Corresponds to backend GroupMessageDto record returned from GET/POST /api/trips/{id}/messages.
 */
export interface GroupMessageDto {
  id: string;
  tripId: string;
  senderId: string;
  senderFullName?: string | null;
  senderUsername?: string | null;
  senderAvatarUrl?: string | null;
  text: string;
  isPinned: boolean;
  createdAt: string;
}

/**
 * Corresponds to backend TripMemberLocationDto record returned from GET/POST /api/trips/{id}/location(s).
 */
export interface TripMemberLocationDto {
  id: string;
  tripId: string;
  userId: string;
  userName?: string | null;
  fullName?: string | null;
  avatarUrl?: string | null;
  latitude: number;
  longitude: number;
  updatedAt: string;
  isCurrentUser?: boolean;
}

/**
 * Corresponds to backend CreateTripRequest DTO.
 */
export interface CreateTripDto {
  title: string;
  destination: string;
  category?: string;
  status?: TripStatus;
  startDate?: string;      // Format: YYYY-MM-DD
  endDate?: string;        // Format: YYYY-MM-DD
  totalDays?: number;
  price?: string;
  clientGroup?: string;
  coverImageUrl?: string;
  primaryHotel?: string;
  primaryFlight?: string;
  itineraryData?: Record<string, any>;
  categoryIds?: string[];
}

/**
 * Corresponds to backend UpdateTripRequest DTO.
 */
export interface UpdateTripDto {
  title: string;
  destination: string;
  category?: string;
  status?: TripStatus;
  startDate?: string;      // Format: YYYY-MM-DD
  endDate?: string;        // Format: YYYY-MM-DD
  totalDays?: number;
  price?: string;
  clientGroup?: string;
  coverImageUrl?: string;
  primaryHotel?: string;
  primaryFlight?: string;
  itineraryData?: Record<string, any>;
  categoryIds?: string[];
}

export interface DbHealthResponse {
  status: string;
  database: string;
  connected: boolean;
  timestamp: string;
}

// ─── SEMI-AI DTOs ─────────────────────────────────────────────────────────────

export interface SemiAiTripContextDto {
  title: string;
  destination: string;
  startDate?: string;
  endDate?: string;
  totalDays: number;
  budget?: string;
  travelers?: number;
}

export interface SemiAiFlightDto {
  type: string;
  flightNumber: string;
  airline?: string;
  departureDate?: string;
  departureTime?: string;
  departureAirport?: string;
  arrivalDate?: string;
  arrivalTime?: string;
  arrivalAirport?: string;
  durationMinutes?: number;
}

export interface SemiAiHotelDto {
  name: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  checkInDate?: string;
  checkInTime?: string;
  checkOutDate?: string;
  checkOutTime?: string;
}

export interface SemiAiBookingDto {
  id: string;
  type: string;
  title: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  notes?: string;
}

export interface SemiAiSelectedPlaceDto {
  id: string;
  name: string;
  category: string;
  location: string;
  latitude?: number;
  longitude?: number;
  estimatedVisitDurationMinutes: number;
  openingTime?: string;
  closingTime?: string;
  rating: number;
  description?: string;
  imageUrl?: string;
  address?: string;
}

export interface SemiAiGenerationRequest {
  trip: SemiAiTripContextDto;
  flights: SemiAiFlightDto[];
  hotel?: SemiAiHotelDto | null;
  bookings: SemiAiBookingDto[];
  selectedPlaces: SemiAiSelectedPlaceDto[];
}

// ─── AI MODE DTOs ─────────────────────────────────────────────────────────────

export interface AiModeTripProfileDto {
  destination: string;
  startDate?: string;
  endDate?: string;
  numberOfDays: number;
  travellerCount: number;
  travellerType?: string;
  adultsCount?: number;
  childrenCount?: number;
  travelStyle: string[];
  interests: string[];
  pace?: string;
  budget?: string;
  thingsToAvoid: string[];
  mustVisitPlaces?: string[];
  dietaryPreferences?: string[];
  diningStyles?: string[];
  specialRequirements?: string;
  preferredStartTime?: string;
  preferredEndTime?: string;
  freeTimePreference?: string;
  targetPlacesPerDay?: number;
}

export interface AiChatSuggestionDto {
  id: string;
  label: string;
  value?: string;
  type?: 'chip' | 'card' | 'action' | string;
  category?: string;
  subtitle?: string;
  imageUrl?: string;
  rating?: number;
  badge?: string;
  payload?: Record<string, any>;
}

export interface AiChatQuickActionDto {
  action: string;
  label: string;
  icon?: string;
}

export interface AiChatMessageDto {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp?: string;
  suggestions?: AiChatSuggestionDto[];
  quickActions?: AiChatQuickActionDto[];
}

export interface AiChatTripProfilePatchDto {
  destination?: string;
  startDate?: string;
  endDate?: string;
  numberOfDays?: number;
  travellerCount?: number;
  travellerType?: string;
  adultsCount?: number;
  childrenCount?: number;
  travelStyle?: string[];
  interests?: string[];
  pace?: string;
  budget?: string;
  thingsToAvoid?: string[];
  mustVisitPlaces?: string[];
  dietaryPreferences?: string[];
  diningStyles?: string[];
  specialRequirements?: string;
}

export interface AiModeChatRequest {
  message: string;
  conversationHistory?: AiChatMessageDto[];
  currentProfile?: AiModeTripProfileDto;
  tripId?: string;
  suggestedDestinations?: string[];
}

export interface AiPlannerQuestionOptionDto {
  label: string;
  value: string;
  category?: string;
  icon?: string;
  imageUrl?: string;
}

export interface AiPlannerCurrentQuestionDto {
  key: string | null;
  question: string;
  type: string | null;
  options: AiPlannerQuestionOptionDto[];
  required: boolean;
}

export interface AiModeChatResponse {
  reply: string;
  followUpQuestion?: string;
  currentQuestion?: AiPlannerCurrentQuestionDto | null;
  planningStage: 'DESTINATION' | 'ESSENTIALS' | 'READY' | 'PERSONALIZING' | 'ESSENTIAL' | 'PERSONALIZATION';
  remainingOptionalTopics: string[];
  updatedProfile: AiModeTripProfileDto;
  extractedPatch?: AiChatTripProfilePatchDto;
  suggestions?: AiChatSuggestionDto[];
  isReadyToBuild: boolean;
  missingFields: string[];
  readinessScore: number;
  blueprintSummary: string;
}

export interface AiModeGenerationRequest {
  tripProfile: AiModeTripProfileDto;
  flights: SemiAiFlightDto[];
  hotel?: SemiAiHotelDto | null;
  bookings: SemiAiBookingDto[];
  conversationSummary?: string;
}

export interface AiRefinementChatTurnDto {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiModeRefineRequest {
  userPrompt: string;
  currentItinerary?: SemiAiGenerationResponse | null;
  tripProfile: AiModeTripProfileDto;
  flights?: SemiAiFlightDto[];
  hotel?: SemiAiHotelDto | null;
  bookings?: SemiAiBookingDto[];
  targetDayNumber?: number | null;
  conversationHistory?: AiRefinementChatTurnDto[];
}

export interface AiModeRefineResponse {
  success: boolean;
  itinerary: SemiAiGenerationResponse;
  aiExplanation: string;
  changesSummary: string[];
  modifiedDayNumbers: number[];
  warnings: string[];
}

export interface SemiAiActivityDto {
  id: string;
  type: string;
  placeId?: string;
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  travelTimeMinutes: number;
  isEstimatedTravelTime?: boolean;
  travelDistanceKm?: number;
  location?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  imageUrl?: string;
  isFixed: boolean;
  bookingId?: string;
  notes?: string;
  isAiAdded?: boolean;
  isNextDay?: boolean;
}

export interface SemiAiDayDto {
  dayNumber: number;
  date: string;
  title: string;
  activities: SemiAiActivityDto[];
  aiInsight?: string;
}

export interface SemiAiUnscheduledPlaceDto {
  placeId: string;
  name: string;
  reason: string;
}

export interface SemiAiSummaryDto {
  totalDays: number;
  scheduledPlaces: number;
  unscheduledPlaces: number;
}

export interface SemiAiGenerationResponse {
  success: boolean;
  summary: SemiAiSummaryDto;
  days: SemiAiDayDto[];
  unscheduledPlaces: SemiAiUnscheduledPlaceDto[];
  warnings: string[];
  optimizationNotes: string[];
}

// ─── API FUNCTIONS ───────────────────────────────────────────────────────────

/**
 * GET /api/trips
 * Retrieves all trips owned by the authenticated Supabase user.
 */
export async function getTrips(): Promise<TripResponse[]> {
  const response = await apiClient.get<TripResponse[]>('/api/trips');
  return response.data;
}

/**
 * GET /api/trips/{id}
 * Retrieves a single trip by ID if owned by the authenticated Supabase user.
 */
export async function getTrip(id: string): Promise<TripResponse> {
  const response = await apiClient.get<TripResponse>(`/api/trips/${id}`);
  return response.data;
}

/**
 * GET /api/trips/{tripId}/members
 * Retrieves all members belonging to the package trip group for the authenticated owner.
 */
export async function getTripMembers(tripId: string): Promise<TripMemberDto[]> {
  const response = await apiClient.get<TripMemberDto[]>(`/api/trips/${tripId}/members`);
  return response.data;
}

/**
 * GET /api/trips/{tripId}/messages
 * Retrieves all group messages for a package trip group if caller is the owner.
 */
export async function getTripMessages(tripId: string): Promise<GroupMessageDto[]> {
  const response = await apiClient.get<GroupMessageDto[]>(`/api/trips/${tripId}/messages`);
  return response.data;
}

/**
 * POST /api/trips/{tripId}/messages
 * Sends a message in a package trip group chat from the authenticated owner.
 */
export async function sendTripMessage(tripId: string, text: string): Promise<GroupMessageDto> {
  const response = await apiClient.post<GroupMessageDto>(`/api/trips/${tripId}/messages`, { text });
  return response.data;
}

/**
 * POST /api/trips/{tripId}/location
 * Updates or creates the authenticated user's current location for this trip.
 * Strictly derives user identity from the server JWT; does not accept client userId.
 */
export async function updateTripLocation(
  tripId: string,
  latitude: number,
  longitude: number
): Promise<TripMemberLocationDto> {
  const response = await apiClient.post<TripMemberLocationDto>(`/api/trips/${tripId}/location`, {
    latitude,
    longitude,
  });
  return response.data;
}

/**
 * GET /api/trips/{tripId}/locations
 * Retrieves all last shared locations for members of this trip.
 */
export async function getTripLocations(tripId: string): Promise<TripMemberLocationDto[]> {
  const response = await apiClient.get<TripMemberLocationDto[]>(`/api/trips/${tripId}/locations`);
  return response.data;
}

/**
 * DELETE /api/trips/{tripId}/location
 * Stops location sharing by removing the authenticated user's location record for this trip.
 */
export async function stopSharingTripLocation(
  tripId: string
): Promise<{ success: boolean; stopped: boolean; message: string }> {
  const response = await apiClient.delete<{ success: boolean; stopped: boolean; message: string }>(
    `/api/trips/${tripId}/location`
  );
  return response.data;
}

/**
 * POST /api/trips
 * Creates a new trip owned by the authenticated Supabase user.
 */
export async function createTrip(data: CreateTripDto): Promise<TripResponse> {
  const response = await apiClient.post<TripResponse>('/api/trips', data);
  return response.data;
}

/**
 * PUT /api/trips/{id}
 * Updates an existing trip owned by the authenticated Supabase user.
 */
export async function updateTrip(id: string, data: UpdateTripDto): Promise<TripResponse> {
  const response = await apiClient.put<TripResponse>(`/api/trips/${id}`, data);
  return response.data;
}

/**
 * DELETE /api/trips/{id}
 * Deletes a trip owned by the authenticated Supabase user.
 */
export async function deleteTrip(id: string): Promise<void> {
  await apiClient.delete(`/api/trips/${id}`);
}

/**
 * POST /api/trips/{tripId}/semi-ai/generate
 * Generates and persists a draft AI itinerary using user-selected places and trip context.
 */
export async function generateSemiAiItinerary(
  tripId: string,
  payload: SemiAiGenerationRequest
): Promise<SemiAiGenerationResponse> {
  const response = await apiClient.post<SemiAiGenerationResponse>(
    `/api/trips/${tripId}/semi-ai/generate`,
    payload,
    { timeout: 60000 } // Extended 60s timeout for AI generation & potential repair
  );
  return response.data;
}

/**
 * POST /api/trips/{tripId}/ai-mode/generate
 * Discovers candidate places, curates and schedules them with Gemini into a full draft itinerary.
 */
export async function generateAiModeItinerary(
  tripId: string,
  payload: AiModeGenerationRequest
): Promise<SemiAiGenerationResponse> {
  const response = await apiClient.post<SemiAiGenerationResponse>(
    `/api/trips/${tripId}/ai-mode/generate`,
    payload,
    { timeout: 75000 } // Extended 75s timeout for AI place discovery, curation & generation
  );
  return response.data;
}

/**
 * POST /api/trips/{tripId}/ai-mode/refine
 * Surgically refines an existing AI Mode itinerary via natural language instruction with diff preservation.
 */
export async function generateAiModeRefinement(
  tripId: string,
  payload: AiModeRefineRequest
): Promise<AiModeRefineResponse> {
  const response = await apiClient.post<AiModeRefineResponse>(
    `/api/trips/${tripId}/ai-mode/refine`,
    payload,
    { timeout: 60000 } // Extended 60s timeout for AI refinement & validation
  );
  return response.data;
}

/**
 * POST /api/ai-mode/chat
 * Multi-turn natural language conversational AI travel planning.
 */
export async function sendAiModeChatMessage(
  payload: AiModeChatRequest
): Promise<AiModeChatResponse> {
  const response = await apiClient.post<AiModeChatResponse>(
    '/api/ai-mode/chat',
    payload,
    { timeout: 45000 }
  );
  return response.data;
}

/**
 * GET /api/health/db
 * Verifies backend and PostgreSQL database connectivity.
 */
export async function checkDbHealth(): Promise<DbHealthResponse> {
  const response = await apiClient.get<DbHealthResponse>('/api/health/db');
  return response.data;
}

/**
 * POST /api/auth/sync
 * Synchronizes the authenticated Supabase user profile into the PostgreSQL database.
 */
export async function syncUserProfile(): Promise<any> {
  const response = await apiClient.post('/api/auth/sync');
  return response.data;
}

/**
 * GET /api/categories
 * Retrieves all canonical trip categories.
 */
export async function getCategories(): Promise<CategoryDto[]> {
  const response = await apiClient.get<CategoryDto[]>('/api/categories');
  return response.data;
}

/**
 * GET /api/trips/published
 * Retrieves public travel packages for Normal User discovery.
 */
export async function getPublishedPackages(
  search?: string,
  category?: string,
  userId?: string
): Promise<PublishedPackageResponse[]> {
  const params: Record<string, string> = {};
  if (search && search.trim().length > 0) {
    params.search = search.trim();
  }
  if (category && category.trim().length > 0) {
    params.category = category.trim();
  }
  if (userId && userId.trim().length > 0) {
    params.userId = userId.trim();
  }
  const response = await apiClient.get<PublishedPackageResponse[]>('/api/trips/published', {
    params,
  });
  return response.data;
}

/**
 * GET /api/trips/published/{id}
 * Retrieves safe customer-facing details for a single published package.
 */
export async function getPublishedPackageById(
  id: string,
  userId?: string
): Promise<PublishedPackageResponse> {
  const params: Record<string, string> = {};
  if (userId && userId.trim().length > 0) {
    params.userId = userId.trim();
  }
  const response = await apiClient.get<PublishedPackageResponse>(`/api/trips/published/${id}`, {
    params,
  });
  return response.data;
}

/**
 * POST /api/trips/{tripId}/join
 * Joins the authenticated user into a published or active trip package group.
 * User ID is derived strictly from the active Supabase JWT on the server.
 */
export async function joinTrip(tripId: string): Promise<JoinTripResponse> {
  const response = await apiClient.post<JoinTripResponse>(`/api/trips/${tripId}/join`);
  return response.data;
}

/**
 * POST /api/trips/join-by-code
 * Joins the authenticated user into a published or active trip package group using its 6-digit Join Code.
 * User ID is derived strictly from the active Supabase JWT on the server.
 */
export async function joinTripByCode(code: string): Promise<JoinTripResponse> {
  const trimmed = code.trim();
  const response = await apiClient.post<JoinTripResponse>('/api/trips/join-by-code', { code: trimmed });
  return response.data;
}

// ─── DATA MAPPING UTILITIES (Frontend <-> Backend) ───────────────────────────

/**
 * Converts a backend TripResponse into the frontend SavedTrip model used by TRIA UI.
 */
export function mapTripResponseToSavedTrip(trip: TripResponse): SavedTrip {
  const start = trip.startDate || '';
  const end = trip.endDate || '';
  let formattedDates = '';

  if (start && end) {
    try {
      const s = new Date(start);
      const e = new Date(end);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const sMonth = s.toLocaleString('default', { month: 'short' });
        const eMonth = e.toLocaleString('default', { month: 'short' });
        const sDay = String(s.getDate()).padStart(2, '0');
        const eDay = String(e.getDate()).padStart(2, '0');
        formattedDates = `${sDay} ${sMonth} – ${eDay} ${eMonth}`;
      }
    } catch {
      formattedDates = `${start} – ${end}`;
    }
  }

  const validStatus: 'Draft' | 'Published' | 'Active' | 'Saved' =
    trip.status === 'Published' || trip.status === 'Active' || trip.status === 'Saved'
      ? trip.status
      : 'Draft';

  let parsedItineraryData = trip.itineraryData;
  if (typeof parsedItineraryData === 'string') {
    try {
      parsedItineraryData = JSON.parse(parsedItineraryData);
    } catch {
      // keep raw string if parsing fails
    }
  }

  return {
    id: trip.id,
    title: trip.title,
    destination: trip.destination,
    category: trip.category || 'DRAFT ITINERARY',
    duration: `${trip.totalDays} Day${trip.totalDays > 1 ? 's' : ''}`,
    totalDays: trip.totalDays,
    startDate: trip.startDate || '',
    endDate: trip.endDate || '',
    dates: formattedDates || `${trip.totalDays} Days`,
    group: trip.clientGroup || 'Solo / Group Adventure',
    price: trip.price || 'Free',
    hotel: trip.primaryHotel || 'Boutique Hotel',
    flight: trip.primaryFlight || undefined,
    image: getDestinationCoverImage(trip.destination, trip.coverImageUrl),
    status: validStatus,
    createdAt: trip.createdAt,
    ownerId: trip.ownerId,
    itineraryData: parsedItineraryData || undefined,
    joinCode: trip.joinCode || undefined,
    categories: trip.categories || [],
    categoryIds: trip.categories?.map((c) => c.id) || [],
    memberCount: trip.memberCount ?? 0,
  };
}

/**
 * Maps a frontend SavedTrip payload into the backend CreateTripDto payload.
 */
export function mapSavedTripToCreateDto(trip: Omit<SavedTrip, 'id' | 'createdAt'>): CreateTripDto {
  return {
    title: trip.title,
    destination: trip.destination,
    category: trip.category,
    status: trip.status,
    startDate: trip.startDate || undefined,
    endDate: trip.endDate || undefined,
    totalDays: trip.totalDays || 1,
    price: trip.price,
    clientGroup: trip.group,
    coverImageUrl: trip.image,
    primaryHotel: trip.hotel,
    primaryFlight: trip.flight,
    itineraryData: trip.itineraryData,
    categoryIds: trip.categoryIds,
  };
}

/**
 * Maps a partial frontend SavedTrip into the backend UpdateTripDto payload.
 */
export function mapSavedTripToUpdateDto(
  existingTrip: SavedTrip,
  patch: Partial<SavedTrip>
): UpdateTripDto {
  const merged = { ...existingTrip, ...patch };
  const itineraryDaysCount =
    Array.isArray((merged.itineraryData as any)?.days)
      ? (merged.itineraryData as any).days.length
      : Array.isArray((merged.itineraryData as any)?.Days)
      ? (merged.itineraryData as any).Days.length
      : undefined;

  const resolvedTotalDays =
    patch.totalDays ??
    itineraryDaysCount ??
    existingTrip.totalDays ??
    merged.totalDays ??
    1;

  return {
    title: merged.title,
    destination: merged.destination,
    category: merged.category,
    status: (merged.status as TripStatus) || 'Draft',
    startDate: merged.startDate || undefined,
    endDate: merged.endDate || undefined,
    totalDays: resolvedTotalDays,
    price: merged.price,
    clientGroup: merged.group,
    coverImageUrl: merged.image,
    primaryHotel: merged.hotel,
    primaryFlight: merged.flight,
    itineraryData: merged.itineraryData,
    categoryIds: merged.categoryIds,
  };
}

/**
 * Restores a Record<number, ActivityItem[]> from any saved itineraryData structure.
 * Handles DraftPreviewResult (days[].activities[]), legacy items[], and Record maps.
 */
function getGenreIcon(genre?: string): any {
  switch (genre) {
    case 'Summer & Beach':
      return 'sunny-outline';
    case 'Nightlife':
      return 'wine-outline';
    case 'Adventure':
      return 'compass-outline';
    case 'Religious':
      return 'business-outline';
    case 'Food & Culinary':
      return 'restaurant-outline';
    case 'Shopping':
      return 'cart-outline';
    case 'Kids & Family':
      return 'people-outline';
    case 'Culture & History':
      return 'trail-sign-outline';
    default:
      return 'location-outline';
  }
}

/**
 * Restores a Record<number, ActivityItem[]> from any saved itineraryData structure.
 * Handles:
 * - Format A: Backend C# SemiAiGenerationResponse / AiModeRefineResponse (Days[].Activities[] / days[].activities[])
 * - Format B: Frontend DraftPreviewResult (days[].activities[])
 * - Format C: Direct array of days
 * - Format D: Record<number, ActivityItem[]> map (e.g. { "1": [...], "2": [...] })
 * Supports both PascalCase and camelCase properties.
 * Normalizes 24h military time to 12h AM/PM strings.
 * Filters out empty booking/free slots.
 */
export function restoreItineraryFromData(itineraryData: any): Record<number, ActivityItem[]> {
  if (!itineraryData) return {};

  let data = itineraryData;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return {};
    }
  }

  const restored: Record<number, ActivityItem[]> = {};

  // Find the days array if present
  let daysArray: any[] | null = null;

  if (Array.isArray(data)) {
    daysArray = data;
  } else if (data && typeof data === 'object') {
    const candidates = [
      data.days,
      data.Days,
      data.itinerary,
      data.Itinerary,
      data.itineraryDays,
      data.ItineraryDays,
    ];
    for (const c of candidates) {
      if (Array.isArray(c)) {
        daysArray = c;
        break;
      }
    }
  }

  if (daysArray) {
    daysArray.forEach((dayObj: any, index: number) => {
      if (!dayObj || typeof dayObj !== 'object') return;

      const dNum = Number(
        dayObj.day ??
        dayObj.Day ??
        dayObj.dayNumber ??
        dayObj.DayNumber ??
        dayObj.dayIndex ??
        dayObj.DayIndex ??
        index + 1
      );

      const rawItems =
        dayObj.activities ??
        dayObj.Activities ??
        dayObj.items ??
        dayObj.Items ??
        dayObj.places ??
        dayObj.Places ??
        [];

      if (!Array.isArray(rawItems)) return;

      const dayActivities: ActivityItem[] = [];

      rawItems.forEach((item: any, idx: number) => {
        if (!item || typeof item !== 'object') return;

        const type = (item.type || item.Type || '').toLowerCase();
        const rawTitle =
          item.title ||
          item.Title ||
          item.name ||
          item.Name ||
          item.activity?.title ||
          item.activity?.Title ||
          item.activity?.name ||
          item.activity?.Name ||
          item.place?.name ||
          item.place?.Name ||
          '';

        const hasNestedActivity =
          Boolean(item.activity && typeof item.activity === 'object') ||
          Boolean(item.Activity && typeof item.Activity === 'object') ||
          Boolean(item.place && typeof item.place === 'object') ||
          Boolean(item.Place && typeof item.Place === 'object');

        // Filter out free slots or pure booking place-holders without an activity
        if (
          (type === 'free_slot' || type === 'free-slot' || type === 'freeslot') &&
          !hasNestedActivity
        ) {
          return;
        }
        if (type === 'booking' && !hasNestedActivity) {
          return;
        }
        if (rawTitle.toLowerCase().includes('free time available')) {
          return;
        }

        // Nested activity object takes precedence if present
        const nestedAct = item.activity || item.Activity || item.place || item.Place;

        const title =
          nestedAct?.title ||
          nestedAct?.Title ||
          nestedAct?.name ||
          nestedAct?.Name ||
          rawTitle ||
          'Activity';

        // Raw times
        const rawStartTime =
          nestedAct?.time ||
          nestedAct?.Time ||
          nestedAct?.startTime ||
          nestedAct?.StartTime ||
          item.time ||
          item.Time ||
          item.startTime ||
          item.StartTime ||
          item.displayStartTime ||
          item.DisplayStartTime ||
          '09:00 AM';

        const rawEndTime =
          nestedAct?.endTime ||
          nestedAct?.EndTime ||
          item.endTime ||
          item.EndTime ||
          item.displayEndTime ||
          item.DisplayEndTime ||
          '';

        const startMinutes =
          typeof item.startMinutes === 'number'
            ? item.startMinutes
            : typeof nestedAct?.startMinutes === 'number'
            ? nestedAct.startMinutes
            : parseTimeToMinutes(String(rawStartTime));

        const durationMinutes =
          Number(
            nestedAct?.durationMinutes ??
            nestedAct?.DurationMinutes ??
            item.durationMinutes ??
            item.DurationMinutes ??
            nestedAct?.duration ??
            item.duration ??
            60
          ) || 60;

        const endMinutes =
          typeof item.endMinutes === 'number'
            ? item.endMinutes
            : typeof nestedAct?.endMinutes === 'number'
            ? nestedAct.endMinutes
            : rawEndTime
            ? parseTimeToMinutes(String(rawEndTime))
            : startMinutes + durationMinutes;

        const formattedStartTime = minutesToTimeString(startMinutes);
        const formattedEndTime = minutesToTimeString(endMinutes);

        // Location / Address
        const location =
          nestedAct?.location ||
          nestedAct?.Location ||
          nestedAct?.address ||
          nestedAct?.Address ||
          item.location ||
          item.Location ||
          item.address ||
          item.Address ||
          '';

        // Image
        const imageUrl =
          nestedAct?.imageUrl ||
          nestedAct?.ImageUrl ||
          nestedAct?.image ||
          nestedAct?.Image ||
          item.imageUrl ||
          item.ImageUrl ||
          item.image ||
          item.Image ||
          '';

        // Description
        const description =
          nestedAct?.description ||
          nestedAct?.Description ||
          item.description ||
          item.Description ||
          '';

        // Category / Genre
        const category =
          nestedAct?.category ||
          nestedAct?.Category ||
          nestedAct?.genre ||
          nestedAct?.Genre ||
          item.category ||
          item.Category ||
          item.genre ||
          item.Genre ||
          '';

        const genre: GenreType = detectGenre(title, category, description);
        const icon: any =
          nestedAct?.icon || item.icon || getGenreIcon(genre);

        // ID resolution
        const rawId = item.id ?? item.Id ?? nestedAct?.id ?? nestedAct?.Id;
        let numericId: number;
        if (typeof rawId === 'number' && !isNaN(rawId)) {
          numericId = rawId;
        } else if (typeof rawId === 'string') {
          const parsed = Number(rawId.replace(/^[^\d]+/, ''));
          numericId = !isNaN(parsed) && parsed > 0 ? parsed : dNum * 1000 + idx + 1;
        } else {
          numericId = dNum * 1000 + idx + 1;
        }

        const openMinutes =
          nestedAct?.openMinutes ??
          item.openMinutes ??
          nestedAct?.place?.openMinutes ??
          540;

        const closeMinutes =
          nestedAct?.closeMinutes ??
          item.closeMinutes ??
          nestedAct?.place?.closeMinutes ??
          1260;

        const suggestedAttire =
          nestedAct?.suggestedAttire ||
          item.suggestedAttire ||
          getSuggestedAttire(genre);

        const warnings = Array.isArray(nestedAct?.warnings)
          ? nestedAct.warnings
          : Array.isArray(item.warnings)
          ? item.warnings
          : item.conflictNotice
          ? [item.conflictNotice]
          : [];

        const rawTravelTime =
          nestedAct?.travelTimeMinutes ??
          nestedAct?.TravelTimeMinutes ??
          item.travelTimeMinutes ??
          item.TravelTimeMinutes;
        const travelTimeMinutes =
          typeof rawTravelTime === 'number' && !isNaN(rawTravelTime) && rawTravelTime > 0
            ? rawTravelTime
            : undefined;

        dayActivities.push({
          id: numericId,
          time: formattedStartTime,
          endTime: formattedEndTime,
          title,
          duration: `${durationMinutes} mins`,
          icon,
          location,
          imageUrl,
          description,
          genre,
          durationMinutes,
          startMinutes,
          endMinutes,
          openMinutes,
          closeMinutes,
          suggestedAttire,
          warnings,
          travelTimeMinutes,
          isNextDay: Boolean(nestedAct?.isNextDay ?? item.isNextDay ?? item.IsNextDay),
        });
      });

      restored[dNum] = dayActivities;
    });

    return restored;
  }

  // Case 2: Object map structure (e.g. { "1": [...], "2": [...] })
  if (typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data).filter((k) => !isNaN(Number(k)));
    if (keys.length > 0) {
      keys.forEach((key) => {
        const dNum = Number(key);
        const rawList = data[key];
        if (Array.isArray(rawList)) {
          restored[dNum] = rawList.map((item: any, idx: number) => {
            if (item && typeof item === 'object' && (item.title || item.Title || item.name || item.Name)) {
              const title = item.title || item.Title || item.name || item.Name || 'Activity';
              const genre = item.genre || detectGenre(title, item.category, item.description);
              const rawTime = item.time || item.Time || item.startTime || item.StartTime || '09:00 AM';
              const startMinutes =
                typeof item.startMinutes === 'number'
                  ? item.startMinutes
                  : parseTimeToMinutes(String(rawTime));
              const durationMinutes =
                Number(item.durationMinutes || item.duration || 60) || 60;
              const endMinutes =
                typeof item.endMinutes === 'number'
                  ? item.endMinutes
                  : item.endTime || item.EndTime
                  ? parseTimeToMinutes(String(item.endTime || item.EndTime))
                  : startMinutes + durationMinutes;

              const rawTravelTime = item.travelTimeMinutes ?? item.TravelTimeMinutes;
              const travelTimeMinutes =
                typeof rawTravelTime === 'number' && !isNaN(rawTravelTime) && rawTravelTime > 0
                  ? rawTravelTime
                  : undefined;

              return {
                id: typeof item.id === 'number' ? item.id : dNum * 1000 + idx + 1,
                time: minutesToTimeString(startMinutes),
                endTime: minutesToTimeString(endMinutes),
                title,
                duration: `${durationMinutes} mins`,
                icon: (item.icon as any) || getGenreIcon(genre),
                location: item.location || item.address || '',
                imageUrl: item.imageUrl || item.image || '',
                description: item.description || '',
                genre,
                durationMinutes,
                startMinutes,
                endMinutes,
                openMinutes: item.openMinutes || 540,
                closeMinutes: item.closeMinutes || 1260,
                suggestedAttire: item.suggestedAttire || getSuggestedAttire(genre),
                warnings: Array.isArray(item.warnings) ? item.warnings : [],
                travelTimeMinutes,
                isNextDay: Boolean(item.isNextDay ?? item.IsNextDay),
              };
            }
            return item;
          });
        }
      });
      return restored;
    }
  }

  return restored;
}

/**
 * Public response DTO representing a geographically verified, categorized place
 * discovered for Semi-AI and Manual Mode.
 */
export interface DiscoveredPlaceDto {
  id: string;
  name: string;
  category: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  userRatingCount?: number | null;
  description?: string | null;
  imageUrl?: string | null;
  imageSource?: string | null;
  estimatedVisitDurationMinutes?: number;
  openingTime?: string | null;
  closingTime?: string | null;
  address?: string | null;
  source?: string;
  isNearbyOrDayTrip?: boolean;
  distanceKm?: number | null;
  subLocation?: string | null;
  primaryType?: string | null;
  types?: string[] | null;
  googleMapsUri?: string | null;
  websiteUri?: string | null;
  priceLevel?: string | null;
  photoUrls?: string[] | null;
  weekdayDescriptions?: string[] | null;
}

/**
 * Discovers a rich pool of verified, categorized places from the ASP.NET Core backend.
 * Multi-source concurrent discovery (curated seeds + Wikipedia geosearch + commercial providers)
 * strictly bounded by the destination anchor.
 */
export async function discoverPlacesFromBackend(
  destination: string,
  numberOfDays: number = 3,
  category?: string
): Promise<DiscoveredPlaceDto[]> {
  try {
    const params = new URLSearchParams({
      destination: destination.trim(),
      numberOfDays: String(numberOfDays),
    });
    if (category && category !== 'All') {
      params.append('category', category);
    }

    const response = await apiClient.get<DiscoveredPlaceDto[]>(
      `/api/trips/places/discover?${params.toString()}`
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.warn('[tripApi] discoverPlacesFromBackend failed:', error);
    return [];
  }
}

export interface DestinationAutocompleteResultDto {
  id: string;
  city: string;
  country: string;
  formatted: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface HotelSearchResultDto {
  id: string;
  name: string;
  address: string;
  city?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  userRatingCount?: number | null;
  imageUrl?: string | null;
}

/**
 * Autocompletes travel destinations via backend Google Places API (New) with server-side credentials.
 */
export async function searchDestinationsAutocomplete(
  input: string
): Promise<DestinationAutocompleteResultDto[]> {
  if (!input || input.trim().length < 2) return [];
  try {
    const params = new URLSearchParams({ input: input.trim() });
    const response = await apiClient.get<DestinationAutocompleteResultDto[]>(
      `/api/trips/places/autocomplete/destinations?${params.toString()}`
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.warn('[tripApi] searchDestinationsAutocomplete failed:', error);
    return [];
  }
}

/**
 * Searches and autocompletes hotels via backend Google Places API (New) with server-side credentials.
 */
export async function searchHotelsAutocomplete(
  query: string,
  destination?: string,
  count: number = 10
): Promise<HotelSearchResultDto[]> {
  if (!query || !query.trim()) return [];
  try {
    const params = new URLSearchParams({
      query: query.trim(),
      count: String(count),
    });
    if (destination && destination.trim()) {
      params.append('destination', destination.trim());
    }
    const response = await apiClient.get<HotelSearchResultDto[]>(
      `/api/trips/places/autocomplete/hotels?${params.toString()}`
    );
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.warn('[tripApi] searchHotelsAutocomplete failed:', error);
    return [];
  }
}

export interface ContextualAdjacentActivityDto {
  title?: string;
  category?: string;
  location?: string;
  time?: string;
  latitude?: number;
  longitude?: number;
}

export interface ContextualActivityAiRequest {
  selectedActivity: string;
  category?: string;
  destination: string;
  dayNumber?: number;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  location?: string;
  latitude?: number;
  longitude?: number;
  previousActivity?: ContextualAdjacentActivityDto;
  nextActivity?: ContextualAdjacentActivityDto;
  hotel?: string;
  travelTimeMinutes?: number;
  tripPreferences?: string[];
  userRequest?: string;
  excludedPlaceIds?: string[];
  currentPlaceId?: string;
  dayActivities?: any[];
}

export interface ContextualActivityAiResponse {
  success: boolean;
  aiResponse: string;
  intent: string;
  targetCategory?: string;
  suggestions: DiscoveredPlaceDto[];
  selectedActivityTitle?: string;
  message?: string;
  proposedAction?: string;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
}

/**
 * Sends a contextual AI edit/alternative request for a specific itinerary activity.
 */
export async function askContextualActivityAi(
  request: ContextualActivityAiRequest
): Promise<ContextualActivityAiResponse> {
  const response = await apiClient.post<ContextualActivityAiResponse>(
    '/api/trips/contextual-ai/activity',
    request
  );
  return response.data;
}

export interface ContextualActivityReplaceRequest {
  destination: string;
  dayNumber: number;
  targetActivityId: string;
  selectedPlaceId?: string;
  replacementPlace?: DiscoveredPlaceDto;
  dayActivities: any[];
  hotel?: string;
  tripPreferences?: string[];
  tripId?: string;
  confirmed?: boolean;
  actionType?: 'replace' | 'remove' | 'free_time' | 'delete_as_free_time' | 'move_same_day' | 'swap_another_day' | 'free_time_add';
  targetPosition?: number;
  targetDayNumber?: number;
  targetDayActivities?: any[];
  targetSwapActivityId?: string;
  freeTimeDurationMinutes?: number;
}

export interface ActivityImpactDetailDto {
  activityId: string;
  title: string;
  oldStartTime: string;
  newStartTime: string;
  oldEndTime: string;
  newEndTime: string;
  oldTravelMinutes: number;
  newTravelMinutes: number;
  isFixed: boolean;
  isDependentRelocation: boolean;
  relocatedVenueName?: string;
  note?: string;
}

export interface ItineraryImpactDto {
  requiresConfirmation: boolean;
  reason: string;
  isResultingDayValid: boolean;
  userImpactMessage: string;
  selectedActivityChange?: string;
  affectedActivities: ActivityImpactDetailDto[];
  dependentActivitiesMoving: string[];
}

export interface ContextualActivityReplaceResponse {
  success: boolean;
  confirmationMessage: string;
  explanation: string;
  timesShifted: boolean;
  targetActivityId: string;
  replacedActivity?: any;
  updatedDayActivities: any[];
  changedActivityIds?: string[];
  dependentActivitiesChanged?: string[];
  warnings?: string[];
  errorMessage?: string;
  requiresConfirmation?: boolean;
  impact?: ItineraryImpactDto;
  undoSnapshotId?: string;
  targetDayNumber?: number;
  updatedTargetDayActivities?: any[];
}

/**
 * Replaces the selected itinerary activity with a verified discovered place and recalculates timeline.
 */
export async function replaceContextualActivity(
  request: ContextualActivityReplaceRequest
): Promise<ContextualActivityReplaceResponse> {
  const response = await apiClient.post<ContextualActivityReplaceResponse>(
    '/api/trips/contextual-ai/replace-activity',
    request
  );
  return response.data;
}

export interface ContextualActivityUndoRequest {
  tripId?: string;
  dayNumber: number;
  undoSnapshotId: string;
}

export interface ContextualActivityUndoResponse {
  success: boolean;
  message: string;
  dayNumber: number;
  restoredDayActivities: any[];
  targetDayNumber?: number;
  restoredTargetDayActivities?: any[];
  errorMessage?: string;
}

/**
 * Restores the complete day's activities from an authoritative server-persisted undo snapshot.
 */
export async function undoContextualActivity(
  request: ContextualActivityUndoRequest
): Promise<ContextualActivityUndoResponse> {
  const response = await apiClient.post<ContextualActivityUndoResponse>(
    '/api/trips/contextual-ai/undo',
    request
  );
  return response.data;
}



