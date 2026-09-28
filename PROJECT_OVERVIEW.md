# TRIA — AI Travel Concierge & Dynamic Itinerary Planner
## Master Project Documentation & Architecture Handbook

> **Last Updated:** September 2026  
> **Repository:** `c:\Users\amruth.ks\Desktop\Tria`  
> **Status:** Production-grade frontend (Expo SDK 57) + Robust backend (ASP.NET Core .NET 10 + PostgreSQL)  

---

## 1. Executive Summary & Vision

**TRIA** is a premium, AI-powered travel concierge and dynamic itinerary planning mobile application. It combines an ultra-smooth, glassmorphic dark/light UI with intelligent scheduling algorithms, multi-tier place discovery, and full persistence across an **ASP.NET Core Web API** and **PostgreSQL** database, secured by **Supabase Authentication**.

The app allows travelers to:
1. Search and choose global destinations with date ranges, budgets, and flight/hotel booking details.
2. Select between **Manual Mode** (fine-grained control with smart suggestions) and **AI Agent Mode** (autonomous itinerary generation).
3. Plan itineraries day-by-day with real-time timeline validation, operating hour checks, first-free-slot calculations, and time conflict warnings.
4. Add destination-specific attractions instantly using a 4-tier discovery pipeline (curated city presets, commercial APIs, free Wikipedia Geosearch, and genre fallbacks).
5. Save itineraries as **Drafts** or **Published Packages** to PostgreSQL with full JSONB persistence and complete restoration upon reopening.
6. Experience complete user isolation (account switching clears stale in-memory and local cache).

---

## 2. Technology Stack & Dependencies

### Frontend (Mobile App)
| Layer / Component | Technology | Version / Details |
|---|---|---|
| **Framework** | React Native + Expo | React Native `0.86.3`, Expo SDK `57.0.19` (New Architecture enabled) |
| **Routing** | Expo Router | `~57.0.18` (File-based routing with typed routes) |
| **Language** | TypeScript | `~6.0.3` (Strict type-checking, zero errors) |
| **React** | React 19 | `19.2.3` |
| **State Management** | Zustand + AsyncStorage | Zustand `^5.0.15`, `@react-native-async-storage/async-storage` `2.2.0` |
| **HTTP Client** | Axios | `^1.20.0` with request interceptors injecting Supabase JWT |
| **Authentication** | Supabase JS SDK | `@supabase/supabase-js` `^2.114.0` |
| **Image Engine** | `expo-image` | `~57.0.4` (Memory & disk caching, fade transition) |
| **Glassmorphism & UI** | `expo-blur`, `expo-linear-gradient` | BlurView, custom glow cards, dynamic aurora scaffold backgrounds |
| **Animation** | React Native Reanimated | `4.5.1` (Fluid transitions, rotating hero banners, pulsing icons) |
| **Icons** | `@expo/vector-icons` | `^15.1.1` (Ionicons, MaterialIcons) |
| **Safe Area & UI** | `react-native-safe-area-context` | `~5.7.0` |

### Backend (Web API)
| Layer / Component | Technology | Version / Details |
|---|---|---|
| **Framework** | ASP.NET Core Web API | **.NET 10.0** (`net10.0`) |
| **Database** | PostgreSQL | PostgreSQL 16+ (Database name: `TRIA`) |
| **ORM / Data Access** | Entity Framework Core | `Npgsql.EntityFrameworkCore.PostgreSQL` `10.0.3`, `Microsoft.EntityFrameworkCore.Design` `10.0.3` |
| **Authentication** | JWT Bearer Authentication | `Microsoft.AspNetCore.Authentication.JwtBearer` `10.0.11` validating Supabase JWT tokens |
| **API Documentation** | OpenAPI | `Microsoft.AspNetCore.OpenApi` `10.0.11` |
| **Configuration** | User Secrets + appsettings.json | Database credentials and Supabase JWT secrets stored securely |
| **Listening Address** | Kestrel Server | `http://0.0.0.0:5013` (accessible locally and over tunnels) |

