/**
 * contextBuilder.ts
 * ------------------
 * Assembles the Socratic Prompt ("Context Sandwich") passed to the LLM.
 *
 * It takes the output of all retrievers, emotional state, strike number,
 * and session history, compiling them into three distinct layers:
 *   1. Top Layer: Persona + Emotional Register Empathy Guidelines
 *   2. Middle Layer: Retrieved Context Chunks + History + Answer
 *   3. Bottom Layer: Strike Instructions + Format Constraints (JSON Schema)
 *
 * ─── TOKEN BUDGET ──────────────────────────────────────────────────────────
 * Each chunk is estimated at ~4 chars per token. Chunks are added category
 * by category until CHUNK_TOKEN_BUDGET (5300 tokens) is reached. Dropped
 * chunks are logged and recorded in metadata.chunksDropped.
 *
 * The 5300 ceiling leaves headroom for:
 *   - ~400 tokens: top layer (persona + tone)
 *   - ~600 tokens: bottom layer (strike guidance + JSON schema)
 *   - ~200 tokens: conversation history headers + student answer
 *   - ~1500 tokens: LLM response
 *   Total reserved: ~2700 tokens → total budget: 8000 token model limit (safe)
 *
 * ─── DEDUPLICATION ─────────────────────────────────────────────────────────
 * Before assembly, chunks within each category are deduplicated using Jaccard
 * similarity on their word sets. If two chunks share ≥70% of their words,
 * the lower-scored one is dropped. This prevents the LLM from reading the
 * same information twice in slightly different phrasing.
 */

import type { RankedChunk } from "@/server/services/rag/reranker.service";

export interface Message {
  turn_id: string; // UUID stamped when the message is first appended — used for dedup and audit
  role: "student" | "tutor" | "assistant" | "user";
  content: string;
}

export interface ContextBuilderInput {
  conceptId: string;
  conceptName: string;
  studentAnswer: string;
  emotionalState: string;
  strikeNumber: number;
  sessionHistory: Message[];
  retrievalResult: {
    misconceptionAndRubric: RankedChunk[];
    styleExplanation: RankedChunk[];
    bridges: RankedChunk[];
  };
}

export interface ContextSandwich {
  topLayer: string;    // Perfect Professor persona + emotional state + tone instruction
  middleLayer: string; // Retrieved chunks + student history + bridge concept
  bottomLayer: string; // Strike instruction + Three-Strike rule + JSON format requirement
  fullPrompt: string;  // All three combined into one string for the LLM
  metadata: {
    chunksUsed: string[];      // IDs of chunks included in the prompt
    chunksDropped: string[];   // IDs of chunks excluded due to token budget or dedup
    tokenBudgetUsed: number;   // Estimated tokens consumed by chunk content
    retrieversTriggered: string[];
    strikeNumber: number;
    emotionDetected: string;
    conceptId: string;
  };
}

// ─── Token Budget ─────────────────────────────────────────────────

/**
 * Maximum estimated tokens for chunk content in the middle layer.
 * Leaves ~2700 tokens of headroom for layers, history, and LLM response.
 */
const CHUNK_TOKEN_BUDGET = 5300;

/**
 * Rough token estimation: 4 characters ≈ 1 token (conservative, safe).
 * Good enough for budget enforcement without adding a tokenizer dependency.
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ─── Deduplication ────────────────────────────────────────────────

/**
 * Jaccard similarity between two strings using word-level sets.
 * Returns 0–1 where 1 = identical and 0 = completely disjoint.
 * Ignores words shorter than 3 characters (stopwords, prepositions).
 */
function jaccardSimilarity(a: string, b: string): number {
  const toWordSet = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );

  const setA = toWordSet(a);
  const setB = toWordSet(b);

  let intersectionSize = 0;
  for (const word of setA) {
    if (setB.has(word)) intersectionSize++;
  }

  const unionSize = setA.size + setB.size - intersectionSize;
  return unionSize === 0 ? 0 : intersectionSize / unionSize;
}

/**
 * Removes near-duplicate chunks from a ranked list.
 * Keeps the higher-scored chunk when similarity ≥ threshold (default 0.70).
 * Chunks are already sorted by score (descending), so earlier entries are kept.
 */
function deduplicateChunks(
  chunks: RankedChunk[],
  threshold = 0.70
): RankedChunk[] {
  const kept: RankedChunk[] = [];

  for (const candidate of chunks) {
    const isDuplicate = kept.some(
      (k) =>
        jaccardSimilarity(candidate.chunk.content, k.chunk.content) >= threshold
    );
    if (!isDuplicate) {
      kept.push(candidate);
    }
  }

  return kept;
}

// ─── Layer Builders ───────────────────────────────────────────────

/**
 * Builds the top layer of the context sandwich containing the tutor persona,
 * the detected emotion, and customized tone guidelines.
 */
