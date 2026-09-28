// scratch/test-wiki-converter.mjs
async function fetchWikiPlaces(destination) {
  const cleanCity = destination.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    // 1. Get coordinates
    const coordUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanCity)}&prop=coordinates&redirects=1&format=json&origin=*`;
    const res1 = await fetch(coordUrl, { signal: controller.signal });
    const data1 = await res1.json();
    
    let lat = null, lon = null;
    const pages1 = Object.values(data1?.query?.pages || {});
    for (const p of pages1) {
      if (p.coordinates?.length) {
        lat = p.coordinates[0].lat;
        lon = p.coordinates[0].lon;
        break;
      }
    }

    if (lat == null) {
      // Fallback: search for article title
      const sUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanCity)}&format=json&origin=*&limit=1`;
      const sRes = await fetch(sUrl, { signal: controller.signal });
      const sData = await sRes.json();
      const firstTitle = sData?.query?.search?.[0]?.title;
      if (firstTitle) {
        const cRes2 = await fetch(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(firstTitle)}&prop=coordinates&redirects=1&format=json&origin=*`, { signal: controller.signal });
        const cData2 = await cRes2.json();
        const p2 = Object.values(cData2?.query?.pages || {})[0];
        if (p2?.coordinates?.length) {
          lat = p2.coordinates[0].lat;
          lon = p2.coordinates[0].lon;
        }
      }
    }

    if (lat == null) return [];

    // 2. Geosearch generator query
    const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=15000&ggslimit=20&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`;
    const geoRes = await fetch(geoUrl, { signal: controller.signal });
    const geoData = await geoRes.json();

    const rawPages = Object.values(geoData?.query?.pages || {});
    if (!rawPages.length) return [];

    const cityLower = cleanCity.toLowerCase();
    const places = [];

    const skipKeywords = [
      'elections', 'constituency', 'ward ', 'district', 'municipio', 'subdivision',
      'highway', 'railway station', 'expressway', 'metro station', 'mrt station',
      'championships', 'scandal', 'treaty', 'agreement', 'massacre', 'earthquake'
    ];

    for (const p of rawPages) {
      const title = p.title?.trim();
      if (!title) continue;
      const titleLower = title.toLowerCase();

      // Skip the city article itself
      if (titleLower === cityLower) continue;

      // Skip administrative / irrelevant entries
      if (skipKeywords.some(k => titleLower.includes(k))) continue;

      const extract = p.extract?.trim() || '';
      const thumb = p.thumbnail?.source || '';

      // Infer category
      let category = 'Attractions';
      const text = `${titleLower} ${extract.toLowerCase()}`;
      if (text.includes('beach') || text.includes('coast') || text.includes('sea ') || text.includes('shore')) {
        category = 'Beaches';
      } else if (text.includes('restaurant') || text.includes('market') || text.includes('bazaar') || text.includes('food') || text.includes('dining') || text.includes('bakery')) {
        category = 'Food';
      }

      places.push({
        id: `wiki-${p.pageid}`,
        name: title,
        category,
        location: cleanCity,
        rating: 4.6,
        imageUrl: thumb,
        description: extract || `Popular historic and cultural destination in ${cleanCity}.`,
        duration: '2 hours',
        suggestedTime: '10:00 AM',
      });
    }

    return places;
  } catch (err) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  const agraPlaces = await fetchWikiPlaces('Agra');
  console.log(`Agra returned ${agraPlaces.length} places:`);
  agraPlaces.slice(0, 6).forEach(p => console.log(`- ${p.name} [${p.category}] (img: ${!!p.imageUrl})`));

  const hyderabadPlaces = await fetchWikiPlaces('Hyderabad');
  console.log(`\nHyderabad returned ${hyderabadPlaces.length} places:`);
  hyderabadPlaces.slice(0, 6).forEach(p => console.log(`- ${p.name} [${p.category}] (img: ${!!p.imageUrl})`));
}

run();
