// scratch/test-frontend-conversational-planner.mjs
// Verification of Conversational AI Planner Frontend UI Migration & Multi-Turn Integration
import fs from 'fs';
import path from 'path';

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';
const PROJECT_ROOT = 'c:/Users/amruth.ks/Desktop/Tria';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function runTests() {
  console.log('==================================================================');
  console.log('📱 VERIFYING CONVERSATIONAL AI PLANNER FRONTEND MIGRATION');
  console.log('==================================================================\n');

  // ───────────────────────────────────────────────────────────────────────────
  // PART 1: Static Code Architecture & File Audits
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Part 1: Static Code Architecture & Contract Audits ---');

  // 1a. Verify tripApi.ts DTOs & sendAiModeChatMessage
  const tripApiPath = path.join(PROJECT_ROOT, 'src/services/tripApi.ts');
  const tripApiContent = fs.readFileSync(tripApiPath, 'utf8');

  assert(
    tripApiContent.includes('export interface AiChatSuggestionDto') &&
    tripApiContent.includes('export interface AiModeChatRequest') &&
    tripApiContent.includes('export interface AiModeChatResponse'),
    'tripApi.ts exports conversational AI chat DTOs (AiChatSuggestionDto, AiModeChatRequest, AiModeChatResponse)'
  );
  assert(
    tripApiContent.includes('export async function sendAiModeChatMessage'),
    'tripApi.ts exports sendAiModeChatMessage calling /api/ai-mode/chat'
  );

  // 1b. Verify aiModeStore.ts
  const aiModeStorePath = path.join(PROJECT_ROOT, 'src/stores/aiModeStore.ts');
  const aiModeStoreContent = fs.readFileSync(aiModeStorePath, 'utf8');

  assert(
    aiModeStoreContent.includes('messages: AiModeMessage[]') &&
    aiModeStoreContent.includes('suggestions: AiChatSuggestionDto[]') &&
    aiModeStoreContent.includes('isReadyToBuild: boolean') &&
    aiModeStoreContent.includes('blueprintSummary: string') &&
    aiModeStoreContent.includes('readinessScore: number'),
    'aiModeStore.ts maintains messages, suggestions, isReadyToBuild, readinessScore, and blueprintSummary'
  );
  assert(
    aiModeStoreContent.includes('sendMessage: async (userText: string)') &&
    aiModeStoreContent.includes('sendAiModeChatMessage'),
    'aiModeStore.ts implements async sendMessage connecting to sendAiModeChatMessage'
  );

  // 1c. Verify ai-planner.tsx
  const aiPlannerPath = path.join(PROJECT_ROOT, 'src/app/ai-planner.tsx');
  const aiPlannerContent = fs.readFileSync(aiPlannerPath, 'utf8');

  assert(
    aiPlannerContent.includes('FlatList') &&
    aiPlannerContent.includes('renderMessageItem') &&
    aiPlannerContent.includes('isAiThinking'),
    'ai-planner.tsx implements scrollable chat with FlatList, message bubbles, and thinking indicator'
  );
  assert(
    aiPlannerContent.includes('TextInput') &&
    aiPlannerContent.includes('handleSend') &&
    aiPlannerContent.includes('sendButton'),
    'ai-planner.tsx provides text input at the bottom with send button for any travel request'
  );
  assert(
    aiPlannerContent.includes('renderSuggestionCard') &&
    aiPlannerContent.includes('handleSuggestionPress') &&
    aiPlannerContent.includes('chipButton'),
    'ai-planner.tsx supports clickable suggestion cards and chips (chip, card, action)'
  );
  assert(
    aiPlannerContent.includes('generateAiModeItinerary') &&
    aiPlannerContent.includes('handleGenerateItinerary'),
    'ai-planner.tsx preserves the existing generateAiModeItinerary function for next phase'
  );
  assert(
    aiPlannerContent.includes('blueprintBanner') &&
    aiPlannerContent.includes('blueprintSummary') &&
    aiPlannerContent.includes('readinessScore'),
    'ai-planner.tsx displays dynamic blueprint summary and readiness bar'
  );

  // ───────────────────────────────────────────────────────────────────────────
  // PART 2: Live Multi-Turn Conversational Travel Flow
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Part 2: Live Multi-Turn Conversational Interaction Verification ---');

  const token = await getAuthToken();
  assert(!!token, 'Obtained test user authentication token');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // User Turn 1: Free-text travel request
  const userMsg1 = 'I want to take my wife to Goa for 5 days and we like beaches';
  console.log(`\nTraveler says: "${userMsg1}"`);

  const turn1Resp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: userMsg1,
      conversationHistory: [],
      currentProfile: {},
    }),
  });

  assert(turn1Resp.ok, `Turn 1 response received (status ${turn1Resp.status})`);
  const turn1Data = await turn1Resp.json();

  console.log(`AI Reply: "${turn1Data.reply}"`);
  console.log(`Blueprint Summary: "${turn1Data.blueprintSummary}"`);
  console.log(`Readiness Score: ${turn1Data.readinessScore}% (Ready to build: ${turn1Data.isReadyToBuild})`);
  console.log(`Suggestions count: ${turn1Data.suggestions?.length}`);

  assert(
    typeof turn1Data.reply === 'string' && turn1Data.reply.length > 10,
    'AI response appears with descriptive conversational text'
  );
  assert(
    turn1Data.updatedProfile?.destination?.toLowerCase().includes('goa'),
    'Profile destination updated to Goa'
  );
  assert(
    turn1Data.updatedProfile?.numberOfDays === 5,
    'Profile duration updated to 5 days'
  );
  assert(
    turn1Data.suggestions && turn1Data.suggestions.length > 0,
    'Clickable suggestions appear (chips/cards)'
  );
  assert(
    turn1Data.isReadyToBuild === true,
    'Trip is ready to build after destination and days are known'
  );
  assert(
    turn1Data.readinessScore >= 70,
    `Readiness score >= 70% (got: ${turn1Data.readinessScore}%)`
  );

  // User Turn 2: Continuing conversation with another free-text message asking for sights
  const userMsg2 = 'What sights or attractions do you recommend visiting there?';
  console.log(`\nTraveler asks next: "${userMsg2}"`);

  const historyTurn2 = [
    { role: 'user', text: userMsg1 },
    { role: 'assistant', text: turn1Data.reply },
  ];

  const turn2Resp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: userMsg2,
      conversationHistory: historyTurn2,
      currentProfile: turn1Data.updatedProfile,
    }),
  });

  assert(turn2Resp.ok, `Turn 2 response received (status ${turn2Resp.status})`);
  const turn2Data = await turn2Resp.json();

  console.log(`AI Reply: "${turn2Data.reply}"`);
  console.log(`Turn 2 Suggestions count: ${turn2Data.suggestions?.length}`);

  const placeCards = turn2Data.suggestions?.filter((s) => s.category === 'place');
  console.log(`Place cards returned: ${placeCards?.length}`);
  if (placeCards && placeCards.length > 0) {
    placeCards.forEach((p) => console.log(`  - [${p.badge}] ${p.label}`));
  }

  assert(
    typeof turn2Data.reply === 'string' && turn2Data.reply.length > 10,
    'Turn 2 AI response continues the conversation smoothly'
  );
  assert(
    turn2Data.updatedProfile?.destination === 'Goa',
    'Preserved destination Goa across turns'
  );
  assert(
    turn2Data.updatedProfile?.numberOfDays === 5,
    'Preserved 5 days duration across turns'
  );
  assert(
    placeCards && placeCards.length > 0,
    'Turn 2 returned verified place cards for Goa'
  );

  // User Turn 3: Tapping a suggestion chip (e.g. changing budget or style)
  console.log('\nTraveler taps suggestion: "Luxury & Leisure"');
  const historyTurn3 = [
    ...historyTurn2,
    { role: 'user', text: userMsg2 },
    { role: 'assistant', text: turn2Data.reply },
  ];

  const turn3Resp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'Luxury & Leisure',
      conversationHistory: historyTurn3,
      currentProfile: turn2Data.updatedProfile,
    }),
  });

  assert(turn3Resp.ok, `Turn 3 (suggestion tap) response received (status ${turn3Resp.status})`);
  const turn3Data = await turn3Resp.json();
  console.log(`AI Reply: "${turn3Data.reply}"`);
  console.log('Updated Travel Style:', turn3Data.updatedProfile?.travelStyle);

  assert(
    turn3Data.updatedProfile?.travelStyle?.some((s) => s.toLowerCase().includes('luxury')),
    'Suggestion tap successfully merged "Luxury & Leisure" into profile'
  );

  console.log('\n==================================================================');
  console.log(`FRONTEND VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test script execution error:', err);
  process.exit(1);
});
