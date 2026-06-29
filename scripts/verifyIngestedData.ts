/**
 * verifyIngestedData.ts
 * ---------------------
 * Script to verify that the ingested chunks exist in the Supabase table
 * and check their structure.
 *
 * Usage:
 *   npx tsx scripts/verifyIngestedData.ts
 */

import { loadEnvConfig } from "@next/env";

// Load environment variables from .env.local
loadEnvConfig(process.cwd());

async function main(): Promise<void> {
  console.log("[Verify] Initializing Supabase client...");
  
  // Dynamically import client so env vars are fully loaded
  const { supabaseAdmin } = await import("../lib/db/supabaseClient");

  console.log("[Verify] Querying content_chunks table...");
  const { data, error, count } = await supabaseAdmin
    .from("content_chunks")
    .select("chunk_id, layer_type, layer_number, concept_id", { count: "exact" });

  if (error) {
    console.error("Error fetching content chunks:", error.message);
    process.exit(1);
  }

  console.log("\n==================================================");
  console.log(`📊 DATABASE STATUS:`);
  console.log(`  • Total Chunks in DB: ${count}`);
  console.log("==================================================");

  if (data && data.length > 0) {
    console.log("\nSample of ingested chunks:");
    const samples = data.slice(0, 5);
    samples.forEach((row) => {
      console.log(`  • ID: ${row.chunk_id.padEnd(55)} | Layer ${row.layer_number} (${row.layer_type})`);
    });
    
    console.log("\nLayer distribution:");
    const layers: Record<string, number> = {};
    data.forEach((row) => {
      layers[row.layer_type] = (layers[row.layer_type] || 0) + 1;
    });
    Object.entries(layers).forEach(([layerType, count]) => {
      console.log(`  • ${layerType.padEnd(20)}: ${count} chunk(s)`);
    });
  } else {
    console.log("⚠️ No chunks found in the database.");
  }
  
  console.log("\n✓ Database verification complete.");
}

main().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
