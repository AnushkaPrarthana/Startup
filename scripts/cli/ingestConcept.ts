import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

// NOTE: ingestConceptFromFile is loaded via dynamic import inside main() below.
// Static imports are hoisted and evaluated BEFORE dotenv.config() runs,
// which means server/db/supabase.ts would read env vars before they are set.
// Dynamic import defers module evaluation until after dotenv has populated process.env.

async function main() {
  // Step 1: Get concept ID from command line argument
  const conceptId = process.argv[2]
  if (!conceptId) {
    console.error('Usage: npx tsx scripts/ingestConcept.ts <concept_id>')
    console.error('Example: npx tsx scripts/ingestConcept.ts gradient_descent')
    process.exit(1)
  }

  // Step 2: Run ingestion
  // ingestConceptFromFile handles file reading, JSON parsing, Zod schema validation,
  // embedding generation, and Supabase upsert — all in one call.
  //
  // Dynamic import here — AFTER dotenv.config() — so server/db/supabase.ts
  // reads env vars that are now set in process.env.
  const { ingestConceptFromFile } = await import('../../server/services/rag/ingest.service')

  console.log(`Starting ingestion for concept: ${conceptId}`)
  console.log('This will:')
  console.log('  1. Validate the concept JSON against ConceptSchema')
  console.log('  2. Chunk it into 10-layer RAG pieces')
  console.log('  3. Generate OpenAI embeddings for each chunk')
  console.log('  4. Upsert all chunks into content_chunks table')
  console.log('')

  const startTime = Date.now()

  try {
    await ingestConceptFromFile(conceptId)
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
    console.log('')
    console.log(`✅ Ingestion complete in ${elapsed}s`)
    console.log(`Concept "${conceptId}" is now in your vector database.`)
    console.log('Next step: run npx tsx scripts/testRetrieval.ts to verify chunks are retrievable.')
  } catch (error: unknown) {
    console.error('')
    console.error('❌ Ingestion failed:')
    if (error instanceof Error) {
      console.error(error.message)
      if (error.message.includes('validation')) {
        console.error('')
        console.error('The concept JSON failed schema validation.')
        console.error('Check that all 10 layers are present and correctly structured.')
      }
      if (error.message.includes('embedding')) {
        console.error('')
        console.error('Embedding generation failed.')
        console.error('Check that OPENAI_API_KEY is set correctly in .env.local')
      }
      if (error.message.includes('supabase') || error.message.includes('insert')) {
        console.error('')
        console.error('Database insert failed.')
        console.error('Check that:')
        console.error('  - SUPABASE_SERVICE_ROLE_KEY is correct in .env.local')
        console.error('  - Migration 002 has been run (content_chunks table exists)')
        console.error('  - pgvector extension is enabled')
      }
    } else {
      console.error(error)
    }
    process.exit(1)
  }
}

main()
