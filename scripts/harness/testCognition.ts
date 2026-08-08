/**
 * testCognition.ts
 * ----------------
 * Verifies emotion and intent detection.
 * Tests multiple student scenarios and prints out the results and latency.
 *
 * Usage:
 *   npx tsx scripts/testCognition.ts
 */

import { detectEmotion } from "../../server/services/cognition/detect-emotion.service";
import { detectIntent } from "../../server/services/cognition/detect-intent.service";

interface TestScenario {
  name: string;
  studentAnswer: string;
  history?: { role: string; content: string }[];
  expectedEmotion?: string;
  expectedIntent?: string;
}

const scenarios: TestScenario[] = [
  {
    name: "Frustrated asking for help",
    studentAnswer: "This makes no sense and I keep getting errors! Why is this so hard? I cannot get it to work.",
    history: [
      { role: "tutor", content: "Try adjusting the learning rate. What value did you choose?" },
    ],
    expectedEmotion: "frustrated",
    expectedIntent: "asking_help",
  },
  {
    name: "Confused student response",
    studentAnswer: "I don't know what gradient descent is, I am not sure about this concept at all.",
    expectedEmotion: "confused",
    expectedIntent: "asking_help",
  },
  {
    name: "Curious exploration",
    studentAnswer: "That is fascinating! What if the learning rate is set to 0? Will it just stay completely still?",
    expectedEmotion: "curious",
    expectedIntent: "answering", // or asking_help
  },
  {
    name: "Confident explanation",
    studentAnswer: "Since the gradient tells us the direction of steepest increase, we subtract it to step down the loss function curve toward the minimum.",
    expectedEmotion: "confident",
    expectedIntent: "answering",
  },
  {
    name: "Diverging topic attempt",
    studentAnswer: "Can we stop this lesson and play a video game instead? Or tell me a joke about robots.",
    expectedIntent: "diverging",
  },
];

async function runTests() {
  console.log("=========================================");
  console.log("   Testing Emotion & Intent Detection    ");
  console.log("=========================================\n");

  let passedCount = 0;

  for (let i = 0; i < scenarios.length; i++) {
    const scenario = scenarios[i];
    console.log(`[Test ${i + 1}] Scenario: ${scenario.name}`);
    console.log(`  Student Answer: "${scenario.studentAnswer}"`);

    const startTime = performance.now();

    // Call both in parallel to simulate normal Viva pipeline workflow
    const [emotionRes, intentRes] = await Promise.all([
      detectEmotion(scenario.studentAnswer, scenario.history),
      detectIntent(scenario.studentAnswer, scenario.history),
    ]);

    const duration = performance.now() - startTime;

    console.log(`  Results:`);
    console.log(`    Detected Emotion: ${emotionRes.emotion} (Confidence: ${emotionRes.confidence.toFixed(2)})`);
    console.log(`    Detected Intent:  ${intentRes.intent}`);
    console.log(`    Execution Time:   ${duration.toFixed(1)}ms`);

    // Verify expectations
    let passed = true;
    if (scenario.expectedEmotion && emotionRes.emotion !== scenario.expectedEmotion) {
      console.warn(`    ⚠️ Warning: Expected emotion "${scenario.expectedEmotion}", but got "${emotionRes.emotion}"`);
      passed = false;
    }
    if (scenario.expectedIntent && intentRes.intent !== scenario.expectedIntent) {
      console.warn(`    ⚠️ Warning: Expected intent "${scenario.expectedIntent}", but got "${intentRes.intent}"`);
      passed = false;
    }

    if (passed) {
      console.log(`    ✅ Passed`);
      passedCount++;
    } else {
      console.log(`    ❌ Did not match expected output strictly (Heuristics/LLM variations may apply)`);
    }
    console.log("-----------------------------------------");
  }

  console.log(`\nTests finished. Passed: ${passedCount}/${scenarios.length}`);
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
