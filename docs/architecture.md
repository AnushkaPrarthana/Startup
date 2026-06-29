# AetherED — Production Architecture Specifications

This document defines the architecture, design choices, database schema, and operational pipelines of the **AetherED** platform.

---

## 1. System Vision & Core Feedback Loop

AetherED is a Socratic EdTech tutoring platform. The learning cycle consists of:
1.  **Onboarding Diagnostic Quiz**: Student responds to 8 questions to diagnose their learning style archetype.
2.  **Concept Video Lecture**: Playback of a single core lecture video per concept.
3.  **Personalized Deep Dive**: A text and flowchart container presenting alternative explanations tailored to different thinking styles. The student can toggle tabs (`⭐ Real-World Story` vs `📐 Math First`) freely at any time.
4.  **Socratic Viva Examination**: A voice-first, multi-turn oral exam evaluating deep understanding and identifying misconceptions.
5.  **Mastery Progression & Spaced Repetition**: Dynamic probability updates and SM-2 based review scheduling.

```mermaid
graph TD
    A[Onboarding Diagnostic Quiz] -->|Detect Archetype| B[Student Model]
    B -->|Pre-Select Recommended Tab| C[Personalized Deep Dive Panel]
    C -->|Read Text & Flowcharts| D[Single Core Concept Video]
    D -->|Track Watch Progress >= 80%| E[Socratic Viva Session]
    E -->|Grade Answer Quality| F[Mastery & Spaced Repetition Engine]
    F -->|Determine Next Concept| D
```

---

## 2. Technology Stack & Key Decisions

### Frontend & API Gateway (Next.js)
*   **Framework**: Next.js App Router (React Server Components for data fetching, Client Components for interactive UI components like `VivaChat` and `ConceptDeepDive`).
*   **Language**: Strict TypeScript (`tsconfig.json` with strict type checks enabled).
*   **Styling**: Vanilla CSS with Tailwind CSS tokens for clean, responsive, and glassmorphic designs.
*   **Media Playback**: HTML5 video with HLS.js or Video.js for streaming core videos securely.

### Database & Security (Supabase)
*   **Database**: PostgreSQL with `pgvector` extension for vector search and metadata-backed RAG queries.
*   **Row-Level Security (RLS)**: Enforced on all tables. Authenticated client requests read and write data scoped strictly to `auth.uid() = user_id`.
*   **Admin Access**: Server-side scripts (e.g., ingestion, system scoring updates) bypass RLS via the `SUPABASE_SERVICE_ROLE_KEY` using `supabaseAdmin`.

### AI Models & Orchestration (Groq & OpenAI)
*   **Embeddings**: OpenAI's `text-embedding-3-small` producing **1536-dimensional** vector embeddings for text chunks.
*   **Socratic Viva Engine**: Groq's API calling **Llama 3.1 8B (llama-3.1-8b-instant)**. Chosen for sub-500ms latency to preserve conversational flow.
*   **Diagnostic & Grading Engine**: Groq's API calling **Llama 3.3 70B (llama-3.3-70b-versatile)**. Chosen for deep cognitive classification and scoring precision.

### Video Storage & Security (Bunny.net Stream)
*   **Delivery**: Bunny.net Stream library with token authentication enabled.
*   **Security**: URLs are short-lived signed tokens bound to the user's IP address with a 4-hour expiration time (`expiresAt = Date.now() + 14400`).

---

## 3. Database Schema Design (PostgreSQL)

### 3.1. `content_chunks`
Stores modularized RAG content extracted from the 10-layer concept schema.
```sql
CREATE TABLE content_chunks (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  concept_id    TEXT NOT NULL,
  chunk_id      TEXT NOT NULL UNIQUE,
  layer_type    TEXT NOT NULL, -- 'core', 'explanation', 'misconception', 'rubric', 'bridge', etc.
  layer_number  INTEGER NOT NULL,
  content       TEXT NOT NULL,
  embedding     VECTOR(1536),
  metadata      JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Cosine similarity search index
CREATE INDEX content_chunks_embedding_idx ON content_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 10);
CREATE INDEX content_chunks_concept_id_idx ON content_chunks (concept_id);
CREATE INDEX content_chunks_layer_type_idx ON content_chunks (layer_type);
```

### 3.2. `student_model`
Tracks the global state, learning path track, and concept mastery levels of each student.
```sql
CREATE TABLE student_model (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id            TEXT NOT NULL,
  mastery_probability   FLOAT NOT NULL DEFAULT 0.3,
  viva_count            INTEGER NOT NULL DEFAULT 0,
  thinking_style        TEXT, -- 'analogy', 'math', 'systems', 'code', 'trial_error'
  assigned_track        TEXT CHECK (assigned_track IN ('beginner', 'coder', 'cs')),
  diagnostic_complete   BOOLEAN DEFAULT FALSE,
  last_viva_at          TIMESTAMPTZ,
  review_due_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  
  UNIQUE (user_id, concept_id)
);

CREATE INDEX idx_student_model_user ON student_model(user_id);
CREATE INDEX idx_student_model_due ON student_model(review_due_at);
```

