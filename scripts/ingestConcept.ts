/**
 * ingestConcept.ts
 * ----------------
 * CLI script to ingest a concept JSON file from content/concepts/ into Supabase.
 * Loads environment variables from .env.local before initializing clients.
 *
 * Usage:
 *   npx tsx scripts/ingestConcept.ts <concept_id>
 * Example:
 *   npx tsx scripts/ingestConcept.ts gradient_descent
 */

import { loadEnvConfig } from "@next/env";

// Load environment variables from .env.local
loadEnvConfig(process.cwd());
console.log(`[Env] Loaded environment variables.`);

async function main(): Promise<void> {
    const conceptId = process.argv[2];

    if (!conceptId) {
        console.error("Error: Please provide a concept ID.");
        console.error("Usage: npx tsx scripts/ingestConcept.ts <concept_id>");
        console.error("Example: npx tsx scripts/ingestConcept.ts gradient_descent");
        process.exit(1);
    }

    console.log(`[Script] Initializing ingestion for concept: "${conceptId}"...`);

    // Dynamically import ingestConceptFromFile so env vars are fully loaded first
    const { ingestConceptFromFile } = await import("../lib/rag/ingestConcept");

    try {
        const result = await ingestConceptFromFile(conceptId);
        console.log("\n==================================================");
        console.log("🎉 INGESTION SUCCESSFUL!");
        console.log(`  • Concept:         ${result.conceptId}`);
        console.log(`  • Chunks Ingested: ${result.chunksIngested}`);
        console.log("==================================================");
    } catch (error) {
        console.error("\n❌ INGESTION FAILED!");
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    }
}

main().catch((err) => {
    console.error("Unhandled error:", err);
    process.exit(1);
});
