import https from 'https';

const places = [
  // Delhi
  { name: 'India Gate', query: 'India Gate' },
  { name: 'Qutub Minar', query: 'Qutb Minar' },
  { name: 'Red Fort', query: 'Red Fort' },
  { name: 'Chandni Chowk', query: 'Chandni Chowk' },
  // Bengaluru
  { name: 'Lalbagh Botanical Garden', query: 'Lalbagh Botanical Garden' },
  { name: 'Bangalore Palace', query: 'Bangalore Palace' },
  { name: 'Vidyarthi Bhavan', query: 'Vidyarthi Bhavan' },
  // Jaipur
  { name: 'Hawa Mahal', query: 'Hawa Mahal' },
  { name: 'Amber Fort', query: 'Amer Fort' },
  { name: 'City Palace, Jaipur', query: 'City Palace, Jaipur' },
  // Kerala
  { name: 'Alleppey Backwaters', query: 'Alappuzha' },
  { name: 'Fort Kochi', query: 'Fort Kochi' },
  // Chennai
  { name: 'Marina Beach', query: 'Marina Beach' },
  { name: 'Kapaleeshwarar Temple', query: 'Kapaleeshwarar Temple' },
  // Bali
  { name: 'Uluwatu Temple', query: 'Uluwatu Temple' },
  { name: 'Tegallalang Rice Terraces', query: 'Tegallalang' },
  { name: 'Seminyak', query: 'Seminyak' },
  // Paris
  { name: 'Eiffel Tower', query: 'Eiffel Tower' },
  { name: 'Louvre Museum', query: 'Louvre Museum' },
  // London
  { name: 'Big Ben', query: 'Big Ben' },
  { name: 'Tower Bridge', query: 'Tower Bridge' },
  // Tokyo
  { name: 'Sensō-ji', query: 'Sensō-ji' },
  { name: 'Shibuya Crossing', query: 'Shibuya Crossing' },
  // Dubai
  { name: 'Burj Khalifa', query: 'Burj Khalifa' },
  { name: 'Dubai Mall', query: 'Dubai Mall' },
];

function fetchSummary(title) {
  return new Promise((resolve) => {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    const req = https.get(url, {
      headers: {
        'User-Agent': 'TriaApp/1.0 (travel app; test@tria.travel)',
        'Accept': 'application/json'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const img = json.thumbnail?.source || json.originalimage?.source || null;
          resolve({ title, img });
        } catch {
          resolve({ title, img: null });
        }
      });
    });
    req.on('error', () => resolve({ title, img: null }));
  });
}

async function run() {
  const results = {};
  for (const p of places) {
    const res = await fetchSummary(p.query);
    if (res.img) {
      results[p.name.toLowerCase()] = res.img;
      console.log(`"${p.name.toLowerCase()}": "${res.img}",`);
    } else {
      console.log(`MISSING: ${p.name}`);
    }
    // delay 150ms to be polite
    await new Promise(r => setTimeout(r, 150));
  }
}

run();
