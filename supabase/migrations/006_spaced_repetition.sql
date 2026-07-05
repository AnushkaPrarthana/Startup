-- ============================================================
-- Migration 006: Spaced Repetition — Add review_due_at to student_model
-- The review_due_at column drives SM-2 scheduling logic.
-- The column may already exist if student_model was created with it,
-- so we use ADD COLUMN IF NOT EXISTS for safety.
-- ============================================================

-- Add review_due_at if it doesn't already exist
ALTER TABLE student_model
  ADD COLUMN IF NOT EXISTS review_due_at TIMESTAMPTZ;

-- Add index for efficient scheduled-review queries
CREATE INDEX IF NOT EXISTS idx_student_model_review_due
  ON student_model(review_due_at)
  WHERE review_due_at IS NOT NULL;

-- ============================================================
-- Spaced Repetition scheduling rules (SM-2 simplified):
--
--   mastery_probability > 0.8  =>  review_due_at = NOW() + 7 days
--   mastery_probability > 0.6  =>  review_due_at = NOW() + 3 days
--   otherwise                  =>  review_due_at = NOW() + 1 day
--
-- These updates are applied by the server-side scoring pipeline
-- (POST /api/viva/score) after each completed viva session.
-- This migration only provisions the column; no data is modified.
-- ============================================================
