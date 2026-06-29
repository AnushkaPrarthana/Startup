import { callGroqLLM, ChatMessage } from "../ai/llmClient";
import { getDiagnosticScoringSystemPrompt } from "../ai/diagnosticPrompts";
import { 
  DiagnosticAnswer, 
  DiagnosticScoreResult, 
  DiagnosticScoreResultSchema 
} from "../schemas/diagnosticSchema";

// Safe fallback default result in case of parsing or validation failures
const SAFE_DEFAULT: DiagnosticScoreResult = {
  detectedArchetype: 'analogy',
  archetypeConfidence: 0.5,
  archetypeDistribution: {
    analogy: 0.4,
    math: 0.15,
    systems: 0.2,
    code: 0.15,
    trial_error: 0.1
  },
  assignedTrack: 'beginner',
  reasoning: 'Default assigned due to scoring error',
  startingConceptId: 'what_is_a_model'
};

/**
 * Evaluates a student's diagnostic onboarding transcript by calling the Groq LLM.
 * It analyzes their learning preferences, returns the distribution of scores, and assigns a personalized track.
 */
export async function scoreDiagnosticTranscript(
  answers: DiagnosticAnswer[]
): Promise<DiagnosticScoreResult> {
  // Step 1: Validate transcript has between 1 and 8 items
  if (!answers || answers.length === 0) {
    throw new Error('Cannot score empty diagnostic transcript');
  }
  if (answers.length > 8) {
    throw new Error('Diagnostic transcript cannot have more than 8 answers');
  }

  // Step 2: Format the answers into a readable transcript string
  const transcript = answers
    .map((ans) => `Q${ans.questionOrder}: ${ans.questionText}\nA: ${ans.studentAnswer}`)
    .join('\n\n');

  // Step 3: Build the messages array for Groq
  const messages: ChatMessage[] = [
    { 
      role: 'system', 
      content: getDiagnosticScoringSystemPrompt() 
    },
    { 
      role: 'user', 
      content: `Here are the student's diagnostic answers:\n\n${transcript}\n\nAnalyze these answers and return the JSON result.` 
    }
  ];

  // Step 4: Call callGroqLLM with options using the 70B reasoning model
  const response = await callGroqLLM(messages, {
    model: 'llama-3.3-70b-versatile',
    temperature: 0.1,
    maxTokens: 400,
    responseFormat: { type: 'json_object' },
    timeoutMs: 15000 // 15 seconds timeout to allow 70B reasoning model sufficient processing time
  });

  // Step 5: Parse the JSON response
  let parsed: any;
  try {
    const cleaned = response.trim().replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    parsed = JSON.parse(cleaned);
  } catch (error) {
    console.error('[diagnosticScorer] Failed to parse JSON response from Groq. Raw response:', response, error);
    return SAFE_DEFAULT;
  }

  // Step 6: Map the raw LLM response fields to schema camelCase properties
  const mappedResult = {
    detectedArchetype: parsed.detected_archetype,
    archetypeConfidence: parsed.confidence,
    archetypeDistribution: parsed.distribution,
    reasoning: parsed.reasoning,
    assignedTrack: parsed.assigned_track,
    startingConceptId: 'what_is_a_model'
  };

  // Step 7: Validate with DiagnosticScoreResultSchema
  const validation = DiagnosticScoreResultSchema.safeParse(mappedResult);
  if (!validation.success) {
    console.error('[diagnosticScorer] Validation failed for LLM result:', validation.error.format());
    return SAFE_DEFAULT;
  }

  // Step 8: Return the validated result
  return validation.data;
}

/**
 * Returns the key with the highest value in the distribution object.
 * If there is a tie, 'analogy' is returned as the tiebreaker.
 */
export function getArchetypeFromDistribution(
  distribution: Record<string, number>
): string {
  const keys = Object.keys(distribution);
  if (keys.length === 0) {
    return 'analogy';
  }

  let maxVal = -Infinity;
  let bestKeys: string[] = [];

  for (const key of keys) {
    const val = distribution[key];
    if (val > maxVal) {
      maxVal = val;
      bestKeys = [key];
    } else if (val === maxVal) {
      bestKeys.push(key);
    }
  }

  if (bestKeys.length > 1) {
    return 'analogy';
  }
  return bestKeys[0];
}
