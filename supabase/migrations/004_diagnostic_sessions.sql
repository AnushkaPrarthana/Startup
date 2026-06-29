-- Supabase Migration: Diagnostic Session Tracking & Student Model Updates
-- Migration: 004_diagnostic_sessions.sql

-- 1. Create diagnostic_sessions table
CREATE TABLE IF NOT EXISTS diagnostic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_progress' 
    CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  current_question_index INTEGER NOT NULL DEFAULT 0,
  answers JSONB NOT NULL DEFAULT '[]',
  detected_archetype TEXT,
  archetype_confidence FLOAT,
  archetype_distribution JSONB,
  thinking_style TEXT,
  assigned_track TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Add indexes for performance optimization
CREATE INDEX IF NOT EXISTS diagnostic_sessions_user_id_idx 
  ON diagnostic_sessions(user_id);
CREATE INDEX IF NOT EXISTS diagnostic_sessions_status_idx 
  ON diagnostic_sessions(status);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE diagnostic_sessions ENABLE ROW LEVEL SECURITY;

-- 4. Set RLS Policies
-- Users can only see their own sessions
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

-- 5. Add update trigger for updated_at column
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_diagnostic_sessions_updated_at
  BEFORE UPDATE ON diagnostic_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 6. Add columns to student_model to track diagnostic completion and results
ALTER TABLE student_model 
ADD COLUMN IF NOT EXISTS diagnostic_complete BOOLEAN DEFAULT FALSE;

ALTER TABLE student_model
ADD COLUMN IF NOT EXISTS thinking_style TEXT;

ALTER TABLE student_model
ADD COLUMN IF NOT EXISTS assigned_track TEXT;
