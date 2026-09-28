// scratch/test-gemini-call.mjs
import { execSync } from 'child_process';

const secretsRaw = execSync('"C:\\Program Files\\dotnet\\dotnet.exe" user-secrets list', {
  cwd: 'c:\\Users\\amruth.ks\\Desktop\\Tria\\backend',
  encoding: 'utf8'
});

let apiKey = '';
for (const line of secretsRaw.split('\n')) {
  if (line.startsWith('GEMINI_API_KEY =')) {
    apiKey = line.replace('GEMINI_API_KEY =', '').trim();
  }
}

console.log('API Key present?', !!apiKey);
console.log('API Key length:', apiKey.length);
console.log('API Key prefix:', apiKey.slice(0, 6));

const model = 'gemini-2.5-flash';
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

const payload = {
  systemInstruction: {
    parts: [{ text: "You are a test assistant. Reply with valid JSON: {\"status\": \"ok\"}" }]
  },
  contents: [{
    role: "user",
    parts: [{ text: "ping" }]
  }],
  generationConfig: {
    responseMimeType: "application/json",
    temperature: 0.2
  }
};

try {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  console.log('HTTP Status:', res.status, res.statusText);
  const text = await res.text();
  console.log('Response Body:');
  console.log(text.slice(0, 500));
} catch (err) {
  console.error('Fetch error:', err);
}
