# AetherED Codebase Analysis & Re-Architecture Handbook
*The Ultimate Senior Developer Reference Guide for Recreating AetherED*

Hey Intern! Welcome to the team. If you are reading this, you are tasked with understanding AetherED—a cutting-edge, voice-first Socratic Viva (oral exam) and adaptive EdTech platform. Your goal is to be able to build this entire system again from scratch if needed.

This handbook details **every single file** in the codebase. I have structured this as a guide to explain the purpose, inner workings, key exported functions, and engineering rationale for every single configuration, route, component, utility, schema, data file, testing script, and SQL migration in AetherED. Let's dive in.

---

## Table of Contents
1. [Root Configuration & Setup Files](#1-root-configuration-setup-files)
2. [Global Application Layout & CSS](#2-global-application-layout-css)
3. [User Authentication & Landing Flow](#3-user-authentication-landing-flow)
4. [Student Dashboard & Mastery Map](#4-student-dashboard-mastery-map)
5. [Concept Video Lessons & Progress Tracking](#5-concept-video-lessons-progress-tracking)
6. [Voice-First Socratic Viva Examination System](#6-voice-first-socratic-viva-examination-system)
7. [Socratic Diagnostic Testing Pipeline](#7-socratic-diagnostic-testing-pipeline)
8. [Semantic RAG (Retrieval-Augmented Generation) Engine](#8-semantic-rag-retrieval-augmented-generation-engine)
9. [Cognitive State Machine & AI Orchestration](#9-cognitive-state-machine-ai-orchestration)
10. [Database Queries & Adaptive Mastery Logic](#10-database-queries-adaptive-mastery-logic)
11. [Zod Validation Schemas](#11-zod-validation-schemas)
12. [Curriculum JSON Content Datasets](#12-curriculum-json-content-datasets)
13. [CLI Test Scripts & Ingestion Utilities](#13-cli-test-scripts-ingestion-utilities)
14. [PostgreSQL Supabase Migration Scripts](#14-postgresql-supabase-migration-scripts)

---

## 1. Root Configuration & Setup Files

These files configure the build environment, module resolution, package dependencies, environment variables, and metadata definitions.

### 1. `package.json`
*   **Purpose**: Manages project metadata, npm scripts, and third-party dependencies.
*   **Inner Workings**: Configures standard Next.js scripts (`dev`, `build`, `start`, `lint`) and test scripts.
*   **Key Dependencies**:
    *   `next` (^16.2.7) / `react` (^19.2.7) / `react-dom` (^19.2.7): Core framework using React 19 Server Components.
    *   `@supabase/auth-helpers-nextjs` (^0.10.0) / `@supabase/supabase-js` (^2.107.0): Handles authentication, token management, and PostgreSQL database queries.
    *   `tailwindcss` (^4.3.1) & `@tailwindcss/postcss`: Styling engine using the new PostCSS-based config.
    *   `groq-sdk` (^1.2.1): Fast LLM inference client for Groq's APIs.
    *   `zod` (^3.23.8): Runtime schema validation.
    *   `tsx` (^4.19.0): DEV utility to run TypeScript command line scripts directly.
*   **Intern Re-Creation Tip**: If recreating, run `npm init -y`, then install these versions exactly. Keep an eye on Tailwind CSS v4, which no longer uses `tailwind.config.js` but imports directly into CSS.

### 2. `tsconfig.json`
*   **Purpose**: Configures TypeScript compiler settings for static analysis.
*   **Inner Workings**: Targets `ES2017`, enables absolute path aliases via `@/*` pointing to `./*`, and registers Next.js plugin type-checking. Key settings:
    *   `"moduleResolution": "bundler"`: Resolves packages modernly.
    *   `"jsx": "preserve"`: Delegates JSX translation to Next.js.
    *   `"strict": true`: Enforces type safety.

### 3. `next.config.js`
*   **Purpose**: Standard configuration for Next.js features and build parameters.
*   **Inner Workings**: Currently exports an empty object (`const nextConfig = {}`), which lets Next.js default to standard Turbopack compiler behavior.

### 4. `postcss.config.js`
*   **Purpose**: Hooks up PostCSS plugins for CSS compilation.
*   **Inner Workings**: Maps `@tailwindcss/postcss` for Tailwind v4.0 processing:
    ```javascript
    module.exports = {
      plugins: { "@tailwindcss/postcss": {} }
    };
    ```

### 5. `README.md`
*   **Purpose**: General developer instructions describing the RAG-based Viva Engine.

### 6. `Video_structure.md`
*   **Purpose**: Explains lesson video segments (e.g. Hooks, Analogy, Math, Intuition, and Practical Challenges) and their timestamps. Used for sync matching and playback logic.

### 7. `.env.local`
*   **Purpose**: Stores private environment variables locally.
*   **Variables**:
    *   `NEXT_PUBLIC_SUPABASE_URL`: Supabase project endpoint.
    *   `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Client-safe anon key.
    *   `SUPABASE_SERVICE_ROLE_KEY`: Admin API key (bypass RLS - server only).
    *   `GROQ_API_KEY`: Key for LLM & Whisper access.

---

## 2. Global Application Layout & CSS

These files establish the styling framework and the container layout structure.

### 8. `app/globals.css`
*   **Purpose**: Global style definitions.
*   **Inner Workings**: Uses `@import "tailwindcss";` to load Tailwind v4.0. No custom configuration is needed; Tailwind v4 extracts colors and utility variables directly from CSS variables.

### 9. `app/layout.tsx`
*   **Purpose**: Root HTML wrapper layout required by Next.js App Router.
*   **Inner Workings**: Wraps all children components in the standard HTML shell. Imports `globals.css` and sets metadata (Title: `AetherED — Learn AI until you actually understand it`).

---

## 3. User Authentication & Landing Flow

This layer controls student onboarding, route guarding, and credentialed session checks.

### 10. `app/page.tsx`
*   **Purpose**: AetherED public landing page.
*   **Inner Workings**:
    1.  Acts as a Server Component.
    2.  Checks Supabase auth session. If the user is logged in, calls `redirect("/dashboard")` to bypass the landing page.
    3.  Renders a sticky navigation bar, a high-converting hero section, a "How it Works" step-by-step block, a platform comparison grid, and signup CTAs.
*   **Senior Dev Tip**: Because Next.js 15 makes `cookies()` async, you *must* await it before passing it to `createServerComponentClient({ cookies: (() => cookieStore) as any })` to avoid TypeScript compile-time mismatch and runtime errors.

### 11. `app/login/page.tsx`
*   **Purpose**: User sign-in interface.
*   **Inner Workings**:
    1.  Marked `"use client"` at the top since it manages state variables (`email`, `password`, `error`, `isLoading`).
    2.  Provides standard email/password inputs.
    3.  On submission, invokes `await supabase.auth.signInWithPassword({ email, password })`. On success, redirects the browser to `/dashboard` using `useRouter()`.
*   **Key Functions**:
    *   `handleLogin(e)`: Form interceptor validating credentials and requesting Supabase sign-in.

### 12. `app/signup/page.tsx`
*   **Purpose**: Student registration form.
*   **Inner Workings**:
    1.  Client component with inputs for `email`, `password`, and `confirmPassword`.
    2.  Validates that passwords match and are at least 8 characters.
    3.  Calls `await supabase.auth.signUp({ email, password, options: { emailRedirectTo: ... } })`.
    4.  Upon success, hides the signup inputs and renders a clean "Check your confirmation email" envelope alert.

---

## 4. Student Dashboard & Mastery Map

The home base showing progress, Spaced Repetition tasks, and next recommended actions.

### 13. `app/dashboard/page.tsx`
*   **Purpose**: The central student portal displaying curriculum mastery.
*   **Inner Workings**:
    1.  Server Component. Rejects unauthenticated requests to `/login`.
    2.  Executes 5 parallel database queries via `Promise.all`:
        *   `student_model`: Gets current concept mastery statistics.
        *   `concepts`: Pulls all system concepts (name, difficulty, prereqs).
        *   `viva_sessions`: Retrieves the 5 most recent completed exams.
        *   `spaced_repetition`: Gets review dates for concepts.
        *   `profiles`: Loads basic student metadata (e.g. chosen thinking style).
    3.  Analyzes the knowledge graph: finds the student's next recommended lesson by selecting the concept with the lowest mastery score whose prerequisites are met.
    4.  Renders a visual stats strip (Total Mastered, Average Mastery %, Spaced Repetition reviews due), a Spaced Repetition alert banner, a Grid-based Mastery Map, a Spaced Repetition review queue, and a "Next Action" recommendation card.
*   **Key Logic**:
    *   `prereqsMet`: Helper mapping concept prerequisites to student mastery records. Returns true if the prerequisite concept's mastery probability exceeds `0.5` or has not been attempted.

---

## 5. Concept Video Lessons & Progress Tracking

Before taking the Viva, the student must watch the lecture. These files control playback gates and signed streaming access.

### 14. `app/learn/[conceptId]/page.tsx`
*   **Purpose**: The video lesson container.
*   **Inner Workings**:
    1.  Receives `params.conceptId` from the route router (e.g., `gradient_descent`).
    2.  Queries the `concepts` table for metadata (name, difficulty, cluster, video ID).
    3.  Fetches existing user video checkpoint to see how much they have watched.
    4.  Renders `ConceptVideoPlayer` alongside the locked `CheckpointGate` that unlocks the Viva button when the watch progress reaches 80%.

### 15. `app/learn/[conceptId]/LessonClient.tsx`
*   **Purpose**: Client-side state container for the lesson page.
*   **Inner Workings**: Holds local state for `isUnlocked`. Passes `onCheckpointReached` to the video player, changing `isUnlocked` to true. Shows/hides the "Take Socratic Viva" button accordingly.

### 16. `components/video/ConceptVideoPlayer.tsx`
*   **Purpose**: Custom video component.
*   **Inner Workings**: Renders an `<iframe />` to play videos securely. Polls playback time and posts progress updates back to `/api/video/checkpoint`. If the current timestamp crosses the 80% threshold, it triggers `onCheckpointReached()`.

### 17. `components/video/CheckpointGate.tsx`
*   **Purpose**: Locks the Viva exam.
*   **Inner Workings**: Takes `conceptId` and `initiallyUnlocked`. If not unlocked, renders a locked cover state instructing the student that the Socratic Viva unlocks after 80% of the video is watched.

### 18. `lib/video/bunnyStream.ts`
*   **Purpose**: Secure client communicating with Bunny.net.
*   **Inner Workings**: Provides token signing for video playback URLs to prevent users from scraping raw MP4/HLS feeds.
*   **Key Functions**:
    *   `generateSignedUrl(videoId, expirationSeconds)`: Combines private signing keys, IP hashing, and expiration timestamps to create short-lived secure streaming links.

### 19. `lib/video/checkpointManager.ts`
*   **Purpose**: Manages video progress DB records.
*   **Inner Workings**: Communicates with the `video_checkpoints` database table.
*   **Key Functions**:
    *   `recordCheckpoint(studentId, conceptId, watchPercent)`: Inserts or updates progress percentages.
    *   `checkIfVivaUnlocked(studentId, conceptId)`: Queries if `percentage_watched >= 80`. Returns boolean.

### 20. `app/api/video/checkpoint/route.ts`
*   **Purpose**: API endpoint to save play position.
*   **Inner Workings**: Accepts a JSON body containing `conceptId` and `percentage`. Resolves current user, calls `recordCheckpoint`, and returns `vivaUnlocked` status.

### 21. `app/api/video/signed-url/route.ts`
*   **Purpose**: API endpoint providing secure play links.
*   **Inner Workings**: Takes `conceptId` via query parameters, calls `generateSignedUrl`, and returns the authorized link.

### 21a. `content/deep_dives/deep_dive_registry.json`
*   **Purpose**: Stores text explanations and ASCII/Mermaid flowcharts in different presentation styles.
*   **Inner Workings**: JSON database containing alternative explanations under `analogy_first` and `math_first` keys for each concept.

### 21b. `lib/deep_dive/deepDiveRouter.ts`
*   **Purpose**: Router resolving deep-dive content.
*   **Inner Workings**: Maps diagnosed archetype tags (`analogy`, `trial_error`, `systems` $\implies$ `analogy_first`; `math`, `code` $\implies$ `math_first`) and retrieves matching deep-dive details from the registry database.
*   **Key Functions**:
    *   `getRecommendedStyle(archetype)`: Recommends the default style key.
    *   `getDeepDiveForConcept(conceptId, activeStyle)`: Fetches data for the chosen presentation style.

### 21c. `components/deep_dive/ConceptDeepDive.tsx`
*   **Purpose**: Interactive client interface showing alternative text explanations and flowcharts.
*   **Inner Workings**: Renders tabs for `Real-World Story` and `Math First` styles, highlighting the recommended style matching the student model. Loads content reactively when tabs are clicked and displays Mermaid syntax flowchart blocks.

---

## 6. Voice-First Socratic Viva Examination System

The core examination engine where students speak to defend their understanding.

```
[Student Speaks] -> Recording -> WebM File -> /api/viva/transcribe (Whisper) -> Text
                                                                                   |
[Socratic AI Response] <- /api/viva/respond <- [Cognitive State & RAG Prompt] <----+
```

### 22. `app/viva/[conceptId]/page.tsx`
*   **Purpose**: Socratic Viva exam layout page.
*   **Inner Workings**:
    1.  Verifies the student's credentials and checks if the video checkpoint is unlocked.
    2.  Loads concept details (name, cluster, difficulty).
    3.  Queries the `student_model` to determine the student's preferred Socratic style (defaults to `analogy`).
    4.  Renders the client-side container `VivaPageClient` to initialize the speech engine.

### 23. `app/viva/[conceptId]/VivaPageClient.tsx`
*   **Purpose**: Main client controller for the active Viva session.
*   **Inner Workings**:
    1.  Initiates the session state. If no session is active, triggers `/api/viva/start` to boot the LLM's opening question.
    2.  Tracks active variables: `sessionId`, `firstQuestion`, `isCompleted`, `finalScore`, `history`.
    3.  Renders the `VivaChat` component when ready, or a congratulations dashboard showing rubric results once `isCompleted` is true.

### 24. `components/viva/VivaChat.tsx`
*   **Purpose**: Core React component representing the oral examination interface.
*   **Inner Workings**:
    1.  Integrates browser `AudioContext` and `MediaRecorder` to capture the student's voice directly from the mic.
    2.  Visualizes recording states (pulses background rings when recording).
    3.  Contains Text-to-Speech (TTS) integration using standard `window.speechSynthesis`. Automatically reads aloud the AI's question as it arrives.
    4.  Processes answers: uploads the spoken WebM audio blob to `/api/viva/transcribe` -> receives text transcript -> posts transcript to `/api/viva/respond` -> receives the next question and updates the interface.
    5.  Tracks strikes (0-4 indicator dots) and triggers a warning or completion model when the session finishes.
*   **Key Functions**:
    *   `startRecording()`: Requests microphone access and configures recording format (`audio/webm`).
    *   `stopRecording()`: Stops the stream, assembles audio chunks, and pushes the binary blob to the transcription endpoint.
    *   `speakQuestion(text)`: Configures TTS voice properties and queues vocal playback.

### 25. `components/viva/VivaQuestion.tsx`
*   **Purpose**: Displays the Socratic question.
*   **Inner Workings**: Renders the current tutor question with clean typography.

### 26. `components/viva/StrikeIndicator.tsx`
*   **Purpose**: Renders the strike tracking dots.
*   **Inner Workings**: Displays 4 indicator dots. Green/Gray dots represent clear status; red warning dots appear as the student's strike count rises.

### 27. `components/viva/EmotionDebugPanel.tsx`
*   **Purpose**: Developer panel displaying real-time cognitive metrics.
*   **Inner Workings**: Collapsible panel showing the classified emotion, student intent, response strategy used, and RAG search logs for debugging purposes.

### 28. `components/viva/TacticalRetreatPrompt.tsx`
*   **Purpose**: Modal overlay triggered when a student hits Strike 4.
*   **Inner Workings**: Alerts the student that they have reached a roadblock. Renders remediation guides (e.g. "Try writing this code block in python") to help them recover.

### 29. `components/shared/LoadingViva.tsx`
*   **Purpose**: Loading screen with a pulsing spinner and random messages.

### 30. `app/api/viva/start/route.ts`
*   **Purpose**: API to kick off a Viva session.
*   **Inner Workings**:
    1.  Checks if the user has watched >= 80% of the lesson.
    2.  Fetches user profile thinking style and list of mastered concept IDs.
    3.  Inserts a new row in `viva_sessions` with `status: 'active'`.
    4.  Queries the RAG pipeline for the opening question metadata context.
    5.  Calls `generateVivaQuestion` to generate the opening question, stores it in the session history array, and returns it to the client.

### 31. `app/api/viva/respond/route.ts`
*   **Purpose**: Main response API during the oral exam.
*   **Inner Workings**:
    1.  Authenticates user and pulls active session details from `viva_sessions`.
    2.  Runs emotion and intent analysis on the student's answer in parallel using Groq.
    3.  Pulls RAG context for the concept and the student's answer.
    4.  Applies the Empathy Matrix mapping. Selects a response strategy detailing tone guidelines, pedagogical depth adjustments, and strike actions.
    5.  Assembles the system prompt, appends conversation history, and calls the Groq LLM.
    6.  Expects a JSON reply containing the next question, misconception detections, and target strike updates.
    7.  Saves the updated conversation state, strike count, and emotion state to the database, and returns the next Socratic question to the client.

### 32. `app/api/viva/transcribe/route.ts`
*   **Purpose**: API to transcribe voice responses.
*   **Inner Workings**: Converts the client's WebM audio blob into a virtual WebM file in memory, uploads it to Groq's Whisper API (`whisper-large-v3-turbo` model), and returns the transcribed text.

### 33. `app/api/viva/score/route.ts`
*   **Purpose**: API to grade the session.
*   **Inner Workings**:
    1.  Invoked when a Viva concludes (either successfully completed or by hitting the strike cap).
    2.  Pulls the concept's grading rubric and the entire session transcript.
    3.  Assembles a grading prompt instructing the LLM to output a JSON breakdown detailing: `understanding_depth`, `mastery_score`, `misconceptions_detected`, `confidence_gap`, `path_recommendation`, and supporting `evidence`.
    4.  Saves the score, updates the student's mastery profile in `student_model`, and closes the session.

---

## 7. Socratic Diagnostic Testing Pipeline

When onboarding, students take a 5-question oral test to determine their learning archetype.

### 34. `app/diagnostic/page.tsx`
*   **Purpose**: Diagnostic entry container.
*   **Inner Workings**: Serves as a static page mounting the interactive `DiagnosticChat` client wrapper.

### 35. `app/diagnostic/results/page.tsx`
*   **Purpose**: Renders the diagnosed profile.
*   **Inner Workings**: Fetches the profile to display their designated archetype (e.g. Analogy First, Math First) along with learning tips.

### 36. `components/diagnostic/DiagnosticChat.tsx`
*   **Purpose**: Interactive voice diagnostic interface.
*   **Inner Workings**:
    1.  Step-by-step chat interface presenting questions from `diagnostic_questions.json`.
    2.  Captures voice audio, transcribes it, and posts answers sequentially.
    3.  Maintains current question index. Once all questions are answered, calls `/api/diagnostic/score` and redirects to the results page.

### 37. `components/diagnostic/ThinkingStyleReveal.tsx`
*   **Purpose**: Visual presentation of diagnosed learning archetypes.
*   **Inner Workings**: Shows card layouts, emojis, and learning recommendations depending on their thinking style.

### 38. `lib/ai/diagnosticPrompts.ts`
*   **Purpose**: System instructions for the diagnostic grader.
*   **Inner Workings**: Guides the LLM to review diagnostic answers and classify them into a thinking style (analogy, math, code, or systems first).

### 39. `lib/cognition/diagnosticScorer.ts`
*   **Purpose**: Scoring calculations for style classification.
*   **Inner Workings**: Parses diagnostic transcripts and invokes Groq to score the student's responses based on style indicators.
*   **Key Functions**:
    *   `scoreDiagnosticTranscript(answers)`: Maps answers to prompts, runs classification, and returns the dominant style.

### 40. `app/api/diagnostic/start/route.ts`
*   **Purpose**: Initializes diagnostic session tracking.
*   **Inner Workings**: Authenticates user and returns the list of diagnostic questions.

### 41. `app/api/diagnostic/respond/route.ts`
*   **Purpose**: Saves intermediate answers.
*   **Inner Workings**: Stores student transcripts for each diagnostic question in Supabase.

### 42. `app/api/diagnostic/score/route.ts`
*   **Purpose**: Evaluates and saves their learning style.
*   **Inner Workings**: Processes diagnostic transcripts, calls `scoreDiagnosticTranscript`, and updates the student's profile in Supabase.

---

## 8. Semantic RAG (Retrieval-Augmented Generation) Engine

The knowledge retrieval system. Slices concept data, runs semantic vector searches, and packages context for the Socratic prompt.

```
Concept JSON -> Chunker -> Chunks -> Embeddings -> Vector Search -> Context Sandwich
```

### 43. `lib/rag/chunker.ts`
*   **Purpose**: Slices concept JSONs into distinct, searchable RAG blocks.
*   **Inner Workings**:
    1.  Parses the 10-layer concept schema.
    2.  Generates structured text outputs containing headers (e.g., `Concept: Gradient Descent | Layer: misconception`) and content.
    3.  Returns an array of `RagChunk` records.
*   **Key Functions**:
    *   `chunkConcept(concept)`: Orchestrates layer parsing.
    *   `createChunk(...)`: Assembles chunk IDs, text structures, and metadata tags.

### 44. `lib/rag/queryRag.ts`
*   **Purpose**: Main query orchestrator for RAG.
*   **Inner Workings**:
    1.  Loads/caches concept data.
    2.  Runs retrieval processes for misconceptions, explanation styles, and bridges.
    3.  Reranks matched chunks, taking the top N results.
    4.  Calls the context builder to assemble the prompt sandwich.
*   **Key Functions**:
    *   `queryRag(input)`: Orchestrates the entire retrieval-to-sandwich pipeline.

### 45. `lib/rag/retrievers.ts`
*   **Purpose**: Specialized RAG retrievers.
*   **Inner Workings**: Uses exact query matching and keyword heuristics (will interface with vector cosine similarity search in production).
*   **Key Functions**:
    *   `retrieveMisconceptionAndRubric(...)`: Matches misconceptions.
    *   `retrieveStyleExplanation(...)`: Matches content to the student's learning style.
    *   `retrieveMasteredBridges(...)`: Finds connections to mastered concepts.

### 46. `lib/rag/reranker.ts`
*   **Purpose**: Local keyword reranking engine.
*   **Inner Workings**: Scores chunks based on overlapping terms, layer priorities, and matching parameters.
*   **Key Functions**:
    *   `rerankChunks(chunks, query)`: Returns sorted, scored chunks.

### 47. `lib/rag/contextBuilder.ts`
*   **Purpose**: Assembles prompts for the LLM.
*   **Inner Workings**:
    1.  Combines system rules, retrieved concept data, rubrics, and the current student answer.
    2.  Generates a system prompt sandwich ensuring the LLM replies inside the defined parameters.
*   **Key Functions**:
    *   `buildContextSandwich(params)`: Returns the assembled prompt string.

### 48. `lib/rag/ingestConcept.ts`
*   **Purpose**: Core ingestion handler for writing chunks to the database.
*   **Inner Workings**: Validates, chunks, converts to embeddings, and inserts content chunks into Supabase.
*   **Key Functions**:
    *   `ingestConcept(conceptJson)`: Processes concept JSON and runs DB insertions.

### 49. `app/api/rag/ingest/route.ts`
*   **Purpose**: Ingestion API endpoint.
*   **Inner Workings**: Accepts concept JSON data and invokes the ingestion pipeline.

### 50. `app/api/rag/query/route.ts`
*   **Purpose**: Query API endpoint.
*   **Inner Workings**: Accepts query JSON data and returns RAG search results for testing.

---

## 9. Cognitive State Machine & AI Orchestration

This layer handles emotion detection, intent classification, LLM calls, and pedagogical response rules.

### 51. `lib/ai/llmClient.ts`
*   **Purpose**: Standard wrapper interface for Groq LLM calls.
*   **Inner Workings**: Uses the fetch API to call the Groq completions endpoint. Implements a 1-second timeout and falls back to deterministic mock completions if offline or if the API key is missing.
*   **Key Functions**:
    *   `callGroqLLM(messages, options)`: Sends message arrays to Groq.
    *   `generateVivaQuestion(systemPrompt, history, userMessage)`: Generates and parses the opening Socratic question.

### 52. `lib/ai/embeddingClient.ts`
*   **Purpose**: Generates vector representations.
*   **Inner Workings**: Interfaces with embeddings models to output numerical representation arrays.
*   **Key Functions**:
    *   `generateEmbedding(text)`: Returns numerical vector arrays.

### 53. `lib/ai/prompts.ts`
*   **Purpose**: Storage file for common system prompt structures.

### 54. `lib/cognition/detectEmotion.ts`
*   **Purpose**: Emotion classification.
*   **Inner Workings**: Uses Groq to classify student replies into one of four emotions: `confused`, `frustrated`, `curious`, or `confident`.
*   **Key Functions**:
    *   `detectEmotion(studentAnswer, history)`: Returns detected emotion tag.

### 55. `lib/cognition/detectIntent.ts`
*   **Purpose**: Intent classification.
*   **Inner Workings**: Uses Groq to classify student replies into one of three intents: `answering`, `asking_help`, or `diverging`.
*   **Key Functions**:
    *   `detectIntent(studentAnswer, history)`: Returns detected intent tag.

### 56. `lib/cognition/empathyMatrix.ts`
*   **Purpose**: The decision engine of the cognitive state machine.
*   **Inner Workings**: Maps cognitive metrics to a defined pedagogical `ResponseStrategy` (specifying tone, depth, strike increment, and whether to trigger a coding challenge).
*   **Key Functions**:
    *   `determineResponseStrategy(emotion, intent, answerQuality, currentStrike)`: Returns a `ResponseStrategy` containing exact prompt instructions.

### 57. `lib/cognition/strikeManager.ts`
*   **Purpose**: Manages user strikes.
*   **Inner Workings**: Tracks strike counts in the database, updating the counter to prevent loops.
*   **Key Functions**:
    *   `getCurrentStrike(sessionId)`, `incrementStrike(sessionId)`, `resetStrike(sessionId)`.

---

## 10. Database Queries & Adaptive Mastery Logic

Handles user profiles, spaced repetition scheduling, and knowledge graph paths.

### 58. `lib/db/supabaseClient.ts`
*   **Purpose**: Establishes connections to Supabase.
*   **Inner Workings**: Exports `supabaseAnon` (respects RLS) and `supabaseAdmin` (bypasses RLS).

### 59. `lib/db/queries.ts`
*   **Purpose**: Common database queries.
*   **Inner Workings**: Provides quick access to profile data and user model stats.
*   **Key Functions**:
    *   `getStudentThinkingStyle(userId)`: Reads user's diagnosed archetype.
    *   `getMasteredConceptIds(userId)`: Returns concept IDs where `mastery_probability > 0.8`.

### 60. `lib/db/studentModel.ts`
*   **Purpose**: Helper to structure student models.

### 61. `lib/mastery/knowledgeGraph.ts`
*   **Purpose**: Graph representation calculations.
*   **Inner Workings**: Maps dependencies between concepts to build logical learning paths.

### 62. `lib/mastery/masteryUpdate.ts`
*   **Purpose**: Saves test results.
*   **Inner Workings**: Calculates new mastery stats based on Viva scores and updates the database.
*   **Key Functions**:
    *   `updateMastery(studentId, conceptId, score)`: Stores the latest Viva score and updates the mastery list inside `student_model`.

### 63. `lib/mastery/pathOptimizer.ts`
*   **Purpose**: Adaptive learning path recommendations.
*   **Inner Workings**: Suggests next steps based on current concept mastery scores.
*   **Key Functions**:
    *   `determineNextPath(studentId, conceptId)`: Recommends the next pedagogical step.

### 64. `lib/mastery/spacedRepetition.ts`
*   **Purpose**: Spaced repetition scheduler.
*   **Inner Workings**: Implements the SuperMemo-2 (SM2) algorithm to schedule next review dates.
*   **Key Functions**:
    *   `calculateNextReview(easeFactor, intervals, repetitions, score)`: Calculates next review date.

### 65. `app/api/mastery/path/route.ts`
*   **Purpose**: API to fetch next path.
*   **Inner Workings**: Calls `determineNextPath` and returns recommendation.

### 66. `app/api/mastery/update/route.ts`
*   **Purpose**: API to update mastery.
*   **Inner Workings**: Calls `updateMastery` and returns updated stats.

---

## 11. Zod Validation Schemas

Enforces data integrity.

### 67. `lib/schemas/conceptSchema.ts`
*   **Purpose**: Schema for 10-layer concepts.
*   **Inner Workings**: Validates structured curriculum properties (e.g. concept ID, layers, prerequisites, prof notes).

### 68. `lib/schemas/chunkSchema.ts`
*   **Purpose**: Schema for individual split RAG chunks.

### 69. `lib/schemas/diagnosticSchema.ts`
*   **Purpose**: Schema for diagnostic questions.

### 70. `lib/schemas/responseSchema.ts`
*   **Purpose**: Schema for Socratic response structures.

### 71. `lib/schemas/studentModelSchema.ts`
*   **Purpose**: Schema for user mastery models.

### 72. `lib/schemas/vivaSchema.ts`
*   **Purpose**: Schema for Viva sessions.

---

## 12. Curriculum JSON Content Datasets

The curriculum content files loaded into the system.

### 73. `content/concepts/gradient_descent.json`
*   **Purpose**: Curriculum data for the Gradient Descent concept.

### 74. `content/concepts/placeholder_concept.json`
*   **Purpose**: Empty placeholder concept schema.

### 75. `content/curriculum/knowledge_graph.json`
*   **Purpose**: Defines relationship connections between concepts.

### 76. `content/curriculum/learning_paths.json`
*   **Purpose**: Defines sequence tracks for learning paths.

### 77. `content/diagnostic/diagnostic_questions.json`
*   **Purpose**: The 5 diagnostic questions used to identify student archetypes.

### 78. `content/diagnostic/thinking_style_rubric.json`
*   **Purpose**: Rubric mappings used to score diagnostic replies.

---

## 13. CLI Test Scripts & Ingestion Utilities

Command-line utilities for tests, database seeding, and chunk validation.

### 79. `scripts/testChunking.ts`
*   **Purpose**: Validates the chunking logic.
*   **Inner Workings**: Loads `gradient_descent.json`, parses and chunks it, and prints a console preview.

### 80. `scripts/testRetrieval.ts`
*   **Purpose**: Tests semantic retrieval queries.
*   **Inner Workings**: Runs RAG retrievers against local cached chunks and outputs matching results.

### 81. `scripts/testQueryRag.ts`
*   **Purpose**: Tests the orchestrator query pipeline.

### 82. `scripts/testCognition.ts`
*   **Purpose**: Tests the cognitive state machine.
*   **Inner Workings**: Simulates user responses and validates intent, emotion, and empathy matrix strategy mapping.

### 83. `scripts/testContextBuilder.ts`
*   **Purpose**: Simulates prompt assembly.

### 84. `scripts/testDiagnostic.ts`
*   **Purpose**: Tests diagnostic scoring locally.

### 85. `scripts/testVivaLoop.ts`
*   **Purpose**: Simulates a multi-turn Socratic examination.

### 86. `scripts/ingestConcept.ts`
*   **Purpose**: CLI script to upload chunks and embeddings to Supabase.

### 87. `scripts/seedKnowledgeGraph.ts`
*   **Purpose**: Seeds the concepts and curriculum data.

### 88. `scripts/generateSignedUrl.ts`
*   **Purpose**: Verification script generating Bunny.net streaming tokens.

### 89. `scripts/verifyIngestedData.ts`
*   **Purpose**: Validates table structures and rows inside Supabase.

### 89a. `scripts/testDeepDiveRouter.ts`
*   **Purpose**: Unit tests verifying deep-dive variant resolution and style recommendations.

---

## 14. PostgreSQL Supabase Migration Scripts

SQL scripts to set up PostgreSQL schemas.

### 90. `supabase/migrations/001_init.sql`
*   **Purpose**: Database init script.
*   **Inner Workings**: Sets up standard profiles, permissions, and security policies.

### 91. `supabase/migrations/002_vector_chunks.sql`
*   **Purpose**: Enables the `pgvector` extension.
*   **Inner Workings**: Configures vector columns, dimensions (1536), and cosine distance indexes for chunk searches.

### 92. `supabase/migrations/003_viva_sessions.sql`
*   **Purpose**: Sets up tables for tracking oral exams.
*   **Inner Workings**: Defines the `viva_sessions` schema, columns, and foreign key relations.

### 93. `supabase/migrations/004_diagnostic_sessions.sql`
*   **Purpose**: Sets up diagnostic tracking tables.

### 94. `supabase/migrations/005_video_checkpoints.sql`
*   **Purpose**: Configures checkpoint tracking columns.

### 95. `supabase/migrations/006_spaced_repetition.sql`
*   **Purpose**: Configures spaced repetition tracking.

---
*Document Compiled by Antigravity AI Coding Assistant.*

