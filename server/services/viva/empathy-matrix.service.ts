// ─────────────────────────────────────────────────────────────────────────────
// server/services/viva/empathy-matrix.service.ts
//
// The Decision Engine of the Cognitive State Machine.
// Maps (EmotionState × IntentType × AnswerQuality × currentStrike) → ResponseStrategy.
// Pure functions only. Zero external dependencies.
// ─────────────────────────────────────────────────────────────────────────────

// ─── Type Definitions ────────────────────────────────────────────────────────

export type EmotionState = 'confused' | 'frustrated' | 'curious' | 'confident';
export type IntentType = 'answering' | 'asking_help' | 'diverging';
export type AnswerQuality = 'wrong' | 'surface' | 'conceptual' | 'principled';
export type ToneType = 'warm' | 'challenging' | 'validating' | 'probing' | 'redirecting';
export type DepthType = 'retreat' | 'maintain' | 'push_deeper';

export interface ResponseStrategy {
  tone: ToneType;
  depth: DepthType;
  strikeToUse: 1 | 2 | 3 | 4;
  toneInstruction: string;
  depthInstruction: string;
  shouldTriggerChallenge: boolean;
  shouldValidateAndPause: boolean;
  strategyName: string;
}

// ─── Internal Helpers ────────────────────────────────────────────────────────

/** Clamps currentStrike to the valid 1–4 range. */
function clampStrike(strike: number): 1 | 2 | 3 | 4 {
  if (strike <= 1) return 1;
  if (strike === 2) return 2;
  if (strike === 3) return 3;
  return 4;
}

/**
 * Returns true when shouldTriggerChallenge should be set — either the state's
 * own threshold is met (strike >= threshold) or the global cap fires (strike >= 4).
 */
function challengeAt(strike: number, threshold: number): boolean {
  return strike >= threshold || strike >= 4;
}

// ─── Main Export ─────────────────────────────────────────────────────────────

/**
 * Determines the complete response strategy for the AI tutor based on the
 * student's current cognitive/emotional state.
 *
 * **Priority order (checked top-to-bottom):**
 * 1. intent === 'asking_help' | 'diverging'  → State 8: warm retreat hint
 * 2. emotion === 'curious'                   → State 7: redirect with curiosity reward
 * 3. emotion === 'frustrated' + wrong        → State 1: de-escalate & retreat
 * 4. emotion === 'frustrated' + right        → State 2: validate & pause
 * 5. emotion === 'confident'  + wrong        → State 3: gentle mirror probe
 * 6. emotion === 'confident'  + right        → State 4: challenge & push deeper
 * 7. emotion === 'confused'   + wrong        → State 5: back up to known ground
 * 8. emotion === 'confused'   + right/surface → State 6: confirm + explain why
 *
 * Falls back to the State 5 strategy if no other state matches.
 *
 * Quality normalisation rules applied throughout:
 * - 'conceptual' and 'principled' are treated as 'right'
 * - 'surface' is treated as 'wrong' EXCEPT in State 6 (confused), where it
 *   counts as 'right' (students may answer correctly without understanding why)
 *
 * @param emotion       The detected emotional state of the student.
 * @param intent        The detected intent behind the student's last message.
 * @param answerQuality The quality bucket assigned to the student's answer.
 * @param currentStrike The current strike count (clamped internally to 1–4).
 * @returns             A fully resolved {@link ResponseStrategy}.
 */
