/**
 * reranker.ts
 * -----------
 * Post-retrieval reranker for RAG chunks.
 *
 * Supports two scoring modes selected automatically per-chunk:
 *
 * HYBRID MODE (when pgvector `similarities` map is provided via RerankOptions):
 *   pgvector cosine similarity is the primary signal (55% weight).
 *   Metadata boosts account for 45%. Keyword hits are a tiny tiebreaker (≤5%).
 *
 *   Score = similarity × 0.55   ← how semantically close is this chunk?
 *         + pedagogical × 0.30  ← how important is this chunk pedagogically?
 *         + layer_bonus (0.10)  ← is it a preferred layer type?
 *         + style_bonus (0.05)  ← does it match the student's thinking style?
 *         + keyword_tiebreaker  ← capped at 0.05 — prevents ties, nothing more
 *
 * FALLBACK MODE (no similarities — disk/local path, dev scripts):
 *   Metadata-only scoring. Used when chunks come from disk rather than Supabase.
 *
 *   Score = pedagogical × 5 + layer_bonus(3) + style_bonus(2) + keyword_cap(2)
 *
 * Mode is selected per-chunk: if chunk_id is in the `similarities` map →
 * hybrid mode; otherwise → fallback mode. Mixed pools are handled correctly.
 */

import type { RagChunk } from "@/packages/shared-types/chunkSchema";

export type RankedChunk = {
  chunk: RagChunk;
  score: number;
  matchedTerms: string[];
};

export type RerankOptions = {
  preferredLayerTypes?: string[];
  preferredThinkingStyle?: string;
  limit?: number;
  /**
   * Map of chunk_id → pgvector cosine similarity score (0–1).
   * Populated by queryRag when chunks come from Supabase match_content_chunks RPC.
   * When absent for a given chunk, fallback scoring is used for that chunk.
   */
  similarities?: Map<string, number>;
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

function scoreChunk(
  queryTerms: string[],
  chunk: RagChunk,
  options: RerankOptions
): RankedChunk {
  const content = chunk.content.toLowerCase();
  const chunkId = chunk.chunk_id.toLowerCase();
  const matchedTerms: string[] = [];

  // ── Keyword analysis (shared by both modes) ───────────────────────────────
  // Computed first so both branches can use it.
  let rawKeywordScore = 0;
  for (const term of queryTerms) {
    const contentHits = countOccurrences(content, term);
    const idHits = countOccurrences(chunkId, term);
    if (contentHits > 0 || idHits > 0) matchedTerms.push(term);
    rawKeywordScore += contentHits * 0.2 + idHits * 0.3;
  }

  const similarity = options.similarities?.get(chunk.chunk_id);
  let score: number;

  if (similarity !== undefined) {
    // ── HYBRID MODE ───────────────────────────────────────────────────────────
    // pgvector already ensured semantic relevance. Our job is fine-grained
    // prioritisation within the candidate set using pedagogical metadata.
    score = similarity * 0.55
          + chunk.metadata.pedagogical_weight * 0.30;

    if (options.preferredLayerTypes?.includes(chunk.layer_type)) {
      score += 0.10;
    }
    if (
      options.preferredThinkingStyle &&
      chunk.metadata.thinking_style_tag === options.preferredThinkingStyle
    ) {
      score += 0.05;
    }

    // Keyword is only a micro-tiebreaker in hybrid mode
    score += Math.min(rawKeywordScore * 0.01, 0.05);
  } else {
    // ── FALLBACK MODE (no pgvector — disk/local path) ─────────────────────────
    // pedagogical_weight × 5 is the primary signal when we have no semantic score.
    score = chunk.metadata.pedagogical_weight * 5;

    if (options.preferredLayerTypes?.includes(chunk.layer_type)) {
      score += 3;
    }
    if (
      options.preferredThinkingStyle &&
      chunk.metadata.thinking_style_tag === options.preferredThinkingStyle
    ) {
      score += 2;
    }

    // Keyword is a meaningful signal in fallback mode — cap at 2 pts
    score += Math.min(rawKeywordScore, 2);
  }

  return { chunk, score, matchedTerms: uniqueTerms(matchedTerms) };
}

export function rerankChunks(
  query: string,
  chunks: RagChunk[],
  options: RerankOptions = {}
): RankedChunk[] {
  const queryTerms = uniqueTerms(tokenize(query));
  const limit = options.limit ?? 5;

  // Score all chunks. pedagogical_weight ensures non-zero base scores even
  // without keyword matches, so no filtering step needed.
  return chunks
    .map((chunk) => scoreChunk(queryTerms, chunk, options))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
