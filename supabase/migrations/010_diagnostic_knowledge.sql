-- ============================================================
-- Migration 010: Diagnostic knowledge tier + starting module
-- Persists the MCQ diagnostic's knowledge result so the dashboard
-- can highlight the recommended starting module on any device/session.
--
-- Both columns are nullable and additive — existing rows are unaffected,
-- and the app treats them as best-effort (it works even before this runs).
-- ============================================================

ALTER TABLE student_model
  ADD COLUMN IF NOT EXISTS knowledge_tier  TEXT,
  ADD COLUMN IF NOT EXISTS starting_module TEXT;

-- Optional guard: constrain knowledge_tier to the four diagnostic tiers.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'student_model_knowledge_tier_check'
  ) THEN
    ALTER TABLE student_model
      ADD CONSTRAINT student_model_knowledge_tier_check
      CHECK (
        knowledge_tier IS NULL OR knowledge_tier IN (
          'absolute_beginner', 'beginner', 'intermediate', 'advanced'
        )
      );
  END IF;
END $$;
