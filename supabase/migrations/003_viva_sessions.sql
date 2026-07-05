-- ============================================================
-- Migration 003: Viva Sessions & Misconception Registry
-- ============================================================

-- ============================================================
-- viva_sessions
-- Represents active and archived multi-turn oral examinations
-- ============================================================
CREATE TABLE IF NOT EXISTS viva_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id        TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'completed', 'cancelled')),
  strike_number     INTEGER NOT NULL DEFAULT 0,
  session_history   JSONB NOT NULL DEFAULT '[]',   -- array of Message items
  scores_metadata   JSONB NOT NULL DEFAULT '[]',   -- array of QuestionScore items
  thinking_style    TEXT,
  emotion_state     TEXT,
  final_score       INTEGER,
  score_details     JSONB,                         -- full VivaScore breakdown
  started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for viva_sessions
CREATE INDEX IF NOT EXISTS idx_viva_sessions_user    ON viva_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_viva_sessions_concept ON viva_sessions(concept_id);

-- RLS for viva_sessions
ALTER TABLE viva_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own viva sessions"
  ON viva_sessions FOR SELECT
  TO authenticated
  USING (auth.uid() = student_id);

CREATE POLICY "Users can insert own viva sessions"
  ON viva_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Users can update own viva sessions"
  ON viva_sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = student_id);

-- updated_at trigger for viva_sessions
CREATE TRIGGER update_viva_sessions_updated_at
  BEFORE UPDATE ON viva_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- misconception_registry
-- Persists active student misconceptions detected during viva evaluations
-- ============================================================
CREATE TABLE IF NOT EXISTS misconception_registry (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id      TEXT NOT NULL,
  misconception   TEXT NOT NULL,
  detected_at     TIMESTAMPTZ DEFAULT NOW(),
  resolved_at     TIMESTAMPTZ,

  UNIQUE (user_id, concept_id, misconception)
);

-- Index for misconception_registry
CREATE INDEX IF NOT EXISTS idx_misconceptions_lookup
  ON misconception_registry(user_id, concept_id);

-- RLS for misconception_registry
ALTER TABLE misconception_registry ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own misconceptions"
  ON misconception_registry FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own misconceptions"
  ON misconception_registry FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own misconceptions"
  ON misconception_registry FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);
