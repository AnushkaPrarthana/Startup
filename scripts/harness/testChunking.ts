/**
 * testChunking.ts
 * ----------------
 * End-to-end test script for the concept schema + chunker pipeline.
 *
 * What it does:
 *   1. Reads gradient_descent.json from disk.
 *   2. Parses and validates it against ConceptSchema.
 *   3. Runs the chunker to produce RAG-ready chunks.
 *   4. Prints a summary: total chunks, counts by layer, chunk IDs, previews.
 *
 * Run with:
 *   npx tsx scripts/testChunking.ts
 *   — or —
 *   npm run test:chunking
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { ConceptSchema } from "../../packages/shared-types/conceptSchema";
import { chunkConcept } from "../../server/services/rag/chunker.service";
import type { RagChunk } from "../../packages/shared-types/chunkSchema";

// ─── Helpers ──────────────────────────────────────────────────────

/** Truncate long strings for preview display. */
function truncate(text: string, maxLength: number = 200): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "…";
}

/** Pretty divider for terminal output. */
function divider(label?: string): void {
  if (label) {
    console.log(`\n${"─".repeat(3)} ${label} ${"─".repeat(50 - label.length)}`);
  } else {
    console.log("─".repeat(60));
  }
}

// ─── Main ─────────────────────────────────────────────────────────

function main(): void {
  // 1. Read the concept JSON file
  const filePath = resolve(__dirname, "../../content/concepts/gradient_descent.json");

  divider("Step 1: Reading concept file");
  console.log(`Path: ${filePath}`);

  let rawJson: string;
  try {
    rawJson = readFileSync(filePath, "utf-8");
    console.log(`✓ File read successfully (${rawJson.length} characters)`);
  } catch (error: unknown) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      console.error(`✗ File not found: ${filePath}`);
      console.error(`  Make sure gradient_descent.json exists in content/concepts/`);
    } else {
      console.error(`✗ Failed to read file: ${err.message}`);
    }
    process.exit(1);
  }

  // 2. Parse JSON
  divider("Step 2: Parsing JSON");

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
    console.log("✓ Valid JSON");
  } catch (error: unknown) {
    const err = error as SyntaxError;
    console.error(`✗ Invalid JSON: ${err.message}`);
    process.exit(1);
  }

  // 3. Validate against ConceptSchema
  divider("Step 3: Validating against ConceptSchema");

  const validationResult = ConceptSchema.safeParse(parsed);

  if (!validationResult.success) {
    console.error("✗ Schema validation failed:\n");
    for (const issue of validationResult.error.issues) {
      console.error(`  → ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }

  const concept = validationResult.data;
  console.log(`✓ Schema valid`);
  console.log(`  Concept: ${concept.name}`);
  console.log(`  ID:      ${concept.concept_id}`);
  console.log(`  Cluster: ${concept.cluster}`);
  console.log(`  Difficulty: ${concept.difficulty}`);

  // 4. Run the chunker
  divider("Step 4: Chunking concept");

  let chunks: RagChunk[];
  try {
    chunks = chunkConcept(concept);
    console.log(`✓ Chunking complete — ${chunks.length} chunks created`);
  } catch (error: unknown) {
    const err = error as Error;
    console.error(`✗ Chunking failed:\n${err.message}`);
    process.exit(1);
  }

  // 5. Summary: counts by layer type
  divider("Step 5: Chunk summary by layer");

  const countsByLayer: Record<string, number> = {};
  for (const chunk of chunks) {
    countsByLayer[chunk.layer_type] = (countsByLayer[chunk.layer_type] || 0) + 1;
  }

  // Print in a nice table format
  const layerOrder = [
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
  ];

  console.log("");
  console.log("  Layer Type             Count");
  console.log("  ─────────────────────  ─────");
  for (const layer of layerOrder) {
    const count = countsByLayer[layer] || 0;
    if (count > 0) {
      console.log(`  ${layer.padEnd(23)} ${count}`);
    }
  }
  console.log(`  ${"─".repeat(23)}  ─────`);
  console.log(`  ${"TOTAL".padEnd(23)} ${chunks.length}`);

  // 6. List all chunk IDs
  divider("Step 6: All chunk IDs");

  console.log("");
  for (let i = 0; i < chunks.length; i++) {
    console.log(`  [${String(i + 1).padStart(2)}] ${chunks[i].chunk_id}`);
  }

  // 7. Preview first 3 chunks
  divider("Step 7: Preview of first 3 chunks");

  const previewCount = Math.min(3, chunks.length);
  for (let i = 0; i < previewCount; i++) {
    const chunk = chunks[i];
    console.log("");
    console.log(`  ┌─ Chunk ${i + 1}: ${chunk.chunk_id}`);
    console.log(`  │  Layer: ${chunk.layer_type} (layer ${chunk.layer_number})`);
    console.log(`  │  Thinking style: ${chunk.metadata.thinking_style_tag}`);
    console.log(`  │  Pedagogical weight: ${chunk.metadata.pedagogical_weight}`);
    console.log(`  │  Difficulty score: ${chunk.metadata.difficulty_score}`);
    console.log(`  │`);
    console.log(`  │  Content preview:`);

    // Indent content lines for clean display
    const preview = truncate(chunk.content, 300);
    for (const line of preview.split("\n")) {
      console.log(`  │    ${line}`);
    }
    console.log(`  └${"─".repeat(55)}`);
  }

  // Done
  divider();
  console.log(`\n✓ All ${chunks.length} chunks created and validated successfully.\n`);
}

// Run
main();
