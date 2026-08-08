// ─────────────────────────────────────────────────────────────────────────────
// scripts/testDeepDiveRouter.ts
//
// Verifies deep-dive router logic: mapping diagnosed archetypes to recommended styles
// and resolving correct text explanations and flowcharts.
// ─────────────────────────────────────────────────────────────────────────────

import { getRecommendedStyle, getDeepDiveForConcept } from '../../server/services/deep-dive/deep-dive-router.service';

function runTests() {
  console.log('=== RUNNING DEEP DIVE ROUTER UNIT TESTS ===\n');

  let passed = 0;
  let failed = 0;

  function assert(name: string, condition: boolean) {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name}`);
      failed++;
    }
  }

  // 1. Test getRecommendedStyle mappings
  assert('analogy archetype maps to analogy_first', getRecommendedStyle('analogy') === 'analogy_first');
  assert('trial_error archetype maps to analogy_first', getRecommendedStyle('trial_error') === 'analogy_first');
  assert('systems archetype maps to analogy_first', getRecommendedStyle('systems') === 'analogy_first');
  assert('math archetype maps to math_first', getRecommendedStyle('math') === 'math_first');
  assert('code archetype maps to math_first', getRecommendedStyle('code') === 'math_first');
  assert('unknown archetype defaults to analogy_first', getRecommendedStyle('stranger') === 'analogy_first');

  // 2. Test getDeepDiveForConcept content resolution
  const analogyRes = getDeepDiveForConcept('gradient_descent', 'analogy_first');
  assert('resolves correct title for analogy_first', analogyRes.title.includes('Hiker'));
  assert('contains hiker analogy prose content', analogyRes.content.includes('mountain'));
  assert('contains mountain flowchart diagram', analogyRes.flowchart_mermaid.toLowerCase().includes('valley'));

  const mathRes = getDeepDiveForConcept('gradient_descent', 'math_first');
  assert('resolves correct title for math_first', mathRes.title.includes('Mathematical'));
  assert('contains derivative gradient prose content', mathRes.content.includes('\\theta'));
  assert('contains parameter update flowchart diagram', mathRes.flowchart_mermaid.toLowerCase().includes('converged'));

  // 3. Test fallback resolution
  const fallbackRes = getDeepDiveForConcept('nonexistent_concept', 'analogy_first');
  assert('fallback sets title gracefully', fallbackRes.title.includes('nonexistent concept'));
  assert('fallback sets warning content', fallbackRes.content.includes('added soon'));
  assert('fallback has empty flowchart', fallbackRes.flowchart_mermaid === '');

  console.log(`\n=== TESTS COMPLETED. PASSED: ${passed}, FAILED: ${failed} ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
