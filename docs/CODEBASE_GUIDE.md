# AetherED — Codebase Guide

**Purpose:** a plain-English map of the entire codebase so you (a beginner) can understand what every file does, why it exists, what technology it uses, and where to learn that technology to check the work is correct. It is ordered by the **flow of the app** — the path a real student takes — so you can read it top-to-bottom like a story.

**Legend**
- 🟢 **Core** — part of the live student experience. Understand these first.
- 🔵 **Supporting** — real, used, but behind-the-scenes helpers.
- ⚪ **Dev / legacy** — test scripts, mocks, or unused leftovers. Safe to mostly ignore.

---

## 1. Tech stack at a glance

Everything AetherED is built from, and the single best place to learn each. When a file below says "Tech: React", come back here for the link.

| Tech | What it does in this app | Learn it here |
|---|---|---|
| **Next.js 16 (App Router)** | The framework. Runs pages, server components, and API routes. The whole app is a Next.js project. | https://nextjs.org/learn |
| **React 19** | Builds the user interface out of components (the buttons, chat, cards). | https://react.dev/learn |
| **TypeScript** | JavaScript with type-checking — catches bugs before they run. Every `.ts`/`.tsx` file. | https://www.typescriptlang.org/docs/ |
| **Tailwind CSS v4** | Styling via utility classes (e.g. `bg-blue-600`). All the visual design. | https://tailwindcss.com/docs/installation |
| **Supabase** | Your backend: Postgres database + user login (Auth) + security rules. | https://supabase.com/docs/guides/getting-started |
| **PostgreSQL** | The actual database engine underneath Supabase. | https://www.postgresqltutorial.com/ |
| **Row Level Security (RLS)** | Postgres rule system that stops user A from reading user B's data. | https://supabase.com/docs/guides/database/postgres/row-level-security |
| **pgvector** | Postgres extension for "semantic search" (finding text by meaning). Powers RAG. | https://supabase.com/docs/guides/database/extensions/pgvector |
| **Zod** | Validates data shapes at runtime (e.g. "this must be a number 0–100"). | https://zod.dev/ |
| **Groq API** | The fast LLM (Llama 3.1) that grades viva answers and asks follow-up questions. | https://console.groq.com/docs/quickstart |
| **OpenAI Embeddings** | Turns text into number-vectors so pgvector can compare meaning. | https://platform.openai.com/docs/guides/embeddings |
| **RAG (concept)** | "Retrieval-Augmented Generation" — grounding the AI in your content instead of its memory. | https://www.pinecone.io/learn/retrieval-augmented-generation/ |
| **Bunny.net Stream** | Hosts and streams the lesson videos securely. | https://docs.bunny.net/docs/stream-getting-started |
| **SM-2 spaced repetition** | The algorithm that schedules when a student should review a concept. | https://en.wikipedia.org/wiki/SuperMemo#Description_of_SM-2_algorithm |
| **react-markdown + KaTeX + Mermaid** | Renders the deep-dive text, math formulas, and flowcharts. | https://katex.org/ · https://mermaid.js.org/intro/ |
| **MediaRecorder API** | Browser microphone recording for spoken viva answers. | https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder |
| **shadcn/ui + Base UI + lucide-react** | Pre-built UI building blocks (cards, dialogs, icons). | https://ui.shadcn.com/ · https://lucide.dev/ |

---

## 2. The 30-second mental model

A student **signs up** → takes a **10-question diagnostic** (no AI, just multiple choice) → lands on a **dashboard** that shows a personalized learning path → opens a **lesson** (a Bunny video + a personalized "deep dive" panel) → after a module, takes a **viva** (a spoken oral exam where an AI asks Socratic questions and grades understanding) → gets **adaptive feedback** (rewatch / analogy / research paper).

Behind the scenes: **Supabase** stores everything, **Groq** runs the viva conversation, **RAG** keeps the AI grounded in your course content, and a **mastery model** tracks how well each student knows each concept.

