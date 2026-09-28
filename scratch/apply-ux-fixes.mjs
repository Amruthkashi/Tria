import fs from 'fs';
import path from 'path';

const rootDir = 'c:/Users/amruth.ks/Desktop/Tria';

// ---------------------------------------------------------------------------------
// 1. backend/Models/Dtos/AiModeDtos.cs
// ---------------------------------------------------------------------------------
console.log('1. Updating AiModeDtos.cs...');
const aiModeDtosPath = path.join(rootDir, 'backend/Models/Dtos/AiModeDtos.cs');
let aiModeDtos = fs.readFileSync(aiModeDtosPath, 'utf8');

if (!aiModeDtos.includes('public string? ImageUrl { get; set; }') || !aiModeDtos.includes('AiPlannerQuestionOptionDto')) {
  const target = `    [JsonPropertyName("icon")]
    public string? Icon { get; set; }`;
  const replacement = `    [JsonPropertyName("icon")]
    public string? Icon { get; set; }

    [JsonPropertyName("imageUrl")]
    public string? ImageUrl { get; set; }`;

  if (aiModeDtos.replace(/\r\n/g, '\n').includes(target.replace(/\r\n/g, '\n'))) {
    const isCRLF = aiModeDtos.includes('\r\n');
    aiModeDtos = aiModeDtos.replace(
      isCRLF ? target.replace(/\n/g, '\r\n') : target,
      isCRLF ? replacement.replace(/\n/g, '\r\n') : replacement
    );
    fs.writeFileSync(aiModeDtosPath, aiModeDtos, 'utf8');
    console.log('   Added ImageUrl to AiPlannerQuestionOptionDto in AiModeDtos.cs.');
  } else {
    console.warn('   Could not find target in AiModeDtos.cs');
  }
} else {
  console.log('   AiModeDtos.cs already has ImageUrl.');
}

// ---------------------------------------------------------------------------------
// 2. src/services/tripApi.ts
// ---------------------------------------------------------------------------------
console.log('2. Updating src/services/tripApi.ts...');
const tripApiPath = path.join(rootDir, 'src/services/tripApi.ts');
let tripApi = fs.readFileSync(tripApiPath, 'utf8');

if (!tripApi.includes('imageUrl?: string;\n} // AiPlannerQuestionOptionDto') && !tripApi.includes('imageUrl?: string;')) {
  tripApi = tripApi.replace(
    'export interface AiPlannerQuestionOptionDto {\n  label: string;\n  value: string;\n  category?: string;\n  icon?: string;\n}',
    'export interface AiPlannerQuestionOptionDto {\n  label: string;\n  value: string;\n  category?: string;\n  icon?: string;\n  imageUrl?: string;\n}'
  );
  if (!tripApi.includes('imageUrl?: string;')) {
    tripApi = tripApi.replace(
      'export interface AiPlannerQuestionOptionDto {\r\n  label: string;\r\n  value: string;\r\n  category?: string;\r\n  icon?: string;\r\n}',
      'export interface AiPlannerQuestionOptionDto {\r\n  label: string;\r\n  value: string;\r\n  category?: string;\r\n  icon?: string;\r\n  imageUrl?: string;\r\n}'
    );
  }
  fs.writeFileSync(tripApiPath, tripApi, 'utf8');
  console.log('   Added imageUrl to AiPlannerQuestionOptionDto in tripApi.ts.');
} else {
  console.log('   tripApi.ts already has imageUrl.');
}

// ---------------------------------------------------------------------------------
// 3. backend/Services/AiModeChatService.cs
// ---------------------------------------------------------------------------------
console.log('3. Updating AiModeChatService.cs...');
const chatServicePath = path.join(rootDir, 'backend/Services/AiModeChatService.cs');
let chatService = fs.readFileSync(chatServicePath, 'utf8');

// A. Improve date range and duration extraction in ProcessMessageAsync
const oldDaysExtract = `        if (!patch.NumberOfDays.HasValue || patch.NumberOfDays.Value <= 0)
        {
            var matchDays = System.Text.RegularExpressions.Regex.Match(userMsg, @"^(\\d+)\\s*days?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (matchDays.Success && int.TryParse(matchDays.Groups[1].Value, out int d))
            {
                patch.NumberOfDays = d;
            }
        }`;

