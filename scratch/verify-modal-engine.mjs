// scratch/verify-modal-engine.mjs
import { extractSuggestedDuration } from '../../src/services/wikipediaService.ts';

console.log('Testing Wikipedia duration extraction:');
const t1 = extractSuggestedDuration('Aguada Fort is a well-preserved seventeenth-century Portuguese fort. Visitors usually spend 2 to 3 hours exploring the lighthouse and walls.', 'Aguada Fort', 'Attractions');
console.log('Aguada Fort:', t1);

const t2 = extractSuggestedDuration('Baga Beach is a popular beach in North Goa, known for nightlife, water sports, and beach shacks.', 'Baga Beach', 'Beaches');
console.log('Baga Beach:', t2);
