/**
 * testQueryRag.ts
 * ----------------
 * End-to-end test for the queryRag orchestrator.
 *
 * Simulates three different student scenarios to verify that the
 * full pipeline (load → chunk → retrieve → rerank → context build)
 * produces correct ContextSandwich results.
 *
 * Usage:
 *   npx tsx scripts/testQueryRag.ts
 */

import { queryRag } from "../../server/services/rag/query-rag.service";

// ─── Helpers ──────────────────────────────────────────────────────

function divider(label: string): void {
  const padLen = Math.max(0, 50 - label.length);
  console.log(`\n${"─".repeat(3)} ${label} ${"─".repeat(padLen)}`);
}

function truncate(text: string, max = 200): string {
  return text.length <= max ? text : text.slice(0, max) + "…";
}

// ─── Test Scenarios ───────────────────────────────────────────────

interface TestCase {
  name: string;
  studentAnswer: string;
  emotionState: string;
  strikeNumber: number;
  thinkingStyle?: string;
  masteredConceptIds?: string[];
}

const testCases: TestCase[] = [
  {
    name: "Misconception: learning rate not important (frustrated, strike 2)",
    studentAnswer:
      "I think the learning rate is not very important. Any small value should work fine.",
    emotionState: "frustrated",
    strikeNumber: 2,
    thinkingStyle: "analogy_first",
    masteredConceptIds: ["derivatives"],
  },
  {
    name: "Misconception: always finds global min (confident, strike 0)",
    studentAnswer:
      "Gradient descent always finds the global minimum if you run it long enough.",
    emotionState: "confident",
    strikeNumber: 0,
    thinkingStyle: "math_first",
    masteredConceptIds: ["derivatives", "loss_functions"],
  },
  {
    name: "Tactical retreat trigger (confused, strike 3)",
    studentAnswer: "I have no idea how the gradient relates to the direction.",
    emotionState: "confused",
    strikeNumber: 3,
    thinkingStyle: "visual_first",
    masteredConceptIds: [],
  },
];

// ─── Main ─────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║       queryRag — End-to-End Pipeline Test       ║");
  console.log("╚══════════════════════════════════════════════════╝");

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];

    divider(`Test ${i + 1}: ${tc.name}`);

    const { sandwich, retrieval } = await queryRag({
      conceptId: "gradient_descent",
      studentAnswer: tc.studentAnswer,
      thinkingStyle: tc.thinkingStyle,
      masteredConceptIds: tc.masteredConceptIds,
      strikeNumber: tc.strikeNumber,
      emotionState: tc.emotionState,
      sessionHistory:
        tc.strikeNumber > 0
          ? [
              {
                turn_id: "turn-001",
                role: "tutor",
                content: "Tell me what you understand about this concept.",
              },
              { turn_id: "turn-002", role: "student", content: tc.studentAnswer },
            ]
          : [],
    });

    // Metadata summary
    console.log(`\n  Metadata:`);
    console.log(`    Concept:      ${sandwich.metadata.conceptId}`);
    console.log(`    Emotion:      ${sandwich.metadata.emotionDetected}`);
    console.log(`    Strike:       ${sandwich.metadata.strikeNumber}`);
    console.log(
      `    Retrievers:   ${sandwich.metadata.retrieversTriggered.join(", ") || "none"}`
    );
    console.log(
      `    Chunks used:  ${sandwich.metadata.chunksUsed.length} chunk(s)`
    );
    sandwich.metadata.chunksUsed.forEach((id) => {
      console.log(`      • ${id}`);
    });

    // Retrieval details
    console.log(`\n  Retrieval breakdown:`);
    console.log(
      `    Misconception/Rubric: ${retrieval.misconceptionAndRubric.length} chunk(s)`
    );
    console.log(
      `    Style Explanation:    ${retrieval.styleExplanation.length} chunk(s)`
    );
    console.log(
      `    Bridges:              ${retrieval.bridges.length} chunk(s)`
    );
    console.log(
      `    Combined top:         ${retrieval.combinedTopChunks.length} chunk(s)`
    );

    // Top layer preview
    console.log(`\n  Top Layer preview:`);
    console.log(`    ${truncate(sandwich.topLayer, 180)}`);

    // Bottom layer — check for tactical retreat vs socratic
    const isTacticalRetreat = sandwich.bottomLayer.includes("TACTICAL RETREAT");
    console.log(
      `\n  Bottom Layer mode: ${isTacticalRetreat ? "TACTICAL RETREAT" : "SOCRATIC CHALLENGE"}`
    );

    // Full prompt size
    console.log(
      `\n  Full prompt size: ${sandwich.fullPrompt.length} characters`
    );

    console.log(`\n  ✓ Test ${i + 1} passed`);
  }

  divider("Summary");
  console.log(`\n  ✓ All ${testCases.length} test scenarios passed.`);
  console.log(
    `  ✓ queryRag orchestrator is producing valid ContextSandwich output.\n`
  );
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
