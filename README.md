# AetherED — Socratic EdTech SaaS Platform

AetherED is a voice-first, Socratic learning platform built using Next.js (App Router), Supabase (PostgreSQL), Groq (LLMs & Whisper), and OpenAI (Embeddings). It provides personalized alternative explanations (Deep Dives) and interactive oral examinations (Vivas) to guide students toward deep conceptual mastery.

---

## 1. Product Vision & Socratic Loop
Most learning platforms are passive. AetherED closes the educational feedback loop by analyzing how a student thinks, adapting explanations, and dynamically probing understanding:

*   **Socratic Diagnostic Quiz**: Assesses students' cognitive profiles across 5 thinking styles (analogy, math, systems, code, trial_error) and assigns one of 3 curriculum tracks (beginner, coder, cs).
*   **Concept Video Player**: Delivers single core lecture videos securely via Bunny.net Stream. Progress is tracked via a watch checkpoint gate.
*   **Personalized Deep Dives**: Serves text-based alternative explanations (Analogy First vs Math First) and conceptual flowcharts directly on the lesson page. The system pre-selects their recommended default style, but students can toggle freely.
*   **Socratic Viva Examinations**: Voice-first oral exams that run on a RAG-backed State Machine. It adapts its tone, prompts, and strikes dynamically based on student emotion, intent, and answer quality.
*   **Mastery Update & Spaced Repetition**: Grades the transcript using Llama 70B, calculates mastery probability updates, tracks persistent student misconceptions, and schedules review sessions using a simplified SuperMemo-2 (SM-2) algorithm.

---

## 2. Technical Stack
*   **Framework**: Next.js App Router, React 19 Server/Client Components, TypeScript.
*   **Database**: Supabase PostgreSQL with `pgvector` for embedding searches. Row-Level Security (RLS) is fully configured.
*   **LLM Inference**: Groq API calling **Llama 3.1 8B** (for sub-500ms Socratic viva responses) and **Llama 3.3 70B** (for diagnostic scoring & grading).
*   **Voice Processing**: Groq's **Whisper-Large-v3-Turbo** for fast WebM audio-to-text transcriptions.
*   **Embeddings**: OpenAI's `text-embedding-3-small` (1536 dimensions) for semantic retrieval.
*   **Styling**: Vanilla CSS combined with Tailwind CSS tokens for responsive, premium glassmorphism.

---

## 3. Database Schema
*   `content_chunks`: Stores the modularized chunks (misconceptions, explanations, bridges, rubrics) for semantic RAG lookup.
*   `student_model`: Tracks student thinking styles, assigned tracks, and mastery progress probabilities.
*   `diagnostic_sessions`: Tracks onboarding quiz transcripts and final archetype results.
*   `viva_sessions`: Manages active/archived oral exams, history state matrices, and score metrics.
*   `video_checkpoints`: Tracks percentage watched for core videos to unlock the Socratic viva.
*   `misconception_registry`: Registers and tracks persistent user misconceptions.

---

## 4. Getting Started

### 4.1. Install Dependencies
```bash
npm install
```

### 4.2. Environment Setup
Create a `.env.local` file in the root folder with the following variables:
```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
OPENAI_API_KEY=your-openai-key
GROQ_API_KEY=your-groq-key
BUNNY_API_KEY=your-bunny-key
```

### 4.3. Run the Development Server
```bash
npm run dev
```

---

## 5. Testing & CLI Utilities
We include local CLI test scripts to dry-run logic flows and verify routing mappings:

*   **Test Chunking**: Slices concept JSON layers into standardized RAG chunks.
    ```bash
    npm run test:chunking
    ```
*   **Test Retrieval**: Simulates keyword searches over ingested chunks.
    ```bash
    npm run test:retrieval
    ```
*   **Test Deep Dives**: Verifies style recommendations and registry content parsing.
    ```bash
    npm run test:deep-dive
    ```
*   **Test Diagnostics**: Dry-runs onboarding diagnostic transcripts and style classification logic offline.
    ```bash
    npx tsx scripts/testDiagnostic.ts
    ```
*   **Test Cognitive Matrix**: Verifies empathy tone transitions and response strategies.
    ```bash
    npx tsx scripts/testCognition.ts
    ```
*   **Verify Ingested Data**: Checks database counts and columns in Supabase.
    ```bash
    npx tsx scripts/verifyIngestedData.ts
    ```