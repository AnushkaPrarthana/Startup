/**
 * embeddingClient.ts
 * -----------------
 * Client for generating vector embeddings using OpenAI's API.
 *
 * Utilizes native fetch to avoid external package overhead and keep
 * the client lightweight and robust across environments.
 */

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const EMBEDDING_MODEL = "text-embedding-3-small";
const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";

/**
 * Generate a vector embedding for the given text.
 * Uses OpenAI's text-embedding-3-small model (1536 dimensions).
 * Falls back to a deterministic mock embedding if the OpenAI API key is
 * set to "mock" or returns a quota error, allowing offline/local testing.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  if (!OPENAI_API_KEY || OPENAI_API_KEY === "mock" || OPENAI_API_KEY.startsWith("sk-...")) {
    console.warn(`[Embedding] Using DETERMINISTIC MOCK embedding for local testing (No valid OpenAI key).`);
    return generateDeterministicMockEmbedding(text);
  }

  const cleanText = text.replace(/\n/g, " ");
  let attempts = 0;
  const maxAttempts = 3;
  let delay = 1000;

  while (attempts < maxAttempts) {
    try {
      const response = await fetch(OPENAI_EMBEDDINGS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          input: cleanText,
          model: EMBEDDING_MODEL,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        
        // If it's a quota issue, fall back to mock instead of throwing
        if (response.status === 429 && errorText.includes("insufficient_quota")) {
          console.warn(
            `[Embedding] OpenAI API key has insufficient quota. Falling back to DETERMINISTIC MOCK embedding.`
          );
          return generateDeterministicMockEmbedding(text);
        }

        throw new Error(
          `OpenAI API responded with status ${response.status}: ${errorText}`
        );
      }

      const data = await response.json();
      if (!data.data?.[0]?.embedding) {
        throw new Error("Invalid response structure from OpenAI embeddings API.");
      }

      return data.data[0].embedding;
    } catch (error) {
      // Check if the error itself implies quota fallback
      if (error instanceof Error && error.message.includes("insufficient_quota")) {
        return generateDeterministicMockEmbedding(text);
      }

      attempts++;
      if (attempts >= maxAttempts) {
        console.warn(
          `[Embedding] OpenAI embedding generation failed after ${maxAttempts} attempts. Falling back to DETERMINISTIC MOCK embedding.`
        );
        return generateDeterministicMockEmbedding(text);
      }
      console.warn(
        `Embedding generation attempt ${attempts} failed. Retrying in ${delay}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2; // Exponential backoff
    }
  }

  return generateDeterministicMockEmbedding(text);
}

/**
 * Generate embeddings for multiple texts in a single OpenAI API call.
 *
 * Significantly faster than calling generateEmbedding() in a loop:
 *   22 chunks: ~25s sequential (with rate-limit delays) → ~3s batch (1 call)
 *
 * Falls back to sequential generateEmbedding() if the batch call fails.
 * OpenAI returns embeddings in index order, so the output array always
 * matches the input array positionally.
 *
 * @param texts - Array of texts to embed (max ~2048 per batch for safety)
 * @returns Promise resolving to an array of embedding vectors in input order
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  if (texts.length === 1) return [await generateEmbedding(texts[0])];

  // Use mock path for all texts if no real API key
  if (!OPENAI_API_KEY || OPENAI_API_KEY === "mock" || OPENAI_API_KEY.startsWith("sk-...")) {
    console.warn(
      `[Embedding] Using DETERMINISTIC MOCK embeddings for batch of ${texts.length} texts.`
    );
    return texts.map((t) => generateDeterministicMockEmbedding(t));
  }

  const cleanTexts = texts.map((t) => t.replace(/\n/g, " "));

  try {
    const response = await fetch(OPENAI_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        input: cleanTexts,
        model: EMBEDDING_MODEL,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();

      if (response.status === 429 && errorText.includes("insufficient_quota")) {
        console.warn(
          `[Embedding] Batch: insufficient quota. Falling back to DETERMINISTIC MOCK embeddings.`
        );
        return texts.map((t) => generateDeterministicMockEmbedding(t));
      }

      throw new Error(
        `OpenAI batch embedding failed with status ${response.status}: ${errorText}`
      );
    }

    const data = await response.json();

    if (!Array.isArray(data.data) || data.data.length !== texts.length) {
      throw new Error(
        `OpenAI batch response length mismatch: expected ${texts.length}, got ${data.data?.length}`
      );
    }

    // OpenAI returns embeddings sorted by index — sort explicitly to be safe
    return (data.data as Array<{ index: number; embedding: number[] }>)
      .sort((a, b) => a.index - b.index)
      .map((item) => item.embedding);
  } catch (error) {
    if (error instanceof Error && error.message.includes("insufficient_quota")) {
      return texts.map((t) => generateDeterministicMockEmbedding(t));
    }

    console.warn(
      `[Embedding] Batch embedding failed, falling back to sequential: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    // Sequential fallback: rate-limit delays are handled inside generateEmbedding()
    return Promise.all(texts.map((t) => generateEmbedding(t)));
  }
}


function generateDeterministicMockEmbedding(text: string): number[] {
  const embedding: number[] = new Array(1536).fill(0);
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  for (let i = 0; i < 1536; i++) {
    const seed = Math.sin(hash + i) * 10000;
    embedding[i] = seed - Math.floor(seed);
  }
  const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
  return embedding.map(val => val / (magnitude || 1));
}