### Development & Tunneling Infrastructure
- **API Tunneling**: LocalTunnel (`localtunnel`) or `ngrok` forwarding `localhost:5013` to HTTPS (e.g. `https://tender-wings-call.loca.lt`) allowing physical Android/iOS devices running Expo Go to connect directly to the local ASP.NET Core backend.
- **Expo Tunnel**: Expo `--tunnel` mode for fast over-the-air mobile bundle delivery.

---

## 3. Architecture & Data Flow

```
┌─────────────────────────────────────────────────────────────┐
│               Physical Mobile Device (Expo Go)              │
│  React Native (React 19, TypeScript, Expo Router SDK 57)   │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
    1. Supabase Auth (Sign In/Up)       3. API Requests with Bearer JWT
               │                               │
               ▼                               ▼
     ┌──────────────────┐            ┌──────────────────────────────────┐
     │  Supabase Cloud  │            │     HTTPS Public Tunnel          │
     │  (Auth & Tokens) │            │ (localtunnel / ngrok free app)   │
     └──────────────────┘            └─────────────────┬────────────────┘
                                                       │
                                        Port Forwarding to localhost:5013
                                                       │
                                                       ▼
                                     ┌──────────────────────────────────┐
                                     │    ASP.NET Core (.NET 10 API)    │
                                     │  - JwtBearer Token Validation    │
                                     │  - Auth Sync (POST /api/auth/sync)│
                                     │  - Trips Controller (/api/trips) │
                                     └─────────────────┬────────────────┘
                                                       │
                                        Entity Framework Core 10 (Npgsql)
                                                       │
                                                       ▼
                                     ┌──────────────────────────────────┐
                                     │       PostgreSQL Database        │
                                     │  - user_profiles table           │
                                     │  - trips table (JSONB itinerary) │
                                     └──────────────────────────────────┘
```

---

## 4. Complete Database Schema (PostgreSQL via EF Core)

### 1. `user_profiles` Table
Stores synchronized user metadata from Supabase:
```sql
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY,                   -- Matches Supabase Auth User ID (sub)
    email VARCHAR NOT NULL,                -- User email address
    username VARCHAR NULL,                 -- Preferred username
    full_name VARCHAR NULL,                -- Full display name
    avatar_url VARCHAR NULL,               -- User profile photo
    created_at TIMESTAMP WITH TIME ZONE,  -- Creation timestamp
    updated_at TIMESTAMP WITH TIME ZONE   -- Last profile update
);
```

### 2. `trips` Table
Stores trip metadata and structured itinerary data:
```sql
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
    title VARCHAR NOT NULL,                -- e.g. "Goa Vacation"
    destination VARCHAR NOT NULL,          -- e.g. "Goa", "Bengaluru", "Paris"
    category VARCHAR NULL,                 -- e.g. "DRAFT ITINERARY", "PUBLISHED PACKAGE"
    status VARCHAR NOT NULL DEFAULT 'Draft',-- 'Draft', 'Published', 'Archived'
    start_date DATE NULL,                  -- YYYY-MM-DD
    end_date DATE NULL,                    -- YYYY-MM-DD
    total_days INT NOT NULL DEFAULT 1,     -- Duration in days
    price VARCHAR NULL,                    -- Estimated or published package price (e.g. "₹50,000")
    client_group VARCHAR NULL,             -- Group summary (e.g. "2 Travellers")
    cover_image_url VARCHAR NULL,          -- Unsplash / verified image URL
    primary_hotel VARCHAR NULL,            -- Accommodation name
    primary_flight VARCHAR NULL,           -- Flight summary/number
    itinerary_data JSONB NULL,             -- Complete structured days and activities JSON
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
);
```

#### JSONB Structure (`itinerary_data`):
```json
{
  "days": {
    "1": [
      {
        "id": 1788764000000,
        "time": "10:00 AM",
        "title": "Lalbagh Botanical Garden & Glass House",
        "duration": "2 hours",
        "category": "Attractions",
        "icon": "compass-outline",
        "location": "South Bengaluru",
        "imageUrl": "https://images.unsplash.com/...",
        "description": "Sprawling 240-acre botanical garden...",
        "notes": "Morning visit recommended",
        "cost": "₹50",
        "warnings": []
      }
    ],
    "2": []
  }
}
```

---

## 5. Backend API Endpoints (ASP.NET Core)

All endpoints reside under `/api/`:

