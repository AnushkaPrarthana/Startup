-- ============================================================
-- Migration 009: match_content_chunks RPC for pgvector retrieval
--
-- Creates a PostgreSQL function that finds the most semantically
-- similar chunks for a given query embedding using cosine distance.
--
-- Called by queryRag.ts during every Viva response cycle:
--   supabase.rpc('match_content_chunks', {
--     query_embedding,
--     concept_id_filter,
--     match_threshold,
--     match_count
--   })
-- ============================================================

CREATE OR REPLACE FUNCTION match_content_chunks(
  query_embedding   vector(1536),
  concept_id_filter text,
  match_threshold   float DEFAULT 0.3,
  match_count       int   DEFAULT 20
)
RETURNS TABLE (
  concept_id   text,
  chunk_id     text,
  layer_type   text,
  layer_number int,
  content      text,
  metadata     jsonb,
  similarity   float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    cc.concept_id,
    cc.chunk_id,
    cc.layer_type,
    cc.layer_number,
    cc.content,
    cc.metadata,
    1 - (cc.embedding <=> query_embedding) AS similarity
  FROM content_chunks cc
  WHERE cc.concept_id = concept_id_filter
    AND cc.embedding IS NOT NULL
    AND 1 - (cc.embedding <=> query_embedding) > match_threshold
  ORDER BY cc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- ============================================================
-- Grant execute permission to authenticated users and service role.
-- The function reads content_chunks which already has RLS SELECT
-- open to authenticated users, so this is safe.
-- ============================================================
GRANT EXECUTE ON FUNCTION match_content_chunks(vector, text, float, int)
  TO authenticated, service_role;
