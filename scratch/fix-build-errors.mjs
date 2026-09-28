import fs from 'fs';
import path from 'path';

const rootDir = 'c:/Users/amruth.ks/Desktop/Tria';

// 1. backend/Models/Dtos/AiModeDtos.cs
console.log('1. Fixing AiModeDtos.cs...');
const aiModeDtosPath = path.join(rootDir, 'backend/Models/Dtos/AiModeDtos.cs');
let aiModeDtos = fs.readFileSync(aiModeDtosPath, 'utf8');

const oldOpt = `public class AiPlannerQuestionOptionDto
{
    [JsonPropertyName("label")]
    public string Label { get; set; } = string.Empty;

    [JsonPropertyName("value")]
    public string Value { get; set; } = string.Empty;

    [JsonPropertyName("category")]
    public string? Category { get; set; }

    [JsonPropertyName("icon")]
    public string? Icon { get; set; }
}`;

const newOpt = `public class AiPlannerQuestionOptionDto
{
    [JsonPropertyName("label")]
    public string Label { get; set; } = string.Empty;

    [JsonPropertyName("value")]
    public string Value { get; set; } = string.Empty;

    [JsonPropertyName("category")]
    public string? Category { get; set; }

    [JsonPropertyName("icon")]
    public string? Icon { get; set; }

    [JsonPropertyName("imageUrl")]
    public string? ImageUrl { get; set; }
}`;

const isCRLF = (s) => s.includes('\r\n');

if (aiModeDtos.replace(/\r\n/g, '\n').includes(oldOpt.replace(/\r\n/g, '\n'))) {
  aiModeDtos = aiModeDtos.replace(
    isCRLF(aiModeDtos) ? oldOpt.replace(/\n/g, '\r\n') : oldOpt,
    isCRLF(aiModeDtos) ? newOpt.replace(/\n/g, '\r\n') : newOpt
  );
  fs.writeFileSync(aiModeDtosPath, aiModeDtos, 'utf8');
  console.log('   AiModeDtos.cs updated.');
} else {
  console.warn('   Could not match oldOpt in AiModeDtos.cs');
}

// 2. src/services/tripApi.ts
console.log('2. Fixing tripApi.ts...');
const tripApiPath = path.join(rootDir, 'src/services/tripApi.ts');
let tripApi = fs.readFileSync(tripApiPath, 'utf8');

const oldApiOpt = `export interface AiPlannerQuestionOptionDto {
  label: string;
  value: string;
  category?: string;
  icon?: string;
}`;

const newApiOpt = `export interface AiPlannerQuestionOptionDto {
  label: string;
  value: string;
  category?: string;
  icon?: string;
  imageUrl?: string;
}`;

if (tripApi.replace(/\r\n/g, '\n').includes(oldApiOpt.replace(/\r\n/g, '\n'))) {
  tripApi = tripApi.replace(
    isCRLF(tripApi) ? oldApiOpt.replace(/\n/g, '\r\n') : oldApiOpt,
    isCRLF(tripApi) ? newApiOpt.replace(/\n/g, '\r\n') : newApiOpt
  );
  fs.writeFileSync(tripApiPath, tripApi, 'utf8');
  console.log('   tripApi.ts updated.');
} else {
  console.warn('   Could not match oldApiOpt in tripApi.ts');
}

// 3. src/app/ai-planner.tsx
console.log('3. Fixing ai-planner.tsx...');
const aiPlannerPath = path.join(rootDir, 'src/app/ai-planner.tsx');
let aiPlanner = fs.readFileSync(aiPlannerPath, 'utf8');

// Ensure updateTripContext is pulled from useAiModeStore
if (!aiPlanner.includes('const updateTripContext = useAiModeStore')) {
  aiPlanner = aiPlanner.replace(
    '  const addMessage = useAiModeStore((s) => s.addMessage);',
    '  const addMessage = useAiModeStore((s) => s.addMessage);\n  const updateTripContext = useAiModeStore((s) => s.updateContext);'
  );
}

// Ensure datePickerVisible is in AiPlannerScreen local component state
if (!aiPlanner.includes('  const [datePickerVisible, setDatePickerVisible] = useState(false);')) {
  aiPlanner = aiPlanner.replace(
    '  const [generatingStep, setGeneratingStep] = useState(\'\');',
    '  const [generatingStep, setGeneratingStep] = useState(\'\');\n  const [datePickerVisible, setDatePickerVisible] = useState(false);'
  );
}

// Remove any misplaced datePickerVisible outside of component
if (aiPlanner.includes('  const [generatingStep, setGeneratingStep] = useState<string>(\'\');\n  const [datePickerVisible, setDatePickerVisible] = useState(false);')) {
  aiPlanner = aiPlanner.replace(
    '  const [generatingStep, setGeneratingStep] = useState<string>(\'\');\n  const [datePickerVisible, setDatePickerVisible] = useState(false);',
    '  const [generatingStep, setGeneratingStep] = useState<string>(\'\');'
  );
}

fs.writeFileSync(aiPlannerPath, aiPlanner, 'utf8');
console.log('   ai-planner.tsx updated.');
