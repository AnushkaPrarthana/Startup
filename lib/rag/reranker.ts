/**
 * reranker.ts
 * -----------
 * Small, local reranker for RAG chunks.
 *
 * This is intentionally NOT an embedding/vector reranker yet.
 * It gives us a deterministic, beginner-readable way to test whether
 * chunks contain the right signals before we add Supabase pgvector.
 */

import type { RagChunk } from "../schemas/chunkSchema";

export type RankedChunk = {
  chunk: RagChunk;
  score: number;
  matchedTerms: string[];
};

export type RerankOptions = {
  preferredLayerTypes?: string[];
  preferredThinkingStyle?: string;
  limit?: number;
};

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "do", "does",
  "for", "from", "had", "has", "have", "how", "i", "if", "in", "is", "it",
  "its", "just", "me", "my", "of", "on", "or", "so", "that", "the", "their",
  "this", "to", "what", "when", "where", "why", "will", "with", "you", "your",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\s]/g, " ")
    .split(/\s+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 3 && !STOP_WORDS.has(term));
}

function uniqueTerms(terms: string[]): string[] {
  return Array.from(new Set(terms));
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;

  let count = 0;
  let startIndex = 0;

  while (true) {
    const foundIndex = haystack.indexOf(needle, startIndex);
    if (foundIndex === -1) break;
    count += 1;
    startIndex = foundIndex + needle.length;
  }

  return count;
}

function scoreChunk(queryTerms: string[], chunk: RagChunk, options: RerankOptions): RankedChunk {
  const content = chunk.content.toLowerCase();
  const chunkId = chunk.chunk_id.toLowerCase();
  const matchedTerms: string[] = [];

  let score = 0;

  for (const term of queryTerms) {
    const contentHits = countOccurrences(content, term);
    const idHits = countOccurrences(chunkId, term);

    if (contentHits > 0 || idHits > 0) {
      matchedTerms.push(term);
    }

    score += contentHits;
    score += idHits * 2;
  }

  score += chunk.metadata.pedagogical_weight * 1.5;

  if (options.preferredLayerTypes?.includes(chunk.layer_type)) {
    score += 3;
  }

  if (
    options.preferredThinkingStyle &&
    chunk.metadata.thinking_style_tag === options.preferredThinkingStyle
  ) {
    score += 2;
  }

  return {
    chunk,
    score,
    matchedTerms: uniqueTerms(matchedTerms),
  };
}

export function rerankChunks(
  query: string,
  chunks: RagChunk[],
  options: RerankOptions = {}
): RankedChunk[] {
  const queryTerms = uniqueTerms(tokenize(query));
  const limit = options.limit ?? 5;

  if (queryTerms.length === 0) {
    return chunks
      .map((chunk) => ({
        chunk,
        score: chunk.metadata.pedagogical_weight,
        matchedTerms: [],
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  return chunks
    .map((chunk) => scoreChunk(queryTerms, chunk, options))
    .filter((ranked) => ranked.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