const newDaysExtract = `        // Check for exact YYYY-MM-DD date range: e.g. "2026-10-10 to 2026-10-14" or "2026-10-10 - 2026-10-14"
        var dateRangeMatch = System.Text.RegularExpressions.Regex.Match(
            userMsg,
            @"(\\d{4}-\\d{2}-\\d{2})\\s*(?:to|–|-)\\s*(\\d{4}-\\d{2}-\\d{2})",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);

        if (dateRangeMatch.Success)
        {
            var sStr = dateRangeMatch.Groups[1].Value;
            var eStr = dateRangeMatch.Groups[2].Value;
            if (DateTime.TryParse(sStr, out var sD) && DateTime.TryParse(eStr, out var eD) && eD >= sD)
            {
                patch.StartDate = sStr;
                patch.EndDate = eStr;
                patch.NumberOfDays = (int)(eD - sD).TotalDays + 1;
            }
        }

        // Check for number of days: e.g. "5 days" or "3 days"
        if (!patch.NumberOfDays.HasValue || patch.NumberOfDays.Value <= 0)
        {
            var matchDays = System.Text.RegularExpressions.Regex.Match(userMsg, @"\\b(\\d+)\\s*days?\\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (matchDays.Success && int.TryParse(matchDays.Groups[1].Value, out int d) && d > 0 && d <= 60)
            {
                patch.NumberOfDays = d;
            }
        }

        // Auto-calculate numberOfDays from startDate and endDate if provided
        if ((!patch.NumberOfDays.HasValue || patch.NumberOfDays.Value <= 0) &&
            !string.IsNullOrWhiteSpace(patch.StartDate) &&
            !string.IsNullOrWhiteSpace(patch.EndDate) &&
            DateTime.TryParse(patch.StartDate, out var parsedStart) &&
            DateTime.TryParse(patch.EndDate, out var parsedEnd) &&
            parsedEnd >= parsedStart)
        {
            patch.NumberOfDays = (int)(parsedEnd - parsedStart).TotalDays + 1;
        }`;

if (chatService.replace(/\r\n/g, '\n').includes(oldDaysExtract.replace(/\r\n/g, '\n'))) {
  const isCRLF = chatService.includes('\r\n');
  chatService = chatService.replace(
    isCRLF ? oldDaysExtract.replace(/\n/g, '\r\n') : oldDaysExtract,
    isCRLF ? newDaysExtract.replace(/\n/g, '\r\n') : newDaysExtract
  );
  console.log('   Updated date range & duration extraction in ProcessMessageAsync.');
} else {
  console.warn('   Could not match oldDaysExtract in AiModeChatService.cs');
}

// B. Update MergeProfile to recalculate days if dates change
const oldMergeDates = `        // Auto-compute NumberOfDays if dates provided but duration wasn't
        if (updated.NumberOfDays <= 0 &&
            !string.IsNullOrWhiteSpace(updated.StartDate) &&
            !string.IsNullOrWhiteSpace(updated.EndDate) &&
            DateTime.TryParse(updated.StartDate, out var s) &&
            DateTime.TryParse(updated.EndDate, out var e) &&
            e >= s)
        {
            updated.NumberOfDays = (e - s).Days + 1;
        }`;

const newMergeDates = `        // Auto-compute NumberOfDays if dates provided
        if ((updated.NumberOfDays <= 0 || (patch.StartDate != null && patch.EndDate != null)) &&
            !string.IsNullOrWhiteSpace(updated.StartDate) &&
            !string.IsNullOrWhiteSpace(updated.EndDate) &&
            DateTime.TryParse(updated.StartDate, out var s) &&
            DateTime.TryParse(updated.EndDate, out var e) &&
            e >= s)
        {
            updated.NumberOfDays = (e - s).Days + 1;
        }`;

if (chatService.replace(/\r\n/g, '\n').includes(oldMergeDates.replace(/\r\n/g, '\n'))) {
  const isCRLF = chatService.includes('\r\n');
  chatService = chatService.replace(
    isCRLF ? oldMergeDates.replace(/\n/g, '\r\n') : oldMergeDates,
    isCRLF ? newMergeDates.replace(/\n/g, '\r\n') : newMergeDates
  );
  console.log('   Updated MergeProfile date calculation.');
}