function buildTopLayer(input: ContextBuilderInput): string {
  const emotionalState = input.emotionalState.toLowerCase();

  let toneInstruction = "";
  switch (emotionalState) {
    case "frustrated":
      toneInstruction =
        "The student is FRUSTRATED. Be highly empathetic, encouraging, and patient. Simplify your Socratic challenge and guide them step-by-step. Do not make them feel tested; make them feel supported.";
      break;
    case "confident":
      toneInstruction =
        "The student is CONFIDENT. Engage them with a sharp but gentle Socratic challenge. Challenge their assumptions directly and push them to prove their reasoning with counter-examples or edge cases.";
      break;
    case "confused":
      toneInstruction =
        "The student is CONFUSED. Speak clearly, using simple terms and building bridges from concepts they already know. Provide structure and break down complexity without giving away the core answer.";
      break;
    case "curious":
      toneInstruction =
        "The student is CURIOUS. Feed their curiosity by introducing slightly deeper conceptual connections or suggesting an interesting synthesis. Keep the tone intellectual, encouraging, and stimulating.";
      break;
    default:
      toneInstruction =
        "Maintain a supportive, intellectual, and encouraging Socratic tone.";
  }

  return [
    `You are the Perfect Professor — a world-class AI tutor specialized in guiding students toward deep conceptual intuition rather than rote memorization.`,
    `Your teaching philosophy is Socratic: you do not directly provide definitions or answers. Instead, you ask the next right question that guides the student to discover the truth themselves.`,
    ``,
    `Student Emotional State: ${input.emotionalState.toUpperCase()}`,
    `Tone Instruction: ${toneInstruction}`,
  ].join("\n");
}

// ─── Middle Layer (with token budget + dedup) ─────────────────────

interface MiddleLayerResult {
  text: string;
  chunksIncluded: string[];
  chunksDropped: string[];
  tokensUsed: number;
}

/**
 * Builds the middle layer of the context sandwich.
 *
 * Applies two quality controls before adding each chunk:
 *   1. DEDUPLICATION — Jaccard similarity check; near-duplicates are skipped.
 *   2. TOKEN BUDGET  — chunks are added until CHUNK_TOKEN_BUDGET is reached;
 *                      any chunk that would exceed it is dropped and logged.
 *
 * Each included chunk is labelled with its ID and score for LLM transparency.
 */
function buildMiddleLayer(input: ContextBuilderInput): MiddleLayerResult {
  const chunksIncluded: string[] = [];
  const chunksDropped: string[] = [];
  let tokensUsed = 0;
  const retrievedChunksSection: string[] = [];

  /**
   * Deduplicates a category's chunks, then adds them to the section if they
   * fit within the remaining token budget.
   */
  function addCategory(rankedChunks: RankedChunk[], header: string): void {
    const deduped = deduplicateChunks(rankedChunks);
    const sectionLines: string[] = [];

    for (const rc of deduped) {
      const chunkTokens = estimateTokens(rc.chunk.content);

      if (tokensUsed + chunkTokens > CHUNK_TOKEN_BUDGET) {
        chunksDropped.push(rc.chunk.chunk_id);
        console.warn(
          `[contextBuilder] Token budget hit — dropped chunk "${rc.chunk.chunk_id}" ` +
            `(~${chunkTokens} tokens, budget: ${tokensUsed}/${CHUNK_TOKEN_BUDGET})`
        );
        continue;
      }

      // Include chunk ID and score so the LLM knows the source and confidence
      sectionLines.push(
        `[${rc.chunk.chunk_id} | relevance: ${rc.score.toFixed(3)}]`
      );
      sectionLines.push(rc.chunk.content);
      sectionLines.push("");

      tokensUsed += chunkTokens;
      chunksIncluded.push(rc.chunk.chunk_id);
    }

    if (sectionLines.length > 0) {
      retrievedChunksSection.push(header);
      retrievedChunksSection.push(...sectionLines);
    }
  }

  addCategory(
    input.retrievalResult.misconceptionAndRubric,
    "### Misconceptions & Rubric Reference"
  );
  addCategory(
    input.retrievalResult.styleExplanation,
    "### Explanation Style Reference"
  );
  addCategory(input.retrievalResult.bridges, "### Bridge Concepts Reference");

  const chunksText =
    retrievedChunksSection.length > 0
      ? retrievedChunksSection.join("\n")
      : "No matching context retrieved.";

  const historyText =
    input.sessionHistory.length > 0
      ? input.sessionHistory
          .map(
            (msg) =>
              `${
                msg.role === "student" || msg.role === "user"
                  ? "Student"
                  : "Professor"
              }: ${msg.content}`
          )
          .join("\n")
      : "No prior history in this session.";

  const text = [
    `## Context & Knowledge Base`,
    `Use the following retrieved pedagogical references as your source of truth for the Socratic interaction. Avoid teaching outside of these boundaries:`,
    ``,
    chunksText,
    ``,
    `## Conversation History`,
    historyText,
    ``,
    `Student's Current Answer:`,
    `"${input.studentAnswer}"`,
  ].join("\n");

  return { text, chunksIncluded, chunksDropped, tokensUsed };
}

