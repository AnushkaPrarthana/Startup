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