```mermaid
graph TD
  A[Sign up / Log in] --> B[middleware.ts checks auth + diagnostic]
  B --> C[10-question Diagnostic]
  C -->|deterministic scoring| D[Dashboard: personalized path]
  D --> E[Lesson: Bunny video + Deep Dive]
  E -->|watch 80%| F[Progress recorded]
  D --> G[Module Viva]
  G -->|Groq LLM + RAG| H[Socratic Q&A, graded]
  H --> I[Adaptive results: video / analogy / paper]
  H --> J[Mastery model + spaced repetition updated]
```

---

## 3. Stage-by-stage flow

### Stage 0 — Foundation & configuration 🔵
These set up the whole project. You rarely edit them, but they define how everything runs.

| File | What it does (main job) | Tech |
|---|---|---|
| `package.json` | Lists every library the app uses and the commands (`npm run dev`, `build`, `upload:video`). | Next.js / npm |
| `tsconfig.json` | TypeScript settings, including the `@/` shortcut for imports. | TypeScript |
| `next.config.js` | Next.js configuration. | Next.js |
| `postcss.config.js` | Wires Tailwind into the build. | Tailwind |
| `components.json` | Config for the shadcn/ui component generator. | shadcn/ui |
| `app/layout.tsx` | The outer HTML shell wrapped around **every** page (fonts, theme provider, global styles). | Next.js / React |
| `app/globals.css` | Global styles + the Tailwind theme (colors, spacing tokens). | Tailwind |
| `components/theme-provider.tsx` | Enables light/dark mode across the app. | next-themes |
| `lib/utils.ts` | Tiny helper (`cn()`) to merge Tailwind class names cleanly. | Tailwind |
| `app/error.tsx` | The screen shown if a page crashes (so users see a friendly error, not a blank page). | Next.js |
| `app/loading.tsx` | The screen shown while a page is loading. | Next.js |
| `app/not-found.tsx` | The 404 "page doesn't exist" screen. | Next.js |
| `app/page.tsx` | The landing page at `/`. | Next.js / React |

### Stage 1 — Authentication (getting in) 🟢
Controls who can access what.

| File | What it does (main job) | Tech |
|---|---|---|
| `middleware.ts` | Runs **before every page**. Blocks logged-out users, and forces new users to finish the diagnostic before anything else. This is the app's "bouncer." | Next.js Middleware + Supabase Auth |
| `app/login/page.tsx` | The login screen. | React + Supabase Auth |
| `app/signup/page.tsx` | The sign-up screen. | React + Supabase Auth |
| `app/auth/callback/route.ts` | Handles the redirect after email confirmation / OAuth, then sets the session. | Supabase Auth |
| `components/dashboard/LogoutButton.tsx` | The "sign out" button. | React + Supabase Auth |
| `lib/db/supabaseClient.ts` | Creates the two database connections: `supabase` (respects security rules) and `supabaseAdmin` (bypasses them — **server only**). Everything talks to the DB through here. | Supabase |

> **Why two clients?** `supabaseAdmin` uses a secret "service role" key that ignores Row Level Security. It's only used inside server code that must write computed data (like mastery scores). It must **never** reach the browser.

### Stage 2 — The Diagnostic (personalization) 🟢
A 10-question multiple-choice quiz. **Important: this uses no AI** — it's pure, predictable math in the browser, which makes it fast and impossible to "break." Q1–5 detect knowledge level (which module to start at); Q6–10 detect thinking style (analogy vs. math learner).

