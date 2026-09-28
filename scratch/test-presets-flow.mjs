// Test script to verify preset matching and fallback logic
const DESTINATION_CITY_KEYS = {
  tokyo: ['tokyo', 'shinjuku', 'shibuya', 'asakusa', 'ginza', 'japan / tokyo', 'tokyo, japan'],
  paris: ['paris', 'ile-de-france', 'france / paris', 'paris, france'],
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'south mumbai', 'mumbai, india'],
  goa: ['goa', 'panaji', 'panjim', 'north goa', 'south goa', 'calangute', 'baga', 'goa, india'],
  delhi: ['delhi', 'new delhi', 'ncr', 'central delhi', 'delhi, india'],
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru, india'],
  jaipur: ['jaipur', 'pink city', 'rajasthan / jaipur', 'jaipur, india'],
  kerala: ['kerala', 'kochi', 'cochin', 'munnar', 'alleppey', 'alappuzha', 'kerala, india'],
  chennai: ['chennai', 'madras', 'chennai, india'],
  bali: ['bali', 'denpasar', 'ubud', 'seminyak', 'kuta', 'canggu', 'bali, indonesia'],
  dubai: ['dubai', 'uae / dubai', 'dubai, uae'],
  london: ['london', 'greater london', 'london, uk', 'london, united kingdom'],
  newyork: ['new york', 'nyc', 'new york city', 'manhattan', 'brooklyn', 'new york, usa'],
};

function matchKey(destination) {
  if (!destination || typeof destination !== 'string') return null;
  const raw = destination.trim().toLowerCase();
  if (DESTINATION_CITY_KEYS[raw]) return raw;

  const cleanStr = raw.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = cleanStr.split(' ');

  for (const [key, aliases] of Object.entries(DESTINATION_CITY_KEYS)) {
    for (const alias of aliases) {
      if (
        cleanStr === alias ||
        cleanStr.includes(alias) ||
        alias.includes(cleanStr) ||
        tokens.includes(alias)
      ) {
        return key;
      }
    }
  }
  return null;
}

const testCases = [
  ['Tokyo', 'tokyo'],
  ['Tokyo, Japan', 'tokyo'],
  ['Japan / Tokyo', 'tokyo'],
  ['Paris', 'paris'],
  ['Paris, France', 'paris'],
  ['Goa', 'goa'],
  ['North Goa', 'goa'],
  ['Mumbai, India', 'mumbai'],
  ['New Delhi', 'delhi'],
  ['Bangalore', 'bengaluru'],
  ['Unknown Random City', null],
];

let allPassed = true;
for (const [input, expected] of testCases) {
  const actual = matchKey(input);
  const passed = actual === expected;
  console.log(`Input: "${input}" -> Expected: ${expected} | Actual: ${actual} | ${passed ? '✓ PASS' : '✗ FAIL'}`);
  if (!passed) allPassed = false;
}

if (allPassed) {
  console.log('\nAll preset city matcher test cases PASSED successfully!');
} else {
  console.error('\nSome test cases failed.');
  process.exit(1);
}
