-- ============================================================
-- Migration 011: Relax knowledge_tier for the 5-module diagnostic
-- The diagnostic now maps students to one of 5 modules
-- (foundations | ml | rag | agents | mlops) instead of the old
-- 4-tier scale. Drop the old CHECK constraint and add the new set.
--
-- The app writes knowledge_tier best-effort, so it works before this
-- runs — but run this so the observed tier actually persists.
-- ============================================================

ALTER TABLE student_model
  DROP CONSTRAINT IF EXISTS student_model_knowledge_tier_check;

-- Null out any old-scale tier values so the new constraint can be added
-- cleanly (existing rows may hold 'absolute_beginner'/'beginner'/etc.).
UPDATE student_model
  SET knowledge_tier = NULL
  WHERE knowledge_tier IS NOT NULL
    AND knowledge_tier NOT IN ('foundations', 'ml', 'rag', 'agents', 'mlops');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'student_model_knowledge_tier_check_v2'
  ) THEN
    ALTER TABLE student_model
      ADD CONSTRAINT student_model_knowledge_tier_check_v2
      CHECK (
        knowledge_tier IS NULL OR knowledge_tier IN (
          'foundations', 'ml', 'rag', 'agents', 'mlops'
        )
      );
  END IF;
END $$;
