/**
 * detectEmotion.ts
 * ----------------
 * Detects the student's emotional state from their response and history.
 *
 * Part of the Cognitive State Machine.
 * Fast analysis returning: confused, frustrated, curious, confident.
 */

import { callGroqLLM, type ChatMessage } from "@/server/ai/clients/llm.client";

export type EmotionType = "confused" | "frustrated" | "curious" | "confident";

export interface EmotionResult {
  emotion: EmotionType;
  confidence: number;
}

const VALID_EMOTIONS: Set<EmotionType> = new Set([
  "confused",
  "frustrated",
  "curious",
  "confident",
]);

/**
 * Detect the emotional state of a student based on their latest answer
 * and optionally the session history.
 */
export async function detectEmotion(
  studentAnswer: string,
  sessionHistory?: { role: string; content: string }[]
): Promise<EmotionResult> {
  const systemPrompt = `You are a cognitive analysis engine for an EdTech tutor.
Analyze the student's response in the context of the conversation and classify their emotion.
Classify the emotion into exactly one of: "confused", "frustrated", "curious", "confident".
Also estimate your classification confidence (a float between 0.0 and 1.0).

Return JSON only in this format:
{
  "emotion": "confused" | "frustrated" | "curious" | "confident",
  "confidence": 0.95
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

    let emotion: EmotionType = "confident";
    if (parsed.emotion && VALID_EMOTIONS.has(parsed.emotion as EmotionType)) {
      emotion = parsed.emotion as EmotionType;
    } else {
      console.warn(`[detectEmotion] Invalid emotion returned from LLM: "${parsed.emotion}". Defaulting to "confident".`);
    }

    let confidence = typeof parsed.confidence === "number" ? parsed.confidence : 0.8;
    confidence = Math.max(0.0, Math.min(1.0, confidence));

    return { emotion, confidence };
  } catch (error) {
    console.error(
      `[detectEmotion] Error parsing emotion detection response. Falling back to default:`,
      error
    );
    // Safe default fallback
    return {
      emotion: "confident",
      confidence: 0.8,
    };
  }
}
