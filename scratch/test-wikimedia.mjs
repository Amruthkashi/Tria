// scratch/test-wikimedia.mjs
async function testWikimediaSearch(placeName, lat, lon) {
  console.log(`\n=== Testing Wikimedia for: ${placeName} (${lat}, ${lon}) ===`);
  
  // Strategy 1: Commons search by place name
  const cleanName = placeName.replace(/[^\w\s]/g, ' ').trim();
  const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    cleanName
  )}&gsrlimit=5&gsrnamespace=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600&format=json&origin=*`;

  try {
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'TriaTravelApp/1.0 (travel companion; contact@tria.travel)',
      },
    });
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    console.log(`Search strategy found ${pages.length} images.`);
    for (const p of pages.slice(0, 2)) {
      const ii = p.imageinfo?.[0];
      console.log(`- Title: ${p.title}`);
      console.log(`  Thumb: ${ii?.thumburl}`);
      console.log(`  Artist: ${ii?.extmetadata?.Artist?.value}`);
      console.log(`  License: ${ii?.extmetadata?.LicenseShortName?.value}`);
    }
  } catch (err) {
    console.error('Strategy 1 error:', err.message);
  }

  // Strategy 2: If lat/lon available, Commons geosearch
  if (lat && lon) {
    const geoUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=2000&ggsmaxresults=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600&format=json&origin=*`;
    try {
      const res = await fetch(geoUrl, {
        headers: {
          'User-Agent': 'TriaTravelApp/1.0 (travel companion; contact@tria.travel)',
        },
      });
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      console.log(`Geosearch strategy found ${pages.length} images.`);
      for (const p of pages.slice(0, 2)) {
        const ii = p.imageinfo?.[0];
        console.log(`- Geo Title: ${p.title}`);
        console.log(`  Geo Thumb: ${ii?.thumburl}`);
      }
    } catch (err) {
      console.error('Strategy 2 error:', err.message);
    }
  }
}

async function run() {
  await testWikimediaSearch('Aguada Fort', 15.4924, 73.7736);
  await testWikimediaSearch('Gateway of India', 18.922, 72.8347);
}
run();
