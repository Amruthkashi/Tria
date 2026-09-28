// scratch/test-wikimedia-geo.mjs
async function test() {
  const geoUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=geosearch&ggscoord=18.922|72.8347&ggsradius=1000&ggsmaxresults=5&ggsnamespace=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=600&format=json&origin=*`;
  const res = await fetch(geoUrl, {
    headers: { 'User-Agent': 'TriaTravelApp/1.0' }
  });
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  console.log(`Found ${pages.length} geo images:`);
  for (const p of pages) {
    console.log(p.title, p.imageinfo?.[0]?.thumburl);
  }
}
test();
