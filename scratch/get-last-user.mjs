import fs from 'fs';
import readline from 'readline';

const rl = readline.createInterface({
  input: fs.createReadStream('C:/Users/amruth.ks/.gemini/antigravity/brain/e09c7993-9b96-4f7e-9830-d012a2316b03/.system_generated/logs/transcript.jsonl'),
  crlfDelay: Infinity
});

let lastUserMsg = '';
rl.on('line', (line) => {
  if (line.includes('"type":"USER_INPUT"')) {
    try {
      const obj = JSON.parse(line);
      lastUserMsg = obj.content;
    } catch (e) {}
  }
});

rl.on('close', () => {
  console.log('--- LAST USER MESSAGE ---');
  console.log(lastUserMsg);
  console.log('-------------------------');
});
