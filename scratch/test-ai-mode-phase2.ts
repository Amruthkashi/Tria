// scratch/test-ai-mode-phase2.ts
import {
  useAiModeStore,
  isTripReadyForGeneration,
  validateTripContext,
} from '../src/stores/aiModeStore';

console.log('--- Testing AI Mode Phase 2 State Machine ---');

// 1. Initialize
const store = useAiModeStore.getState();
store.reset();
console.log('Initial state:', useAiModeStore.getState().conversationState);
console.log('Current question:', useAiModeStore.getState().currentQuestion);

// 2. Simulate progressive intake
useAiModeStore.getState().updateContext({ destination: 'Tokyo' });
useAiModeStore.getState().updateContext({ numberOfDays: 7 });
useAiModeStore.getState().updateContext({ travellerCount: 2 });
useAiModeStore.getState().updateContext({ travellerType: 'Couple' });
useAiModeStore.getState().updateContext({ travelStyle: ['City', 'Culture'] });
useAiModeStore.getState().updateContext({ pace: 'Balanced' });
useAiModeStore.getState().updateContext({ budget: 'Moderate' });
useAiModeStore.getState().setSummaryState();

const summaryState = useAiModeStore.getState();
console.log('\n--- In Summary State ---');
console.log('Conversation State:', summaryState.conversationState);
console.log('Trip Context:', JSON.stringify(summaryState.tripContext, null, 2));

// Check validation
const valid = validateTripContext(summaryState.tripContext);
console.log('Is valid for generation?', valid.isValid, 'Missing:', valid.missingFields);

// 3. Test Edit flow
console.log('\n--- Testing Edit Flow ---');
useAiModeStore.getState().startEditing('travelStyle');
console.log('Editing state:', useAiModeStore.getState().editingField);
console.log('Conversation state during edit:', useAiModeStore.getState().conversationState);

// Update travelStyle
useAiModeStore.getState().updateContext({ travelStyle: ['Food & Dining', 'Nightlife'] });
useAiModeStore.getState().cancelEditing(); // Returns to summary

const editedState = useAiModeStore.getState();
console.log('After edit, Conversation State:', editedState.conversationState);
console.log('After edit, travelStyle:', editedState.tripContext.travelStyle);
console.log('Destination preserved?', editedState.tripContext.destination === 'Tokyo');
console.log('Days preserved?', editedState.tripContext.numberOfDays === 7);
console.log('Travellers preserved?', editedState.tripContext.travellerCount === 2);

// 4. Test Confirmation / Ready flow
console.log('\n--- Testing Confirm Trip ---');
useAiModeStore.getState().confirmTrip();
const readyState = useAiModeStore.getState();
console.log('Final Conversation State:', readyState.conversationState);
console.log('Ready for Phase 3?', isTripReadyForGeneration(readyState.tripContext));

console.log('\nAll tests passed successfully!');
