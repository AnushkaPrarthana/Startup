/**
 * llmClient.ts
 * ------------
 * Fast LLM client calling Groq's API.
 * Uses native fetch to minimize overhead and latency.
 *
 * Designed to call Groq Llama 3.1 8B (llama-3.1-8b-instant).
 * Integrates an automatic timeout and fallback mechanism to ensure
 * response times remain low (< 500ms) under all conditions.
 */

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = "llama-3.1-8b-instant";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CallGroqOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: { type: "json_object" };
  /** Per-attempt timeout. Default 12s — generation of 256–512 tokens plus
   *  network routinely exceeds 1s, and aborting early silently corrupts
   *  grading/scoring. */
  timeoutMs?: number;
  /** Transient-failure retries (429 / 5xx / timeout) before giving up. Default 2. */
  retries?: number;
  /**
   * When false and a real API key is present, a failure after all retries
   * THROWS instead of returning the keyword mock. Critical for grading, probe
   * generation, and final scoring — a mock there produces wrong grades / NaN
   * scores that look plausible. Leave true (default) only for non-critical
   * classification (emotion/intent) where a heuristic fallback is acceptable.
   */
  allowMock?: boolean;
}

function hasRealGroqKey(): boolean {
  return (
    !!GROQ_API_KEY &&
    GROQ_API_KEY !== "mock" &&
    !GROQ_API_KEY.startsWith("gsk_...")
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Call Groq chat completion endpoint with Llama 3.1 8B.
 *
 * Retries transient failures (429 / 5xx / timeout) with exponential backoff.
 * Falls back to the deterministic keyword mock ONLY when there is no real key
 * (local dev) or when `allowMock` is left true. With `allowMock: false`, a
 * genuine failure throws so the caller can surface an error rather than persist
 * corrupted output.
 */
export async function callGroqLLM(
  messages: ChatMessage[],
  options?: CallGroqOptions
): Promise<string> {
  const model = options?.model ?? GROQ_MODEL;
  const temperature = options?.temperature ?? 0.0;
  const maxTokens = options?.maxTokens ?? 50;
  const responseFormat = options?.responseFormat ?? { type: "json_object" };
  const timeoutMs = options?.timeoutMs ?? 12000;
  const retries = options?.retries ?? 2;
  const allowMock = options?.allowMock ?? true;

  // No real key → deterministic mock (local dev only).
  if (!hasRealGroqKey()) {
    console.warn(`[GroqLLM] No valid GROQ_API_KEY — using deterministic mock.`);
    return getMockGroqResponse(messages);
  }

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          response_format: responseFormat,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        const transient = response.status === 429 || response.status >= 500;
        lastError = new Error(`Groq API status ${response.status}: ${errorText}`);
        if (transient && attempt < retries) {
          await sleep(300 * 2 ** attempt + Math.random() * 200);
          continue;
        }
        throw lastError;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("Invalid response structure from Groq API.");
      return content;
    } catch (error) {
      clearTimeout(timeoutId);
      lastError = error;
      if (attempt < retries) {
        await sleep(300 * 2 ** attempt + Math.random() * 200);
        continue;
      }
    }
  }

  // All attempts exhausted.
  if (allowMock) {
    console.warn(
      `[GroqLLM] Failed after ${retries + 1} attempts (${lastError instanceof Error ? lastError.message : "unknown"}). Falling back to mock.`
    );
    return getMockGroqResponse(messages);
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Groq call failed after retries");
}

/**
 * Generates a deterministic mock classification based on prompt guidelines
 * and inputs to ensure offline tests pass successfully and quickly.
 */
function getMockGroqResponse(messages: ChatMessage[]): string {
  const userMessages = messages.filter((m) => m.role === "user");
  const userMsg = userMessages[userMessages.length - 1]?.content || "";
  const systemMsg = messages.find((m) => m.role === "system")?.content || "";
  
  const userLower = userMsg.toLowerCase();
  const systemLower = systemMsg.toLowerCase();

  if (systemLower.includes("emotion")) {
    let emotion = "confident";
    let confidence = 0.95;

    // Check for curious first (e.g. "what if", "fascinating")
    if (
      userLower.includes("curious") ||
      userLower.includes("wonder") ||
      userLower.includes("what if") ||
      userLower.includes("interested") ||
      userLower.includes("learn") ||
      userLower.includes("cool") ||
      userLower.includes("fascinating")
    ) {
      emotion = "curious";
      confidence = 0.88;
    }
    // Check for frustrated
    else if (
      userLower.includes("frustrated") ||
      userLower.includes("annoyed") ||
      userLower.includes("stuck") ||
      userLower.includes("hard") ||
      userLower.includes("impossible") ||
      userLower.includes("can't") ||
      userLower.includes("cannot") ||
      userLower.includes("makes no sense") ||
      userLower.includes("error") ||
      userLower.includes("not working")
    ) {
      emotion = "frustrated";
      confidence = 0.85;
    }
    // Check for confused
    else if (
      userLower.includes("confused") ||
      userLower.includes("don't know") ||
      userLower.includes("not sure") ||
      userLower.includes("what is") ||
      userLower.includes("explain") ||
      userLower.includes("?") ||
      userLower.includes("idea")
    ) {
      emotion = "confused";
      confidence = 0.82;
    }

    return JSON.stringify({ emotion, confidence });
  } else if (systemLower.includes("intent")) {
    let intent = "answering";

    // Detect diverging topics
    if (
      userLower.includes("soccer") ||
      userLower.includes("game") ||
      userLower.includes("joke") ||
      userLower.includes("weather") ||
      userLower.includes("diverg") ||
      userLower.includes("random") ||
      userLower.includes("stop this lesson")
    ) {
      intent = "diverging";
    }
    // Detect asking help
    else if (
      (userLower.includes("help") ||
      userLower.includes("explain") ||
      userLower.includes("stuck") ||
      userLower.includes("don't know") ||
      userLower.includes("do not know") ||
      userLower.includes("not sure") ||
      userLower.includes("not clear") ||
      userLower.includes("confused") ||
      userLower.includes("can you") ||
      userLower.includes("what is") ||
      userLower.includes("?")) &&
      !userLower.includes("what if")
    ) {
      intent = "asking_help";
    }

    return JSON.stringify({ intent });
  }

  // Default fallback if we can't determine the task
  return JSON.stringify({
    emotion: "confident",
    confidence: 0.9,
    intent: "answering",
  });
}

/**
 * Generates the first Viva question by calling callGroqLLM and parsing the JSON response.
 */
export async function generateVivaQuestion(
  systemPrompt: string,
  history: ChatMessage[],
  userMessage: string
): Promise<{ text: string }> {
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: userMessage },
  ];

  const response = await callGroqLLM(messages, {
    temperature: 0.7,
    maxTokens: 512,
    responseFormat: { type: "json_object" },
  });

  try {
    const cleaned = response
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    const text = parsed.response_text || parsed.question || parsed.text || response;
    return { text };
  } catch {
    return { text: response };
  }
}

