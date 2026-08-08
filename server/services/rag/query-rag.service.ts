/**
 * queryRag.ts
 * ------------
 * Single-entry orchestrator for the entire Socratic RAG pipeline.
 *
 * The Viva API route calls ONE function — queryRag() — and receives a
 * complete ContextSandwich ready to be passed to the LLM. It does not
 * need to know about embedding, retrieval, reranking, or prompt assembly.
 *
 * Internal sequence:
 *   1. Embed the student's answer via generateEmbedding()
 *   2. Query Supabase match_content_chunks RPC (pgvector cosine similarity)
 *      → also builds a chunk_id → similarity map for hybrid reranking
 *   3. Map returned DB rows → RagChunk format
 *   4. Run all three specialised retrievers (misconception/rubric, style, bridge)
 *      passing the similarity map for hybrid scoring in the reranker
 *   5. Quota-based final selection:
 *      · 1 guaranteed scoring_rubric slot
 *      · 1 guaranteed misconception slot
 *      · 1 guaranteed style explanation slot
 *      · 3 open slots filled by highest-scoring remaining chunks
 *   6. Pass top chunks + session context to contextBuilder
 *   7. Return the assembled ContextSandwich
 *
 * ─── FALLBACK BEHAVIOUR ──────────────────────────────────────────────────────
 * If Supabase returns 0 rows (DB not connected, concept not yet ingested,
 * or mock embedding key), the orchestrator automatically falls back to loading
 * chunks from local disk JSON files with metadata-only scoring (no similarity map).
 *
 * Log messages distinguish which path was taken:
 *   [queryRag] Fetched N chunks from Supabase pgvector   → real DB path
 *   [queryRag] Falling back to local disk retrieval       → fallback path
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { readFileSync, readdirSync } from "fs";
import { resolve } from "path";
import { ConceptSchema } from "@/packages/shared-types/conceptSchema";
import { RagChunkSchema, type RagChunk } from "@/packages/shared-types/chunkSchema";
import { chunkConcept } from "@/server/services/rag/chunker.service";
import { retrieveForVivaResponse } from "@/server/services/rag/retrievers.service";
import type { RankedChunk } from "@/server/services/rag/reranker.service";
import {
  buildContextSandwich,
  type ContextSandwich,
  type Message,
} from "@/server/ai/prompts/context-builder";
import { generateEmbedding } from "@/server/ai/clients/embedding.client";
import { supabaseAdmin } from "@/server/db/supabase";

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

// ─── DB Row Type ─────────────────────────────────────────────────

/** Shape of a row returned by the match_content_chunks Supabase RPC. */
interface DbChunkRow {
  concept_id: string;
  chunk_id: string;
  layer_type: string;
  layer_number: number;
  content: string;
  metadata: unknown;
  similarity: number;
}

// ─── pgvector Retrieval ───────────────────────────────────────────

/**
 * Result type for the Supabase pgvector fetch.
 * Includes the similarity map so the reranker can use hybrid scoring.
 */
interface FetchResult {
  chunks: RagChunk[];
  /** chunk_id → cosine similarity score from pgvector (0–1) */
  similarities: Map<string, number>;
}

/**
 * Query Supabase for the top semantically similar chunks for a given
 * student answer. Returns validated RagChunk objects + similarity map.
 *
 * Returns empty chunks + empty map if the RPC fails or returns no rows.
 */
