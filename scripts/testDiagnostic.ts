import { loadEnvConfig } from '@next/env';
// Load environment variables (like GROQ_API_KEY) from .env.local
loadEnvConfig(process.cwd());

import { scoreDiagnosticTranscript } from '../lib/cognition/diagnosticScorer';
import { DiagnosticAnswer } from '../lib/schemas/diagnosticSchema';
import questions from '../content/diagnostic/diagnostic_questions.json';

// Helper to build a transcript profile for testing
function buildTestProfile(
  expectedArchetype: string,
  answersText: string[]
): DiagnosticAnswer[] {
  return questions.questions.map((q, index) => {
    return {
      questionId: q.id,
      questionOrder: q.order,
      questionText: q.text,
      studentAnswer: answersText[index],
      answeredAt: new Date().toISOString()
    };
  });
}

// Define the 5 test profiles targeting each archetype
const testProfiles = [
  {
    name: 'ANALOGY',
    expected: 'analogy',
    answers: [
      'I would start by comparing it to the human brain, or like a recipe in a kitchen where ingredients are adjusted until the dish tastes perfect.',
      'I look for a real-world comparison or analogy, or search for a video that explains it using simple everyday stories.',
      'A story about rolling a ball down a hill is the most intuitive and makes the most sense to me.',
      'I would compare it to how a store owner spots a suspicious customer, looking for anomalies and warning signs based on experience.',
      'I always remember the interesting stories, metaphors, and real-world examples that the author used to explain the concepts.',
      'That is a beautiful metaphor, but I would love to hear another real-world comparison to help it click completely.',
      'I would watch simple visual explanations, animations, and read conceptual tutorials on blogs or YouTube.',
      'AI is fundamentally about building systems that mimic human intelligence and think like humans do.'
    ]
  },
  {
    name: 'MATH',
    expected: 'math',
    answers: [
      'I would start by explaining that it is a parameterized function mapping inputs to outputs via matrix multiplication, weights, biases, and activation functions.',
      'I go back to the fundamental mathematical equations, first principles, definitions, and proofs to trace where my assumption failed.',
      'The mathematical derivative formula is the clearest way to understand what is happening.',
      'I would start with probability distributions, statistical anomaly detection, and fitting density models to the transaction data.',
      'I remember the mathematical formulas, variable definitions, and the optimization proofs.',
      'No, that is too hand-wavy. I want the actual formula: Query, Key, and Value matrices, dot product attention, and softmax scaling.',
      'I would read the original research paper, mathematical equations, and formal proofs to understand the theory.',
      'AI is applied mathematics and statistics, optimization, and linear algebra.'
    ]
  },
  {
    name: 'SYSTEMS',
    expected: 'systems',
    answers: [
      'I would describe it as a structured data pipeline with input layers, hidden layers, and output layers connecting modules together.',
      'I try to understand how the stuck concept fits into the bigger picture and trace the flow of data through the components.',
      'A diagram showing how data flows between different components and modules is what I prefer.',
      'I would design the data pipeline first: how transaction data enters, what ingestion stages process it, and how the model outputs predictions.',
      'I remember the architecture diagrams, modular components, and how different concepts connect and interact.',
      'I want to know how the attention module fits into the full transformer architecture, encoder/decoder layers, and feedforward blocks.',
      'I would read a high-level overview, system architecture diagrams, and block diagrams to see how all the components connect.',
      'AI is about finding patterns in data and structuring complex pipelines to process that information.'
    ]
  },
  {
    name: 'CODE',
    expected: 'code',
    answers: [
      'I would start by showing them a simple implementation, like a basic Python class with forward and backward execution loops.',
      'I would read a clean repository implementation, search for a tutorial on GitHub, or write a scratch code snippet to test my understanding.',
      'Writing the code myself from scratch is the best way to understand how it functions.',
      'I would write a script, find a python fraud detection framework, look at its code structure, and implement a model from GitHub.',
      'I remember the practical applications, syntax patterns, and code snippets shown in the chapter.',
      'No, I want to see the code. Show me a clean PyTorch scratch implementation of the self-attention layer.',
      'I would find a working GitHub repository, clone it, and read through the source code implementation.',
      'AI is a set of programming tools, frameworks, libraries, and practical software APIs.'
    ]
  },
  {
    name: 'TRIAL_ERROR',
    expected: 'trial_error',
    answers: [
      'I would tell them to open a Jupyter notebook, load some data, train a quick model, and see how the accuracy changes as we play with parameters.',
      'I just try different things, run experiments, tweak values, and observe what works and what fails.',
      'Writing the code yourself, modifying parameters, and running experiments to see the changes.',
      'I would quickly train a few baseline models on the bank data, test their performance, and iterate based on the feedback.',
      'I remember the hands-on exercises, errors I ran into, and how I fixed them during the experiments.',
      'I want to play with the code, change the inputs, run different experiments, and see what the output vectors look like.',
      'I would open a Jupyter notebook, fetch a dataset, write a simple test script, and run experiments to see it in action.',
      'AI is a practical set of experimental tools where we search for patterns by tweaking parameters.'
    ]
  }
];

async function main() {
  console.log('===================================================');
  console.log('STARTING DIAGNOSTIC SCORING PIPELINE TEST');
  console.log('===================================================');

  let passedCount = 0;
  let failedCount = 0;
  const failures: any[] = [];

  for (const profile of testProfiles) {
    console.log(`\n=== Testing ${profile.name} profile ===`);
    console.log(`Expected archetype: ${profile.expected}`);

    try {
      const answers = buildTestProfile(profile.expected, profile.answers);
      const result = await scoreDiagnosticTranscript(answers);

      console.log(`Detected archetype: ${result.detectedArchetype}`);
      console.log(`Confidence: ${Math.round(result.archetypeConfidence * 100)}%`);
      console.log(`Distribution: ${JSON.stringify(result.archetypeDistribution, null, 2)}`);

      const passed = result.detectedArchetype === profile.expected;
      if (passed) {
        console.log('PASS/FAIL: PASS ✅');
        passedCount++;
      } else {
        console.log('PASS/FAIL: FAIL ❌');
        failedCount++;
        failures.push({
          name: profile.name,
          expected: profile.expected,
          detected: result.detectedArchetype,
          distribution: result.archetypeDistribution,
          reasoning: result.reasoning
        });
      }
    } catch (err: any) {
      console.error(`Error scoring ${profile.name} profile:`, err.message || err);
      failedCount++;
      failures.push({
        name: profile.name,
        expected: profile.expected,
        detected: 'error',
        error: err.message || err
      });
    }
  }

  console.log('\n===================================================');
  console.log('=== SUMMARY ===');
  console.log(`Passed: ${passedCount}/5`);
  console.log(`Failed: ${failedCount}/5`);
  console.log('===================================================');

  if (failures.length > 0) {
    console.log('\n--- FAILED PROFILES DETAILS ---');
    failures.forEach((fail) => {
      console.log(`\nProfile: ${fail.name}`);
      console.log(`Expected: ${fail.expected}`);
      console.log(`Detected: ${fail.detected}`);
      if (fail.error) {
        console.log(`Error: ${fail.error}`);
      } else {
        console.log(`Distribution: ${JSON.stringify(fail.distribution, null, 2)}`);
        console.log(`Reasoning: ${fail.reasoning}`);
      }
    });
  }
}

main().catch((err) => {
  console.error('Unhandled script error:', err);
  process.exit(1);
});