// C. Update DeterminePlanningStageAndQuestion for destination, duration, and traveller_type
const oldStageQuestion = `            var destSuggestions = suggestions
                .Where(s => s.Type == "destination" || s.Type == "card")
                .Select(s => new AiPlannerQuestionOptionDto
                {
                    Label = s.Label,
                    Value = !string.IsNullOrWhiteSpace(s.Value) ? s.Value : s.Label,
                    Category = "destination",
                    Icon = "map-pin"
                })
                .ToList();

            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "destination",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Where would you like to travel?",
                Type = destSuggestions.Count > 0 ? "destination_cards" : "text",
                Options = destSuggestions,
                Required = true
            };

            return (q, "DESTINATION", remainingTopics);
        }

        // 2. Missing Dates or Duration
        bool hasDatesOrDays = profile.NumberOfDays > 0 ||
            (!string.IsNullOrWhiteSpace(profile.StartDate) && !string.IsNullOrWhiteSpace(profile.EndDate));

        if (!hasDatesOrDays)
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "duration",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "How long are you planning to travel, or do you have specific dates?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "3 Days (Weekend)", Value = "3 days", Category = "duration", Icon = "calendar" },
                    new() { Label = "5 Days", Value = "5 days", Category = "duration", Icon = "calendar" },
                    new() { Label = "7 Days (1 Week)", Value = "7 days", Category = "duration", Icon = "calendar" },
                    new() { Label = "10 Days", Value = "10 days", Category = "duration", Icon = "calendar" }
                },
                Required = true
            };

            return (q, "ESSENTIALS", remainingTopics);
        }

        // 3. Missing Traveller Type
        if (string.IsNullOrWhiteSpace(profile.TravellerType))
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "traveller_type",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Who will be travelling on this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Solo", Value = "Solo", Category = "traveller_type", Icon = "user" },
                    new() { Label = "Couple", Value = "Couple", Category = "traveller_type", Icon = "heart" },
                    new() { Label = "Family", Value = "Family", Category = "traveller_type", Icon = "home" },
                    new() { Label = "Friends", Value = "Friends", Category = "traveller_type", Icon = "users" },
                    new() { Label = "Other", Value = "Other", Category = "traveller_type", Icon = "user-plus" }
                },
                Required = true
            };`;

const newStageQuestion = `            var destSuggestions = suggestions
                .Where(s => s.Category == "destination" || s.Type == "card")
                .Select(s => new AiPlannerQuestionOptionDto
                {
                    Label = s.Label,
                    Value = !string.IsNullOrWhiteSpace(s.Value) ? s.Value : s.Label,
                    Category = "destination",
                    ImageUrl = s.ImageUrl
                })
                .ToList();

            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "destination",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Where would you like to travel?",
                Type = destSuggestions.Count > 0 ? "destination_cards" : "text",
                Options = destSuggestions,
                Required = true
            };

            return (q, "DESTINATION", remainingTopics);
        }

        // 2. Missing Dates or Duration
        bool hasDatesOrDays = profile.NumberOfDays > 0 ||
            (!string.IsNullOrWhiteSpace(profile.StartDate) && !string.IsNullOrWhiteSpace(profile.EndDate));

        if (!hasDatesOrDays)
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "duration",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "How long would you like to travel? You can pick exact dates or choose a number of days.",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Select Dates", Value = "action:open_calendar", Category = "dates", Icon = "calendar-outline" },
                    new() { Label = "3 days", Value = "3 days", Category = "duration", Icon = "time-outline" },
                    new() { Label = "5 days", Value = "5 days", Category = "duration", Icon = "time-outline" },
                    new() { Label = "7 days", Value = "7 days", Category = "duration", Icon = "time-outline" }
                },
                Required = true
            };

            return (q, "ESSENTIALS", remainingTopics);
        }

        // 3. Missing Traveller Type
        if (string.IsNullOrWhiteSpace(profile.TravellerType))
        {
            var q = new AiPlannerCurrentQuestionDto
            {
                Key = "traveller_type",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Who will be travelling on this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Solo", Value = "Solo", Category = "traveller_type", Icon = "person-outline" },
                    new() { Label = "Couple", Value = "Couple", Category = "traveller_type", Icon = "heart-outline" },
                    new() { Label = "Family", Value = "Family", Category = "traveller_type", Icon = "people-outline" },
                    new() { Label = "Friends", Value = "Friends", Category = "traveller_type", Icon = "people-outline" },
                    new() { Label = "Other", Value = "Other", Category = "traveller_type", Icon = "sparkles-outline" }
                },
                Required = true
            };`;