async function fetchChunksFromSupabase(
  studentAnswer: string,
  conceptId: string
): Promise<FetchResult> {
  const queryEmbedding = await generateEmbedding(studentAnswer);

  const { data: rows, error } = await supabaseAdmin.rpc(
    "match_content_chunks",
    {
      query_embedding: queryEmbedding,
      concept_id_filter: conceptId,
      match_threshold: 0.3,
      match_count: 20,
    }
  );

  if (error) {
    throw new Error(`match_content_chunks RPC failed: ${error.message}`);
  }

  if (!rows || (rows as DbChunkRow[]).length === 0) {
    return { chunks: [], similarities: new Map() };
  }

  const chunks: RagChunk[] = [];
  const similarities = new Map<string, number>();

  for (const row of rows as DbChunkRow[]) {
    const result = RagChunkSchema.safeParse({
      concept_id: row.concept_id,
      chunk_id: row.chunk_id,
      layer_type: row.layer_type,
      layer_number: row.layer_number,
      content: row.content,
      metadata: row.metadata,
    });

    if (result.success) {
      chunks.push(result.data);
      // Record the pgvector similarity for this chunk so the reranker can use it
      similarities.set(row.chunk_id, row.similarity);
    } else {
      console.warn(
        `[queryRag] Skipping malformed DB chunk "${row.chunk_id}": ${result.error.issues[0]?.message}`
      );
    }
  }

  return { chunks, similarities };
}

// ─── Disk Fallback ────────────────────────────────────────────────

/**
 * In-memory chunk cache for the disk-based fallback path.
 * Populated on first access, reused across subsequent calls.
 */
const chunkCache: Map<string, RagChunk[]> = new Map();

/**
 * Directory containing concept JSON files.
 *
 * Uses process.cwd() (the project root at runtime), NOT __dirname. In Next.js's
 * bundled server runtime __dirname resolves to a virtual path (e.g. C:\ROOT),
 * which made the disk fallback throw ENOENT and 500 the viva. cwd() matches how
 * questionLoader/remediationLoader already resolve content paths.
 */
const CONCEPTS_DIR = resolve(process.cwd(), "content", "concepts");

/**
 * Load and chunk all concept JSON files from disk, caching results.
 * Returns the chunks for the requested conceptId, or an empty array
 * if no matching file exists.
 */
function loadConceptChunks(conceptId: string): RagChunk[] {
  if (chunkCache.has(conceptId)) {
    return chunkCache.get(conceptId)!;
  }

  const files = readdirSync(CONCEPTS_DIR).filter((f) => f.endsWith(".json"));

  for (const file of files) {
    const filePath = resolve(CONCEPTS_DIR, file);
    const raw = readFileSync(filePath, "utf-8").trim();
    if (!raw) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }

    const result = ConceptSchema.safeParse(parsed);
    if (!result.success) continue;

    const concept = result.data;
    if (chunkCache.has(concept.concept_id)) continue;

    chunkCache.set(concept.concept_id, chunkConcept(concept));
  }

  return chunkCache.get(conceptId) ?? [];
}

/** Returns all chunks across every cached concept. */
function getAllDiskChunks(): RagChunk[] {
  const all: RagChunk[] = [];
  for (const chunks of chunkCache.values()) all.push(...chunks);
  return all;
}

// ─── Main Orchestrator ────────────────────────────────────────────

/**
 * Total number of chunks in the final selection passed to the context builder.
 * 3 are reserved (rubric + misconception + style), 3 are open-pool.
 */
const TOP_CHUNK_LIMIT = 6;

/**
 * Single-call RAG orchestrator.
 *
 * Embeds the student answer, queries Supabase for semantically similar
 * chunks with hybrid reranking, enforces category quotas, and assembles
 * a ContextSandwich ready for the LLM.
 *
 * Falls back to local disk keyword retrieval if the database is
 * unavailable or returns no rows for the requested concept.
 */
