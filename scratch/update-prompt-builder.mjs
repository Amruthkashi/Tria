import fs from 'fs';

const file = 'c:/Users/amruth.ks/Desktop/Tria/backend/Services/AiModeChatPromptBuilder.cs';
const content = fs.readFileSync(file, 'utf8');
const isCrlf = content.includes('\r\n');
const lines = content.split(/\r?\n/);

const index = lines.findIndex((l) => l.includes('You may offer at most ONE optional personalization topic'));
if (index !== -1) {
  const newLines = [
    '     * DO NOT automatically ask an unprompted optional question. Leave "followUpQuestion": null unless the user explicitly requested a specific topic (e.g. "Food & Dining", "What about food?", "Travel vibe", "What can I visit?").',
    '   - DISTINGUISH MUST-VISIT PERSONALIZATION FROM GENERAL ATTRACTION DISCOVERY:',
    '     * If user states places they definitely want to include (e.g. "I definitely want to visit Rohtang Pass", "Add Hadimba Temple to my trip", or explicitly answers the Must-Visit topic) -> add them to "mustVisitPlaces".',
    '     * If user asks general exploratory questions (e.g. "What can I visit in Manali?", "What are good sights here?", "Show me things to do") -> provide verified place names in "candidateAttractions", but DO NOT add them to "mustVisitPlaces".'
  ];
  lines.splice(index, 1, ...newLines);
  const updated = lines.join(isCrlf ? '\r\n' : '\n');
  fs.writeFileSync(file, updated, 'utf8');
  console.log('SUCCESS, replaced at line', index + 1);
} else {
  console.log('LINE NOT FOUND');
}
