// scratch/test-search.mjs

const query = 'Marine Drive Mumbai';
const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=1&format=json&origin=*&limit=3`;
const res = await fetch(url, { headers: { 'User-Agent': 'TriaApp/1.0 (travel companion app)' } });
console.log('Status:', res.status);
const d = await res.json();
console.log('Hits:', d?.query?.search?.map(s => s.title));

const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(d?.query?.search?.[0]?.title.replace(/ /g, '_'))}`;
const sRes = await fetch(summaryUrl, { headers: { 'User-Agent': 'TriaApp/1.0 (travel companion app)' } });
const sData = await sRes.json();
console.log('Thumbnail:', sData.thumbnail?.source);
