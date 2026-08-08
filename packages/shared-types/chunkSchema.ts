/**
 * chunkSchema.ts
 * ---------------
 * Zod schema for a single RAG-ready chunk produced by the chunker.
 *
 * Each chunk is a self-contained piece of content that will eventually be
 * embedded into a vector store. The metadata travels with the chunk so
 * the retriever can filter and re-rank without a second database lookup.
 */

import { z } from "zod";
import { TrustLevelEnum } from "./conceptSchema";

// ─── Layer Type Enum ──────────────────────────────────────────────

/** Every chunk belongs to exactly one of the 10 content layers. */
export const LayerTypeEnum = z.enum([
  "core",
  "explanation",
  "misconception",
  "viva_question",
  "scoring_rubric",
  "cognitive_anchor",
  "bridge",
  "practical_challenge",
  "visual_trigger",
  "professor_notes",
]);

// ─── Chunk Metadata ───────────────────────────────────────────────

export const ChunkMetadataSchema = z.object({
  /** 0-1 score indicating content complexity. */
  difficulty_score: z.number().min(0).max(1),

  /** Which thinking style this chunk is most relevant to. */
  thinking_style_tag: z.string().min(1),

  /** Concept IDs the student should know before this chunk is useful. */
  prerequisite_ids: z.array(z.string()),

  /** Concept IDs this chunk bridges to or from. */
  bridge_concepts: z.array(z.string()),

  /** Optional reference to a visual asset. */
  visual_asset_id: z.string().optional(),

  /** How much we trust this content. */
  trust_level: TrustLevelEnum,

  /** Where this content came from. */
  source: z.string().min(1),

  /** Content version string. */
  version: z.string().min(1),

  /** ISO date of last review. */
  last_reviewed: z.string().min(1),

  /**
   * The emotional register this chunk is best suited for.
   * e.g. "frustrated" → use empathetic language,
   *      "curious"    → feed the curiosity with depth.
   */
  emotional_register: z.string().min(1),

  /**
   * 0-1 weight indicating how important this chunk is for
   * the overall pedagogical flow. 1 = essential, 0 = supplementary.
   */
  pedagogical_weight: z.number().min(0).max(1),

  /** If this chunk directly addresses a specific misconception. */
  related_misconception_id: z.string().optional(),

  /** If this chunk is a viva question, what type it is. */
  question_type: z.string().optional(),
});

// ─── Full RAG Chunk Schema ────────────────────────────────────────

export const RagChunkSchema = z.object({
  /** Which concept this chunk belongs to. */
  concept_id: z.string().min(1),

  /** Deterministic, human-readable chunk identifier. */
  chunk_id: z.string().min(1),

  /** Which of the 10 content layers this chunk represents. */
  layer_type: LayerTypeEnum,

  /** Numeric layer position (1-10) matching the layer list. */
  layer_number: z.number().int().min(1).max(10),

  /** Human-readable text content ready for embedding. */
  content: z.string().min(1),

  /** Rich metadata for retrieval filtering and re-ranking. */
  metadata: ChunkMetadataSchema,
});

/** TypeScript type inferred from the Zod schema. */
export type RagChunk = z.infer<typeof RagChunkSchema>;