| File | What it does (main job) | Tech |
|---|---|---|
| `app/diagnostic/page.tsx` | The diagnostic route (server wrapper). | Next.js |
| `app/diagnostic/DiagnosticPageClient.tsx` | Runs the quiz, then saves the result via the API and moves to results. | React |
| `components/diagnostic/DiagnosticChat.tsx` | **The quiz UI itself** — shows each question, records the tapped answer, and computes the result at the end. | React |
| `lib/diagnostic/scoring.ts` | 🟢 **The scoring brain.** `computeDiagnosticResult()` turns answers into: knowledge tier → starting module, and thinking style → learning track. Deterministic, no API. | TypeScript |
| `content/diagnostic/diagnostic_questions.json` | The 10 questions + answer options + how each maps to a tier/style. Edit this to change the quiz. | JSON |
| `app/api/diagnostic/complete/route.ts` | 🟢 Saves the result to the database (via `supabaseAdmin`, because students can't write this table directly). | Next.js API + Supabase |
| `app/diagnostic/results/page.tsx` | Results route wrapper. | Next.js |
| `app/diagnostic/results/ResultsPageClient.tsx` | The animated "here's your learning style + where you start" reveal. | React |
| `components/diagnostic/ThinkingStyleReveal.tsx` | The reveal animation component. | React |
| `app/api/diagnostic/start/route.ts` | 🔵 Creates a diagnostic session record (used by an older conversational flow). | Next.js API |
| `app/api/diagnostic/respond/route.ts` | 🔵 Saves an in-progress answer (older flow). | Next.js API |
| `content/diagnostic/thinking_style_rubric.json` | 🔵 Descriptions of each thinking-style archetype, shown on the results page. | JSON |

### Stage 3 — The Dashboard (home base) 🟢
Where students land after the diagnostic. Shows the learning path, a "mastery map" of all concepts, stats, and what to do next.

| File | What it does (main job) | Tech |
|---|---|---|
| `app/dashboard/page.tsx` | 🟢 Loads the student's data (mastery, recent vivas, reviews due) in parallel and renders the dashboard. Concepts come from JSON, not the DB. | Next.js (Server Component) + Supabase |
| `components/dashboard/LearningPath.tsx` | 🟢 The "Your Learning Path" card — all 5 modules from the manifest, with the recommended start highlighted and the module-viva button. | React |
| `lib/concepts/conceptLoader.ts` | 🟢 Reads the concept JSON files and provides concept metadata (name, difficulty, prerequisites). `getAllConceptMetas()` feeds the dashboard. | TypeScript |
| `components/ui/*` (stat-card, score-ring, progress-bar, mastery-badge…) | The visual pieces of the dashboard. See §5. | React + Tailwind |
| `components/mastery/*` (MasteryMap, MasteryCard, NextActionCard, SpacedRepetitionBadge) | 🔵 Reusable mastery UI pieces. | React |

### Stage 4 — The Lesson (learning) 🟢
A concept page = a **Bunny video** + a **personalized Deep Dive** panel (two explanation styles + a flowchart). No viva here — the course has only 3 module-level vivas.

| File | What it does (main job) | Tech |
|---|---|---|
| `app/learn/[conceptId]/page.tsx` | 🟢 The lesson page. Resolves concept info from JSON and the student's watch progress, then renders the client. | Next.js (Server Component) |
| `app/learn/[conceptId]/LessonClient.tsx` | 🟢 Lays out the video + deep dive. (The old per-video viva button was removed.) | React |
| `components/video/ConceptVideoPlayer.tsx` | 🟢 Plays the Bunny video in an embed, tracks how much is watched, and records the 80% "complete" checkpoint. Falls back to a placeholder if no video is uploaded. | React + Bunny + MediaRecorder-style events |
| `components/deep_dive/ConceptDeepDive.tsx` | 🟢 The tabbed panel: "Real-World Story" vs "Math First", plus a rendered flowchart. | React + react-markdown + KaTeX + Mermaid |
| `lib/deep_dive/deepDiveRouter.ts` | 🟢 Picks which explanation style to recommend based on the student's thinking style, and fetches the right content. | TypeScript |
| `content/deep_dives/deep_dive_registry.json` | 🟢 The actual deep-dive text (analogy + technical) and flowcharts for every concept. | JSON |
| `content/concepts/m1_*.json`, `m2_*.json` | 🟢 The lesson content for each video (summary, objectives, key terms). One file per video. | JSON |
| `components/video/CheckpointGate.tsx` | ⚪ Old "locked until 80% watched" wrapper — no longer used on lessons after the viva-button removal. | React |

### Stage 4b — Video plumbing 🟢
How a concept turns into a playable, secure video.

| File | What it does (main job) | Tech |
|---|---|---|
| `content/video/video_map.json` | 🟢 Maps each concept to its Bunny **video GUID**. You paste GUIDs here (or the upload script does). Empty = placeholder. | JSON |
| `lib/video/videoMap.ts` | 🟢 Reads the map and resolves a concept → GUID. | TypeScript |
| `lib/video/bunnyStream.ts` | 🟢 Builds the **signed, time-limited** video URL (so videos can't be stolen), plus upload/metadata/delete via the Bunny API. | Bunny Stream API + crypto |
| `app/api/video/signed-url/route.ts` | 🟢 The endpoint the player calls to get its video URL. | Next.js API |
| `app/api/video/checkpoint/route.ts` | 🟢 Records watch progress and reports whether the 80% mark is reached. | Next.js API + Supabase |
| `lib/video/checkpointManager.ts` | 🟢 The DB read/write for watch checkpoints. | Supabase |
| `scripts/uploadBunnyVideo.ts` | 🔵 Command-line tool: `npm run upload:video` uploads a file and writes its GUID into the map. | Bunny API |
| `scripts/generateSignedUrl.ts` | ⚪ Older standalone signed-URL test script. | TypeScript |

### Stage 5 — The Viva (the heart of the app) 🟢
The spoken oral exam. There are exactly **3** in the course (after Modules 2, 4, 5). An AI asks a question, the student speaks (or types) an answer, the AI grades it and asks ONE Socratic follow-up, then moves on. At the end, a final LLM score updates the mastery model, and the student sees adaptive feedback.

| File | What it does (main job) | Tech |
|---|---|---|
| `app/viva/[conceptId]/page.tsx` | 🟢 The viva route. Skips the video-checkpoint gate for module vivas and loads the student's thinking style. | Next.js (Server Component) |
| `app/viva/[conceptId]/VivaPageClient.tsx` | 🟢 Starts the session, then shows either the chat or the results summary. | React |
| `components/viva/VivaChat.tsx` | 🟢 **The live exam UI** — microphone recording, transcription, showing the AI's question, submitting answers, and triggering final scoring. | React + MediaRecorder API |
| `components/viva/VivaSummary.tsx` | 🟢 **The results screen** — overall grade + per-question adaptive next step (rewatch video / alternate analogy / research paper). | React |
| `app/api/viva/start/route.ts` | 🟢 Creates the viva session and returns the first question. | Next.js API + Supabase |
| `app/api/viva/respond/route.ts` | 🟢 **The turn engine.** Grades the answer, detects emotion, uses RAG to generate ONE grounded Socratic follow-up, and advances the session. | Next.js API + Groq + RAG |
| `app/api/viva/score/route.ts` | 🟢 **Final scoring.** Sends the whole transcript to Groq for a mastery score, then updates the student model. | Next.js API + Groq |
| `app/api/viva/transcribe/route.ts` | 🟢 Turns the recorded audio into text (speech-to-text). | Groq Whisper |
| `app/api/viva/remediation/route.ts` | 🟢 Returns the per-question "next step" data (video/analogy/paper) for the results screen. | Next.js API |
| `lib/viva/questionLoader.ts` | 🟢 Loads the viva questions + grading rubric from the concept JSON. | TypeScript |
| `lib/viva/remediationLoader.ts` | 🟢 Loads the adaptive-feedback blocks for each question. | TypeScript |
| `lib/viva/moduleViva.ts` | 🟢 Detects "module viva" concepts (so they skip the per-video checkpoint gate). | TypeScript |
| `content/concepts/module_2_viva.json` | 🟢 The Module 2 viva: 9 questions, grading rubric, misconceptions, and per-question remediation. | JSON |
| `components/shared/LoadingViva.tsx` | 🔵 The "loading your results" screen. | React |
| `components/viva/VivaQuestion.tsx`, `StrikeIndicator.tsx`, `TacticalRetreatPrompt.tsx`, `EmotionDebugPanel.tsx` | ⚪ Extra/experimental viva UI pieces (strike counter, debug overlay) not on the core path. | React |

### Stage 6 — Under the hood: the AI brain 🟢
These power the viva. This is the most advanced part — take your time here.

**The LLM (the talker/grader)**

| File | What it does (main job) | Tech |
|---|---|---|
| `lib/ai/llmClient.ts` | 🟢 Calls **Groq** (the LLM). Handles timeouts, retries, and — critically — whether a failure is allowed to fall back to a mock. Grading/scoring set `allowMock:false` so they never save garbage. | Groq API |
| `lib/cognition/detectEmotion.ts` | 🟢 Classifies the student's emotion (confused/frustrated/curious/confident) to set the AI's tone. | Groq API |
| `lib/cognition/empathyMatrix.ts` | 🔵 Chooses a response strategy from emotion + answer quality + strike count. | TypeScript |
| `lib/cognition/detectIntent.ts` | 🔵 Detects if a student is answering vs. asking for help vs. going off-topic. | Groq API |
| `lib/cognition/strikeManager.ts` | 🔵 Tracks "strikes" (repeated wrong answers) to trigger a gentler "tactical retreat." | TypeScript |
| `lib/ai/prompts.ts`, `lib/ai/diagnosticPrompts.ts` | 🔵 Reusable prompt text templates. | TypeScript |

**RAG (keeping the AI grounded in your content)** — this is what stops the AI from making things up. It retrieves the most relevant pieces of your course content and feeds them to the LLM.

| File | What it does (main job) | Tech |
|---|---|---|
| `lib/rag/queryRag.ts` | 🟢 **The RAG orchestrator.** Given a student answer, finds the most relevant content chunks (via pgvector, or a local fallback) and assembles the final prompt. | pgvector + OpenAI + TypeScript |
| `lib/rag/chunker.ts` | 🟢 Splits a concept's content into small labeled "chunks" ready for search. | TypeScript |
| `lib/rag/retrievers.ts` | 🔵 Pulls specific chunk types (misconceptions, rubric, style, bridges). | TypeScript |
| `lib/rag/reranker.ts` | 🔵 Re-orders retrieved chunks by relevance (hybrid scoring). | TypeScript |
| `lib/rag/contextBuilder.ts` | 🟢 Builds the "**Context Sandwich**" — the full Socratic prompt (persona + retrieved content + output rules) with a token budget. | TypeScript |
| `lib/ai/embeddingClient.ts` | 🟢 Turns text into vectors via **OpenAI** (with a deterministic fallback if quota runs out). | OpenAI Embeddings |
| `lib/rag/ingestConcept.ts` | 🔵 Chunks + embeds a concept and stores it in the DB for search. | pgvector + OpenAI |
| `app/api/rag/ingest/route.ts`, `app/api/rag/query/route.ts` | 🔵 API endpoints to ingest/query RAG (admin/testing). | Next.js API |

> **Important nuance:** OpenAI embeddings are currently quota-limited, so RAG falls back to "mock" vectors. The AI is still grounded (it reads the right concept's chunks), but the *ranking* of chunks is weaker. Adding OpenAI billing restores full semantic quality.

**The mastery model (tracking learning)**

| File | What it does (main job) | Tech |
|---|---|---|
| `lib/mastery/masteryUpdate.ts` | 🟢 After each viva, adjusts the student's mastery probability, schedules the next review (**SM-2**), and records misconceptions. | Supabase + SM-2 |
| `lib/mastery/spacedRepetition.ts` | 🔵 The review-scheduling math. | SM-2 |
| `lib/mastery/knowledgeGraph.ts` | 🔵 Concept prerequisite relationships. | TypeScript |
| `lib/mastery/pathOptimizer.ts` | 🔵 Suggests the optimal next concept. | TypeScript |
| `app/api/mastery/update/route.ts`, `app/api/mastery/path/route.ts` | 🔵 Mastery API endpoints. | Next.js API |
| `lib/db/queries.ts` | 🔵 Shared database read helpers (e.g. get a student's thinking style). | Supabase |

**Validation schemas (data safety net)** — Zod schemas that guarantee data has the right shape before it's used.

| File | What it does | Tech |
|---|---|---|
| `lib/schemas/conceptSchema.ts` | Defines a valid "concept" (the 10-layer content structure). | Zod |
| `lib/schemas/chunkSchema.ts` | Defines a valid RAG chunk. | Zod |
| `lib/schemas/diagnosticSchema.ts` | Validates diagnostic API requests. | Zod |
| `lib/schemas/vivaSchema.ts`, `responseSchema.ts`, `studentModelSchema.ts` | Shapes for viva, AI responses, and the student model. | Zod |

---

## 4. Content files (your course data) 🟢
These are **not code** — they're the editable content. Changing the course = editing JSON here, no programming needed.

| File / folder | What it holds |
|---|---|
| `content/concepts/m1_*.json` (9) | Module 1 lesson content (one per video). |
| `content/concepts/m2_*.json` (9) | Module 2 lesson content (one per video). |
| `content/concepts/module_2_viva.json` | The Module 2 viva questions + rubric + adaptive feedback. |
| `content/deep_dives/deep_dive_registry.json` | The two-style deep-dive explanations + flowcharts. |
| `content/modules/module_manifest.json` | The 5-module structure, video list, and which modules have vivas. |
| `content/diagnostic/diagnostic_questions.json` | The 10 diagnostic questions. |
| `content/video/video_map.json` | Concept → Bunny video GUID. |
| `content/curriculum/knowledge_graph.json`, `learning_paths.json` | 🔵 Concept relationships / path definitions (used by mastery helpers). |

---

## 5. UI component library 🔵
Small, reusable visual building blocks (mostly generated from **shadcn/ui**, built on **Base UI** + **lucide-react** icons). You rarely need to understand these deeply — they're the "Lego bricks" the pages are assembled from.

`components/ui/`: `button`, `card`, `badge`, `alert`, `dialog`, `sheet`, `tabs`, `accordion`, `tooltip`, `avatar`, `breadcrumb`, `dropdown-menu`, `separator`, `table`, `skeleton`, `progress`, `progress-bar`, `stat-card`, `score-ring`, `mastery-badge`, `difficulty-dots`, `empty-state`, `theme-toggle`, `sonner` (toasts).

They all follow the same pattern: a styled, accessible React component. Learn the pattern once at https://ui.shadcn.com/ and they all make sense.

---

## 6. Database & migrations 🟢
The database structure is defined by **migration** files (run in order in Supabase). Reading these tells you exactly what data exists.

| Migration | What it creates |
|---|---|
| `001_init.sql` | `student_model` table (mastery per concept per user) + its security rules. |
| `002_vector_chunks.sql` | `content_chunks` table for RAG (with pgvector). |
| `003_viva_sessions.sql` | `viva_sessions` (each exam) + `misconception_registry`. |
| `004_diagnostic_sessions.sql` | `diagnostic_sessions`. |
| `005_video_checkpoints.sql` | `video_checkpoints` (watch progress). |
| `006_spaced_repetition.sql` | Review-scheduling columns. |
| `007_session_reliability.sql` | Prevents duplicate active viva sessions. |
| `008_security_constraints.sql` | Locks down who can write computed tables (server-only). |
| `009_match_chunks_rpc.sql` | The pgvector similarity-search function. |
| `010_diagnostic_knowledge.sql` | `knowledge_tier` / `starting_module` columns. |
| `011_knowledge_tier_5module.sql` | Updates the tier constraint for the 5-module system. |

> **Every** user-owned table has `ON DELETE CASCADE` from `auth.users` — deleting a user auto-deletes all their data. And `ON DELETE CASCADE` + RLS together are the two pillars of the app's data safety.

---

## 7. Dev / legacy files you can mostly ignore ⚪
Not part of the live student flow. Knowing they're safe to ignore is as useful as knowing the core.

| File | Why it's here |
|---|---|
| `app/api/supabase-mock/[[...path]]/route.ts` | An in-memory **fake** database for offline dev. Not used when real Supabase is configured. |
| `app/api/diagnostic/score/route.ts` | **Legacy** older diagnostic scorer (references a `what_is_a_model` concept that no longer exists). The live flow uses `/api/diagnostic/complete`. |
| `lib/db/studentModel.ts` | **Empty file** — a leftover. Can be deleted. |
| `lib/cognition/diagnosticScorer.ts` | Old LLM-based diagnostic scorer (the live diagnostic is deterministic instead). |
| `lib/ai/diagnosticPrompts.ts` | Prompt text for that old flow. |
| `scripts/test*.ts`, `verifyIngestedData.ts`, `seedKnowledgeGraph.ts`, `ingestConcept.ts` | Developer test/seed scripts run manually from the terminal, never by students. |
| `components/shared/RetrievalDebugPanel.tsx`, `components/viva/EmotionDebugPanel.tsx` | Debug overlays for development. |

---

## 8. "Is my build right?" — validation checklist
Concrete things to click/verify, mapped to what you now understand:

1. **Auth works** — sign up, get redirected to the diagnostic (proves `middleware.ts` + Supabase Auth).
2. **Diagnostic routes correctly** — answering "advanced" questions should start you at a later module; "beginner" at Module 1 (proves `lib/diagnostic/scoring.ts`). Because it's deterministic, the *same answers always give the same result* — test that.
3. **Dashboard is populated** — the Mastery Map shows all 18 concepts, not an empty box (proves `getAllConceptMetas`).
4. **Video plays** — open a lesson with an uploaded video; it streams (proves `bunnyStream.ts` + `video_map.json`). Watching to 80% shows "Lesson complete."
5. **Viva grades sensibly** — in `/viva/module_2_viva`, a strong answer should grade higher than "I don't know" (proves Groq + `respond`/`score`). A garbage/NaN score means the Groq key or timeout is misconfigured.
6. **Adaptive feedback shows real content** — answer some questions well, some poorly; the results screen shows a real video link / analogy / paper per question (proves `remediationLoader`).
7. **Security** — you can never see another user's data (proves RLS). Try logging in as two users.

If all 7 pass, the core build is sound. Failures map directly to the file/tech listed — that's the point of this doc.

---

## 9. A learning order that matches this app
If you want to genuinely understand your own codebase, learn the stack in this order (each builds on the last):

1. **HTML/CSS basics** → then **Tailwind** (https://tailwindcss.com/docs).
2. **JavaScript** → then **TypeScript** (https://www.typescriptlang.org/docs/).
3. **React** (https://react.dev/learn) — components, props, state, `useState`/`useEffect`.
4. **Next.js App Router** (https://nextjs.org/learn) — pages, server vs client components, API routes, middleware.
5. **Supabase** (https://supabase.com/docs) — tables, Auth, and especially **Row Level Security**.
6. **SQL / PostgreSQL** (https://www.postgresqltutorial.com/) — enough to read the migration files.
7. **How LLM apps work** — **RAG** (https://www.pinecone.io/learn/retrieval-augmented-generation/), **embeddings** (OpenAI docs), and the **Groq** quickstart.

You don't need mastery of all seven to launch — but knowing where each lives in *this* document means you can always trace a bug to the right file and the right concept.