export async function queryRag(input: QueryRagInput): Promise<QueryRagResult> {
  // ── Step 1: Fetch chunks via pgvector + build similarity map ───────
  let allChunks: RagChunk[] = [];
  let similarityMap = new Map<string, number>();

  try {
    const fetchResult = await fetchChunksFromSupabase(
      input.studentAnswer,
      input.conceptId
    );
    allChunks = fetchResult.chunks;
    similarityMap = fetchResult.similarities;

    if (allChunks.length > 0) {
      console.log(
        `[queryRag] Fetched ${allChunks.length} chunks from Supabase pgvector ` +
        `for concept "${input.conceptId}" (hybrid scoring active).`
      );
    } else {
      console.warn(
        `[queryRag] Supabase returned 0 matching chunks for concept "${input.conceptId}". ` +
          `Have you run: npx tsx scripts/ingestConcept.ts ${input.conceptId}?`
      );
    }
  } catch (err) {
    console.warn(
      `[queryRag] pgvector retrieval failed (${err instanceof Error ? err.message : String(err)}). ` +
        `Falling back to local disk retrieval.`
    );
  }

  // ── Disk fallback: if pgvector returned 0 chunks ─────────────────
  if (allChunks.length === 0) {
    console.warn(`[queryRag] Falling back to local disk retrieval (no hybrid scoring).`);
    const diskChunks = loadConceptChunks(input.conceptId);

    if (diskChunks.length === 0) {
      throw new Error(
        `queryRag: No chunks found for concept "${input.conceptId}". ` +
          `Ensure a valid concept JSON exists in content/concepts/ and run ingestConcept.ts.`
      );
    }

    allChunks = getAllDiskChunks();
    // similarityMap remains empty — reranker uses fallback mode automatically
  }

  // ── Step 2: Run all three specialised retrievers ──────────────────
  // Passes the similarity map so hybrid scoring is applied in the reranker.
  const retrievalResult = retrieveForVivaResponse(
    {
      conceptId: input.conceptId,
      studentAnswer: input.studentAnswer,
      thinkingStyle: input.thinkingStyle,
      masteredConceptIds: input.masteredConceptIds,
      similarities: similarityMap,
    },
    allChunks
  );

  // ── Step 3: Quota-based final chunk selection ─────────────────────
  //
  // Slot budget (up to TOP_CHUNK_LIMIT = 6 total):
  //   Slot 1 → best scoring_rubric chunk   (guaranteed — needed for scoring)
  //   Slot 2 → best misconception chunk    (guaranteed — core of Socratic probe)
  //   Slot 3 → best style explanation      (guaranteed — personalisation)
  //   Slots 4-6 → highest-scoring remaining chunks from the open pool
  //
  // If a guaranteed category has no chunks (e.g. no bridge concepts ingested),
  // its slot is released back to the open pool — no crash, just fewer chunks.

  const rubricChunk =
    retrievalResult.misconceptionAndRubric.find(
      (rc) => rc.chunk.layer_type === "scoring_rubric"
    ) ?? null;

  const misconceptionChunk =
    retrievalResult.misconceptionAndRubric.find(
      (rc) => rc.chunk.layer_type === "misconception"
    ) ?? null;

  const styleChunk = retrievalResult.styleExplanation[0] ?? null;

  const guaranteedChunks = [rubricChunk, misconceptionChunk, styleChunk].filter(
    (rc): rc is RankedChunk => rc !== null
  );
  const guaranteedIds = new Set(guaranteedChunks.map((rc) => rc.chunk.chunk_id));

  const openSlots = TOP_CHUNK_LIMIT - guaranteedChunks.length;
  const openPoolChunks = retrievalResult.combined
    .filter((rc) => !guaranteedIds.has(rc.chunk.chunk_id))
    .slice(0, openSlots);

  const combinedTopChunks = [...guaranteedChunks, ...openPoolChunks];
  const topChunkIds = new Set(combinedTopChunks.map((rc) => rc.chunk.chunk_id));

  // Filter each retriever's results to only the chunks that made the final cut
  const filteredMisconception = retrievalResult.misconceptionAndRubric.filter(
    (rc) => topChunkIds.has(rc.chunk.chunk_id)
  );
  const filteredStyle = retrievalResult.styleExplanation.filter((rc) =>
    topChunkIds.has(rc.chunk.chunk_id)
  );
  const filteredBridges = retrievalResult.bridges.filter((rc) =>
    topChunkIds.has(rc.chunk.chunk_id)
  );

  // ── Step 4: Resolve concept name from chunks ─────────────────────
  const coreChunk = allChunks.find((c) => c.layer_type === "core");
  const conceptName = coreChunk
    ? extractConceptName(coreChunk.content)
    : input.conceptId;

  // ── Step 5: Build the Context Sandwich ───────────────────────────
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
