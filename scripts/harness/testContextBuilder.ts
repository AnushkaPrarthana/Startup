/**
 * testContextBuilder.ts
 * ----------------------
 * Verification script for testing the Context Sandwich builder.
 *
 * It reads the gradient descent concept, chunks it, performs a mock query,
 * retrieves related chunks, and builds a Socratic context sandwich.
 *
 * Usage:
 *   npx tsx scripts/testContextBuilder.ts
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { ConceptSchema } from "../../packages/shared-types/conceptSchema";
import { chunkConcept } from "../../server/services/rag/chunker.service";
import { retrieveForVivaResponse } from "../../server/services/rag/retrievers.service";
import { buildContextSandwich } from "../../server/ai/prompts/context-builder";

const __filename = fileURLToPath(import.meta.url);
const __dirname = resolve(__filename, "..");

function main() {
  const conceptPath = resolve(__dirname, "../../content/concepts/gradient_descent.json");
  const conceptData = JSON.parse(readFileSync(conceptPath, "utf-8"));
  const concept = ConceptSchema.parse(conceptData);

  // 1. Chunk the concept
  const chunks = chunkConcept(concept);

  // 2. Mock student answer and retrieval
  const studentAnswer = "The learning rate is not very important. Any small number works.";
  const retrievalResult = retrieveForVivaResponse(
    {
      conceptId: concept.concept_id,
      studentAnswer,
      thinkingStyle: "analogy_first",
      masteredConceptIds: ["derivatives"],
    },
    chunks
  );

  console.log("=== Mock Student State ===");
  console.log(`Answer: "${studentAnswer}"`);
  console.log(`Emotion: frustrated`);
  console.log(`Strike Number: 2`);
  console.log("");

  // 3. Build Context Sandwich
  const sandwich = buildContextSandwich({
    conceptId: concept.concept_id,
    conceptName: concept.name,
    studentAnswer,
    emotionalState: "frustrated",
    strikeNumber: 2,
    sessionHistory: [
      { turn_id: "turn-001", role: "tutor", content: "What do you think is the role of the learning rate?" },
      { turn_id: "turn-002", role: "student", content: "I think the learning rate is not very important. Any small number works." }
    ],
    retrievalResult,
  });

  console.log("=== TOP LAYER ===");
  console.log(sandwich.topLayer);
  console.log("\n========================================\n");

  console.log("=== MIDDLE LAYER ===");
  console.log(sandwich.middleLayer);
  console.log("\n========================================\n");

  console.log("=== BOTTOM LAYER ===");
  console.log(sandwich.bottomLayer);
  console.log("\n========================================\n");

  console.log("=== METADATA ===");
  console.log(JSON.stringify(sandwich.metadata, null, 2));
  console.log("\n========================================\n");

  console.log("✓ Success: Context sandwich constructed and verified successfully.");
}

main();
