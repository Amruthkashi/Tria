// scratch/update-chat-service-guards.mjs
import fs from 'fs';
import path from 'path';

const filePath = 'C:/Users/amruth.ks/Desktop/Tria/backend/Services/AiModeChatService.cs';
let content = fs.readFileSync(filePath, 'utf8');

const target = `        // Explicit optional personalization requests
        bool asksFood = lowerMsg.Contains("food") || lowerMsg.Contains("dining") || lowerMsg.Contains("diet") || lowerMsg.Contains("eat") || lowerFollowUp.Contains("food") || lowerFollowUp.Contains("dining");
        bool asksVibe = lowerMsg.Contains("vibe") || lowerMsg.Contains("travel style") || lowerMsg.Contains("interest") || lowerMsg.Contains("activities") || lowerFollowUp.Contains("vibe") || lowerFollowUp.Contains("travel style");
        bool asksPace = lowerMsg.Contains("pace") || lowerMsg.Contains("speed") || lowerFollowUp.Contains("pace");
        bool asksBudget = lowerMsg.Contains("budget") || lowerMsg.Contains("cost") || lowerMsg.Contains("spend") || lowerMsg.Contains("luxury") || lowerFollowUp.Contains("budget");
        bool asksAvoid = lowerMsg.Contains("avoid") || lowerMsg.Contains("exclude") || lowerFollowUp.Contains("avoid");
        bool asksTravellerCount = lowerMsg.Contains("traveller count") || lowerMsg.Contains("number of travellers") || lowerMsg.Contains("how many people") || lowerFollowUp.Contains("how many travellers");
        bool asksMustVisit = (lowerMsg.Contains("must-visit") || lowerMsg.Contains("must visit") || lowerFollowUp.Contains("must-visit")) && !isGeneralAttractionQuery;

        if (isGeneralAttractionQuery)
        {
            // General attraction discovery: do NOT set must_visit optional question; keep optionalQ = null
            stage = "READY";
            optionalQ = null;
        }
        else if (asksFood && remainingTopics.Contains("food"))
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "food",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What kind of food experience or dietary preferences do you have?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Vegetarian", Value = "Vegetarian", Category = "food", Icon = "leaf" },
                    new() { Label = "Vegan", Value = "Vegan", Category = "food", Icon = "leaf" },
                    new() { Label = "Halal", Value = "Halal", Category = "food", Icon = "checkmark-circle" },
                    new() { Label = "Local Street Food", Value = "Street Food", Category = "food", Icon = "restaurant" },
                    new() { Label = "Fine Dining", Value = "Fine Dining", Category = "food", Icon = "wine" },
                    new() { Label = "No Restrictions", Value = "No Restrictions", Category = "food", Icon = "happy" }
                },
                Required = false
            };
        }
        else if (asksVibe && remainingTopics.Contains("vibe"))
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "vibe",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What travel style or vibe fits you best?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Beaches & Coastal", Value = "Beaches & Coastal", Category = "vibe", Icon = "sunny" },
                    new() { Label = "Heritage & Culture", Value = "Heritage & History", Category = "vibe", Icon = "business" },
                    new() { Label = "Nature & Scenic", Value = "Nature & Outdoors", Category = "vibe", Icon = "leaf" },
                    new() { Label = "Food & Culinary", Value = "Food & Culture", Category = "vibe", Icon = "restaurant" },
                    new() { Label = "Adventure & Sports", Value = "Adventure & Sports", Category = "vibe", Icon = "bicycle" }
                },
                Required = false
            };
        }
        else if (asksPace && remainingTopics.Contains("pace"))
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "pace",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What pace would you prefer for this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Relaxed", Value = "Relaxed", Category = "pace", Icon = "cafe" },
                    new() { Label = "Balanced", Value = "Balanced", Category = "pace", Icon = "compass" },
                    new() { Label = "Fast-Paced / Packed", Value = "Packed", Category = "pace", Icon = "flash" }
                },
                Required = false
            };
        }
        else if (asksBudget && remainingTopics.Contains("budget"))
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "budget",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What budget level do you have in mind?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Budget", Value = "Budget", Category = "budget", Icon = "cash-outline" },
                    new() { Label = "Moderate", Value = "Moderate", Category = "budget", Icon = "wallet-outline" },
                    new() { Label = "Premium", Value = "Premium", Category = "budget", Icon = "ribbon-outline" },
                    new() { Label = "Luxury", Value = "Luxury", Category = "budget", Icon = "diamond-outline" }
                },
                Required = false
            };
        }
        else if (asksAvoid && remainingTopics.Contains("avoid"))
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "avoid",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Is there anything you prefer to avoid during your trip?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Crowded Places", Value = "Crowded places", Category = "avoid", Icon = "people-outline" },
                    new() { Label = "Long Drives", Value = "Long drives", Category = "avoid", Icon = "car-outline" },
                    new() { Label = "Late Nights", Value = "Late nights", Category = "avoid", Icon = "moon-outline" },
                    new() { Label = "Spicy Food", Value = "Spicy food", Category = "avoid", Icon = "flame-outline" }
                },
                Required = false
            };
        }
        else if (asksTravellerCount && remainingTopics.Contains("traveller_count"))`;

