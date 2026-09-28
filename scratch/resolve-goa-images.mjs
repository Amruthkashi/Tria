// scratch/resolve-goa-images.mjs

const places = [
  { name: 'Baga Beach', query: 'Baga Beach Goa' },
  { name: 'Fort Aguada', query: 'Fort Aguada' },
  { name: 'Palolem Beach', query: 'Palolem Beach' },
  { name: 'Panjim Market', query: 'Panaji market Goa' },
  { name: 'Chapora Fort', query: 'Chapora Fort' },
  { name: 'Basilica of Bom Jesus', query: 'Basilica of Bom Jesus' },
  { name: "Britto's Beach Shack & Bakery", query: 'Baga Goa' },
  { name: 'Anjuna Beach', query: 'Anjuna Beach' },
  { name: 'Dudhsagar Falls', query: 'Dudhsagar Falls' },
  { name: 'Calangute Beach', query: 'Calangute Beach' },
  { name: 'Se Cathedral', query: 'Se Cathedral Goa' },
  { name: 'Fontainhas', query: 'Fontainhas Panaji' },
  { name: 'Vagator Beach', query: 'Vagator Beach' },
  { name: 'Mangeshi Temple', query: 'Mangueshi Temple' },
  { name: 'Reis Magos Fort', query: 'Reis Magos Fort' },
  { name: 'Cabo de Rama Fort', query: 'Cabo de Rama' },
  { name: 'Arambol Beach', query: 'Arambol Beach' },
  { name: 'Church of Our Lady of the Immaculate Conception', query: 'Our Lady of the Immaculate Conception Church, Goa' }
];

for (const p of places) {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(p.query)}&utf8=1&format=json&origin=*&limit=1`;
    const sRes = await fetch(searchUrl, { headers: { 'User-Agent': 'TriaApp/1.0 (travel companion app)' } });
    const sData = await sRes.json();
    const hit = sData?.query?.search?.[0]?.title;
    if (hit) {
      const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.replace(/ /g, '_'))}`;
      const sumRes = await fetch(sumUrl, { headers: { 'User-Agent': 'TriaApp/1.0 (travel companion app)' } });
      const sumData = await sumRes.json();
      const img = sumData?.thumbnail?.source || sumData?.originalimage?.source;
      console.log(`[${p.name}] => Article: "${hit}" | Img: ${img}`);
    } else {
      console.log(`[${p.name}] => NO HIT`);
    }
  } catch (err) {
    console.log(`[${p.name}] => Error:`, err.message);
  }
}