if (chatService.replace(/\r\n/g, '\n').includes(oldStageQuestion.replace(/\r\n/g, '\n'))) {
  const isCRLF = chatService.includes('\r\n');
  chatService = chatService.replace(
    isCRLF ? oldStageQuestion.replace(/\n/g, '\r\n') : oldStageQuestion,
    isCRLF ? newStageQuestion.replace(/\n/g, '\r\n') : newStageQuestion
  );
  console.log('   Updated DeterminePlanningStageAndQuestion in AiModeChatService.cs.');
} else {
  console.warn('   Could not match oldStageQuestion in AiModeChatService.cs');
}

fs.writeFileSync(chatServicePath, chatService, 'utf8');

// ---------------------------------------------------------------------------------
// 4. backend/Services/AiModeChatPromptBuilder.cs
// ---------------------------------------------------------------------------------
console.log('4. Updating AiModeChatPromptBuilder.cs instructions...');
const promptPath = path.join(rootDir, 'backend/Services/AiModeChatPromptBuilder.cs');
let promptContent = fs.readFileSync(promptPath, 'utf8');

const oldPromptRule2 = `43: 2. REQUIRED TRIP INFORMATION & CONVERSATIONAL FLOW:
   - ONLY 3 CORE FIELDS ARE REQUIRED FOR A FULL TRIP PLAN:
     1) Destination
     2) Trip Duration (numberOfDays) OR exact dates (startDate & endDate)
     3) Who is travelling (travellerType: "Solo" | "Couple" | "Family" | "Friends" | "Other")`;

// Make sure duration guidance in system prompt explicitly states both exact dates and number of days are valid
if (!promptContent.includes('BOTH exact calendar dates (e.g. "10 Oct to 14 Oct") AND number of days (e.g. "5 days") are completely valid.')) {
  promptContent = promptContent.replace(
    '45:      1) Destination\n     2) Trip Duration (numberOfDays) OR exact dates (startDate & endDate)',
    '45:      1) Destination\n     2) Trip Duration: BOTH exact calendar dates (e.g. "10 Oct to 14 Oct") AND number of days (e.g. "5 days") are completely valid.'
  );
  if (!promptContent.includes('BOTH exact calendar dates')) {
    promptContent = promptContent.replace(
      '     2) Trip Duration (numberOfDays) OR exact dates (startDate & endDate)',
      '     2) Trip Duration: BOTH exact calendar dates (e.g. "10 Oct to 14 Oct") AND number of days (e.g. "5 days") are completely valid'
    );
  }
  fs.writeFileSync(promptPath, promptContent, 'utf8');
  console.log('   AiModeChatPromptBuilder.cs updated.');
}

// ---------------------------------------------------------------------------------
// 5. src/app/ai-planner.tsx
// ---------------------------------------------------------------------------------
console.log('5. Updating src/app/ai-planner.tsx...');
const aiPlannerPath = path.join(rootDir, 'src/app/ai-planner.tsx');
let aiPlanner = fs.readFileSync(aiPlannerPath, 'utf8');

// 5a. Ensure CalendarPickerModal, parseLocalDate, toLocalDateString, getGenreFallbackImage imports
if (!aiPlanner.includes("import { CalendarPickerModal } from '@/components/ui/CalendarPickerModal';")) {
  aiPlanner = aiPlanner.replace(
    "import { getDestinationCoverImage } from '@/services/presetPlaces';",
    "import { getDestinationCoverImage, getGenreFallbackImage } from '@/services/presetPlaces';\nimport { CalendarPickerModal } from '@/components/ui/CalendarPickerModal';\nimport { parseLocalDate, toLocalDateString } from '@/services/dateUtils';"
  );
}

