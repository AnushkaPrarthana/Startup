/**
 * testRetrieval.ts
 * ----------------
 * Terminal test for local RAG retrieval.
 *
 * This proves the second RAG milestone:
 * concept JSON -> validated concept -> chunks -> local retrieval -> ranked chunks.
 *
 * Run:
 *   npm run test:retrieval
 *   npm run test:retrieval -- "learning rate does not matter"
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { ConceptSchema } from "../lib/schemas/conceptSchema";
import { chunkConcept } from "../lib/rag/chunker";
import { retrieveForVivaResponse } from "../lib/rag/retrievers";
import type { RagChunk } from "../lib/schemas/chunkSchema";

type RankedGroup = ReturnType<typeof retrieveForVivaResponse>["combined"];

function divider(label: string): void {
  console.log(`\n--- ${label} ${"-".repeat(Math.max(0, 60 - label.length))}`);
}

function preview(text: string, maxLength = 420): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

function loadGradientDescentChunks(): RagChunk[] {
  const filePath = resolve(__dirname, "../content/concepts/gradient_descent.json");
  const rawJson = readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(rawJson);
  const concept = ConceptSchema.parse(parsed);
  return chunkConcept(concept);
}

function printRankedGroup(title: string, ranked: RankedGroup): void {
  divider(title);

  if (ranked.length === 0) {
    console.log("No chunks retrieved.");
    return;
  }

  ranked.forEach((item, index) => {
    console.log(`[${index + 1}] ${item.chunk.chunk_id}`);
    console.log(`    layer: ${item.chunk.layer_type}`);
    console.log(`    score: ${item.score.toFixed(2)}`);
    console.log(`    matched terms: ${item.matchedTerms.join(", ") || "none"}`);
    console.log(`    preview: ${preview(item.chunk.content).replace(/\n/g, " ")}`);
    console.log("");
  });
}

function main(): void {
  const queryFromCli = process.argv.slice(2).join(" ").trim();
  const studentAnswer =
    queryFromCli ||
    "I think the learning rate is not very important. Any small value should work fine.";

  const chunks = loadGradientDescentChunks();

  const result = retrieveForVivaResponse(
    {
      conceptId: "gradient_descent",
      studentAnswer,
      thinkingStyle: "analogy_first",
      masteredConceptIds: ["derivatives", "loss_functions"],
    },
    chunks
  );

  divider("Retrieval Test Input");
  console.log(`Student answer: ${studentAnswer}`);
  console.log(`Chunks available: ${chunks.length}`);

  printRankedGroup("Retriever A: Misconception + Rubric", result.misconceptionAndRubric);
  printRankedGroup("Retriever B: Style Explanation", result.styleExplanation);
  printRankedGroup("Retriever C: Mastered Bridges", result.bridges);
  printRankedGroup("Combined Context Candidates", result.combined);

  const topChunk = result.combined[0]?.chunk.chunk_id ?? "none";
  divider("Summary");
  console.log(`Top chunk: ${topChunk}`);
  console.log("Retrieval pipeline completed successfully.");
}

main();
