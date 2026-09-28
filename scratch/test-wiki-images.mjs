// scratch/test-wiki-images.mjs

async function fetchWikiImage(placeName, cityName = '') {
  try {
    const cleaned = placeName.split('(')[0].split(',')[0].trim();
    // 1. Direct page summary
    let url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleaned.replace(/ /g, '_'))}`;
    let res = await fetch(url, {
      headers: { 'User-Agent': 'TriaApp/1.0 (travel companion app)' }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.thumbnail?.source || data.originalimage?.source) {
        return {
          name: placeName,
          title: data.title,
          image: data.thumbnail?.source || data.originalimage?.source,
          description: data.extract
        };
      }
    }

    // 2. Search
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned + (cityName ? ' ' + cityName : ''))}&utf8=1&format=json&origin=*&limit=1`;
    res = await fetch(searchUrl);
    if (res.ok) {
      const searchData = await res.json();
      const hit = searchData?.query?.search?.[0]?.title;
      if (hit) {
        url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.replace(/ /g, '_'))}`;
        const hitRes = await fetch(url, { headers: { 'User-Agent': 'TriaApp/1.0' } });
        if (hitRes.ok) {
          const hitData = await hitRes.json();
          return {
            name: placeName,
            title: hitData.title,
            image: hitData.thumbnail?.source || hitData.originalimage?.source,
            description: hitData.extract
          };
        }
      }
    }
    return null;
  } catch (e) {
    return null;
  }
}

const places = [
  { name: 'Baga Beach', city: 'Goa' },
  { name: 'Fort Aguada', city: 'Goa' },
  { name: 'Palolem Beach', city: 'Goa' },
  { name: 'Basilica of Bom Jesus', city: 'Goa' },
  { name: 'Dudhsagar Falls', city: 'Goa' },
  { name: 'Anjuna Flea Market', city: 'Goa' },
  { name: 'Gateway of India', city: 'Mumbai' },
  { name: 'Marine Drive', city: 'Mumbai' },
  { name: 'Elephanta Caves', city: 'Mumbai' },
  { name: 'Haji Ali Dargah', city: 'Mumbai' }
];

for (const p of places) {
  const res = await fetchWikiImage(p.name, p.city);
  console.log(`${p.name} ->`, res ? `${res.title} | Image: ${res.image?.substring(0, 70)}...` : 'NOT FOUND');
}