// 5b. Add datePickerVisible state
if (!aiPlanner.includes('const [datePickerVisible, setDatePickerVisible] = useState(false);')) {
  aiPlanner = aiPlanner.replace(
    '  const [generatingStep, setGeneratingStep] = useState<string>(\'\');',
    '  const [generatingStep, setGeneratingStep] = useState<string>(\'\');\n  const [datePickerVisible, setDatePickerVisible] = useState(false);'
  );
}

// 5c. Define DestinationCardImage, SuggestionCardImage, renderOptionIcon, cleanOptionLabel
const helpersSnippet = `
// ── Destination & Place Image Fallback Components ───────────────────────────
const DestinationCardImage = React.memo(function DestinationCardImage({
  uri,
  destinationName,
}: {
  uri?: string | null;
  destinationName: string;
}) {
  const [hasError, setHasError] = useState(false);
  const fallbackUri = getDestinationCoverImage(destinationName);
  const resolvedUri = !hasError && uri && uri.trim().startsWith('http') ? uri.trim() : fallbackUri;

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={styles.suggestionCardImage}
      resizeMode="cover"
      onError={() => {
        if (!hasError) setHasError(true);
      }}
    />
  );
});

const SuggestionCardImage = React.memo(function SuggestionCardImage({
  item,
}: {
  item: AiChatSuggestionDto;
}) {
  const [hasError, setHasError] = useState(false);
  const isDest = item.category === 'destination';
  const fallbackUri = isDest
    ? getDestinationCoverImage(item.value || item.label)
    : getGenreFallbackImage(item.category || 'Attractions');

  const resolvedUri = !hasError && item.imageUrl && item.imageUrl.trim().startsWith('http')
    ? item.imageUrl.trim()
    : fallbackUri;

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={styles.suggestionCardImage}
      resizeMode="cover"
      onError={() => {
        if (!hasError) setHasError(true);
      }}
    />
  );
});

// ── Clean Human-Friendly Option Icon and Label Helpers ─────────────────────
const TRAVELLER_EMOJIS: Record<string, string> = {
  solo: '🧍',
  couple: '❤️',
  family: '👨‍👩‍👧‍👦',
  friends: '🧑‍🤝‍🧑',
  other: '✨',
};

const DURATION_EMOJIS: Record<string, string> = {
  'select dates': '📅',
  '3 days': '🗓️',
  '5 days': '🗓️',
  '7 days': '🗓️',
  '10 days': '🗓️',
};

function renderOptionIcon(opt: { label: string; value?: string; category?: string; icon?: string }, isDark: boolean) {
  const val = (opt.value || '').toLowerCase();
  const lab = (opt.label || '').toLowerCase();

  // 1. Check traveller emojis
  if (opt.category === 'traveller_type' || TRAVELLER_EMOJIS[val] || TRAVELLER_EMOJIS[lab]) {
    const emoji = TRAVELLER_EMOJIS[val] || TRAVELLER_EMOJIS[lab];
    if (emoji) {
      return <Text style={styles.optionEmoji}>{emoji} </Text>;
    }
  }

  // 2. Check duration / date emojis
  if (opt.category === 'dates' || opt.category === 'duration' || DURATION_EMOJIS[val] || DURATION_EMOJIS[lab]) {
    if (val.includes('calendar') || lab.includes('select dates') || lab.includes('pick dates')) {
      return <Text style={styles.optionEmoji}>📅 </Text>;
    }
    const emoji = DURATION_EMOJIS[val] || DURATION_EMOJIS[lab] || '🗓️';
    return <Text style={styles.optionEmoji}>{emoji} </Text>;
  }

  // 3. If explicit emoji is in opt.icon
  if (opt.icon && /\\p{Extended_Pictographic}/u.test(opt.icon)) {
    return <Text style={styles.optionEmoji}>{opt.icon} </Text>;
  }

  // 4. Map known icon names to Ionicons (do NOT render internal icon name as raw text)
  const iconMap: Record<string, keyof typeof Ionicons.glyphMap> = {
    'user': 'person-outline',
    'person': 'person-outline',
    'person-outline': 'person-outline',
    'heart': 'heart-outline',
    'heart-outline': 'heart-outline',
    'home': 'home-outline',
    'home-outline': 'home-outline',
    'users': 'people-outline',
    'people': 'people-outline',
    'people-outline': 'people-outline',
    'user-plus': 'sparkles-outline',
    'sparkles': 'sparkles-outline',
    'sparkles-outline': 'sparkles-outline',
    'calendar': 'calendar-outline',
    'calendar-outline': 'calendar-outline',
    'time': 'time-outline',
    'time-outline': 'time-outline',
    'map-pin': 'location-outline',
    'location': 'location-outline',
  };

  const iconName = opt.icon ? iconMap[opt.icon.toLowerCase()] : null;
  if (iconName) {
    return (
      <Ionicons
        name={iconName}
        size={14}
        color={isDark ? '#60A5FA' : Colors.blue}
        style={{ marginRight: 5 }}
      />
    );
  }

  return null;
}

function cleanOptionLabel(label: string): string {
  if (!label) return '';
  // Strip leading internal icon keywords like "user ", "heart ", "home ", "users ", "user-plus "
  return label
    .replace(/^(user-plus|users|user|heart|home|calendar|time)\\s+/i, '')
    .trim();
}
`;

