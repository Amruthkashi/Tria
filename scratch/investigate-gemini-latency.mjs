// scratch/investigate-gemini-latency.mjs
import https from 'https';

const GEMINI_API_KEY = 'AQ.Ab8RN6IssVyio9GOLMKazpePLLkSmNbMk7mYvXnKq0bz-Lp7EQ';

async function callGemini(testName, generationConfig, prompt) {
  const model = 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }]
      }
    ],
    generationConfig
  };

  const payload = JSON.stringify(body);
  const start = Date.now();

  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const elapsed = Date.now() - start;
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json, elapsed, rawLength: data.length });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data, elapsed, rawLength: data.length });
        }
      });
    });

    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function run() {
  console.log('Testing Gemini API generationConfig and usageMetadata probe...\n');

  // Test 1: Simple test with default config to see usageMetadata structure
  const res1 = await callGemini('Default Config Probe', {
    responseMimeType: 'application/json',
    temperature: 0.2
  }, 'Output a JSON list of 3 popular Karnataka cities: [{"name": "...", "district": "..."}]');

  console.log('Test 1 (Default) status:', res1.status, `(${res1.elapsed}ms)`);
  if (res1.data?.usageMetadata) {
    console.log('usageMetadata:', JSON.stringify(res1.data.usageMetadata, null, 2));
  }
  if (res1.data?.candidates?.[0]?.content?.parts) {
    console.log('Parts count:', res1.data.candidates[0].content.parts.length);
    for (const p of res1.data.candidates[0].content.parts) {
      if (p.thought) console.log('  Found thought part! Length:', p.text?.length);
      else console.log('  Found output part! Text:', p.text);
    }
  }

  // Test 2: Probe thinkingConfig: { thinkingBudget: 0 }
  console.log('\nTesting thinkingBudget: 0 ...');
  const res2 = await callGemini('ThinkingBudget 0', {
    responseMimeType: 'application/json',
    temperature: 0.2,
    thinkingConfig: {
      thinkingBudget: 0
    }
  }, 'Output a JSON list of 3 popular Karnataka cities: [{"name": "...", "district": "..."}]');

  console.log('Test 2 (thinkingBudget: 0) status:', res2.status, `(${res2.elapsed}ms)`);
  if (res2.data?.usageMetadata) {
    console.log('usageMetadata:', JSON.stringify(res2.data.usageMetadata, null, 2));
  } else if (res2.data?.error) {
    console.log('Error for thinkingBudget: 0:', res2.data.error);
  }

  // Test 3: Probe thinkingConfig: { thinkingBudget: 512 }
  console.log('\nTesting thinkingBudget: 512 ...');
  const res3 = await callGemini('ThinkingBudget 512', {
    responseMimeType: 'application/json',
    temperature: 0.2,
    thinkingConfig: {
      thinkingBudget: 512
    }
  }, 'Output a JSON list of 3 popular Karnataka cities: [{"name": "...", "district": "..."}]');

  console.log('Test 3 (thinkingBudget: 512) status:', res3.status, `(${res3.elapsed}ms)`);
  if (res3.data?.usageMetadata) {
    console.log('usageMetadata:', JSON.stringify(res3.data.usageMetadata, null, 2));
  } else if (res3.data?.error) {
    console.log('Error for thinkingBudget: 512:', res3.data.error);
  }
}

run().catch(console.error);
