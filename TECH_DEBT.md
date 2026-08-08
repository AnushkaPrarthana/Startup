# TECH_DEBT.md

Per Engineering Implementation Guidelines §2.4: every deliberate shortcut gets an entry
with the reason, the risk, and who owns closing it. Revisited at the start of every sprint
planning; at least one item scheduled per sprint once more than five are open.

Findings below were surfaced by the structural audit on 2026-08-08 against commit `bf4f6f5`.
Paths refer to the post-restructure layout (P1–P5), which moved files only — **none of these
findings were fixed by that work.**

---

## F1 — Dead legacy diagnostic path — ✅ RESOLVED 2026-08-08

- **Severity:** was filed Critical; **the original finding was wrong** and is corrected here.
- **Guideline:** §2.2 (no dead code kept "just in case"), §9.4
- **Originally claimed:** that the deterministic and LLM scorers "disagree by design",
  so browser and server could reach different conclusions about the same student.
- **Actually true:** they could never disagree, because **nothing called the LLM path**.
  The only client call into `/api/diagnostic/*` was `complete`. `start`, `respond` and
  `score` were unreachable leftovers from an abandoned conversational diagnostic —
  already documented as legacy in `docs/CODEBASE_GUIDE.md`.
- **Also established:** the LLM scorer produced *strictly less* than the live one —
  archetype and track only, with no knowledge tier and no starting module, and a
  hardcoded `startingConceptId`.
- **Deleted:** `app/api/diagnostic/{start,respond,score}/route.ts`,
  `server/services/diagnostic/scorer.service.ts`, `scripts/harness/testDiagnostic.ts`,
  plus two modules left fully unreferenced by those removals:
  `packages/shared-types/diagnosticSchema.ts` and `server/ai/prompts/diagnostic.prompt.ts`.
  Also dropped the now-unused `ScoreDiagnosticSchema` from the diagnostic validator.
- **Kept deliberately:** the `diagnostic_sessions` table and its migrations (dropping a
  table is a separate, destructive migration decision — §5.5), and both
  `content/diagnostic/*.json` files, which the live MCQ flow still reads.
- **Live flow, for the record:** `DiagnosticChat.tsx` (MCQ, no API calls) →
  `computeDiagnosticResult()` in the browser → `POST /api/diagnostic/complete`.

## F11 — Client components import runtime code from `server/`

- **Severity:** Medium
- **Guideline:** §4.2, §9.2 Tight Coupling
- **Where:** `web/features/deep-dive/ConceptDeepDive.tsx` and
  `web/features/learn/LessonClient.tsx` (both `'use client'`) import from
  `server/services/deep-dive/deep-dive-router.service.ts`.
- **Risk:** `getDeepDiveForConcept()` is a runtime function executing in the browser from
  a folder that is supposed to be server-only. It is pure and reads only a bundled JSON
  registry, so nothing leaks today — but it defeats the `server/` ↔ `web/` boundary and
  **blocks the import-boundary lint rule** that would otherwise enforce rule 11
  mechanically.
- **Found by:** the boundary sweep during F1. The identical violation in the diagnostic
  scorer was fixed by moving it to `packages/diagnostic-scoring/`; this one needs the
  same treatment and is left as its own ticket per §3.2.
- **Fix:** move the pure router logic to `packages/`, then enable the lint rule.
- **Owner:** _unassigned_

## F2 — `viva/respond` is a 453-line route handler

- **Severity:** Critical
- **Guideline:** §4.2, §5.1 Modular API Routes, §8.1
- **Where:** `app/api/viva/respond/route.ts`
- **Risk:** Performs auth, direct `supabaseAdmin` reads, LLM grading with an inline prompt,
  RAG retrieval, empathy-matrix strategy selection, a four-message state machine,
  optimistic-lock writes, and response shaping in one function. Any change risks the others.
- **Fix:** Extract bottom-up: repository → service → prompts → validator → controller → thin route.
- **Owner:** _unassigned_

## F3 — Prompt strings live inside route handlers

- **Severity:** High
- **Guideline:** §4.3, rule 16
- **Where:** `app/api/viva/respond/route.ts`, `app/api/viva/score/route.ts`
- **Risk:** Swapping models or tuning pedagogy means editing HTTP handlers. Prompts are
  not versioned and cannot be diffed independently of transport code.
- **Fix:** Move to `server/ai/prompts/{feature}.prompt.ts`.
- **Owner:** _unassigned_

## F4 — Seven routes query the database directly

- **Severity:** High
- **Guideline:** §4.2 Where Business Logic Belongs
- **Where:** all four `app/api/diagnostic/*` routes, three `app/api/viva/*` routes
- **Risk:** No repository layer, so a schema change means hunting through HTTP handlers.
  Ownership checks can be skipped by a new entry point (§5.8).
- **Fix:** Route DB access through `server/repositories/*.repository.ts`.
- **Owner:** _unassigned_

## F5 — No typed error convention — ✅ RESOLVED 2026-08-08

- **Severity:** High
- **Guideline:** §5.3, rule 18
- **Was:** every failure an ad-hoc `Response.json({ error }, { status })`; status codes
  chosen per call site.
