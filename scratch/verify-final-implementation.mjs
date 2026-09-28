import { getPlacesForDestination } from 'file:///C:/Users/amruth.ks/Desktop/Tria/src/services/placesService.ts';
import { WIKI_IMAGE_CACHE } from 'file:///C:/Users/amruth.ks/Desktop/Tria/src/services/wikipediaService.ts';

async function test() {
  console.log('--- TEST 1: WIKI_IMAGE_CACHE COUNT ---');
  const cacheKeys = Object.keys(WIKI_IMAGE_CACHE);
  console.log(`Cached Wikimedia destinations: ${cacheKeys.length}`);
  const sampleKey = cacheKeys[0];
  console.log(`Sample: "${sampleKey}" -> ${WIKI_IMAGE_CACHE[sampleKey]}`);

  console.log('\n--- TEST 2: GOA PLACES & WIKIMEDIA URLS ---');
  const goaPlaces = await getPlacesForDestination('Goa');
  console.log(`Total Goa places returned: ${goaPlaces.length}`);
  let wikiCount = 0;
  for (const p of goaPlaces) {
    const isWiki = p.imageUrl.includes('upload.wikimedia.org');
    if (isWiki) wikiCount++;
    console.log(`- ${p.name.padEnd(35)}: [${isWiki ? 'REAL WIKIMEDIA' : 'OTHER'}] ${p.imageUrl.substring(0, 65)}...`);
  }
  console.log(`Wikimedia image coverage for Goa: ${wikiCount}/${goaPlaces.length}`);

  console.log('\n--- TEST 3: MUMBAI PLACES & WIKIMEDIA URLS ---');
  const mumbaiPlaces = await getPlacesForDestination('Mumbai');
  console.log(`Total Mumbai places returned: ${mumbaiPlaces.length}`);
  let mumbaiWikiCount = 0;
  for (const p of mumbaiPlaces) {
    const isWiki = p.imageUrl.includes('upload.wikimedia.org');
    if (isWiki) mumbaiWikiCount++;
    console.log(`- ${p.name.padEnd(35)}: [${isWiki ? 'REAL WIKIMEDIA' : 'OTHER'}] ${p.imageUrl.substring(0, 65)}...`);
  }
  console.log(`Wikimedia image coverage for Mumbai: ${mumbaiWikiCount}/${mumbaiPlaces.length}`);
}

test().catch(console.error);
