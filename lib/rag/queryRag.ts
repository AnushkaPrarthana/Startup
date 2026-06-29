/**
 * queryRag.ts
 * ------------
 * Single-entry orchestrator for the entire Socratic RAG pipeline.
 *
 * The Viva API route calls ONE function — queryRag() — and receives a
 * complete ContextSandwich ready to be passed to the LLM. It does not
 * need to know about chunking, retrievers, reranking, or prompt assembly.
 *
 * Internal sequence:
 *   1. Load concept JSON → validate → chunk into RAG chunks
 *   2. Run all three retrievers in parallel (misconception/rubric,
 *      style explanation, bridge)
 *   3. Rerank the combined results → keep top N chunks
 *   4. Pass top chunks + session context to contextBuilder
 *   5. Return the assembled ContextSandwich
 *
 * When Supabase pgvector is added, step 1 will be replaced by a
 * database query. The rest of the pipeline stays identical.
 */

import { readFileSync, readdirSync } from "fs";
import { resolve } from "path";
import { ConceptSchema } from "../schemas/conceptSchema";
import type { RagChunk } from "../schemas/chunkSchema";
import { chunkConcept } from "./chunker";
import { retrieveForVivaResponse } from "./retrievers";
import type { RankedChunk } from "./reranker";
import {
  buildContextSandwich,
  type ContextSandwich,
  type Message,
} from "./contextBuilder";

// ─── Types ────────────────────────────────────────────────────────

export interface QueryRagInput {
  /** The concept being assessed. */
  conceptId: string;

  /** The student's current answer text. */
  studentAnswer: string;

  /** The student's detected thinking style (e.g. "analogy_first"). */
  thinkingStyle?: string;

  /** IDs of concepts the student has already mastered. */
  masteredConceptIds?: string[];

  /** Current strike count (0-based, incremented on wrong/stagnant answers). */
  strikeNumber: number;

  /** Detected emotional state of the student. */
  emotionState: string;

  /** Conversation history for the current viva session. */
  sessionHistory: Message[];
}

export interface QueryRagResult {
  /** The assembled context sandwich ready for the LLM. */
  sandwich: ContextSandwich;

  /** Raw retrieval output for debugging / logging. */
  retrieval: {
    misconceptionAndRubric: RankedChunk[];
    styleExplanation: RankedChunk[];
    bridges: RankedChunk[];
    combinedTopChunks: RankedChunk[];
  };
}

// ─── Chunk Loading ────────────────────────────────────────────────

/**
 * In-memory chunk cache.
 *
 * Currently populated by reading concept JSON files from disk and
 * chunking them on first access. When Supabase pgvector is added,
 * this will be replaced by a vector similarity query.
 */
const chunkCache: Map<string, RagChunk[]> = new Map();

/** Directory containing concept JSON files. */
const CONCEPTS_DIR = resolve(__dirname, "../../content/concepts");

/**
 * Load and chunk a single concept file, caching the result.
 * Returns the chunks for that concept, or an empty array if the
 * concept file does not exist.
 */
function loadConceptChunks(conceptId: string): RagChunk[] {
  // Return from cache if already loaded
  if (chunkCache.has(conceptId)) {
    return chunkCache.get(conceptId)!;
  }

  // Scan the concepts directory for a matching file
  const files = readdirSync(CONCEPTS_DIR).filter((f) => f.endsWith(".json"));

  for (const file of files) {
    const filePath = resolve(CONCEPTS_DIR, file);
    const raw = readFileSync(filePath, "utf-8").trim();

    // Skip empty files (e.g. placeholder_concept.json)
    if (!raw) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Skip files with invalid JSON
      continue;
    }

    const result = ConceptSchema.safeParse(parsed);

    if (!result.success) continue;

    const concept = result.data;
    if (chunkCache.has(concept.concept_id)) continue;

    const chunks = chunkConcept(concept);
    chunkCache.set(concept.concept_id, chunks);
  }

  return chunkCache.get(conceptId) ?? [];
}

/**
 * Get ALL loaded chunks across every concept.
 * The retrievers need the full chunk pool so cross-concept bridges
 * can be resolved in the future.
 */
function getAllChunks(): RagChunk[] {
  const all: RagChunk[] = [];
  for (const chunks of chunkCache.values()) {
    all.push(...chunks);
  }
  return all;
}