- **Now:** `server/errors/` holds the `AppError` hierarchy (Validation 400, Auth 401,
  Forbidden 403, NotFound 404, Conflict 409, Unprocessable 422, Upstream 502, Internal 500).
  Routes throw; each route's single `catch` calls `toErrorResponse(err, route)`, the one
  place that maps an error to a Response. All 16 application routes converted.
- **Deliberate changes to behaviour:**
  - The three diagnostic routes returned `'Internal Server Error'`; unified to
    `'Internal server error'` to match every other route.
  - `diagnostic/respond` no longer returns `details: zodError.format()` in the body.
    Zod detail is logged instead — no client read it, and schema internals should not
    be part of a public response.
- **Follow-up:** `viva/score`'s LLM-parse failure is still a 500. `UpstreamError` (502)
  is more accurate but would change the wire contract; decide deliberately.
- **Follow-up:** `toErrorResponse` still logs via `console` — see "Minor / logged" below.

## F6 — Zod not used at the request boundary — ✅ RESOLVED 2026-08-08

- **Severity:** High
- **Guideline:** §5.2 Validation, rule 17
- **Was:** hand-written truthiness guards (`if (!body.sessionId)`) that check presence
  but never type or shape.
- **Now:** `server/validators/` holds one schema per endpoint plus `parseRequest.ts`
  (`parseJsonBody`, `parseQuery`, `parseValue`), which throw `ValidationError`. Each
  route's original message is passed through, so no client-visible text changed.
- **Deliberate change to behaviour:** `video/checkpoint` now requires `percentageWatched`
  to be a number in 0–100. The old guard only checked `!== undefined`, so a null or string
  reached `recordCheckpoint()` and failed downstream as a 500. It is now a correct 400.
- **Not covered:** `app/api/supabase-mock/**` is a dev fixture emulating Supabase's own
  API, not ours — deliberately left on its original error handling.
- **Not covered:** `mastery/path`, `mastery/update`, `rag/ingest`, `rag/query` are stub
  handlers returning `{ success: true, message: '… mock handler' }` with no inputs to
  validate. **They are dead endpoints — decide whether to build or delete them.**

## F7 — LLM work blocks the request handler

- **Severity:** High
- **Guideline:** §5.9 Concurrency Handling, rule 23
- **Where:** `app/api/viva/respond/route.ts`, `app/api/viva/score/route.ts`
- **Risk:** A single `viva/respond` call runs a grading LLM call, emotion detection, RAG
  retrieval and a probe-generation call in sequence. Slow requests block; there are no
  idempotency keys, so a double-click double-charges tokens.
- **Fix:** Move long-running AI operations into `server/jobs/`.
- **Owner:** _unassigned_

## F8 — `process.env` read in 8 files, validated in none

- **Severity:** High
- **Guideline:** §5.4 Environment Variables
- **Where:** `server/ai/clients/*`, `server/db/supabase.ts`, `server/integrations/bunny.client.ts`,
  `app/api/viva/transcribe/route.ts`, `app/(auth)/signup/page.tsx`, `app/error.tsx`,
  `scripts/cli/ingestConcept.ts`
- **Risk:** A missing key fails on first request, not at boot. No single place documents
  what config the app depends on.
- **Fix:** `config/env.ts` exists as a scaffold — populate it, validate at boot, then forbid
  `process.env` reads elsewhere.
- **Owner:** _unassigned_

## F9 — Request and row types declared inside route files

- **Severity:** Medium
- **Guideline:** §4.1
- **Where:** `VivaSessionRow`, `QuestionScore` in `app/api/viva/respond/route.ts`, and others
- **Risk:** The client re-declares its own version of the same shape; the two drift silently.
- **Fix:** Move to `packages/shared-types/`.
- **Owner:** _unassigned_

## F10 — Four files over the size guideline, and no automated tests

- **Severity:** Medium
- **Guideline:** §3.5, §9.3
- **Where:** `app/(app)/dashboard/page.tsx` (565), `web/features/viva/VivaChat.tsx` (509),
  `web/features/viva/VivaSummary.tsx` (457), `app/api/viva/respond/route.ts` (453)
- **Risk:** Against a ~200-line guideline. Separately, the nine `scripts/harness/test*.ts`
  files are manual harnesses, not a runnable suite — there is no test runner in
  `package.json`. `npm run typecheck` is currently the only automated gate.
- **Fix:** Extract subcomponents as the files are touched (boy-scout rule). Adopt a test
  runner before the behavioral extractions in F1–F7.
- **Owner:** _unassigned_

---

## Minor / logged

- 91 `console.*` calls across `server/` and `app/` — §5.7 requires structured logging (rule 21).
- `app/api/__dev__/supabase-mock/` is a dev fixture and should not exist in the production
  route tree at all.
- Migrations remain at `supabase/migrations/` rather than the root `migrations/` shown in
  §4.1, because the Supabase CLI resolves that path by convention. **Deliberate deviation** —
  raised here rather than forked silently, per the handbook's closing note.
