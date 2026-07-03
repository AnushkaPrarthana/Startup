-- ============================================================
-- Migration 005: Video Checkpoints
-- Logs playback completion flags to restrict viva exam access
-- ============================================================

-- ============================================================
-- video_checkpoints
-- ============================================================
CREATE TABLE IF NOT EXISTS video_checkpoints (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id          TEXT NOT NULL,
  percentage_watched  INTEGER NOT NULL CHECK (percentage_watched BETWEEN 0 AND 100),
  watched_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookup: user + concept + progress
CREATE INDEX IF NOT EXISTS idx_video_checkpoints_lookup
  ON video_checkpoints(user_id, concept_id, percentage_watched);

-- ============================================================
-- Row Level Security for video_checkpoints
-- ============================================================
ALTER TABLE video_checkpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own video checkpoints"
  ON video_checkpoints FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own video checkpoints"
  ON video_checkpoints FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own video checkpoints"
  ON video_checkpoints FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);
