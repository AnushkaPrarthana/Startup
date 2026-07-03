-- ============================================================
-- Migration 004: Diagnostic Session Tracking & Student Model Updates
-- ============================================================

-- ============================================================
-- 1. diagnostic_sessions table
-- Captures onboarding transcript histories and quiz outcomes
-- ============================================================
CREATE TABLE IF NOT EXISTS diagnostic_sessions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status                  TEXT NOT NULL DEFAULT 'in_progress'
                            CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  current_question_index  INTEGER NOT NULL DEFAULT 0,
  answers                 JSONB NOT NULL DEFAULT '[]',   -- array of DiagnosticAnswer items
  detected_archetype      TEXT,
  archetype_confidence    FLOAT,
  archetype_distribution  JSONB,
  thinking_style          TEXT,
  assigned_track          TEXT CHECK (assigned_track IN ('beginner', 'coder', 'cs')),
  started_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at            TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 2. Indexes for diagnostic_sessions
-- ============================================================
CREATE INDEX IF NOT EXISTS diagnostic_sessions_user_id_idx
  ON diagnostic_sessions(user_id);
CREATE INDEX IF NOT EXISTS diagnostic_sessions_status_idx
  ON diagnostic_sessions(status);

-- ============================================================
-- 3. Row Level Security for diagnostic_sessions
-- ============================================================
ALTER TABLE diagnostic_sessions ENABLE ROW LEVEL SECURITY;

-- Users can only view their own sessions
CREATE POLICY "Users can view own diagnostic sessions"
  ON diagnostic_sessions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Users can insert their own sessions
CREATE POLICY "Users can insert own diagnostic sessions"
  ON diagnostic_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own sessions
CREATE POLICY "Users can update own diagnostic sessions"
  ON diagnostic_sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- 4. updated_at trigger for diagnostic_sessions
-- Note: update_updated_at_column() function is created in 001_init.sql
-- ============================================================
DROP TRIGGER IF EXISTS update_diagnostic_sessions_updated_at ON diagnostic_sessions;
CREATE TRIGGER update_diagnostic_sessions_updated_at
  BEFORE UPDATE ON diagnostic_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- 5. Add columns to student_model to track diagnostic completion
-- Note: student_model is created in 001_init.sql
--       These columns may already exist in the base schema;
--       ADD COLUMN IF NOT EXISTS makes this safe to re-run.
-- ============================================================
ALTER TABLE student_model
  ADD COLUMN IF NOT EXISTS diagnostic_complete BOOLEAN DEFAULT FALSE;

ALTER TABLE student_model
  ADD COLUMN IF NOT EXISTS thinking_style TEXT;

ALTER TABLE student_model
  ADD COLUMN IF NOT EXISTS assigned_track TEXT
    CHECK (assigned_track IN ('beginner', 'coder', 'cs'));