| Method | Endpoint | Authorization | Description |
|---|---|---|---|
| `GET` | `/api/health/db` | Anonymous | Diagnostic database connection health check (verifies Npgsql & PostgreSQL connection) |
| `GET` | `/api/auth/test` | `[Authorize]` | Diagnostic Supabase JWT token verification test |
| `POST` | `/api/auth/sync` | `[Authorize]` | Extracts user `sub` from JWT and upserts record in `user_profiles` before any trip operation |
| `POST` | `/api/trips` | `[Authorize]` | Creates a new trip owned by the authenticated Supabase user (persists `itinerary_data` as JSONB) |
| `GET` | `/api/trips` | `[Authorize]` | Retrieves all trips owned by the authenticated user (strict account isolation) |
| `GET` | `/api/trips/{id}` | `[Authorize]` | Retrieves a specific trip by UUID if owned by the caller |
| `PUT` | `/api/trips/{id}` | `[Authorize]` | Updates an existing trip (title, status, budget, dates, and `itinerary_data`) |
| `DELETE` | `/api/trips/{id}` | `[Authorize]` | Deletes a trip owned by the authenticated user |

---

## 6. Frontend Screen Directory & User Flows

```
src/app/
├── index.tsx              # Splash / Welcome screen with auto-session restoration
├── auth.tsx               # Sign In / Create Account with rotating background & Supabase sync
├── (tabs)/
│   ├── _layout.tsx        # Custom glassmorphic bottom navigation bar
│   ├── index.tsx          # Home Dashboard (Metrics, Upcoming Trip, Quick Actions, Trips List)
│   ├── explore.tsx        # Destination exploration & curated travel guides
│   ├── chat.tsx           # AI Travel Concierge conversational chat
│   ├── wallet.tsx         # Expense tracking & budget management
│   └── profile.tsx        # User profile, theme settings, and logout
├── trip-details.tsx       # Step 1: Trip destination, dates, budget & flight/hotel details
├── planning-mode.tsx      # Step 2: Mode selection ("Manual Mode" vs "AI Agent Mode")
├── day-by-day.tsx         # Step 3: Day-by-Day Manual Itinerary Planner & Smart Timeline
├── add-place.tsx          # Step 4: Multi-tier Place Discovery & Batch Add Place session
└── draft-preview.tsx      # Step 5: Draft Package Review, PostgreSQL persistence & publishing
```

### Complete End-to-End User Flow
1. **Launch (`index.tsx`)**: The app checks for an active Supabase session in AsyncStorage. If valid, redirects directly to `(tabs)/index.tsx`. Otherwise displays the Welcome screen.
2. **Auth (`auth.tsx`)**: User enters credentials. On success, `authStore.login()` triggers an automated HTTP `POST /api/auth/sync` to the ASP.NET Core backend to ensure the user profile exists in PostgreSQL.
3. **Home Dashboard (`(tabs)/index.tsx`)**: Displays user trips categorized as **Draft** or **Published**. Users can tap to create a new trip or open an existing trip.
4. **Step 1: Trip Details (`trip-details.tsx`)**: User inputs Destination, Start Date, End Date, Number of Days, Budget, and optional Flight / Hotel booking cards.
5. **Step 2: Mode Selection (`planning-mode.tsx`)**: User chooses between **Manual Mode** and **AI Agent Mode**.
6. **Step 3: Day Planner (`day-by-day.tsx`)**: Interactive horizontal day tabs. Displays scheduled activities with start times, durations, attire recommendations, and time conflict warnings. Tapping "+ Add Spot" in a schedule gap or the bottom "Add Place to Day X" opens `add-place.tsx`.
7. **Step 4: Add Place Session (`add-place.tsx`)**:
   - Suggestions load **once** per session for the selected destination.
   - Filterable by categories: `All`, `Beaches`, `Attractions`, `Food`.
   - Real-time in-memory search bar.
   - Tapping a place opens a detail modal with Wikipedia live enrichment, operating hours, genre duration, attire suggestions, and a 15-minute time adjuster defaulted to the first free slot of the day.
   - Tapping "+ Add" changes the button state to "✓ Added" and inserts the spot into the current day's itinerary in `itineraryStore`.
   - The user can add multiple places to that same day without reloading suggestions.
   - Tapping "Done" returns to the Day-by-Day planner.
