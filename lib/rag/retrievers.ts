/**
 * retrievers.ts
 * -------------
 * Local, deterministic retrievers for the first RAG milestone.
 *
 * These functions search over in-memory chunks produced by chunker.ts.
 * Later, the internals can be replaced with Supabase pgvector, but the
 * calling shape should stay similar.
 */

import type { RagChunk } from "../schemas/chunkSchema";
import { rerankChunks, type RankedChunk } from "./reranker";

export type RetrievalInput = {
  conceptId: string;
  studentAnswer: string;
  thinkingStyle?: string;
  masteredConceptIds?: string[];
};

export type RetrievalResult = {
  misconceptionAndRubric: RankedChunk[];
  styleExplanation: RankedChunk[];
  bridges: RankedChunk[];
  combined: RankedChunk[];
};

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
    const exact = explanationChunks.find(
      (chunk) => chunk.metadata.thinking_style_tag === input.thinkingStyle
    );

    if (exact) {
      return [
        {
          chunk: exact,
          score: 10 + exact.metadata.pedagogical_weight,
          matchedTerms: [input.thinkingStyle],
        },
      ];
    }
  }

  return rerankChunks(input.studentAnswer, explanationChunks, {
    limit: 1,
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
