/**
 * retrievers.ts
 * -------------
 * Local, deterministic retrievers for the first RAG milestone.
 *
 * These functions search over in-memory chunks produced by chunker.ts.
 * Later, the internals can be replaced with Supabase pgvector, but the
 * calling shape should stay similar.
 */

import type { RagChunk } from "@/packages/shared-types/chunkSchema";
import { rerankChunks, type RankedChunk } from "@/server/services/rag/reranker.service";

export type RetrievalInput = {
  conceptId: string;
  studentAnswer: string;
  thinkingStyle?: string;
  masteredConceptIds?: string[];
  /**
   * Map of chunk_id → pgvector cosine similarity (0–1).
   * Passed through from queryRag to enable hybrid scoring in the reranker.
   * Absent on the disk/local fallback path.
   */
  similarities?: Map<string, number>;
};

export type RetrievalResult = {
  misconceptionAndRubric: RankedChunk[];
  styleExplanation: RankedChunk[];
  bridges: RankedChunk[];
  combined: RankedChunk[];
};

// ─── Thinking Style Normalizer ────────────────────────────────────

/**
 * Normalizes any short-form thinking style name to the canonical
 * tag used in chunk metadata (set by chunker.ts).
 *
 * This bridges the gap between:
 *   - API / DB values: "analogy", "math", "visual", etc.
 *   - Chunk metadata tags: "analogy_first", "math_first", "visual_first", etc.
 *
 * Unknown values are returned unchanged so custom tags still work.
 */
export function normalizeThinkingStyle(style: string): string {
  const map: Record<string, string> = {
    analogy:  'analogy_first',
    math:     'math_first',
    systems:  'systems_first',
    code:     'code_first',
    visual:   'visual_first',
  };
  return map[style.toLowerCase()] ?? style;
}


function chunksForConcept(chunks: RagChunk[], conceptId: string): RagChunk[] {
  return chunks.filter((chunk) => chunk.concept_id === conceptId);
}

function chunksByLayer(chunks: RagChunk[], layerTypes: string[]): RagChunk[] {
  return chunks.filter((chunk) => layerTypes.includes(chunk.layer_type));
}

function uniqueRankedChunks(rankedChunks: RankedChunk[]): RankedChunk[] {
  const seen = new Set<string>();
  const output: RankedChunk[] = [];

  for (const ranked of rankedChunks) {
    if (seen.has(ranked.chunk.chunk_id)) continue;
    seen.add(ranked.chunk.chunk_id);
    output.push(ranked);
  }

  return output;
}

/**
 * Retriever A: finds misconception/rubric evidence for the current answer.
 */
export function retrieveMisconceptionAndRubric(
  input: RetrievalInput,
  chunks: RagChunk[]
): RankedChunk[] {
  const conceptChunks = chunksForConcept(chunks, input.conceptId);
  const candidates = chunksByLayer(conceptChunks, ["misconception", "scoring_rubric", "viva_question"]);

  return rerankChunks(input.studentAnswer, candidates, {
    preferredLayerTypes: ["misconception", "scoring_rubric"],
    limit: 4,
    similarities: input.similarities,
  });
}

/**
 * Retriever B: gets the explanation style matching the student's profile.
 */
export function retrieveStyleExplanation(
  input: RetrievalInput,
  chunks: RagChunk[]
): RankedChunk[] {
  const conceptChunks = chunksForConcept(chunks, input.conceptId);
  const explanationChunks = chunksByLayer(conceptChunks, ["explanation"]);

  if (input.thinkingStyle) {
    // Normalize before exact match: "analogy" → "analogy_first" etc.
    const normalizedStyle = normalizeThinkingStyle(input.thinkingStyle);
    const exact = explanationChunks.find(
      (chunk) => chunk.metadata.thinking_style_tag === normalizedStyle
    );

    if (exact) {
      return [
        {
          chunk: exact,
          score: 10 + exact.metadata.pedagogical_weight,
          matchedTerms: [normalizedStyle],
        },
      ];
    }
  }

  return rerankChunks(input.studentAnswer, explanationChunks, {
    limit: 1,
    similarities: input.similarities,
  });
}

/**
 * Retriever C: returns bridge chunks only if the student has mastered the source concept.
 */
export function retrieveMasteredBridges(
  input: RetrievalInput,
  chunks: RagChunk[]
): RankedChunk[] {
  const mastered = new Set(input.masteredConceptIds ?? []);
  const conceptChunks = chunksForConcept(chunks, input.conceptId);
  const bridgeChunks = chunksByLayer(conceptChunks, ["bridge"]).filter((chunk) =>
    chunk.metadata.bridge_concepts.some((conceptId) => mastered.has(conceptId))
  );

  return rerankChunks(input.studentAnswer, bridgeChunks, {
    preferredLayerTypes: ["bridge"],
    limit: 2,
    similarities: input.similarities,
  });
}

export function retrieveForVivaResponse(
  input: RetrievalInput,
  chunks: RagChunk[]
): RetrievalResult {
  const misconceptionAndRubric = retrieveMisconceptionAndRubric(input, chunks);
  const styleExplanation = retrieveStyleExplanation(input, chunks);
  const bridges = retrieveMasteredBridges(input, chunks);

  const combined = uniqueRankedChunks([
    ...misconceptionAndRubric,
    ...styleExplanation,
    ...bridges,
  ]).sort((a, b) => b.score - a.score);

  return {
    misconceptionAndRubric,
    styleExplanation,
    bridges,
    combined,
  };
}
