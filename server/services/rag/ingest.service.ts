/**
 * ingestConcept.ts
 * ----------------
 * Ingestion pipeline connecting local chunker to Supabase pgvector.
 *
 * Reads concept JSON, validates against ConceptSchema, chunks it,
 * generates embeddings via OpenAI, and upserts them into content_chunks.
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { ConceptSchema, type Concept } from "@/packages/shared-types/conceptSchema";
import { chunkConcept } from "@/server/services/rag/chunker.service";
import { generateEmbeddings } from "@/server/ai/clients/embedding.client";
import { supabaseAdmin } from "@/server/db/supabase";

interface IngestionResult {
  conceptId: string;
  chunksIngested: number;
}

/**
 * Ingest a pre-validated Concept object into the database.
 * Generates embeddings for each chunk's content and upserts them.
 */
export async function ingestConcept(concept: Concept): Promise<IngestionResult> {
  const chunks = chunkConcept(concept);
  console.log(`\n[Ingestion] Starting ingestion for concept "${concept.name}" (${concept.concept_id})`);
  console.log(`[Ingestion] Chunker generated ${chunks.length} chunks.`);

  // ── Batch all embeddings in a single API call ────────────────────────────
  // Previously: N sequential calls with 1-second delays between each.
  // Now: 1 call returning all N embeddings. Fallback to sequential if it fails.
  console.log(`[Ingestion] Batch-embedding ${chunks.length} chunks in a single API call...`);
  const embeddings = await generateEmbeddings(chunks.map((c) => c.content));
  console.log(`[Ingestion] Received ${embeddings.length} embeddings.`);

  let ingestedCount = 0;

  // ── Upsert each chunk with its pre-computed embedding ───────────────────
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const embedding = embeddings[i];

    console.log(
      `[Ingestion] [${i + 1}/${chunks.length}] Upserting chunk "${chunk.chunk_id}" (Layer ${chunk.layer_number}: ${chunk.layer_type})...`
    );

    try {
      const dbRow = {
        concept_id: chunk.concept_id,
        chunk_id: chunk.chunk_id,
        layer_type: chunk.layer_type,
        layer_number: chunk.layer_number,
        content: chunk.content,
        embedding: embedding,
        metadata: chunk.metadata,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabaseAdmin
        .from("content_chunks")
        .upsert(dbRow, { onConflict: "chunk_id" });

      if (error) {
        throw new Error(`Supabase upsert error: ${error.message}`);
      }

      ingestedCount++;
    } catch (error) {
      console.error(`[Ingestion] Failed to upsert chunk "${chunk.chunk_id}":`, error);
      throw error;
    }
  }

  console.log(`[Ingestion] Successfully ingested ${ingestedCount} chunks for "${concept.name}".`);
  return {
    conceptId: concept.concept_id,
    chunksIngested: ingestedCount,
  };
}

/**
 * Reads a concept JSON file from disk by conceptId, validates it, and ingests it.
 */
export async function ingestConceptFromFile(conceptId: string): Promise<IngestionResult> {
  const CONCEPTS_DIR = resolve(process.cwd(), "content/concepts");
  const filePath = resolve(CONCEPTS_DIR, `${conceptId}.json`);

  if (!existsSync(filePath)) {
    throw new Error(`Concept JSON file not found at: ${filePath}`);
  }

  const raw = readFileSync(filePath, "utf-8");
  if (!raw.trim()) {
    throw new Error(`Concept JSON file is empty: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Failed to parse concept JSON for ${conceptId}: ${err instanceof Error ? err.message : String(err)}`);
  }

  const result = ConceptSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  → ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Concept validation failed for "${conceptId}":\n${issues}`);
  }

  return ingestConcept(result.data);
}