8. **Step 5: Draft Review & Publish (`draft-preview.tsx`)**:
   - Summarizes total days, flights, accommodation, budget, and day-by-day schedule.
   - **"Save as Draft"**: Sends `POST /api/trips` (or `PUT` if editing) with `status: "Draft"` and full JSONB `itinerary_data`.
   - **"Publish Package"**: Sends `status: "Published"`.
   - **"Edit Itinerary"**: Navigates back to `day-by-day.tsx` with all days and activities restored.

---

## 7. Multi-Tier Place Discovery Pipeline

The place suggestion system (`src/services/placesService.ts`) uses a 4-tier fallback hierarchy that guarantees fast results without false positives or blank screens:

```mermaid
flowchart TD
    A["User opens Add Place (destination)"] --> B["Normalize destination (strip Vacation/Trip/Holiday)"]
    B --> C{"Check In-Memory Cache"}
    C -- Hit --> D["Return cached PlaceSuggestion[]"]
    C -- Miss --> E{"Tier 1: Curated City Presets (CITY_PRESETS)"}
    E -- Match Found --> F["Return verified curated places (8-12 places, 0 network)"]
    E -- No Match --> G{"Tier 2: Foursquare / Geoapify API Key Configured?"}
    G -- Yes --> H["Query Foursquare v3 / Geoapify v2 (6s timeout)"]
    H -- Success --> I["Return live commercial places with photos"]
    H -- Fail / Empty --> J["Tier 2.5: Wikipedia Geosearch"]
    G -- No --> J
    J -- Coords + Geosearch Found --> K["Return real destination places with Wikipedia photos & extracts"]
    J -- Offline / Failed --> L["Tier 3: Category / Genre Fallback (NOT permanently cached)"]
```

### Supported Curated Preset Cities (Tier 1):
- **India**: Bengaluru (12 places), Mumbai (10 places), Delhi (8 places), Goa (10 places), Jaipur (8 places), Kerala (8 places), Chennai (8 places), Hyderabad (8 places), Kolkata (8 places).
- **International**: Tokyo (10 places), Paris (10 places), London (8 places), New York (8 places), Bali (8 places), Dubai (8 places), Singapore (8 places), Rome (8 places), Bangkok (8 places).

### Matching Rules:
- Exact token and word-boundary matching.
- Common trip suffixes (`Vacation`, `Trip`, `Holiday`, `Tour`, `Itinerary`, `Getaway`) are stripped so `"Bengaluru Vacation"` matches `"bengaluru"`.
- Prevents partial alias false positives (`"USA"` will never match `"asakusa"` / Tokyo; `"India"` will never match `"mumbai"`).

---

## 8. Smart Timeline Engine & Validation (`timelineValidator.ts`)

TRIA incorporates an intelligent scheduling validator that acts like an expert tour guide:
1. **Genre Detection**: Automatically detects activity genre (`Culture & History`, `Summer & Beach`, `Food & Culinary`, `Adventure`, `Religious`, `Shopping`, `Nightlife`, `Hotel`, `General`).
2. **Operating Hours**: Enforces realistic operating windows (e.g. Religious: 06:00 AM – 09:00 PM; Beaches: 06:00 AM – 08:00 PM; Nightlife: 06:00 PM – 02:00 AM).
3. **Recommended Duration**: Dynamically calculates duration based on genre and Wikipedia article extracts (e.g. Botanical Gardens: 120 mins, Quick Food: 60 mins, Forts/Palaces: 150 mins).
4. **First Free Slot Calculation (`calculateFirstFreeSlot`)**: Automatically finds the earliest gap in a day's schedule that can accommodate the activity's duration without colliding with existing spots.
5. **Attire Suggestions**: Provides context-aware clothing recommendations (e.g. modest temple attire with covered shoulders and knees for religious shrines, swimwear and sunscreen for beaches, comfortable walking shoes for palace tours).
6. **Conflict & Buffer Warnings**: Detects overlapping activities or tight travel transitions (<15 mins) and displays visual warning chips in the timeline.

---

## 9. State Management Stores (`src/stores/`)

