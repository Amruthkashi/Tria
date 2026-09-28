// scratch/diag.mjs
const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const BASE_URL = 'http://localhost:5013';

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function sendChatTurn(token, message, conversationHistory = [], currentProfile = {}) {
  const res = await fetch(`${BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message,
      conversationHistory,
      currentProfile,
    }),
  });
  return await res.json();
}

async function main() {
  const token = await getAuthToken();

  // Test turn 2
  let h = [{ role: 'user', text: 'I want to go to Tokyo' }, { role: 'assistant', text: 'How many days will you be visiting?' }];
  let p = { destination: 'Tokyo' };
  let r2 = await sendChatTurn(token, '4 days', h, p);
  console.log('Turn 2 response:', JSON.stringify({
    planningStage: r2.planningStage,
    currentQuestion: r2.currentQuestion,
    isReadyToBuild: r2.isReadyToBuild,
    updatedProfile: r2.updatedProfile,
  }, null, 2));

  // Test turn 10: pace question
  let r10 = await sendChatTurn(token, 'I want to set my pace preferences', [], {
    destination: 'Tokyo',
    numberOfDays: 4,
    travellerType: 'Solo',
  });
  console.log('Turn 10 response:', JSON.stringify({
    planningStage: r10.planningStage,
    currentQuestion: r10.currentQuestion,
    isReadyToBuild: r10.isReadyToBuild,
    remainingOptionalTopics: r10.remainingOptionalTopics,
  }, null, 2));
}

main().catch(console.error);
