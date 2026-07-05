-- ============================================================
-- Migration 001: Base Schema Initialization
-- Creates the core student_model table
-- ============================================================

-- Enable pgvector extension (safe to run here as well)
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- student_model
-- Tracks each student's mastery, learning path, and diagnostic state
-- ============================================================
CREATE TABLE IF NOT EXISTS student_model (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id            TEXT NOT NULL,
  mastery_probability   FLOAT NOT NULL DEFAULT 0.3,
  viva_count            INTEGER NOT NULL DEFAULT 0,
  thinking_style        TEXT,
  assigned_track        TEXT CHECK (assigned_track IN ('beginner', 'coder', 'cs')),
  diagnostic_complete   BOOLEAN DEFAULT FALSE,
  last_viva_at          TIMESTAMPTZ,
  review_due_at         TIMESTAMPTZ,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (user_id, concept_id)
);

-- Indexes for student_model
CREATE INDEX IF NOT EXISTS idx_student_model_user ON student_model(user_id);
CREATE INDEX IF NOT EXISTS idx_student_model_due  ON student_model(review_due_at);

-- ============================================================
-- Row Level Security for student_model
-- ============================================================
ALTER TABLE student_model ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own student model"
  ON student_model FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own student model"
  ON student_model FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own student model"
  ON student_model FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- updated_at trigger helper function (shared across tables)
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger on student_model
CREATE TRIGGER update_student_model_updated_at
  BEFORE UPDATE ON student_model
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