### 1. `authStore.ts`
- Manages Supabase user, active session, and user profile metadata.
- Methods: `login(email, password)`, `register(email, password, metadata)`, `logout()`, `restoreSession()`.
- Automatically calls `syncUserProfileWithBackend()` upon successful login/registration.

### 2. `tripStore.ts`
- Manages trip collections loaded from the ASP.NET Core backend.
- State: `trips: SavedTrip[]`, `draftTrips: SavedTrip[]`, `publishedTrips: SavedTrip[]`, `activeTrip: SavedTrip | null`, `loading: boolean`.
- Methods: `loadTrips()`, `saveTrip()`, `publishTrip()`, `deleteTrip()`, `clearUserData()`.
- **Account Isolation**: Uses user-specific AsyncStorage keys (`user_trips_${userId}`). On logout, `clearUserData()` clears both in-memory Zustand state and persistent local cache so another logged-in user never sees stale trips.

### 3. `itineraryStore.ts`
- Manages the active trip's day-by-day timeline activities (`Record<number, TimelineActivity[]>`).
- Methods: `initItinerary(numDays, destination)`, `loadSavedItinerary(destination, numDays, restored)`, `addActivity(day, activity)`, `removeActivity(day, activityId)`, `updateActivity(day, activity)`.
- Restores saved trips from the backend's JSONB `itinerary_data`.

### 4. `themeStore.ts`
- Manages Dark / Light mode toggle.
- Persisted to AsyncStorage (`theme_mode`). Default is dark theme matching the luxury travel aesthetic.

---

## 10. Design System & Theming (`theme.ts`)

TRIA features a design system ported from luxury travel aesthetics:
- **Brand Colors**:
  - `primary`: `#FF6B35` (Sunset Orange)
  - `secondary`: `#00B4D8` (Ocean Teal)
  - `success`: `#06D6A0` (Tropical Green)
  - `gold`: `#FFD166` (Warm Gold)
  - `coral`: `#FF477E` (Coral Pink)
  - `royal`: `#7B2FF7` (Royal Violet)
  - `indigo`: `#6366F1` (Electric Indigo)
  - `blue`: `#2563EB` (Brand Blue)
- **Scaffold Gradients**:
  - Dark: `['#080D1A', '#130E26', '#0C191C']`
  - Light: `['#F3EDFA', '#E4F5F8', '#FFF5E6']`
- **Glassmorphism**:
  - `GlassCard`: High-translucency blurred container with subtle 1.5px border and soft elevation.
  - `GlowCard`: Accent-colored boundary glow highlighting cards (e.g. Upcoming Adventures, Quick Actions).
  - `GradientPill`: Rounded status indicators and category tags.

---

## 11. Environment Configuration (`.env`)

```ini
# Supabase Configuration
EXPO_PUBLIC_SUPABASE_URL=https://wbdrqiklwobdlcfushqh.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# ASP.NET Core API Backend Configuration
# Use your active localtunnel / ngrok URL for mobile device testing:
EXPO_PUBLIC_API_URL=https://tender-wings-call.loca.lt

# Optional Commercial Live Places APIs (Tier 2 Discovery)
# If omitted, the app automatically uses Tier 1 Presets and Tier 2.5 Wikipedia Geosearch
EXPO_PUBLIC_FOURSQUARE_API_KEY=
EXPO_PUBLIC_GEOAPIFY_API_KEY=
```

---

## 12. Current Status & What Has Been Built

### Fully Working & Verified:
- [x] **Cross-Platform Expo Mobile App**: Expo SDK 57, React Native 0.86, React 19, TypeScript.
- [x] **Full Authentication Flow**: Supabase Auth (email/password), auto session restoration, token persistence.
- [x] **ASP.NET Core Web API**: .NET 10, Supabase JWT validation, EF Core 10 migrations, PostgreSQL integration.
- [x] **Automatic Profile Sync**: Mobile client syncs Supabase profile to PostgreSQL `user_profiles` table on login.
- [x] **Trip Persistence (CRUD)**: `POST`, `GET`, `PUT`, `DELETE` `/api/trips` with structured `itinerary_data` stored as JSONB.
- [x] **Strict Multi-User Isolation**: Account switching clears in-memory state and local cache; users only see their own trips.
- [x] **Draft Saving & Publishing**: Saving as Draft, editing drafts, and publishing packages.
- [x] **Full Itinerary Restoration**: Opening any Draft or Published trip from Home loads all days, activities, photos, and notes back into the planner.
- [x] **Manual Mode Itinerary Planning**: Step 1 Trip Details $\rightarrow$ Step 2 Mode Selection $\rightarrow$ Step 3 Day-by-Day Planner $\rightarrow$ Step 4 Add Place $\rightarrow$ Step 5 Review.
- [x] **Timeline Validator**: First free slot calculation, duration detection, conflict/buffer warnings, operating hours, and attire suggestions.
- [x] **4-Tier Place Discovery**:
  - Tier 1: 18 Curated City Presets with verified Unsplash photography.
  - Tier 2: Foursquare / Geoapify live search when configured.
  - Tier 2.5: Zero-config Wikipedia Geosearch for any city in the world.
  - Tier 3: Genre fallbacks with stable CDN images.