export function determineResponseStrategy(
  emotion: EmotionState,
  intent: IntentType,
  answerQuality: AnswerQuality,
  currentStrike: number,
): ResponseStrategy {
  const strike = clampStrike(currentStrike);

  // Normalise quality into a two-bucket model used by most states.
  // Exception: State 6 (confused) re-checks raw answerQuality for 'surface'.
  const isRight =
    answerQuality === 'conceptual' ||
    answerQuality === 'principled';

  // ── Priority 1: intent === 'asking_help' | 'diverging'  (State 8) ──────────
  if (intent === 'asking_help' || intent === 'diverging') {
    return {
      tone: 'warm',
      depth: 'retreat',
      strikeToUse: strike,
      toneInstruction:
        'Do not give the answer. Give the smallest useful hint — one step back from where they are stuck. Say: What do you know about [prerequisite concept]? Start there.',
      depthInstruction: 'Retreat by one step only. Give a hint, not an explanation.',
      shouldTriggerChallenge: false,
      shouldValidateAndPause: false,
      strategyName: 'asking_help',
    };
  }

  // ── Priority 2: emotion === 'curious'  (State 7) ───────────────────────────
  if (emotion === 'curious') {
    return {
      tone: 'redirecting',
      depth: 'maintain',
      strikeToUse: strike,
      toneInstruction:
        "Reward the curiosity first — one sentence acknowledging their question. Then bring them back. Say: That is a great instinct — hold that thought and we will come back to it. For now...",
      depthInstruction:
        'Follow their curiosity for exactly one exchange, then redirect to the current Viva question.',
      shouldTriggerChallenge: false,
      shouldValidateAndPause: false,
      strategyName: 'curious_any',
    };
  }

  // ── Priority 3: frustrated + wrong  (State 1) ──────────────────────────────
  if (emotion === 'frustrated' && !isRight) {
    return {
      tone: 'warm',
      depth: 'retreat',
      strikeToUse: strike,
      toneInstruction:
        'De-escalate first. Acknowledge the difficulty before anything else. Say something like: I can see this part is tricky. Never correct directly. Never challenge. Use the simplest possible analogy.',
      depthInstruction:
        'Do not push deeper. Go back one level. Use the most accessible explanation available.',
      shouldTriggerChallenge: challengeAt(currentStrike, 3),
      shouldValidateAndPause: false,
      strategyName: 'frustrated_wrong',
    };
  }

  // ── Priority 4: frustrated + right/conceptual/principled  (State 2) ────────
  if (emotion === 'frustrated' && isRight) {
    return {
      tone: 'validating',
      depth: 'maintain',
      strikeToUse: 1,
      toneInstruction:
        'Full stop. Validate completely and warmly. Say something like: That is exactly right — and I want you to feel that, because this is genuinely hard. Do NOT ask a follow-up question immediately. Let the win breathe.',
      depthInstruction: 'Do not advance. Do not push deeper. Give them the win entirely.',
      shouldTriggerChallenge: false,
      shouldValidateAndPause: true,
      strategyName: 'frustrated_right',
    };
  }

  // ── Priority 5: confident + wrong  (State 3) ───────────────────────────────
  if (emotion === 'confident' && !isRight) {
    return {
      tone: 'probing',
      depth: 'maintain',
      strikeToUse: strike,
      toneInstruction:
        'Do not validate and do not directly correct. Use a gentle mirror. Say: Help me understand your reasoning — you said X. Walk me through why you believe that. The student has a mental model they trust. Create a crack in it through questioning, never through correction.',
      depthInstruction:
        'Stay at the same depth. Do not retreat and do not advance. Probe the existing wrong belief.',
      shouldTriggerChallenge: challengeAt(currentStrike, 3),
      shouldValidateAndPause: false,
      strategyName: 'confident_wrong',
    };
  }

  // ── Priority 6: confident + right/principled  (State 4) ───────────────────
  if (emotion === 'confident' && isRight) {
    return {
      tone: 'challenging',
      depth: 'push_deeper',
      strikeToUse: 1,
      toneInstruction:
        'Match their energy. This student is ready for a harder question. Say: That is correct. Let me ask you something harder. Use peer-level language, not teacher-level language.',
      depthInstruction:
        'Push deeper immediately. Use the principled rubric. Ask about edge cases, failure modes, or cross-concept connections.',
      shouldTriggerChallenge: false,
      shouldValidateAndPause: false,
      strategyName: 'confident_right',
    };
  }

  // ── Priority 7: confused + wrong  (State 5) ────────────────────────────────
  // 'surface' normalises to wrong, so it also lands here — UNLESS we are in
  // the confused state and the raw quality is 'surface', which State 6 catches.
  if (emotion === 'confused' && !isRight && answerQuality !== 'surface') {
    return {
      tone: 'warm',
      depth: 'retreat',
      strikeToUse: strike,
      toneInstruction:
        'Back up entirely. Do not continue the current question. Connect to something they already know. Say: Before we continue, let me connect this to something you already understand.',
      depthInstruction:
        'Retreat to the bridge concept. Rebuild toward the current concept from known ground.',
      shouldTriggerChallenge: challengeAt(currentStrike, 3),
      shouldValidateAndPause: false,
      strategyName: 'confused_wrong',
    };
  }

  // ── Priority 8: confused + right/surface  (State 6) ───────────────────────
  // Catches: confused + right, confused + conceptual, confused + principled,
  // AND confused + surface (the single exception to the normalisation rule).
  if (emotion === 'confused') {
    return {
      tone: 'validating',
      depth: 'maintain',
      strikeToUse: 1,
      toneInstruction:
        'Confirm clearly and explicitly. Confused students often get the right answer without knowing why. Say: You said the right thing — let me show you why you are right so the understanding sticks.',
      depthInstruction:
        'Maintain depth but provide the explanation that connects their answer to the principle behind it.',
      shouldTriggerChallenge: false,
      shouldValidateAndPause: false,
      strategyName: 'confused_right',
    };
  }

  // ── Default Fallback → State 5 strategy ────────────────────────────────────
  return {
    tone: 'warm',
    depth: 'retreat',
    strikeToUse: strike,
    toneInstruction:
      'Back up entirely. Do not continue the current question. Connect to something they already know. Say: Before we continue, let me connect this to something you already understand.',
    depthInstruction:
      'Retreat to the bridge concept. Rebuild toward the current concept from known ground.',
    shouldTriggerChallenge: challengeAt(currentStrike, 3),
    shouldValidateAndPause: false,
    strategyName: 'confused_wrong',
  };
}

// ─── LLM Prompt Helper ───────────────────────────────────────────────────────

/**
 * Serialises a {@link ResponseStrategy} into a plain-English instruction
 * block ready to be injected into an LLM system prompt.
 *
 * Output format:
 * ```
 * TONE: <toneInstruction>
 * DEPTH: <depthInstruction>
 * STRIKE: You are on strike <strikeToUse> of 4.
 * After this response, trigger the practical challenge.   ← only if shouldTriggerChallenge
 * After validating, wait for the student to respond before continuing. ← only if shouldValidateAndPause
 * ```
 *
 * @param strategy A resolved {@link ResponseStrategy} from {@link determineResponseStrategy}.
 * @returns        A single string ready for LLM prompt injection.
 */
export function formatStrategyForLLM(strategy: ResponseStrategy): string {
  const lines: string[] = [
    `TONE: ${strategy.toneInstruction}`,
    `DEPTH: ${strategy.depthInstruction}`,
    `STRIKE: You are on strike ${strategy.strikeToUse} of 4.`,
  ];

  if (strategy.shouldTriggerChallenge) {
    lines.push('After this response, trigger the practical challenge.');
  }

  if (strategy.shouldValidateAndPause) {
    lines.push('After validating, wait for the student to respond before continuing.');
  }

  return lines.join('\n');
}
