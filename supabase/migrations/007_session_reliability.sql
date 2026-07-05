-- ============================================================
-- Migration 007: Viva Session Reliability
--
-- Fix 2: Optimistic locking (version column)
-- Fix 4: Unique active-session guard (partial unique index)
--
-- Fix 3 (turn IDs) lives entirely in the application layer —
-- each message appended to session_history JSONB will carry a
-- { turn_id, role, content } shape. No schema change required.
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- FIX 2: Add version column for optimistic locking
--
-- How it works:
--   Every UPDATE in /api/viva/respond must pass
--   .eq('version', currentVersion) alongside incrementing version.
--   If two concurrent requests both read version=0, only the first
--   write succeeds (DB version becomes 1). The second write finds
--   version≠0 → 0 rows updated → server returns HTTP 409 Conflict
--   instead of silently overwriting the first write.
-- ────────────────────────────────────────────────────────────
ALTER TABLE viva_sessions
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;

-- ────────────────────────────────────────────────────────────
-- FIX 4: Partial unique index — one active session per student per concept
--
-- How it works:
--   The UNIQUE constraint only applies to rows WHERE status = 'active'.
--   A student can have many completed/cancelled sessions per concept,
--   but attempting a second INSERT with status='active' for the same
--   (student_id, concept_id) pair raises a unique constraint violation.
--   The application layer catches this and returns the existing session.
-- ────────────────────────────────────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS one_active_viva_per_student_concept
  ON viva_sessions(student_id, concept_id)
  WHERE status = 'active';