if (!aiPlanner.includes('DestinationCardImage = React.memo')) {
  aiPlanner = aiPlanner.replace(
    'export function formatTripDates(ctx: AiTripContext): string {',
    `${helpersSnippet}\nexport function formatTripDates(ctx: AiTripContext): string {`
  );
  console.log('   Added image fallback and clean option helpers to ai-planner.tsx.');
}

// 5d. Update handleSuggestionPress to open calendar picker for calendar actions
const oldHandleSugPress = `      const valueToSend = suggestion.value || suggestion.label;
      if (suggestion.type === 'action' && suggestion.value === 'action:build_itinerary') {
        handleGenerateItinerary();
        return;
      }

      await sendMessage(valueToSend);`;

const newHandleSugPress = `      const valueToSend = suggestion.value || suggestion.label;
      if (suggestion.type === 'action' && suggestion.value === 'action:build_itinerary') {
        handleGenerateItinerary();
        return;
      }

      if (
        suggestion.value === 'action:open_calendar' ||
        suggestion.value === 'action:calendar' ||
        suggestion.label?.toLowerCase().includes('select dates')
      ) {
        setDatePickerVisible(true);
        return;
      }

      await sendMessage(valueToSend);`;

if (aiPlanner.replace(/\r\n/g, '\n').includes(oldHandleSugPress.replace(/\r\n/g, '\n'))) {
  const isCRLF = aiPlanner.includes('\r\n');
  aiPlanner = aiPlanner.replace(
    isCRLF ? oldHandleSugPress.replace(/\n/g, '\r\n') : oldHandleSugPress,
    isCRLF ? newHandleSugPress.replace(/\n/g, '\r\n') : newHandleSugPress
  );
  console.log('   Updated handleSuggestionPress with calendar picker support.');
}

// 5e. Update renderSuggestionCard to use SuggestionCardImage
const oldRenderSugCard = `  const renderSuggestionCard = useCallback(
    (item: AiChatSuggestionDto) => {
      return (
        <TouchableOpacity
          key={item.id}
          style={[
            styles.suggestionCard,
            {
              backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
            },
          ]}
          onPress={() => handleSuggestionPress(item)}
          activeOpacity={0.8}
        >
          {(() => {
            const cardImg = item.imageUrl || (item.category === 'destination' ? getDestinationCoverImage(item.value) : undefined);
            return cardImg ? (
              <Image source={{ uri: cardImg }} style={styles.suggestionCardImage} resizeMode="cover" />
            ) : (
              <LinearGradient
                colors={isDark ? ['#1e293b', '#0f172a'] : ['#f1f5f9', '#e2e8f0']}
                style={styles.suggestionCardPlaceholder}
              >
                <Ionicons
                  name={item.category === 'destination' ? 'location-outline' : 'sparkles-outline'}
                  size={24}
                  color={isDark ? '#60A5FA' : Colors.blue}
                />
              </LinearGradient>
            );
          })()}

          <View style={styles.suggestionCardContent}>`;