// ─── Main Orchestrator ────────────────────────────────────────────

/** Maximum number of chunks passed to the context builder. */
const TOP_CHUNK_LIMIT = 6;

/**
 * Single-call RAG orchestrator.
 *
 * Takes a student answer and session state, runs the full retrieval
 * and context assembly pipeline, and returns a ContextSandwich ready
 * for the LLM.
 *
 * Usage from an API route:
 * ```ts
 * import { queryRag } from "@/lib/rag/queryRag";
 *
 * const { sandwich } = await queryRag({
 *   conceptId: "gradient_descent",
 *   studentAnswer: "The learning rate doesn't matter much",
 *   thinkingStyle: "analogy_first",
 *   masteredConceptIds: ["derivatives"],
 *   strikeNumber: 1,
 *   emotionState: "confident",
 *   sessionHistory: [],
 * });
 *
 * // sandwich.fullPrompt → send to LLM
 * // sandwich.metadata   → log for debugging
 * ```
 */
export async function queryRag(input: QueryRagInput): Promise<QueryRagResult> {
  // ── Step 1: Load concept chunks ─────────────────────────────────
  const conceptChunks = loadConceptChunks(input.conceptId);

  if (conceptChunks.length === 0) {
    throw new Error(
      `queryRag: No chunks found for concept "${input.conceptId}". ` +
        `Make sure a valid concept JSON exists in content/concepts/.`
    );
  }

  // Use concept-specific chunks plus any other loaded concepts
  // (for future cross-concept bridge resolution)
  const allChunks = getAllChunks();

  // ── Step 2: Run all three retrievers ────────────────────────────
  const retrievalResult = retrieveForVivaResponse(
    {
      conceptId: input.conceptId,
      studentAnswer: input.studentAnswer,
      thinkingStyle: input.thinkingStyle,
      masteredConceptIds: input.masteredConceptIds,
    },
    allChunks
  );

  // ── Step 3: Take top N from combined reranked results ───────────
  const combinedTopChunks = retrievalResult.combined.slice(0, TOP_CHUNK_LIMIT);

  // Build a set of the top chunk IDs for filtering the categorised lists
  const topChunkIds = new Set(combinedTopChunks.map((rc) => rc.chunk.chunk_id));

  // Filter each retriever's results to only include chunks that
  // made it into the top N, preserving the categorised structure
  // that the context builder expects.
  const filteredMisconception = retrievalResult.misconceptionAndRubric.filter(
    (rc) => topChunkIds.has(rc.chunk.chunk_id)
  );
  const filteredStyle = retrievalResult.styleExplanation.filter((rc) =>
    topChunkIds.has(rc.chunk.chunk_id)
  );
  const filteredBridges = retrievalResult.bridges.filter((rc) =>
    topChunkIds.has(rc.chunk.chunk_id)
  );

  // ── Step 4: Resolve concept name for the context builder ────────
  // The concept name lives in the chunk content header; extract it
  // from the core chunk or fall back to the conceptId.
  const coreChunk = conceptChunks.find((c) => c.layer_type === "core");
  const conceptName = coreChunk
    ? extractConceptName(coreChunk.content)
    : input.conceptId;

  // ── Step 5: Build the Context Sandwich ──────────────────────────
  const sandwich = buildContextSandwich({
    conceptId: input.conceptId,
    conceptName,
    studentAnswer: input.studentAnswer,
    emotionalState: input.emotionState,
    strikeNumber: input.strikeNumber,
    sessionHistory: input.sessionHistory,
    retrievalResult: {
      misconceptionAndRubric: filteredMisconception,
      styleExplanation: filteredStyle,
      bridges: filteredBridges,
    },
  });

  return {
    sandwich,
    retrieval: {
      misconceptionAndRubric: filteredMisconception,
      styleExplanation: filteredStyle,
      bridges: filteredBridges,
      combinedTopChunks,
    },
  };
}

// ─── Helpers ──────────────────────────────────────────────────────

/**
 * Extract the concept name from the first line of a core chunk's content.
 * Expected format: "Concept: Gradient Descent"
 */
function extractConceptName(content: string): string {
  const firstLine = content.split("\n")[0] ?? "";
  const match = firstLine.match(/^Concept:\s*(.+)$/);
  return match ? match[1].trim() : "Unknown Concept";
}
