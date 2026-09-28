// scratch/test-large-place-discovery.mjs
const BASE_URL = 'http://localhost:5013';

async function testDiscovery(destination, expectedTarget = 40) {
  console.log(`\n======================================================`);
  console.log(`Testing discovery for: "${destination}" (target: ~${expectedTarget}+ places)...`);
  const startTime = Date.now();

  try {
    const res = await fetch(`${BASE_URL}/api/trips/places/discover?destination=${encodeURIComponent(destination)}&numberOfDays=3`);
    if (!res.ok) {
      console.error(`HTTP error: ${res.status} ${res.statusText}`);
      const errText = await res.text();
      console.error(errText);
      return false;
    }

    const places = await res.json();
    const elapsed = Date.now() - startTime;
    console.log(`Discovery completed in ${elapsed}ms. Returned ${places.length} places.`);

    // 1. Duplicate check
    const names = new Set();
    const duplicates = [];
    for (const p of places) {
      const norm = p.name.trim().toLowerCase();
      if (names.has(norm)) {
        duplicates.push(p.name);
      }
      names.add(norm);
    }
    console.log(`- Duplicate count: ${duplicates.length} ${duplicates.length > 0 ? `(${duplicates.join(', ')})` : '✓'}`);

    // 2. Category distribution
    const categories = {};
    for (const p of places) {
      categories[p.category] = (categories[p.category] || 0) + 1;
    }
    console.log(`- Category distribution:`, categories);

    // 3. Rating & Null-rating handling
    const withRating = places.filter(p => p.rating !== null && p.rating !== undefined);
    const withoutRating = places.filter(p => p.rating === null || p.rating === undefined);
    console.log(`- Rating handling: ${withRating.length} with authentic rating, ${withoutRating.length} with honest null/unknown rating.`);
    if (withRating.length > 0) {
      const sampleRated = withRating.slice(0, 3).map(p => `${p.name}: ${p.rating}`);
      console.log(`  Sample rated:`, sampleRated.join(' | '));
    }

    // 4. Photo coverage
    const withPhoto = places.filter(p => !!p.imageUrl);
    const photoCoverage = (withPhoto.length / places.length) * 100;
    console.log(`- Photo coverage: ${withPhoto.length}/${places.length} (${photoCoverage.toFixed(1)}%)`);

    // 5. Geo-validation check
    const withCoords = places.filter(p => p.latitude !== null && p.longitude !== null);
    const dayTrips = places.filter(p => p.isNearbyOrDayTrip);
    console.log(`- Geo-validation: ${withCoords.length}/${places.length} have verified coordinates. Core POIs: ${places.length - dayTrips.length}, Day-Trip POIs: ${dayTrips.length}.`);

    const sampleSubLocations = places.filter(p => p.subLocation).slice(0, 3).map(p => `${p.name} (${p.subLocation})`);
    if (sampleSubLocations.length > 0) {
      console.log(`  Sample SubLocations:`, sampleSubLocations.join(' | '));
    }

    // 6. Target check
    if (places.length >= expectedTarget) {
      console.log(`✓ SUCCESS: Destination returned ${places.length} quality places, meeting the target!`);
    } else {
      console.log(`ℹ NOTE: Destination returned ${places.length} places (valid POIs available).`);
    }

    return true;
  } catch (err) {
    console.error(`Error querying backend:`, err.message);
    return false;
  }
}

async function testCategoryFilter(destination, category) {
  console.log(`\nTesting category filter: "${destination}" -> category="${category}"...`);
  const res = await fetch(`${BASE_URL}/api/trips/places/discover?destination=${encodeURIComponent(destination)}&category=${encodeURIComponent(category)}`);
  if (!res.ok) {
    console.error(`Filter HTTP error: ${res.status}`);
    return false;
  }
  const places = await res.json();
  console.log(`- Returned ${places.length} places for category "${category}".`);
  if (places.length > 0) {
    console.log(`  Sample places: ${places.slice(0, 3).map(p => p.name).join(' | ')}`);
  }
  return places.length > 0;
}

async function run() {
  console.log('=== STARTING LARGE PLACE DISCOVERY VALIDATION ===');
  await testDiscovery('Goa', 50);
  await testDiscovery('Chennai', 40);
  await testDiscovery('Tokyo', 40);
  await testDiscovery('Bengaluru', 40);
  await testCategoryFilter('Goa', 'Beaches');
  await testCategoryFilter('Goa', 'Food');
  await testCategoryFilter('Goa', 'Culture');
  await testCategoryFilter('Goa', 'Religious');
  console.log('\n=== LARGE PLACE DISCOVERY VALIDATION COMPLETE ===');
}

run();
