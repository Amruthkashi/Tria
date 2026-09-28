// scratch/test-wiki-duration.mjs
import { extractSuggestedDuration } from '../../../../../Desktop/Tria/src/services/wikipediaService.ts';

const testCases = [
  {
    name: 'Baga Beach',
    category: 'Beaches',
    extract: 'Baga is a popular beach in North Goa known for water sports and vibrant shacks.',
    expectedMinutes: 120,
  },
  {
    name: 'Aguada Fort',
    category: 'Attractions',
    extract: 'Fort Aguada is a seventeenth-century Portuguese fort. Visitors typically spend 2 to 3 hours exploring the lighthouse and ramparts.',
    expectedMinutes: 150,
  },
  {
    name: 'Kapaleeshwarar Temple',
    category: 'Religious',
    extract: 'Kapaleeshwarar Temple is a Hindu temple dedicated to Shiva located in Mylapore, Chennai.',
    expectedMinutes: 60,
  },
  {
    name: 'Dudhsagar Waterfalls Tour',
    category: 'Adventure',
    extract: 'Dudhsagar Falls is a tiered waterfall on the Mandovi River. Most tours recommend a half-day trip to reach and swim in the falls.',
    expectedMinutes: 180,
  },
  {
    name: 'Kaziranga National Park',
    category: 'Attractions',
    extract: 'Kaziranga National Park is a protected area in the northeast Indian state of Assam.',
    expectedMinutes: 180,
  },
];

console.log('Testing extractSuggestedDuration...');
for (const tc of testCases) {
  const result = extractSuggestedDuration(tc.extract, tc.name, tc.category);
  console.log(`\n[${tc.name}]`);
  console.log(`  Extracted: ${result.minutes} min (${result.label})`);
  console.log(`  Source: ${result.source}`);
  console.log(`  Explanation: ${result.explanation}`);
}