- [x] **Add Place Single-Day Batch Session**: Add Place opens once per session, allows adding multiple spots to the same day, retains "+ Add" / "✓ Added" state, and returns to the planner.
- [x] **Type Safety**: `npx tsc --noEmit` compiles with 0 errors across the codebase.

---

## 13. Roadmap & What is Remaining (For Future Chats)

The following features and modules are planned for subsequent phases:

### 1. AI Agent Mode (Automated Itinerary Generator)
- Currently, the **"AI Agent Mode"** card exists in `planning-mode.tsx`.
- Next step: Connect this card to an AI Agent service (OpenAI / Claude / Gemini API or backend endpoint) that takes destination, dates, traveler preferences, and budget, and autonomously outputs a complete multi-day schedule with real venues and timings.

### 2. Explore Tab (`src/app/(tabs)/explore.tsx`)
- Currently a stylized placeholder screen.
- Next step: Build a full destination discovery feed with popular countries, seasonal recommendations, interactive maps, and community travel guides.

### 3. AI Chat Tab (`src/app/(tabs)/chat.tsx`)
- Currently a stylized placeholder screen.
- Next step: Implement an interactive conversational travel assistant (streaming AI chat) that can answer visa questions, recommend hidden dining spots, and modify the user's active itinerary on request.

### 4. Wallet Tab (`src/app/(tabs)/wallet.tsx`)
- Currently a stylized placeholder screen.
- Next step: Build an expense tracker with multi-currency conversion, daily budget burn-down charts, category breakdowns (Food, Transport, Lodging, Activities), and receipt photo capture.

### 5. Live Flight & PNR Tracking
- `src/services/flightPnrService.ts` and `aviationstackService.ts` have initial utility structures.
- Next step: Connect to live flight APIs (Aviationstack, FlightAware, or Amadeus) to display real-time terminal, gate, and delay notifications directly inside the trip timeline.

### 6. Social Sharing & Collaborative Itineraries
- Allow users to share a read-only or collaborative package link (`/trips/share/{uuid}`).
- Group split-billing and itinerary voting for travel squads.

### 7. Offline Sync Engine
- Local queueing of created/edited activities when disconnected, automatically syncing with the ASP.NET Core backend when internet connectivity resumes.

---

## 14. How to Run the Project Locally

### Prerequisites
- Node.js 20+ (Node 24 tested)
- .NET 10 SDK
- PostgreSQL 16+ running on `localhost:5432` with database `TRIA`
- Expo Go on physical mobile device or Android/iOS Emulator

### Step 1: Start PostgreSQL
Ensure PostgreSQL is running and the database `TRIA` exists.

### Step 2: Start ASP.NET Core Backend
```powershell
cd c:\Users\amruth.ks\Desktop\Tria\backend
dotnet run --launch-profile http
# Backend listens on http://0.0.0.0:5013
```

### Step 3: Start API Tunnel (for Physical Mobile Testing)
```powershell
npx localtunnel --port 5013
# Note the generated URL, e.g. https://xxxx.loca.lt
# Update EXPO_PUBLIC_API_URL in c:\Users\amruth.ks\Desktop\Tria\.env
```

### Step 4: Start Expo Mobile App
```powershell
cd c:\Users\amruth.ks\Desktop\Tria
npx expo start --tunnel
# Scan QR code using Expo Go on Android or Camera app on iOS
```