### 3.3. `diagnostic_sessions`
Captures onboarding transcript histories and diagnostic quiz outcomes.
```sql
CREATE TABLE diagnostic_sessions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status                  TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  current_question_index  INTEGER NOT NULL DEFAULT 0,
  answers                 JSONB NOT NULL DEFAULT '[]', -- array of DiagnosticAnswer items
  detected_archetype      TEXT,
  archetype_confidence    FLOAT,
  archetype_distribution  JSONB,
  thinking_style          TEXT,
  assigned_track          TEXT CHECK (assigned_track IN ('beginner', 'coder', 'cs')),
  started_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at            TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX diagnostic_sessions_user_id_idx ON diagnostic_sessions(user_id);
CREATE INDEX diagnostic_sessions_status_idx ON diagnostic_sessions(status);
```

### 3.4. `viva_sessions`
Represents active and archived multi-turn oral examinations.
```sql
CREATE TABLE viva_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id        TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  strike_number     INTEGER NOT NULL DEFAULT 0,
  session_history   JSONB NOT NULL DEFAULT '[]', -- array of Message items
  scores_metadata   JSONB NOT NULL DEFAULT '[]', -- array of QuestionScore items
  thinking_style    TEXT,
  emotion_state     TEXT,
  final_score       INTEGER,
  score_details     JSONB, -- full VivaScore breakdown
  started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_viva_sessions_user ON viva_sessions(student_id);
CREATE INDEX idx_viva_sessions_concept ON viva_sessions(concept_id);
```

### 3.5. `video_checkpoints`
Logs playback completion flags to restrict viva exam access.
```sql
CREATE TABLE video_checkpoints (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id          TEXT NOT NULL,
  percentage_watched  INTEGER NOT NULL CHECK (percentage_watched BETWEEN 0 AND 100),
  watched_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_video_checkpoints_lookup ON video_checkpoints(user_id, concept_id, percentage_watched);
```

### 3.6. `misconception_registry`
Persists active student misconceptions detected during viva evaluations.
```sql
CREATE TABLE misconception_registry (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id      TEXT NOT NULL,
  misconception   TEXT NOT NULL,
  detected_at     TIMESTAMPTZ DEFAULT NOW(),
  resolved_at     TIMESTAMPTZ,
  
  UNIQUE (user_id, concept_id, misconception)
);

CREATE INDEX idx_misconceptions_lookup ON misconception_registry(user_id, concept_id);
```

---

## 4. Subsystems & Pipelines

### 4.1. Onboarding & Diagnostic Quiz Subsystem
The onboarding quiz diagnoses a user's learning archetype and track via a short conversation.

1.  **Start Request**: POST `/api/diagnostic/start` checks for existing sessions. If none, it creates one and returns the first question from `diagnostic_questions.json`.
2.  **Submit Answers**: POST `/api/diagnostic/respond` accepts the current answer, appends it to `diagnostic_sessions.answers`, updates `current_question_index`, and returns the next question.
3.  **Completion & Scoring**: POST `/api/diagnostic/score` runs once all 8 questions are answered:
    *   Formats the answers into a plain-text transcript.
    *   Invokes `scoreDiagnosticTranscript` calling Llama 3.3 70B with system prompt templates from `diagnosticPrompts.ts`.
    *   Saves outcomes (`detected_archetype`, `assigned_track`, and the complete distribution mapping) into `diagnostic_sessions` and `student_model`.
    *   Redirects the student to their dashboard.

```
Diagnostic Archetype Mapping Rules:
- analogy      -> Assigned Track: beginner
- trial_error  -> Assigned Track: beginner
- systems      -> Assigned Track: cs
- math         -> Assigned Track: coder
- code         -> Assigned Track: coder
```

### 4.2. Video Playback & Deep Dive Pipeline
This pipeline serves a single core video and renders interactive, personalized text-based explanations and flowcharts.

