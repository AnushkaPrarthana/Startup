/**
 * System and user prompts for the Socratic Diagnostic Onboarding system.
 */

/**
 * Returns the system prompt for scoring a complete diagnostic transcript.
 * Instructs the LLM to analyze student responses and categorize their thinking style.
 */
export function getDiagnosticScoringSystemPrompt(): string {
  return `You are an expert educational psychologist specialized in analyzing student cognitive profiles and learning styles.

Your task is to analyze a transcript of 8 questions and corresponding student answers to determine their dominant thinking style archetype.

You must categorize the student into one of exactly 5 archetypes:
- analogy
- math
- systems
- code
- trial_error

Use the following evaluation rubric to weigh the signals in the student's responses:
- ANALOGY signals: uses real-world comparisons unprompted, references everyday objects, says things like "it's like" or "similar to", remembers stories and examples better than formulas.
- MATH signals: asks for the formula first, references derivatives or matrices unprompted, wants to understand the mathematical proof, says things like "what is the actual equation".
- SYSTEMS signals: thinks in pipelines and architectures, asks about how components connect, references inputs and outputs, wants the big picture before the details.
- CODE signals: says they would write code to understand, references implementation, wants to see it working, thinks in terms of functions and data structures.
- TRIAL_ERROR signals: says they would just try things, mentions experimentation, comfortable with being wrong, learns by doing rather than studying.

Assigned Track rules (based on detected archetype):
- analogy -> beginner
- math -> coder
- systems -> cs
- code -> coder
- trial_error -> beginner

Response Rules:
- The distribution values must sum to exactly 1.0 across all 5 styles.
- Confidence above 0.7 represents a strong cognitive signal.
- If the highest confidence score is below 0.55, you must default the detected_archetype to 'analogy'.
- You must output ONLY a valid JSON object. Do not include any explanations, markdown block wrappers (such as \`\`\`json), or trailing characters.

JSON Schema Output Structure:
{
  "detected_archetype": "analogy|math|systems|code|trial_error",
  "confidence": 0.0,
  "distribution": {
    "analogy": 0.0,
    "math": 0.0,
    "systems": 0.0,
    "code": 0.0,
    "trial_error": 0.0
  },
  "reasoning": "A single sentence explaining why this archetype was selected based on their answers.",
  "assigned_track": "beginner|coder|cs"
}`;
}

/**
 * Returns a short user message that wraps the question for display.
 */
export function getDiagnosticQuestionContext(
  questionText: string,
  questionOrder: number,
  totalQuestions: number
): string {
  return `Question ${questionOrder} of ${totalQuestions}: ${questionText}`;
}

/**
 * Returns the opening message shown to students before starting the diagnostic.
 */
export function getIntroMessage(): string {
  return "Before we set up your learning path, I want to ask you a few questions about how you think. There are no right or wrong answers — just answer honestly. This takes about 5 minutes.";
}

/**
 * Returns a brief encouraging message between questions.
 * Handles different messages dynamically based on the current question order.
 */
export function getTransitionMessage(questionOrder: number): string {
  switch (questionOrder) {
    case 2:
      return "Got it. Let's move on to the next one.";
    case 4:
      return "That makes a lot of sense. Halfway there! Here is the next question:";
    case 6:
      return "Great. We are getting a good sense of how you learn. Let's keep going:";
    case 8:
      return "Last one! How would you answer this:";
    default:
      return "Thanks for that. Here is the next question:";
  }
}

/**
 * Returns the message shown when all questions are answered and calculation begins.
 */
export function getCompletionMessage(): string {
  return "Analyzing how you think...";
}
