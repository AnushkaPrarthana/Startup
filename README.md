# AetherED

AetherED is a RAG-based EdTech SaaS prototype for deep concept mastery through Socratic viva, misconception detection, and personalized learning paths.

The goal is not to build another passive course platform. The goal is to build a system that can understand what a student is misunderstanding, retrieve the right teaching material, ask a better follow-up question, and guide the student toward real intuition.

## Current Status

We are currently building the RAG foundation.

Completed so far:

- Strict concept schema using Zod
- Full 10-layer concept JSON structure
- Sample `gradient_descent.json` concept
- Chunking pipeline
- Local keyword-based retrieval
- Local reranking
- Terminal tests for chunking and retrieval

Current working pipeline:

```text
concept JSON
  -> schema validation
  -> RAG chunks
  -> local retrieval
  -> local reranking
  -> ranked context candidates
Not built yet:

LLM response generation
Context sandwich builder
Supabase pgvector storage
Embeddings
Student viva session storage
Frontend learning flow
Authentication
Fine-tuning
Deployment
Why This Exists
Most learning platforms provide content. They do not reliably answer:

What exactly did the student misunderstand?
Which misconception is hidden inside their answer?
What follow-up question should be asked next?
Should the student advance, revisit, see an analogy, or do a practical challenge?
Can the student prove understanding beyond a certificate?
AetherED is designed around this loop:

learn
  -> answer viva question
  -> detect misconception
  -> retrieve relevant teaching chunks
  -> ask Socratic follow-up
  -> update mastery
  -> recommend next action
Product Philosophy
AetherED is built around five principles:

Content is not enough.
Definitions are not understanding.
A student’s wrong answer is valuable data.
The best tutor asks the next right question.
Learning should produce proof of intuition, not just course completion.
Architecture Overview
The complete intended architecture has two major pipelines.

1. Offline Content Ingestion Pipeline
This pipeline prepares course content for RAG.

concept JSON
  -> validate with Zod schema
  -> split into RAG chunks
  -> generate embeddings
  -> store chunks + metadata in vector database
Current implementation includes validation and chunking. Embeddings and vector database storage will be added later.

2. Runtime Viva Pipeline
This pipeline runs when a student answers a viva question.

student answer
  -> detect emotion and intent
  -> retrieve misconception/rubric/style/bridge chunks
  -> rerank chunks
  -> build context prompt
  -> LLM generates Socratic response
  -> store session
  -> update mastery
  -> recommend next action
Current implementation includes local retrieval and reranking. LLM generation and storage will be added next.

10-Layer Concept Model
Every concept is represented using 10 teaching layers.

Concept Core
Basic metadata, definition, prerequisites, unlocks, difficulty.

Multi-Style Explanations
Analogy-first, math-first, systems-first, code-first, and visual-first explanations.

Misconception Bank
Common wrong beliefs, why students believe them, detection questions, Socratic hooks, and correct intuition.

Viva Question Bank
Non-definitional viva questions that test reasoning, debugging, application, and synthesis.

Scoring Rubric
Rules for identifying wrong, surface, conceptual, and principled understanding.

Cognitive Anchors
Memorable stories or hooks that make the concept stick.

Bridge Layer
Connections from concepts the student already understands.

Practical Challenge Bank
Hands-on tasks that reveal or repair understanding.

Visual Trigger IDs
References to diagrams, animations, or interactive visuals.

Professor Notes
Internal teaching guidance for the AI tutor.

Folder Structure
AetherED/
  app/
    api/
    dashboard/
    diagnostic/
    learn/
    viva/

  components/
    diagnostic/
    mastery/
    shared/
    video/
    viva/

  content/
    concepts/
      gradient_descent.json
      placeholder_concept.json
    curriculum/
    diagnostic/

  docs/
    architecture.md
    content_schema.md
    diagnostic_flow.md
    rag_pipeline.md
    state_machine.md
    video_security.md

  lib/
    ai/
    cognition/
    db/
    mastery/
    rag/
      chunker.ts
      retrievers.ts
      reranker.ts
      contextBuilder.ts
      ingestConcept.ts
      queryRag.ts
    schemas/
      conceptSchema.ts
      chunkSchema.ts
    video/

  scripts/
    testChunking.ts
    testRetrieval.ts

  supabase/
    migrations/

  package.json
  tsconfig.json
Important Files
content/concepts/gradient_descent.json
A full sample concept using the 10-layer structure.

This is the first test concept for the RAG pipeline.

lib/schemas/conceptSchema.ts
Defines the strict Zod schema for a learning concept.

It validates whether a concept has all required fields before it can be chunked.

lib/schemas/chunkSchema.ts
Defines the schema for one RAG-ready chunk.

Every chunk includes:

concept_id
chunk_id
layer_type
layer_number
content
metadata
lib/rag/chunker.ts
Converts one validated concept into multiple RAG chunks.

Example:

gradient_descent.json
  -> gradient_descent_core
  -> gradient_descent_explanation_analogy_first
  -> gradient_descent_misconception_learning_rate_doesnt_matter
  -> gradient_descent_rubric
  -> ...
lib/rag/reranker.ts
A local deterministic reranker.

This does not use embeddings yet. It uses keyword matching and metadata weighting so we can test retrieval before adding vector search.

lib/rag/retrievers.ts
Implements the first local version of the three retrievers:

Retriever A: Misconception + rubric retrieval
Retriever B: Thinking-style explanation retrieval
Retriever C: Bridge retrieval from mastered concepts
scripts/testChunking.ts
Terminal test for validating and chunking the concept.

scripts/testRetrieval.ts
Terminal test for local retrieval.

It checks whether student-like answers retrieve the correct misconception chunks.

Setup
Install dependencies:

npm install
On Windows PowerShell, if npm is blocked by execution policy, use:

npm.cmd install
Available Scripts
Test Chunking
npm run test:chunking
On Windows:

npm.cmd run test:chunking
This script:

Reads content/concepts/gradient_descent.json
Validates it with ConceptSchema
Converts it into RAG chunks
Prints chunk counts, IDs, and previews
Expected result:

Schema valid
Chunking complete
22 chunks created
All chunks created and validated successfully
Test Retrieval
npm run test:retrieval
On Windows:

npm.cmd run test:retrieval
Default test answer:

I think the learning rate is not very important. Any small value should work fine.
Expected top chunk:

gradient_descent_misconception_learning_rate_doesnt_matter
You can also pass your own test answer:

npm.cmd run test:retrieval -- "gradient descent always finds the global minimum"
Expected top chunk:

gradient_descent_misconception_always_finds_global_minimum
Another example:

npm.cmd run test:retrieval -- "the gradient points downhill toward the minimum"
Expected top chunk:

gradient_descent_misconception_gradient_points_to_minimum
Current Verified Results
The current local retrieval pipeline correctly retrieves:

Student-like Answer	Expected Top Chunk
Learning rate is not important	gradient_descent_misconception_learning_rate_doesnt_matter
Gradient descent always finds global minimum	gradient_descent_misconception_always_finds_global_minimum
Gradient points downhill toward the minimum	gradient_descent_misconception_gradient_points_to_minimum
This proves the first RAG foundation is working locally.

Development Roadmap
Phase 1: Local RAG Foundation
Status: In progress.

Concept schema
Chunk schema
Gradient descent concept
Chunker
Chunking test
Local reranker
Local retrievers
Retrieval test
Context builder
LLM response schema
Local end-to-end viva response test
Phase 2: LLM Response Layer
Next tasks:

Build contextBuilder.ts
Assemble the “Perfect Professor” prompt
Add structured JSON response schema
Add llmClient.ts
Test one Socratic response from retrieved chunks
Target flow:

student answer
  -> retrieve chunks
  -> build prompt
  -> LLM returns Socratic follow-up
Phase 3: Database and Vector Search
Future tasks:

Set up Supabase
Enable pgvector
Create content_chunks table
Generate embeddings
Store chunks in Supabase
Replace local retrieval with vector retrieval
Phase 4: Viva Session System
Future tasks:

Start viva session
Store student answers
Store AI responses
Track strike count
Score transcript
Update mastery
Phase 5: Student Experience
Future tasks:

Lesson page
Viva chat UI
Dashboard
Mastery cards
Next action cards
Aha Moment output
RAG Design
Current local RAG retrieval has three parts.

Retriever A: Misconception + Rubric
Purpose:

Find what misconception the student answer may reveal.
Example:

Student: Learning rate is not very important.
Retrieved: learning_rate_doesnt_matter misconception chunk.
Retriever B: Style Explanation
Purpose:

Retrieve the explanation style that matches the student.
Example styles:

analogy-first
math-first
systems-first
code-first
visual-first
Retriever C: Bridge Retrieval
Purpose:

Use only concepts the student has already mastered to explain the current concept.
Example:

If student has mastered derivatives,
retrieve bridge from derivatives to gradient descent.
Why Local Retrieval First?
We are intentionally starting with local keyword retrieval before vector search.

Reasons:

Easier to debug
No API cost
No database complexity
Beginner-friendly
Lets us validate content structure first
Helps us see whether the right chunks exist
Once the local pipeline works, we can replace the retrieval internals with embeddings and Supabase pgvector.

The external flow should remain similar.

Engineering Principles
This project should not be vibe-coded.

Every feature should follow:

schema
  -> data
  -> pure function
  -> terminal test
  -> API route
  -> UI
Current example:

conceptSchema
  -> gradient_descent.json
  -> chunkConcept()
  -> testChunking.ts
Then:

chunks
  -> retrieveForVivaResponse()
  -> testRetrieval.ts
This keeps the system understandable and testable.

Beginner Mental Model
If you are new to TypeScript or RAG, remember:

Concept
One full teaching unit.

Example:

Gradient Descent
Chunk
A small searchable part of a concept.

Example:

Misconception: learning rate does not matter.
RAG
Retrieval-Augmented Generation.

Meaning:

Find relevant chunks first.
Then give those chunks to the AI model.
Then generate a grounded response.
Retriever
Code that finds useful chunks.

Reranker
Code that sorts retrieved chunks by usefulness.

Context Builder
Code that assembles the final prompt for the AI.

LLM
The AI model that generates the final Socratic response.

Next Immediate Task
Build lib/rag/contextBuilder.ts.

It should take:

student answer
detected emotion
detected intent
retrieved chunks
strike number
And produce a prompt like:

You are the Perfect Professor.

Student emotional state: confident
Intent: answering
Response strategy: gentle Socratic challenge

Retrieved context:
1. Misconception chunk
2. Rubric chunk
3. Analogy explanation chunk

Student answer:
"The learning rate is not very important."

Instruction:
Ask one Socratic follow-up question.
Do not directly give the answer.

Return JSON:
{
  "response_text": "",
  "response_type": "",
  "misconception_detected": "",
  "mastery_score": 0,
  "next_action": "",
  "strike_number": 1
}
Notes For Future Developers
Do not add embeddings before local retrieval is understood.
Do not add Supabase before terminal tests pass.
Do not build UI before the engine works.
Do not fine-tune until real student transcripts exist.
Do not trust LLM output without schemas and validation.
Always log retrieved chunks when debugging RAG behavior.