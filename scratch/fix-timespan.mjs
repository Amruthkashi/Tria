import fs from 'fs';
import path from 'path';

const file = 'c:/Users/amruth.ks/Desktop/Tria/backend/Services/SemiAiPlanningService.cs';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
  'curr.StartTime = earliestStart.ToString(@"hh:mm");',
  'curr.StartTime = earliestStart.ToString(@"hh\\:mm");'
);

content = content.replace(
  'curr.EndTime = newEnd.ToString(@"hh:mm");',
  'curr.EndTime = newEnd.ToString(@"hh\\:mm");'
);

fs.writeFileSync(file, content, 'utf8');
console.log('Fixed TimeSpan formatting in SemiAiPlanningService.cs');
