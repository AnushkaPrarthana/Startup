-- Enable pgvector extension
create extension if not exists vector;

-- Table for storing RAG chunks with vector embeddings
create table if not exists content_chunks (
  id            uuid default gen_random_uuid() primary key,
  concept_id    text not null,
  chunk_id      text not null unique,
  layer_type    text not null,
  layer_number  integer not null,
  content       text not null,
  embedding     vector(1536),
  metadata      jsonb not null default '{}',
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- Index for fast vector similarity search (cosine distance)
create index if not exists content_chunks_embedding_idx
  on content_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 10);

-- Index for filtering by concept before vector search
create index if not exists content_chunks_concept_id_idx
  on content_chunks (concept_id);

-- Index for filtering by layer type
create index if not exists content_chunks_layer_type_idx
  on content_chunks (layer_type);

-- ============================================================
-- Row Level Security for content_chunks
--
-- content_chunks is shared course content (not user-specific),
-- so there is no user_id column to scope by. The RLS rules are:
--   - Any authenticated user can READ all chunks (needed for RAG)
--   - Only the server-side service_role can INSERT/UPDATE/DELETE
--     (content is ingested via scripts, never from the browser)
-- ============================================================
ALTER TABLE content_chunks ENABLE ROW LEVEL SECURITY;

-- Authenticated students can read all content chunks (for RAG queries)
CREATE POLICY "Authenticated users can read content chunks"
  ON content_chunks FOR SELECT
  TO authenticated
  USING (true);

-- Only service_role (server-side ingestion scripts) can write content
-- Note: service_role bypasses RLS by default in Supabase, so no
-- explicit INSERT/UPDATE/DELETE policy is needed for it. The absence
-- of a policy for those operations means no anon/authenticated user
-- can write — which is exactly what we want.
