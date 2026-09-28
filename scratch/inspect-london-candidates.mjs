// scratch/inspect-london-candidates.mjs
// Built-in fetch used

const SUPABASE_URL = 'https://wbdrqiklwobdlcfushqh.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZHJxaWtsd29iZGxjZnVzaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxNDc2NzcsImV4cCI6MjEwMzcyMzY3N30.JI_3RRs1WQV3bWdRAe0G8R_y-4tRI-AzF3rpjN5j-9o';
const API_BASE_URL = 'http://localhost:5013';

async function getAuthToken() {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: 'backend-test-user@tria.app', password: 'Password123!' }),
  });
  const data = await resp.json();
  return data.access_token;
}

async function run() {
  const token = await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const chatResp = await fetch(`${API_BASE_URL}/api/ai-mode/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: 'What attractions and sights can I visit in London?',
      conversationHistory: [],
      currentProfile: {
        destination: 'London',
        numberOfDays: 3,
        travellerCount: 2,
        travellerType: 'Couple',
      },
    }),
  });

  const chatData = await chatResp.json();
  console.log('Suggestions count:', chatData.suggestions?.length);
  console.log('Suggestions:', JSON.stringify(chatData.suggestions, null, 2));
}

run().catch(console.error);
