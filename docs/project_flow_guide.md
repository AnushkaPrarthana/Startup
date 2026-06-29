# AetherED Flow-Wise Codebase Architecture Guide
*A Complete Reference Guide for Senior Developers Mapping Every Code, Config, Schema, Content, and Database Migration File*

Welcome to AetherED's technical flow handbook. This document lists **every single file** in the project, organized sequentially by major application flows. It serves as a visual guide detailing what is built, what is mock-stubbed, and what is planned (not built yet).

---

## Table of Contents
1. [Flow 1: Infrastructure, Config, & Database Foundation](#flow-1-infrastructure-config--database-foundation)
2. [Flow 2: Authentication & Landing Gateway](#flow-2-authentication--landing-gateway)
3. [Flow 3: Socratic Diagnostic Onboarding Flow](#flow-3-socratic-diagnostic-onboarding-flow)
4. [Flow 4: Secure Concept Video & Watch Gate Flow](#flow-4-secure-concept-video--watch-gate-flow)
5. [Flow 5: Semantic RAG & Ingestion Engine Flow](#flow-5-semantic-rag--ingestion-engine-flow)
6. [Flow 6: Voice-First Socratic Viva Oral Examination Flow](#flow-6-voice-first-socratic-viva-oral-examination-flow)
7. [Flow 7: Student Model, Mastery Map, & Spaced Repetition Flow](#flow-7-student-model-mastery-map--spaced-repetition-flow)
8. [Flow 8: CLI Testing Utilities Flow](#flow-8-cli-testing-utilities-flow)

---

## Flow 1: Infrastructure, Config, & Database Foundation
These files establish project environments, styling systems, schema structures, and base wrappers for LLMs and databases.

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`package.json`](file:///c:/Users/anush/Desktop/AetherED/package.json) | **Built / Fully Functional** | Dependency configuration list & script commands | Manages Node runtime, standard Next.js run/build commands, and installs libraries like `groq-sdk`, `@supabase/supabase-js`, `zod`, and Tailwind CSS v4. |
| [`tsconfig.json`](file:///c:/Users/anush/Desktop/AetherED/tsconfig.json) | **Built / Fully Functional** | TypeScript configuration rules | Standard compiler rules mapping path alias `@/*` to `./*`, enforcing strict typings and Next.js bundler module resolutions. |
| [`next.config.js`](file:///c:/Users/anush/Desktop/AetherED/next.config.js) | **Built / Fully Functional** | Standard empty nextConfig | Delegates standard compiler behavior to Next.js Turbopack compiler. |
| [`postcss.config.js`](file:///c:/Users/anush/Desktop/AetherED/postcss.config.js) | **Built / Fully Functional** | PostCSS config mapping `@tailwindcss/postcss` | Compiles CSS layers for Tailwind CSS v4.0 integration. |
| [`.env.local`](file:///c:/Users/anush/Desktop/AetherED/.env.local) | **Built / Fully Functional** | Secret API keys and project endpoints | Holds private environment keys (`GROQ_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and public endpoints (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). |
| [`app/layout.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/layout.tsx) | **Built / Fully Functional** | Root HTML wrapper layout component | Wraps all sub-pages in a unified React root shell with standard metadata definitions. |
| [`app/globals.css`](file:///c:/Users/anush/Desktop/AetherED/app/globals.css) | **Built / Fully Functional** | Global styles importing Tailwind | Registers Tailwind v4.0. Tailwind parses styling configurations directly from CSS variables instead of an external JavaScript config. |
| [`lib/db/supabaseClient.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/db/supabaseClient.ts) | **Built / Fully Functional** | [`supabaseAnon`](file:///c:/Users/anush/Desktop/AetherED/lib/db/supabaseClient.ts#L7), [`supabaseAdmin`](file:///c:/Users/anush/Desktop/AetherED/lib/db/supabaseClient.ts#L10) | Initializes connections to Supabase. `supabaseAnon` respects Row Level Security (RLS) policies, whereas `supabaseAdmin` uses the Service Role key to bypass RLS in secure server-side context operations. |
| [`lib/ai/llmClient.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/llmClient.ts) | **Built / Fully Functional** | [`callGroqLLM`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/llmClient.ts#L35), [`generateVivaQuestion`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/llmClient.ts#L85) | Standard client wrapper for calling Groq's APIs. Implements fallback structures using deterministic mocks if offline or if the API key is not present. |
| [`lib/ai/embeddingClient.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/embeddingClient.ts) | **Built / Fully Functional** | [`generateEmbedding`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/embeddingClient.ts#L22) | Accesses OpenAI-compatible APIs to convert clean textbook paragraphs into 1536-dimension numerical vector representations for RAG. |
| [`supabase/migrations/001_init.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/001_init.sql) | **Not Built / Empty Placeholder** | Database bootstrap commands | Planned schema file to declare profiles, initial configurations, and row-level security permissions. |
| [`supabase/migrations/002_vector_chunks.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/002_vector_chunks.sql) | **Built / Fully Functional** | Database table and search indexes setup | Commands enabling the `pgvector` extension and creating `content_chunks` alongside custom IVFFlat indexes for fast cosine distance matching. |
| [`README.md`](file:///c:/Users/anush/Desktop/AetherED/README.md) | **Built / Informational** | General developer instructions | Brief technical introduction explaining the voice-first RAG architecture. |
| [`Video_structure.md`](file:///c:/Users/anush/Desktop/AetherED/Video_structure.md) | **Built / Informational** | Video chapter breakdowns | Outline of lecture content sections (hook, analogy, math, code) and timestamps to synchronize playback logic. |
| [`docs/architecture.md`](file:///c:/Users/anush/Desktop/AetherED/docs/architecture.md) | **Not Built / Empty Placeholder** | System design documentation | Planned design document mapping structural boundaries. |

---

## Flow 2: Authentication & Landing Gateway
Handles public entry, signups, and route guards based on Supabase session state.

```
[Student Visits landing page (/)]
     |
     +---> (Awaits Supabase Auth Session)
              |
              +---> Active Session? Yes ---> [Redirect to /dashboard]
              +---> Active Session? No ----> [Renders marketing page / Login / Signup]
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`app/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/page.tsx) | **Built / Fully Functional** | Public Landing Page Component | Handles landing marketing copy. Uses async cookie queries to redirect logged-in users directly to `/dashboard`. |
| [`app/login/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/login/page.tsx) | **Built / Fully Functional** | Login Page Component, [`handleLogin`](file:///c:/Users/anush/Desktop/AetherED/app/login/page.tsx#L33) | Client component rendering sign-in fields. Invokes `supabase.auth.signInWithPassword` and navigates to the dashboard upon successful verification. |
| [`app/signup/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/signup/page.tsx) | **Built / Fully Functional** | Signup Page Component, [`handleSignup`](file:///c:/Users/anush/Desktop/AetherED/app/signup/page.tsx#L38) | Client component managing registration. Verifies passwords, invokes `supabase.auth.signUp`, and renders confirmation notifications. |

---

## Flow 3: Socratic Diagnostic Onboarding Flow
When a user registers, they take a 5-question diagnostic chat test to determine their learning style (Math-first, Analogy-first, Code-first, Systems-first).

```
[Onboarding] -> [app/diagnostic/page.tsx] -> [DiagnosticChat.tsx] -> /api/diagnostic/start
                                                                            |
[Archetype Result] <- /api/diagnostic/score <- /api/diagnostic/respond <----+
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`app/diagnostic/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/diagnostic/page.tsx) | **Built / Fully Functional** | Static container page | Simple layout loading the interactive Client-side onboarding chat. |
| [`components/diagnostic/DiagnosticChat.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/diagnostic/DiagnosticChat.tsx) | **Built / Fully Functional** | Chat interface component | Renders the onboarding chat UI, manages audio/speech recording, coordinates voice transcription, and sequence question responses. |
| [`app/api/diagnostic/start/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/diagnostic/start/route.ts) | **Built / Fully Functional** | POST route endpoint | Initializes diagnostic session tracking, validates authentication, checks existing records, and serves the first onboarding question. |
| [`app/api/diagnostic/respond/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/diagnostic/respond/route.ts) | **Built / Fully Functional** | POST route endpoint | Validates student diagnostic answers, checks progress, saves records, and resolves the next step. |
| [`app/api/diagnostic/score/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/diagnostic/score/route.ts) | **Built / Fully Functional** | POST route endpoint | Triggers Llama 3.3 70B evaluation, saves learning style archetypes and track assignments. |
| [`lib/cognition/diagnosticScorer.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/diagnosticScorer.ts) | **Built / Fully Functional** | [`scoreDiagnosticTranscript`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/diagnosticScorer.ts) | Parses diagnostic responses and invokes the Groq LLM to compute the student archetype distribution. |
| [`lib/ai/diagnosticPrompts.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/diagnosticPrompts.ts) | **Built / Fully Functional** | Grader instructions | Returns onboarding intro, transition, and grading prompts for the Socratic quiz scorer. |
| [`content/diagnostic/diagnostic_questions.json`](file:///c:/Users/anush/Desktop/AetherED/content/diagnostic/diagnostic_questions.json) | **Built / Fully Functional** | Question repository | Defines the onboarding questions targeting different learning styles. |
| [`content/diagnostic/thinking_style_rubric.json`](file:///c:/Users/anush/Desktop/AetherED/content/diagnostic/thinking_style_rubric.json) | **Built / Fully Functional** | Style rubrics data | Defines learning styles (analogy, math, systems, code, trial_error), taglines, emojis, descriptions, and assigned tracks. |
| [`components/diagnostic/ThinkingStyleReveal.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/diagnostic/ThinkingStyleReveal.tsx) | **Built / Fully Functional** | Archetype profile layouts | Renders archetype profiles (e.g. Analogy First, Math First) using styling representations. |
| [`app/diagnostic/results/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/diagnostic/results/page.tsx) | **Built / Fully Functional** | Static container results layout | Displays style diagnoses and hosts `ThinkingStyleReveal`. |
| [`lib/schemas/diagnosticSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/diagnosticSchema.ts) | **Built / Fully Functional** | Schema validations | Defines Zod validators for diagnostic start/respond/score inputs and session objects. |
| [`scripts/testDiagnostic.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testDiagnostic.ts) | **Built / Fully Functional** | CLI Diagnostic testing scripts | Script to dry-run classification prompts offline. |
| [`supabase/migrations/004_diagnostic_sessions.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/004_diagnostic_sessions.sql) | **Built / Fully Functional** | SQL tables structure | Creates diagnostic sessions tracking tables and adds columns for thinking styles and track assignments to the student model. |
| [`docs/diagnostic_flow.md`](file:///c:/Users/anush/Desktop/AetherED/docs/diagnostic_flow.md) | **Not Built / Empty Placeholder** | Flow documentation | Planned onboarding flow documentation. |

---

## Flow 4: Secure Concept Video & Watch Gate Flow
Students watch concept lectures. The Socratic Viva is gated and unlocks only when the user has watched at least 80% of the video.

```
[Concept video playback] -> ConceptVideoPlayer (Polls & updates progress)
                                       |
                                       +---> POST /api/video/checkpoint
                                                |
[Socratic Viva button unlocks] <--- watch >= 80% check
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`app/learn/[conceptId]/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/learn/[conceptId]/page.tsx) | **Built / Fully Functional** | Lesson view component | Loads concept metadata and passes watch histories to `LessonClient`. |
| [`app/learn/[conceptId]/LessonClient.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/learn/[conceptId]/LessonClient.tsx) | **Built / Fully Functional** | LessonClient wrapper | Holds video unlock state. When progress crosses 80%, redirects users to the Viva exam page. |
| [`components/video/ConceptVideoPlayer.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/video/ConceptVideoPlayer.tsx) | **Built / Fully Functional** | ConceptVideoPlayer layout component | Plays secure Bunny.net video, polls timestamps, and sends progress to `/api/video/checkpoint`. |
| [`components/video/CheckpointGate.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/video/CheckpointGate.tsx) | **Built / Fully Functional** | CheckpointGate visual panel | Renders locked overlays indicating watch percentage left to open the Socratic oral exam. |
| [`lib/video/bunnyStream.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/video/bunnyStream.ts) | **Built / Fully Functional** | [`generateSignedUrl`](file:///c:/Users/anush/Desktop/AetherED/lib/video/bunnyStream.ts#L18) | Generates short-lived expiration tokens via IP and security keys to block raw media harvesting. |
| [`lib/video/checkpointManager.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/video/checkpointManager.ts) | **Built / Fully Functional** | [`recordCheckpoint`](file:///c:/Users/anush/Desktop/AetherED/lib/video/checkpointManager.ts#L10), [`checkIfVivaUnlocked`](file:///c:/Users/anush/Desktop/AetherED/lib/video/checkpointManager.ts#L29) | Handles database integrations to track and verify watch statistics in `video_checkpoints`. |
| [`app/api/video/checkpoint/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/video/checkpoint/route.ts) | **Built / Fully Functional** | POST route endpoint | Accepts progress payloads and updates user database checkpoints. |
| [`app/api/video/signed-url/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/video/signed-url/route.ts) | **Built / Fully Functional** | GET route endpoint | Exposes signed video URLs securely to client components. |
| [`scripts/generateSignedUrl.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/generateSignedUrl.ts) | **Built / Fully Functional** | CLI signature validator script | Command-line testing utility to confirm URL encoding properties. |
| [`supabase/migrations/005_video_checkpoints.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/005_video_checkpoints.sql) | **Not Built / Empty Placeholder** | SQL checkpoints schema | Planned table schema mapping video progress milestones. |
| [`docs/video_security.md`](file:///c:/Users/anush/Desktop/AetherED/docs/video_security.md) | **Built / Informational** | Security architectures manual | Details video gating techniques and Bunny.net IP tokens signature structures. |
| [`content/deep_dives/deep_dive_registry.json`](file:///c:/Users/anush/Desktop/AetherED/content/deep_dives/deep_dive_registry.json) | **Built / Fully Functional** | Deep Dive registry mappings | Maps individual concept IDs to alternative text explanations and Mermaid flowcharts. |
| [`lib/deep_dive/deepDiveRouter.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/deep_dive/deepDiveRouter.ts) | **Built / Fully Functional** | Deep dive router logic | Resolves recommended style keys and pulls variant text representations. |
| [`components/deep_dive/ConceptDeepDive.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/deep_dive/ConceptDeepDive.tsx) | **Built / Fully Functional** | Interactive deep dive container | Client-side tabbed layout permitting students to toggle between Analogy-First and Math-First text/charts. |
| [`scripts/testDeepDiveRouter.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testDeepDiveRouter.ts) | **Built / Fully Functional** | Router unit tests | CLI unit tests verifying archetype mapping and style resolution logic. |

---

## Flow 5: Semantic RAG & Ingestion Engine Flow
Converts raw content JSON files into searchable segments, generates embeddings, and indexes them. During the oral exam, it queries this vector space to construct context prompts.

```
[Raw concept.json] -> chunker.ts -> vector embeddings -> [Supabase content_chunks]
                                                                |
[Socratic prompt sandwich] <- contextBuilder.ts <- queryRag.ts <+
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`lib/schemas/conceptSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/conceptSchema.ts) | **Built / Fully Functional** | `conceptSchema` Zod validation | Validates the 10-layer concept schema (misconceptions, bridges, math, etc.). |
| [`lib/schemas/chunkSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/chunkSchema.ts) | **Built / Fully Functional** | `chunkSchema` Zod validation | Validates properties of split chunk datasets. |
| [`lib/rag/chunker.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/chunker.ts) | **Built / Fully Functional** | [`chunkConcept`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/chunker.ts#L28) | Slices textbook JSON blocks into standardized searchable text blocks. |
| [`lib/rag/ingestConcept.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/ingestConcept.ts) | **Built / Fully Functional** | [`ingestConcept`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/ingestConcept.ts#L19) | Runs chunking algorithms, requests vector representations, and saves records into the database. |
| [`app/api/rag/ingest/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/rag/ingest/route.ts) | **Built / Mock Handler** | POST route endpoint | Mock endpoint stubbing content indexing triggers. |
| [`lib/rag/retrievers.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/retrievers.ts) | **Built / Fully Functional** | [`retrieveMisconceptionAndRubric`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/retrievers.ts#L17), [`retrieveStyleExplanation`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/retrievers.ts#L44) | Accesses RAG databases using keyword filters and semantic matching. |
| [`lib/rag/reranker.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/reranker.ts) | **Built / Fully Functional** | [`rerankChunks`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/reranker.ts#L15) | Prioritizes and refines search outputs using keyword overlays and content weighting metrics. |
| [`lib/rag/contextBuilder.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/contextBuilder.ts) | **Built / Fully Functional** | [`buildContextSandwich`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/contextBuilder.ts#L202) | Assembles three prompt layers: 1) Persona guidelines, 2) Retrieved content & history, 3) Strike instructions & JSON schema constraints. |
| [`lib/rag/queryRag.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/queryRag.ts) | **Built / Fully Functional** | [`queryRag`](file:///c:/Users/anush/Desktop/AetherED/lib/rag/queryRag.ts#L27) | High-level orchestrator calling retrievers, re-ranking outputs, and returning the assembled prompt sandwich. |
| [`app/api/rag/query/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/rag/query/route.ts) | **Built / Mock Handler** | POST route endpoint | Mock API route to test semantic query results. |
| [`content/concepts/gradient_descent.json`](file:///c:/Users/anush/Desktop/AetherED/content/concepts/gradient_descent.json) | **Built / Fully Functional** | Curriculum and question bank data | Contains layers, viva questions, rubrics, and misconceptions for Gradient Descent. |
| [`content/concepts/placeholder_concept.json`](file:///c:/Users/anush/Desktop/AetherED/content/concepts/placeholder_concept.json) | **Not Built / Empty Placeholder** | JSON schema template | Empty placeholder file for new concepts. |
| [`docs/rag_pipeline.md`](file:///c:/Users/anush/Desktop/AetherED/docs/rag_pipeline.md) | **Not Built / Empty Placeholder** | Ingestion pipeline manual | Planned documentation for the RAG ingestion pipeline. |

---

## Flow 6: Voice-First Socratic Viva Oral Examination Flow
The core examination system. Follows a strict linear path: load question -> speak/type answer -> run classification (intent, emotion, quality) -> generate a Socratic probe -> student answers probe -> save scores and move to the next question.

```
[Load Question] -> [Student speaks answer] -> (Whisper transcription)
                                                     |
  +--------------------------------------------------+
  |
  v
[Respond API (Phase A)]
  |---> 1. Evaluate answer quality (LLM)
  |---> 2. Detect emotion & intent (LLM)
  |---> 3. Apply Empathy Matrix strategy
  |---> 4. Generate Socratic follow-up probe (LLM)
  +---> Returns probe to student
              |
              v
[Student speaks answer to probe] -> [Respond API (Phase B)]
                                            |
[VivaSummary (Results & Follow-ups)] <--- Is last question? Yes
                                            |
[Load next question] <-------------------- Is last question? No
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`lib/viva/questionLoader.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/viva/questionLoader.ts) | **Built / Fully Functional** | [`loadVivaQuestions`](file:///c:/Users/anush/Desktop/AetherED/lib/viva/questionLoader.ts#L61), [`loadScoringRubric`](file:///c:/Users/anush/Desktop/AetherED/lib/viva/questionLoader.ts#L71) | Loads hardcoded question banks, expected reasoning models, and grading rubrics from concept JSON files. |
| [`app/api/viva/start/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/start/route.ts) | **Built / Fully Functional** | POST route endpoint | Initializes viva session records in `viva_sessions` and returns the first question. |
| [`app/api/viva/transcribe/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/transcribe/route.ts) | **Built / Fully Functional** | POST route endpoint | Receives WebM audio recordings and calls Groq Whisper to transcribe them. |
| [`lib/cognition/detectEmotion.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/detectEmotion.ts) | **Built / Fully Functional** | [`detectEmotion`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/detectEmotion.ts#L10) | Uses Groq LLM to classify student responses into: `confused`, `frustrated`, `curious`, or `confident`. |
| [`lib/cognition/detectIntent.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/detectIntent.ts) | **Built / Fully Functional** | [`detectIntent`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/detectIntent.ts#L10) | Uses Groq LLM to classify student responses into: `answering`, `asking_help`, or `diverging`. |
| [`lib/cognition/empathyMatrix.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/empathyMatrix.ts) | **Built / Fully Functional** | [`determineResponseStrategy`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/empathyMatrix.ts#L173), [`formatStrategyForLLM`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/empathyMatrix.ts#L221) | Selects tone guidelines, depth levels, and strike rules based on emotion, intent, and answer quality. |
| [`lib/cognition/strikeManager.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/strikeManager.ts) | **Built / Fully Functional** | [`incrementStrike`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/strikeManager.ts#L36), [`resetStrike`](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/strikeManager.ts#L61) | Tracks the strike counter database records in `viva_sessions`. |
| [`app/api/viva/respond/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/respond/route.ts) | **Built / Fully Functional** | POST route endpoint, [`evaluateAnswerQuality`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/respond/route.ts#L43) | Main API orchestrator: **Phase A** evaluates the answer quality and returns a Socratic probe; **Phase B** saves the score and advances the question. |
| [`app/api/viva/score/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/score/route.ts) | **Built / Fully Functional** | POST route endpoint, [`buildScoringPrompt`](file:///c:/Users/anush/Desktop/AetherED/app/api/viva/score/route.ts#L40) | Evaluates the full transcript via Groq LLM against the grading rubric at session conclusion. |
| [`components/viva/VivaChat.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/VivaChat.tsx) | **Built / Fully Functional** | VivaChat interface component | Handles WebM recording, transcribing, and manual submission. Features a progress bar and browser TTS read-aloud support. |
| [`components/viva/VivaSummary.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/VivaSummary.tsx) | **Built / Fully Functional** | VivaSummary results component | Shows final percentage score, per-question cards, Socratic probe answers, and follow-up recommendations based on performance. |
| [`app/viva/[conceptId]/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/viva/[conceptId]/page.tsx) | **Built / Fully Functional** | Viva examination page layout | Loads profile preferences and mounts `VivaPageClient`. |
| [`app/viva/[conceptId]/VivaPageClient.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/viva/[conceptId]/VivaPageClient.tsx) | **Built / Fully Functional** | VivaPageClient controller | Coordinates session start requests, active exam components, and mounts `VivaSummary` upon completion. |
| [`components/viva/VivaQuestion.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/VivaQuestion.tsx) | **Not Built / Empty Placeholder** | Individual question visual card | Visual styling card; logic is embedded inline in `VivaChat.tsx`. |
| [`components/viva/StrikeIndicator.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/StrikeIndicator.tsx) | **Not Built / Empty Placeholder** | Strikes status component | Renders strike warnings; logic is embedded inline in `VivaChat.tsx`. |
| [`components/viva/EmotionDebugPanel.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/EmotionDebugPanel.tsx) | **Not Built / Empty Placeholder** | Emotion debug panel | Placeholders for dev-only cognitive status indicators. |
| [`components/viva/TacticalRetreatPrompt.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/viva/TacticalRetreatPrompt.tsx) | **Not Built / Empty Placeholder** | Remediation guide modal | Warning modal triggered at Strike 4. |
| [`components/shared/LoadingViva.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/shared/LoadingViva.tsx) | **Not Built / Empty Placeholder** | Fullscreen loading overlay | Loading screen; logic is embedded inline in `VivaChat.tsx`. |
| [`components/shared/RetrievalDebugPanel.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/shared/RetrievalDebugPanel.tsx) | **Not Built / Empty Placeholder** | Retrieval details panel | Debug container showing retrieved chunks. |
| [`lib/ai/prompts.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/ai/prompts.ts) | **Not Built / Empty Placeholder** | System prompts library | Placeholder for clean system prompts. |
| [`lib/schemas/responseSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/responseSchema.ts) | **Not Built / Empty Placeholder** | Zod response definitions | Planned validators matching LLM JSON payloads. |
| [`lib/schemas/vivaSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/vivaSchema.ts) | **Not Built / Empty Placeholder** | Zod session validation | Planned validator matching database structures. |
| [`supabase/migrations/003_viva_sessions.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/003_viva_sessions.sql) | **Not Built / Empty Placeholder** | Database schema structure | Planned SQL configuration setting up session tables. |
| [`docs/state_machine.md`](file:///c:/Users/anush/Desktop/AetherED/docs/state_machine.md) | **Not Built / Empty Placeholder** | State machine flowcharts | Planned diagrams detailing state changes and strike progression rules. |

---

## Flow 7: Student Model, Mastery Map, & Spaced Repetition Flow
Manages long-term database user models, curriculum paths, and schedules spaced review sessions (SM2 algorithm).

```
[Save Viva score] -> masteryUpdate.ts (Updates mastery probability)
                            |
[Suggest next action] <- pathOptimizer.ts (Traverses prerequisite graph)
                            |
[Review due indicators] <- spacedRepetition.ts (SM2 calculations)
```

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`app/dashboard/page.tsx`](file:///c:/Users/anush/Desktop/AetherED/app/dashboard/page.tsx) | **Built / Fully Functional** | Student dashboard, [`daysOverdue`](file:///c:/Users/anush/Desktop/AetherED/app/dashboard/page.tsx#L60) | Runs queries to pull student statistics, review schedules, and suggests the next concept to study. |
| [`lib/db/queries.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/db/queries.ts) | **Built / Fully Functional** | [`getStudentThinkingStyle`](file:///c:/Users/anush/Desktop/AetherED/lib/db/queries.ts#L10), [`getMasteredConceptIds`](file:///c:/Users/anush/Desktop/AetherED/lib/db/queries.ts#L18) | Standard database helpers retrieving profile properties and masteries from Supabase. |
| [`lib/mastery/masteryUpdate.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/masteryUpdate.ts) | **Built / Fully Functional** | [`updateMastery`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/masteryUpdate.ts#L10) | Saves the latest test results to `student_model` records. |
| [`lib/mastery/pathOptimizer.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/pathOptimizer.ts) | **Built / Fully Functional** | [`determineNextPath`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/pathOptimizer.ts#L10) | Finds eligible lessons by checking prerequisites and prioritizing concepts with the lowest scores. |
| [`app/api/mastery/path/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/mastery/path/route.ts) | **Built / Mock Handler** | POST route endpoint | Returns a mock path recommendations payload. |
| [`app/api/mastery/update/route.ts`](file:///c:/Users/anush/Desktop/AetherED/app/api/mastery/update/route.ts) | **Built / Mock Handler** | POST route endpoint | Mocks saving mastery state modifications. |
| [`lib/mastery/spacedRepetition.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/spacedRepetition.ts) | **Not Built / Empty Placeholder** | [`calculateNextReview`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/spacedRepetition.ts) | Planned implementation of the SM2 (SuperMemo) algorithm (ease factor, repetition intervals, quality). |
| [`lib/mastery/knowledgeGraph.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/mastery/knowledgeGraph.ts) | **Not Built / Empty Placeholder** | Traversal scripts | Planned utilities for parsing prerequisite mappings. |
| [`lib/db/studentModel.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/db/studentModel.ts) | **Not Built / Empty Placeholder** | Model helper functions | Planned utility wrapper managing student profile updates. |
| [`lib/schemas/studentModelSchema.ts`](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/studentModelSchema.ts) | **Not Built / Empty Placeholder** | Validation schema | Planned validator for user model configurations. |
| [`components/mastery/MasteryCard.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/mastery/MasteryCard.tsx) | **Not Built / Empty Placeholder** | Progress metrics component | Planned visual metrics layout. |
| [`components/mastery/MasteryMap.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/mastery/MasteryMap.tsx) | **Not Built / Empty Placeholder** | Mastery map UI component | Planned graph representation of concepts and prerequisites. |
| [`components/mastery/NextActionCard.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/mastery/NextActionCard.tsx) | **Not Built / Empty Placeholder** | Recommendation UI card | Planned dashboard visual suggesting the next lesson. |
| [`components/mastery/SpacedRepetitionBadge.tsx`](file:///c:/Users/anush/Desktop/AetherED/components/mastery/SpacedRepetitionBadge.tsx) | **Not Built / Empty Placeholder** | Visual status indicators | Planned badge displaying review statuses. |
| [`content/curriculum/knowledge_graph.json`](file:///c:/Users/anush/Desktop/AetherED/content/curriculum/knowledge_graph.json) | **Not Built / Empty Placeholder** | Curriculum mapping data | Planned JSON mapping prerequisite trees. |
| [`content/curriculum/learning_paths.json`](file:///c:/Users/anush/Desktop/AetherED/content/curriculum/learning_paths.json) | **Not Built / Empty Placeholder** | Linear study tracks | Planned tracks database mapping lesson sequences. |
| [`scripts/seedKnowledgeGraph.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/seedKnowledgeGraph.ts) | **Not Built / Empty Placeholder** | Database seeder utility | Planned command-line database seeder script. |
| [`supabase/migrations/006_spaced_repetition.sql`](file:///c:/Users/anush/Desktop/AetherED/supabase/migrations/006_spaced_repetition.sql) | **Not Built / Empty Placeholder** | Database schedule tables | Planned SQL schema declaring tables for spaced repetition schedules. |

---

## Flow 8: CLI Testing Utilities Flow
Command line developer tools used to dry-run features, seed parameters, and verify search logic.

| File Name & Link | Status | Primary Exports & Core Functions | Description & Inner Workings |
| :--- | :--- | :--- | :--- |
| [`scripts/testChunking.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testChunking.ts) | **Built / Fully Functional** | Script execution entry point | Loads `gradient_descent.json`, chunks it, and logs preview blocks to confirm parser logic. |
| [`scripts/testRetrieval.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testRetrieval.ts) | **Built / Fully Functional** | Script execution entry point | Simulates query retrievals locally against concept content. |
| [`scripts/testQueryRag.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testQueryRag.ts) | **Built / Fully Functional** | Script execution entry point | Dry-runs the combination of vector retrieval queries and context sandwich formatting. |
| [`scripts/testContextBuilder.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testContextBuilder.ts) | **Built / Fully Functional** | Script execution entry point | Dry-runs the context sandwich builder with mockup histories. |
| [`scripts/testCognition.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testCognition.ts) | **Built / Fully Functional** | Script execution entry point | Simulates student answers to test intent, emotion, and empathy matrix response strategies. |
| [`scripts/verifyIngestedData.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/verifyIngestedData.ts) | **Built / Fully Functional** | Script execution entry point | Queries the database to confirm matching RAG chunks exist. |
| [`scripts/ingestConcept.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/ingestConcept.ts) | **Built / Fully Functional** | Script execution entry point | CLI script that chunks and indexes concepts into Supabase. |
| [`scripts/testDiagnostic.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testDiagnostic.ts) | **Built / Fully Functional** | Script execution entry point | CLI script that dry-runs diagnostic transcripts and style classification logic offline. |
| [`scripts/testVivaLoop.ts`](file:///c:/Users/anush/Desktop/AetherED/scripts/testVivaLoop.ts) | **Not Built / Empty Placeholder** | Script execution entry point | Planned CLI script simulating a multi-turn oral exam. |

---

