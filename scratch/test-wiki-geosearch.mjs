// scratch/test-wiki-geosearch.mjs
async function testWiki(cityName) {
  console.log(`\n=== Testing Wikipedia Search for: ${cityName} ===`);
  
  // Step 1: Get city coordinates from Wikipedia
  const coordUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cityName)}&prop=coordinates&redirects=1&format=json&origin=*`;
  const coordRes = await fetch(coordUrl);
  const coordData = await coordRes.json();
  
  const pages = coordData?.query?.pages || {};
  let lat = null, lon = null;
  for (const pid of Object.keys(pages)) {
    const p = pages[pid];
    if (p.coordinates && p.coordinates.length > 0) {
      lat = p.coordinates[0].lat;
      lon = p.coordinates[0].lon;
      console.log(`Found coordinates for ${p.title}: ${lat}, ${lon}`);
      break;
    }
  }

  if (lat == null) {
    console.log(`No coordinates found via Wikipedia direct title for ${cityName}`);
    // Try Wikipedia search to find the most relevant article
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cityName)}&format=json&origin=*`;
    const sRes = await fetch(searchUrl);
    const sData = await sRes.json();
    const firstTitle = sData?.query?.search?.[0]?.title;
    if (firstTitle) {
      console.log(`Search suggests title: ${firstTitle}`);
      const cRes2 = await fetch(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(firstTitle)}&prop=coordinates&redirects=1&format=json&origin=*`);
      const cData2 = await cRes2.json();
      const p2 = Object.values(cData2?.query?.pages || {})[0];
      if (p2?.coordinates?.length) {
        lat = p2.coordinates[0].lat;
        lon = p2.coordinates[0].lon;
        console.log(`Found coordinates via search: ${lat}, ${lon}`);
      }
    }
  }

  if (lat == null) {
    console.log(`Failed to get coordinates for ${cityName}`);
    return;
  }

  // Step 2: Single batch request: Geosearch + get thumbnail and extract!
  // Wikipedia allows generator=geosearch!
  const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=10000&ggslimit=15&prop=pageimages|extracts|categories&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`;
  
  const t0 = Date.now();
  const geoRes = await fetch(geoUrl);
  const geoData = await geoRes.json();
  const dur = Date.now() - t0;
  
  const results = Object.values(geoData?.query?.pages || {});
  console.log(`Retrieved ${results.length} places in ${dur}ms:`);
  
  for (const item of results.slice(0, 8)) {
    console.log(`- [${item.pageid}] ${item.title}`);
    console.log(`  Thumb: ${item.thumbnail?.source || 'No image'}`);
    console.log(`  Extract: ${item.extract?.slice(0, 90)}...`);
  }
}

async function run() {
  await testWiki('Hyderabad');
  await testWiki('Singapore');
  await testWiki('Rome');
}

run();