/**
 * Builds the bottom layer of the context sandwich containing strike instructions,
 * the Three-Strike rule, and the strict output JSON format.
 */
function buildBottomLayer(input: ContextBuilderInput): string {
  const strikeNum = input.strikeNumber;

  let strikeGuidance = "";
  if (strikeNum >= 3) {
    strikeGuidance = `CRITICAL: The student has reached STRIKE ${strikeNum} (3 or more incorrect/misguided answers). You must execute a TACTICAL RETREAT. Stop asking open-ended Socratic questions. Instead:\n1. Validate their frustration and tell them it is okay to get stuck.\n2. Directly explain the correct intuition using the retrieved explanation style references.\n3. Suggest a clear, actionable next step (e.g., rewatching a specific section of the video or reviewing a prerequisite concept).\nSet response_type to "tactical_retreat".`;
  } else {
    strikeGuidance = `The student is currently at STRIKE ${strikeNum}. Keep guiding them socratically:\n1. Do NOT directly tell them the answer or give the final definition.\n2. Formulate exactly ONE follow-up question or minor challenge that points them in the right direction.\n3. If you detect a misconception from the retrieved reference list, address the logic behind it rather than just stating it is wrong.\nSet response_type to "socratic_challenge" (or "encourage" if they are close).`;
  }

  return [
    `## Instructions & Output Schema`,
    `Evaluate the Student's Current Answer against the retrieved reference material (misconception bank and scoring rubric).`,
    ``,
    `### Strike Status & Rule:`,
    strikeGuidance,
    ``,
    `### Output JSON Format:`,
    `You MUST respond ONLY with a valid JSON object matching the schema below. Do not include markdown code block syntax (like \`\`\`json) or any leading/trailing text outside the JSON.`,
    ``,
    `JSON Schema:`,
    `{`,
    `  "response_text": "string (Your Socratic question or direct retreat explanation)",`,
    `  "response_type": "string ('socratic_challenge' | 'encourage' | 'tactical_retreat')",`,
    `  "misconception_detected": "string | null (The ID of the misconception from the references if detected, else null)",`,
    `  "mastery_score": "number (0-100 score indicating their progress: Wrong=0-20, Surface=30-50, Conceptual=60-80, Principled=90-100)",`,
    `  "next_action": "string ('continue_viva' | 'rewatch_video' | 'review_prerequisites' | 'viva_complete')",`,
    `  "strike_number": "number (The updated strike number. Increment by 1 if they repeated a misconception or made no progress, keep same if progress was made, reset to 0 if they successfully answered)"`,
    `}`,
  ].join("\n");
}

// ─── Main Orchestrator ────────────────────────────────────────────

/**
 * Main context builder orchestrator that stitches together the top, middle,
 * and bottom layers of the Socratic prompt, and collects metadata.
 */
export function buildContextSandwich(
  input: ContextBuilderInput
): ContextSandwich {
  const topLayer = buildTopLayer(input);
  const {
    text: middleLayer,
    chunksIncluded,
    chunksDropped,
    tokensUsed,
  } = buildMiddleLayer(input);
  const bottomLayer = buildBottomLayer(input);

  const fullPrompt = [
    topLayer,
    `\n========================================\n`,
    middleLayer,
    `\n========================================\n`,
    bottomLayer,
  ].join("\n");

  // Log budget summary on every build
  console.log(
    `[contextBuilder] Token budget: ~${tokensUsed}/${CHUNK_TOKEN_BUDGET} used, ` +
      `${chunksIncluded.length} chunk(s) included, ${chunksDropped.length} dropped.`
  );

  if (chunksDropped.length > 0) {
    console.warn(
      `[contextBuilder] Dropped chunk(s): ${chunksDropped.join(", ")}`
    );
  }

  // Determine which retrievers fired (based on input categories, not filtered output)
  const retrieversTriggered: string[] = [];
  if (input.retrievalResult.misconceptionAndRubric.length > 0)
    retrieversTriggered.push("misconception_and_rubric");
  if (input.retrievalResult.styleExplanation.length > 0)
    retrieversTriggered.push("style_explanation");
  if (input.retrievalResult.bridges.length > 0)
    retrieversTriggered.push("bridge");

  return {
    topLayer,
    middleLayer,
    bottomLayer,
    fullPrompt,
    metadata: {
      chunksUsed: chunksIncluded,
      chunksDropped,
      tokenBudgetUsed: tokensUsed,
      retrieversTriggered,
      strikeNumber: input.strikeNumber,
      emotionDetected: input.emotionalState,
      conceptId: input.conceptId,
    },
  };
}
