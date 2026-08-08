/**
 * detectIntent.ts
 * ---------------
 * Detects the student's cognitive intent from their response and history.
 *
 * Part of the Cognitive State Machine.
 * Fast analysis returning: answering, asking_help, diverging.
 */

import { callGroqLLM, type ChatMessage } from "@/server/ai/clients/llm.client";

export type IntentType = "answering" | "asking_help" | "diverging";

export interface IntentResult {
  intent: IntentType;
}

const VALID_INTENTS: Set<IntentType> = new Set([
  "answering",
  "asking_help",
  "diverging",
]);

/**
 * Detect the student's intent based on their latest answer
 * and optionally the session history.
 */
export async function detectIntent(
  studentAnswer: string,
  sessionHistory?: { role: string; content: string }[]
): Promise<IntentResult> {
  const systemPrompt = `You are a cognitive analysis engine for an EdTech tutor.
Analyze the student's response in the context of the conversation and classify their cognitive intent.
Classify the intent into exactly one of: "answering", "asking_help", "diverging".
- "answering": The student is attempting to answer the question, explaining their understanding, or expressing their reasoning.
- "asking_help": The student is asking for a hint, requesting clarification, stating they are stuck, or saying they don't know.
- "diverging": The student is talking about an unrelated topic, chatting randomly, or attempting to steer the conversation away from the lesson.

Return JSON only in this format:
{
  "intent": "answering" | "asking_help" | "diverging"
}`;

  // Map history roles: tutor -> assistant, student -> user
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
  ];

  if (sessionHistory && sessionHistory.length > 0) {
    for (const msg of sessionHistory) {
      messages.push({
        role: msg.role === "tutor" ? "assistant" : "user",
        content: msg.content,
      });
    }
  }

  // If the last message is not the current student answer, append it
  const lastMsg = messages[messages.length - 1];
  if (!lastMsg || lastMsg.content !== studentAnswer || lastMsg.role !== "user") {
    messages.push({ role: "user", content: studentAnswer });
  }

  try {
    const rawResponse = await callGroqLLM(messages, {
      temperature: 0.0,
      maxTokens: 50,
      // Request JSON mode
      responseFormat: { type: "json_object" },
    });

    let cleaned = rawResponse.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    }

    const parsed = JSON.parse(cleaned);

    let intent: IntentType = "answering";
    if (parsed.intent && VALID_INTENTS.has(parsed.intent as IntentType)) {
      intent = parsed.intent as IntentType;
    } else {
      console.warn(`[detectIntent] Invalid intent returned from LLM: "${parsed.intent}". Defaulting to "answering".`);
    }

    return { intent };
  } catch (error) {
    console.error(
      `[detectIntent] Error parsing intent detection response. Falling back to default:`,
      error
    );
    // Safe default fallback
    return {
      intent: "answering",
    };
  }
}
