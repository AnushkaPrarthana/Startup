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
 */

import type { RankedChunk } from "./reranker";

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
  topLayer: string; // Perfect Professor persona + emotional state + tone instruction
  middleLayer: string; // Retrieved chunks + student history + bridge concept
  bottomLayer: string; // Strike instruction + Three-Strike rule + JSON format requirement
  fullPrompt: string; // All three combined into one string for the LLM
  metadata: {
    chunksUsed: string[]; // IDs of chunks included
    retrieversTriggered: string[]; // Which retrievers fired
    strikeNumber: number;
    emotionDetected: string;
    conceptId: string;
  };
}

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

/**
 * Builds the middle layer of the context sandwich containing reference chunks,
 * student progress/history, and the student's answer.
 */
function buildMiddleLayer(input: ContextBuilderInput): string {
  const retrievedChunksSection: string[] = [];

  if (input.retrievalResult.misconceptionAndRubric.length > 0) {
    retrievedChunksSection.push(`### Misconceptions & Rubric Reference`);
    input.retrievalResult.misconceptionAndRubric.forEach((rc, i) => {
      retrievedChunksSection.push(`Reference [${i + 1}]:`);
      retrievedChunksSection.push(rc.chunk.content);
      retrievedChunksSection.push("");
    });
  }

  if (input.retrievalResult.styleExplanation.length > 0) {
    retrievedChunksSection.push(`### Explanation Style Reference`);
    input.retrievalResult.styleExplanation.forEach((rc, i) => {
      retrievedChunksSection.push(`Reference [${i + 1}]:`);
      retrievedChunksSection.push(rc.chunk.content);
      retrievedChunksSection.push("");
    });
  }

  if (input.retrievalResult.bridges.length > 0) {
    retrievedChunksSection.push(`### Bridge Concepts Reference`);
    input.retrievalResult.bridges.forEach((rc, i) => {
      retrievedChunksSection.push(`Reference [${i + 1}]:`);
      retrievedChunksSection.push(rc.chunk.content);
      retrievedChunksSection.push("");
    });
  }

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

  return [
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
}

/**
 * Builds the bottom layer of the context sandwich containing strike instructions,
 * the Three-Strike rule, and the strict output JSON format.
 */
function buildBottomLayer(input: ContextBuilderInput): string {
  const strikeNum = input.strikeNumber;

  let strikeGuidance = "";
  if (strikeNum >= 3) {
    strikeGuidance = `CRITICAL: The student has reached STRIKE ${strikeNum} (3 or more incorrect/misguided answers). You must execute a TACTICAL RETREAT. Stop asking open-ended Socratic questions. Instead:
1. Validate their frustration and tell them it is okay to get stuck.
2. Directly explain the correct intuition using the retrieved explanation style references.
3. Suggest a clear, actionable next step (e.g., rewatching a specific section of the video or reviewing a prerequisite concept).
Set response_type to "tactical_retreat".`;
  } else {
    strikeGuidance = `The student is currently at STRIKE ${strikeNum}. Keep guiding them socratically:
1. Do NOT directly tell them the answer or give the final definition.
2. Formulate exactly ONE follow-up question or minor challenge that points them in the right direction.
3. If you detect a misconception from the retrieved reference list, address the logic behind it rather than just stating it is wrong.
Set response_type to "socratic_challenge" (or "encourage" if they are close).`;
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

/**
 * Main context builder orchestrator that stitches together the top, middle,
 * and bottom layers of the Socratic prompt, and collects metadata.
 */
export function buildContextSandwich(
  input: ContextBuilderInput
): ContextSandwich {
  const topLayer = buildTopLayer(input);
  const middleLayer = buildMiddleLayer(input);
  const bottomLayer = buildBottomLayer(input);

  const fullPrompt = [
    topLayer,
    `\n========================================\n`,
    middleLayer,
    `\n========================================\n`,
    bottomLayer,
  ].join("\n");

  const chunksUsed: string[] = [];
  const retrieversTriggered: string[] = [];

  if (input.retrievalResult.misconceptionAndRubric.length > 0) {
    retrieversTriggered.push("misconception_and_rubric");
    input.retrievalResult.misconceptionAndRubric.forEach((rc) => {
      chunksUsed.push(rc.chunk.chunk_id);
    });
  }

  if (input.retrievalResult.styleExplanation.length > 0) {
    retrieversTriggered.push("style_explanation");
    input.retrievalResult.styleExplanation.forEach((rc) => {
      chunksUsed.push(rc.chunk.chunk_id);
    });
  }

  if (input.retrievalResult.bridges.length > 0) {
    retrieversTriggered.push("bridge");
    input.retrievalResult.bridges.forEach((rc) => {
      chunksUsed.push(rc.chunk.chunk_id);
    });
  }

  return {
    topLayer,
    middleLayer,
    bottomLayer,
    fullPrompt,
    metadata: {
      chunksUsed,
      retrieversTriggered,
      strikeNumber: input.strikeNumber,
      emotionDetected: input.emotionalState,
      conceptId: input.conceptId,
    },
  };
}