const newRenderSugCard = `  const renderSuggestionCard = useCallback(
    (item: AiChatSuggestionDto) => {
      return (
        <TouchableOpacity
          key={item.id}
          style={[
            styles.suggestionCard,
            {
              backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
            },
          ]}
          onPress={() => handleSuggestionPress(item)}
          activeOpacity={0.8}
        >
          <SuggestionCardImage item={item} />

          <View style={styles.suggestionCardContent}>`;

if (aiPlanner.replace(/\r\n/g, '\n').includes(oldRenderSugCard.replace(/\r\n/g, '\n'))) {
  const isCRLF = aiPlanner.includes('\r\n');
  aiPlanner = aiPlanner.replace(
    isCRLF ? oldRenderSugCard.replace(/\n/g, '\r\n') : oldRenderSugCard,
    isCRLF ? newRenderSugCard.replace(/\n/g, '\r\n') : newRenderSugCard
  );
  console.log('   Updated renderSuggestionCard to use SuggestionCardImage.');
}

// 5f. Update activeQuestion destination_cards to use DestinationCardImage
const oldDestCardsScroll = `                {/* Destination Cards inside activeQuestion */}
                {activeQuestion.type === 'destination_cards' && activeQuestion.options?.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.cardsScrollContent}
                  >
                    {activeQuestion.options.map((opt) => (
                      <TouchableOpacity
                        key={opt.value || opt.label}
                        style={[
                          styles.suggestionCard,
                          {
                            backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                          },
                        ]}
                        onPress={() => sendMessage(opt.value || opt.label)}
                        activeOpacity={0.8}
                        disabled={isAiThinking}
                      >
                        <LinearGradient
                          colors={isDark ? ['#1e293b', '#0f172a'] : ['#f1f5f9', '#e2e8f0']}
                          style={styles.suggestionCardPlaceholder}
                        >
                          <Ionicons name="location-outline" size={24} color={isDark ? '#60A5FA' : Colors.blue} />
                        </LinearGradient>
                        <View style={styles.suggestionCardContent}>
                          <Text style={[styles.suggestionCardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {opt.label}
                          </Text>
                          {opt.category && (
                            <Text style={[styles.suggestionCardSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                              {opt.category}
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}`;

const newDestCardsScroll = `                {/* Destination Cards inside activeQuestion */}
                {activeQuestion.type === 'destination_cards' && activeQuestion.options?.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.cardsScrollContent}
                  >
                    {activeQuestion.options.map((opt) => (
                      <TouchableOpacity
                        key={opt.value || opt.label}
                        style={[
                          styles.suggestionCard,
                          {
                            backgroundColor: isDark ? 'rgba(26, 38, 66, 0.85)' : '#FFFFFF',
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
                          },
                        ]}
                        onPress={() => sendMessage(opt.value || opt.label)}
                        activeOpacity={0.8}
                        disabled={isAiThinking}
                      >
                        <DestinationCardImage
                          uri={opt.imageUrl}
                          destinationName={opt.value || opt.label}
                        />
                        <View style={styles.suggestionCardContent}>
                          <Text style={[styles.suggestionCardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                            {opt.label}
                          </Text>
                          {opt.category && (
                            <Text style={[styles.suggestionCardSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                              {opt.category}
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}`;

if (aiPlanner.replace(/\r\n/g, '\n').includes(oldDestCardsScroll.replace(/\r\n/g, '\n'))) {
  const isCRLF = aiPlanner.includes('\r\n');
  aiPlanner = aiPlanner.replace(
    isCRLF ? oldDestCardsScroll.replace(/\n/g, '\r\n') : oldDestCardsScroll,
    isCRLF ? newDestCardsScroll.replace(/\n/g, '\r\n') : newDestCardsScroll
  );
  console.log('   Updated activeQuestion destination_cards to use DestinationCardImage.');
}

// 5g. Update single_select options rendering to use cleanOptionLabel, renderOptionIcon, and calendar trigger
const oldSingleSelect = `                {/* Single Select Options */}
                {activeQuestion.type === 'single_select' && activeQuestion.options?.length > 0 && (
                  <View style={styles.questionOptionsWrap}>
                    {activeQuestion.options.map((opt) => (
                      <TouchableOpacity
                        key={opt.value || opt.label}
                        style={[
                          styles.optionChip,
                          {
                            backgroundColor: isDark ? 'rgba(22, 31, 56, 0.85)' : '#FFFFFF',
                            borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                          },
                        ]}
                        onPress={() => sendMessage(opt.value || opt.label)}
                        activeOpacity={0.75}
                        disabled={isAiThinking}
                      >
                        {opt.icon && <Text style={styles.optionIcon}>{opt.icon} </Text>}
                        <Text style={[styles.optionChipText, { color: theme.textPrimary }]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}`;

