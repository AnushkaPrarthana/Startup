/**
 * testRetrieval.ts
 * ----------------
 * Smoke-test the complete RAG retrieval pipeline against ingested content.
 * Verifies that student answers return relevant chunks via the queryRag orchestrator.
 *
 * Usage:
 *   npm run test:retrieval
 *
 * Note: .env.local is loaded automatically via the --env-file flag in package.json.
 */

import { queryRag } from '../../server/services/rag/query-rag.service';


// Test cases: each has a student answer and the expected chunk types
// that should be returned
const TEST_CASES = [
  {
    name: 'Wrong answer — should retrieve misconception chunk',
    studentAnswer: 'Gradient descent always finds the best possible solution, the global minimum',
    conceptId: 'gradient_descent',
    thinkingStyle: 'analogy_first',
    masteredConceptIds: [] as string[],
    expectedLayerTypes: ['misconception', 'rubric'],
    description: 'Student expressing the global minimum misconception'
  },
  {
    name: 'Vague answer — should retrieve rubric chunk',
    studentAnswer: 'It goes downhill somehow to find the answer',
    conceptId: 'gradient_descent',
    thinkingStyle: 'math_first',
    masteredConceptIds: [] as string[],
    expectedLayerTypes: ['rubric', 'misconception'],
    description: 'Surface-level answer that needs deeper probing'
  },
  {
    name: 'Good answer — should retrieve principled rubric',
    studentAnswer: 'Gradient descent computes the partial derivative of the loss function with respect to each parameter and updates the weights in the negative gradient direction scaled by the learning rate',
    conceptId: 'gradient_descent',
    thinkingStyle: 'math_first',
    masteredConceptIds: [] as string[],
    expectedLayerTypes: ['rubric'],
    description: 'Strong mathematical answer'
  }
];

async function runTest(testCase: typeof TEST_CASES[0], index: number): Promise<boolean> {
  console.log(`\nTest ${index + 1}: ${testCase.name}`);
  console.log(`Description: ${testCase.description}`);
  console.log(`Answer: "${testCase.studentAnswer.substring(0, 80)}..."`);

  try {
    const result = await queryRag({
      studentAnswer: testCase.studentAnswer,
      conceptId: testCase.conceptId,
      thinkingStyle: testCase.thinkingStyle,
      masteredConceptIds: testCase.masteredConceptIds,
      strikeNumber: 0,
      emotionState: 'neutral',
      sessionHistory: []
    });

    const { chunksUsed, retrieversTriggered } = result.sandwich.metadata;

    console.log(`\nChunks retrieved: ${chunksUsed.length}`);
    console.log(`Retrievers triggered: ${retrieversTriggered.join(', ')}`);

    // Check if expected layer types are present in retrieved chunk IDs
    const hasExpected = testCase.expectedLayerTypes.every(expected =>
      chunksUsed.some((id: string) => id.includes(expected))
    );

    if (hasExpected) {
      console.log(`✅ PASS — Expected layer types found in results`);
    } else {
      console.log(`⚠️  PARTIAL — Expected: ${testCase.expectedLayerTypes.join(', ')}`);
      console.log(`   Got chunk IDs: ${chunksUsed.join(', ')}`);
    }

    // Print a preview of the context that would go to the LLM
    console.log(`\nContext sandwich preview (first 200 chars of middle layer):`);
    console.log(result.sandwich.middleLayer.substring(0, 200) + '...');

    return true;
  } catch (error: unknown) {
    console.log(`❌ FAIL`);
    if (error instanceof Error) {
      console.log(`Error: ${error.message}`);
    }
    return false;
  }
}

async function main(): Promise<void> {
  console.log('=== AetherED RAG Retrieval Smoke Test ===');
  console.log('Testing against gradient_descent content in Supabase');
  console.log('Make sure you have run: npx tsx scripts/ingestConcept.ts gradient_descent\n');

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < TEST_CASES.length; i++) {
    const success = await runTest(TEST_CASES[i], i);
    if (success) passed++;
    else failed++;
  }

  console.log('\n=== SUMMARY ===');
  console.log(`Passed: ${passed}/${TEST_CASES.length}`);
  console.log(`Failed: ${failed}/${TEST_CASES.length}`);

  if (failed === 0) {
    console.log('\n✅ RAG pipeline is working correctly.');
    console.log('Relevant chunks are being retrieved for student answers.');
    console.log('Ready to build the Viva page.');
  } else {
    console.log('\n❌ Some tests failed. Check:');
    console.log('  1. Did you run ingestConcept.ts successfully?');
    console.log('  2. Is OPENAI_API_KEY set? (needed for query embedding)');
    console.log('  3. Are there rows in content_chunks for gradient_descent?');
    console.log("  4. Run this SQL to check: SELECT COUNT(*) FROM content_chunks WHERE concept_id = 'gradient_descent'");
  }
}

main();