1.  **HLS URL Generation**: The player queries GET `/api/video/signed-url?conceptId=X`. Returns signed Bunny.net credentials for the concept's single core lecture video.
2.  **Watch Gate**: Playback triggers updates to POST `/api/video/checkpoint`. At $\ge 80\%$ watch progress, the concept's viva exam is unlocked.
3.  **Interactive Deep Dive**:
    *   The `/learn/[conceptId]` page mounts the [ConceptDeepDive.tsx](file:///c:/Users/anush/Desktop/AetherED/components/deep_dive/ConceptDeepDive.tsx) component.
    *   It retrieves the student's diagnosed archetype from the database and resolves their recommended default style using `getRecommendedStyle`:
        | Diagnosed Archetype | Recommended Style | Key | UI Tab |
        |---|---|---|---|
        | `analogy` / `trial_error` / `systems` | Real-World Story | `analogy_first` | ⭐ Real-World Story |
        | `math` / `code` | Math First | `math_first` | 📐 Math First |
    *   The recommended tab is pre-selected by default.
    *   The student can freely toggle between tabs to view the different markdown explanations and Mermaid flowcharts loaded from `deep_dive_registry.json`.

### 4.3. Socratic Viva Dialogue Engine (RAG + State Machine)
The viva exam uses a structured state machine and RAG to dynamically probe a student's understanding.

```
Each Viva question follows a strict 4-turn block sequence in `session_history`:
Turn 0 (assistant): Main question -> Student answers
Turn 1 (user): Student response recorded
Turn 2 (assistant): Socratic probe -> Student answers
Turn 3 (user): Student response recorded -> Advance to next question
```

#### Detailed Execution Steps per Message Post:
1.  **Post Request**: POST `/api/viva/respond` parses request coordinates (`sessionId`, `studentAnswer`, `conceptId`).
2.  **State Evaluation**: The system determines the current block turn by checking `sessionHistory.length % 4`:
    *   **Phase A (Main Question Answered)**:
        *   Evaluates the student's answer quality against the concept's scoring rubric using `evaluateAnswerQuality` (calls Llama 3.1 8B).
        *   Classifies emotional state (`confused`, `frustrated`, `curious`, `confident`) via `detectEmotion`.
        *   Resolves response strategy parameters (Tone, Depth, Strike number) from `determineResponseStrategy` in [empathyMatrix.ts](file:///c:/Users/anush/Desktop/AetherED/lib/cognition/empathyMatrix.ts).
        *   Retrieves relevant misconceptions, explanations, and prior concepts from vector storage via `queryRag`.
        *   Assembles the Socratic prompt ("Context Sandwich") via `buildContextSandwich` (Top: persona & emotional guidelines, Middle: RAG contexts & transcript history, Bottom: state rules).
        *   Generates and appends exactly **one** Socratic follow-up probe question to `viva_sessions.session_history` and `viva_sessions.scores_metadata`.
    *   **Phase B (Socratic Probe Answered)**:
        *   Appends the probe answer to the current question's metadata object.
        *   Checks if this was the last question in the concept definition:
            *   *Yes*: Completes the session (`viva_sessions.status = 'completed'`).
            *   *No*: Loads the next main question from the concept definition and appends it to `session_history`.

### 4.4. Post-Viva Mastery & Spaced Repetition Engine
Runs immediately after a viva session is marked `completed`.

1.  **Session Grading**: POST `/api/viva/score` runs Llama 3.3 70B over the complete transcript to construct a structured `VivaScore` object containing `understanding_depth` (`wrong` | `surface` | `conceptual` | `principled`), `mastery_score` (0-100), detected misconceptions, and path recommendations.
2.  **Mastery Probability Delta**: Updates the student model probability:
    $$\Delta = \begin{cases} +0.25 & \text{depth} = \text{principled} \\ +0.15 & \text{depth} = \text{conceptual} \\ +0.05 & \text{depth} = \text{surface} \\ -0.05 & \text{depth} = \text{wrong} \end{cases}$$
    *   Clamps the updated probability to the interval $[0.1, 1.0]$.
3.  **Spaced Repetition Scheduling**: Applies a simplified SM-2 calculation to project the next review date:
    *   $P_{\text{mastery}} > 0.8 \implies$ Review due in 7 days.
    *   $P_{\text{mastery}} > 0.6 \implies$ Review due in 3 days.
    *   Otherwise $\implies$ Review due in 1 day.
4.  **Misconception Registration**: Detected misconceptions are upserted into `misconception_registry`.
5.  **Path Recommendation**: The path optimizer (`determineNextPath`) resolves the student's next step:
    *   `mastery > 0.90` $\implies$ **STRETCH_PAPER**: Unlock advanced research resources.
    *   `mastery > 0.80` $\implies$ **ADVANCE**: Unlock the next concept based on prerequisite graph order.
    *   `mastery >= 0.50` $\implies$ **ALTERNATE_ANALOGY**: Re-explain the current concept using a different style.
    *   `mastery < 0.50` $\implies$ **REVISIT**: Keep the student on the current concept with additional practice.