const newSingleSelect = `                {/* Single Select Options */}
                {activeQuestion.type === 'single_select' && activeQuestion.options?.length > 0 && (
                  <View style={styles.questionOptionsWrap}>
                    {activeQuestion.options.map((opt) => {
                      const isCalendarAction =
                        opt.value === 'action:open_calendar' ||
                        opt.value === 'action:calendar' ||
                        opt.label?.toLowerCase() === 'select dates';

                      return (
                        <TouchableOpacity
                          key={opt.value || opt.label}
                          style={[
                            styles.optionChip,
                            {
                              backgroundColor: isDark ? 'rgba(22, 31, 56, 0.85)' : '#FFFFFF',
                              borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
                            },
                          ]}
                          onPress={() => {
                            if (isCalendarAction) {
                              setDatePickerVisible(true);
                            } else {
                              sendMessage(opt.value || opt.label);
                            }
                          }}
                          activeOpacity={0.75}
                          disabled={isAiThinking}
                        >
                          {renderOptionIcon(opt, isDark)}
                          <Text style={[styles.optionChipText, { color: theme.textPrimary }]}>
                            {cleanOptionLabel(opt.label)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}`;

if (aiPlanner.replace(/\r\n/g, '\n').includes(oldSingleSelect.replace(/\r\n/g, '\n'))) {
  const isCRLF = aiPlanner.includes('\r\n');
  aiPlanner = aiPlanner.replace(
    isCRLF ? oldSingleSelect.replace(/\n/g, '\r\n') : oldSingleSelect,
    isCRLF ? newSingleSelect.replace(/\n/g, '\r\n') : newSingleSelect
  );
  console.log('   Updated single_select options rendering.');
}

// 5h. Render CalendarPickerModal
if (!aiPlanner.includes('<CalendarPickerModal')) {
  aiPlanner = aiPlanner.replace(
    '    </SafeAreaView>',
    `      {/* ── CALENDAR PICKER MODAL FOR EXACT DATES ───────────────────────── */}
      <CalendarPickerModal
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        startDate={tripContext.startDate ? parseLocalDate(tripContext.startDate) : null}
        endDate={tripContext.endDate ? parseLocalDate(tripContext.endDate) : null}
        onSelectDates={async (s, e, startStr, endStr) => {
          setDatePickerVisible(false);
          if (s && e) {
            const formattedStartStr = startStr || toLocalDateString(s);
            const formattedEndStr = endStr || toLocalDateString(e);
            const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
            updateTripContext({
              startDate: formattedStartStr,
              endDate: formattedEndStr,
              numberOfDays: days,
            });
            await sendMessage(\`\${formattedStartStr} to \${formattedEndStr}\`);
          }
        }}
        accentColor="#2563EB"
        title="Select Travel Dates"
      />
    </SafeAreaView>`
  );
  console.log('   Added CalendarPickerModal to ai-planner.tsx.');
}

// 5i. Add optionEmoji to styles if not present
if (!aiPlanner.includes('optionEmoji:')) {
  aiPlanner = aiPlanner.replace(
    '  optionIcon: {\n    fontSize: 13,\n  },',
    '  optionIcon: {\n    fontSize: 13,\n  },\n  optionEmoji: {\n    fontSize: 14,\n    marginRight: 4,\n  },'
  );
  if (!aiPlanner.includes('optionEmoji:')) {
    aiPlanner = aiPlanner.replace(
      '  optionIcon: {\r\n    fontSize: 13,\r\n  },',
      '  optionIcon: {\r\n    fontSize: 13,\r\n  },\r\n  optionEmoji: {\r\n    fontSize: 14,\r\n    marginRight: 4,\r\n  },'
    );
  }
}

fs.writeFileSync(aiPlannerPath, aiPlanner, 'utf8');

console.log('All UX fixes applied successfully.');