const replacement = `        // Track whether user just answered a personalization field in this turn
        bool justAnsweredFood = (patch.DietaryPreferences != null && patch.DietaryPreferences.Count > 0) || (patch.DiningStyles != null && patch.DiningStyles.Count > 0);
        bool justAnsweredVibe = (patch.TravelStyle != null && patch.TravelStyle.Count > 0) || (patch.Interests != null && patch.Interests.Count > 0);
        bool justAnsweredPace = !string.IsNullOrWhiteSpace(patch.Pace);
        bool justAnsweredBudget = !string.IsNullOrWhiteSpace(patch.Budget);
        bool justAnsweredAvoid = patch.ThingsToAvoid != null && patch.ThingsToAvoid.Count > 0;
        bool justAnsweredMustVisit = patch.MustVisitPlaces != null && patch.MustVisitPlaces.Count > 0;
        bool justAnsweredTravellerCount = patch.AdultsCount.HasValue || patch.ChildrenCount.HasValue || patch.TravellerCount > 0;

        // Explicit optional personalization requests (ask if user requested it and did not just answer it)
        bool asksFood = !justAnsweredFood && (lowerMsg.Contains("food") || lowerMsg.Contains("dining") || lowerMsg.Contains("diet") || lowerMsg.Contains("eat") || lowerFollowUp.Contains("food") || lowerFollowUp.Contains("dining"));
        bool asksVibe = !justAnsweredVibe && (lowerMsg.Contains("vibe") || lowerMsg.Contains("travel style") || lowerMsg.Contains("interest") || lowerMsg.Contains("activities") || lowerFollowUp.Contains("vibe") || lowerFollowUp.Contains("travel style"));
        bool asksPace = !justAnsweredPace && (lowerMsg.Contains("pace") || lowerMsg.Contains("speed") || lowerFollowUp.Contains("pace"));
        bool asksBudget = !justAnsweredBudget && (lowerMsg.Contains("budget") || lowerMsg.Contains("cost") || lowerMsg.Contains("spend") || lowerMsg.Contains("luxury") || lowerFollowUp.Contains("budget"));
        bool asksAvoid = !justAnsweredAvoid && (lowerMsg.Contains("avoid") || lowerMsg.Contains("exclude") || lowerFollowUp.Contains("avoid"));
        bool asksTravellerCount = !justAnsweredTravellerCount && (lowerMsg.Contains("traveller count") || lowerMsg.Contains("number of travellers") || lowerMsg.Contains("how many people") || lowerFollowUp.Contains("how many travellers"));
        bool asksMustVisit = !justAnsweredMustVisit && (lowerMsg.Contains("must-visit") || lowerMsg.Contains("must visit") || lowerFollowUp.Contains("must-visit")) && !isGeneralAttractionQuery;

        if (isGeneralAttractionQuery)
        {
            // General attraction discovery: do NOT set must_visit optional question; keep optionalQ = null
            stage = "READY";
            optionalQ = null;
        }
        else if (asksFood)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "food",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What kind of food experience or dietary preferences do you have?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Vegetarian", Value = "Vegetarian", Category = "food", Icon = "leaf" },
                    new() { Label = "Vegan", Value = "Vegan", Category = "food", Icon = "leaf" },
                    new() { Label = "Halal", Value = "Halal", Category = "food", Icon = "checkmark-circle" },
                    new() { Label = "Local Street Food", Value = "Street Food", Category = "food", Icon = "restaurant" },
                    new() { Label = "Fine Dining", Value = "Fine Dining", Category = "food", Icon = "wine" },
                    new() { Label = "No Restrictions", Value = "No Restrictions", Category = "food", Icon = "happy" }
                },
                Required = false
            };
        }
        else if (asksVibe)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "vibe",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What travel style or vibe fits you best?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Beaches & Coastal", Value = "Beaches & Coastal", Category = "vibe", Icon = "sunny" },
                    new() { Label = "Heritage & Culture", Value = "Heritage & History", Category = "vibe", Icon = "business" },
                    new() { Label = "Nature & Scenic", Value = "Nature & Outdoors", Category = "vibe", Icon = "leaf" },
                    new() { Label = "Food & Culinary", Value = "Food & Culture", Category = "vibe", Icon = "restaurant" },
                    new() { Label = "Adventure & Sports", Value = "Adventure & Sports", Category = "vibe", Icon = "bicycle" }
                },
                Required = false
            };
        }
        else if (asksPace)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "pace",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What pace would you prefer for this trip?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Relaxed", Value = "Relaxed", Category = "pace", Icon = "cafe" },
                    new() { Label = "Balanced", Value = "Balanced", Category = "pace", Icon = "compass" },
                    new() { Label = "Fast-Paced / Packed", Value = "Packed", Category = "pace", Icon = "flash" }
                },
                Required = false
            };
        }
        else if (asksBudget)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "budget",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "What budget level do you have in mind?",
                Type = "single_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Budget", Value = "Budget", Category = "budget", Icon = "cash-outline" },
                    new() { Label = "Moderate", Value = "Moderate", Category = "budget", Icon = "wallet-outline" },
                    new() { Label = "Premium", Value = "Premium", Category = "budget", Icon = "ribbon-outline" },
                    new() { Label = "Luxury", Value = "Luxury", Category = "budget", Icon = "diamond-outline" }
                },
                Required = false
            };
        }
        else if (asksAvoid)
        {
            stage = "PERSONALIZING";
            optionalQ = new AiPlannerCurrentQuestionDto
            {
                Key = "avoid",
                Question = !string.IsNullOrWhiteSpace(parsed.FollowUpQuestion)
                    ? parsed.FollowUpQuestion
                    : "Is there anything you prefer to avoid during your trip?",
                Type = "multi_select",
                Options = new List<AiPlannerQuestionOptionDto>
                {
                    new() { Label = "Crowded Places", Value = "Crowded places", Category = "avoid", Icon = "people-outline" },
                    new() { Label = "Long Drives", Value = "Long drives", Category = "avoid", Icon = "car-outline" },
                    new() { Label = "Late Nights", Value = "Late nights", Category = "avoid", Icon = "moon-outline" },
                    new() { Label = "Spicy Food", Value = "Spicy food", Category = "avoid", Icon = "flame-outline" }
                },
                Required = false
            };
        }
        else if (asksTravellerCount)`;

const normalize = (s) => s.replace(/\r\n/g, '\n');
const normalizedContent = normalize(content);
const normalizedTarget = normalize(target);
const normalizedReplacement = normalize(replacement);

if (!normalizedContent.includes(normalizedTarget)) {
  console.error('Target chunk not found in AiModeChatService.cs');
  process.exit(1);
}

const isCrlf = content.includes('\r\n');
const finalContent = normalizedContent.replace(normalizedTarget, normalizedReplacement);
fs.writeFileSync(filePath, isCrlf ? finalContent.replace(/\n/g, '\r\n') : finalContent, 'utf8');
console.log('Successfully updated AiModeChatService.cs with justAnswered guards!');
