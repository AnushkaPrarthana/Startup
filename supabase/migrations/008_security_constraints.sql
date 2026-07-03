-- ============================================================
-- Migration 008: Security Constraints & Strict RLS Policies
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. CHECK Constraints for Data Integrity
-- ────────────────────────────────────────────────────────────

-- Table: student_model
ALTER TABLE student_model
  ADD CONSTRAINT check_mastery_probability_range
    CHECK (mastery_probability BETWEEN 0.0 AND 1.0),
  ADD CONSTRAINT check_thinking_style_enum
    CHECK (thinking_style IN ('analogy', 'math', 'systems', 'code', 'trial_error'));

-- Table: diagnostic_sessions
ALTER TABLE diagnostic_sessions
  ADD CONSTRAINT check_archetype_confidence_range
    CHECK (archetype_confidence BETWEEN 0.0 AND 1.0),
  ADD CONSTRAINT check_thinking_style_enum_diag
    CHECK (thinking_style IN ('analogy', 'math', 'systems', 'code', 'trial_error')),
  ADD CONSTRAINT check_answers_is_array
    CHECK (jsonb_typeof(answers) = 'array'),
  ADD CONSTRAINT check_archetype_distribution_is_object
    CHECK (archetype_distribution IS NULL OR jsonb_typeof(archetype_distribution) = 'object');

-- Table: viva_sessions
ALTER TABLE viva_sessions
  ADD CONSTRAINT check_final_score_range
    CHECK (final_score BETWEEN 0 AND 100),
  ADD CONSTRAINT check_session_history_is_array
    CHECK (jsonb_typeof(session_history) = 'array'),
  ADD CONSTRAINT check_scores_metadata_is_array
    CHECK (jsonb_typeof(scores_metadata) = 'array'),
  ADD CONSTRAINT check_score_details_is_object
    CHECK (score_details IS NULL OR jsonb_typeof(score_details) = 'object');


-- ────────────────────────────────────────────────────────────
-- 2. Strict RLS Policies (Revoke Client-Side Writes on Computed State)
--
-- Only SELECT is allowed for authenticated users. All INSERT/UPDATE
-- operations on computed state tables must be performed server-side
-- via supabaseAdmin (service_role key), which bypasses RLS.
-- ────────────────────────────────────────────────────────────

-- Table: student_model
DROP POLICY IF EXISTS "Users can insert own student model" ON student_model;
DROP POLICY IF EXISTS "Users can update own student model" ON student_model;

-- Table: viva_sessions
DROP POLICY IF EXISTS "Users can insert own viva sessions" ON viva_sessions;
DROP POLICY IF EXISTS "Users can update own viva sessions" ON viva_sessions;

-- Table: diagnostic_sessions
DROP POLICY IF EXISTS "Users can insert own diagnostic sessions" ON diagnostic_sessions;
DROP POLICY IF EXISTS "Users can update own diagnostic sessions" ON diagnostic_sessions;

-- Table: misconception_registry
DROP POLICY IF EXISTS "Users can insert own misconceptions" ON misconception_registry;
DROP POLICY IF EXISTS "Users can update own misconceptions" ON misconception_registry;

-- Table: video_checkpoints
DROP POLICY IF EXISTS "Users can insert own video checkpoints" ON video_checkpoints;
DROP POLICY IF EXISTS "Users can update own video checkpoints" ON video_checkpoints;
