# AetherED — Socratic RAG Ingestion & Retrieval Pipeline

This document defines the technical design, processing stages, and retrieval mechanics of the Socratic Retrieval-Augmented Generation (RAG) pipeline in AetherED.

---

## 1. Vision: Pedagogical Context Retrieval

Standard RAG pipelines retrieve text chunks purely based on semantic overlap. In AetherED, context retrieval is **pedagogically aware**. The RAG pipeline resolves:
*   **Student Profile Context**: Recommended explanation styles matching the student's default diagnosed archetype or manual tab selector.
*   **Prior Knowledge Bridges**: Contextual connections to concepts the student has already mastered.
*   **Cognitive roadblocks**: Misconceptions the student is likely demonstrating based on scoring rubric matching.

```
                  ┌────────────────────────────────────────┐
                  │          Student Viva Response         │
                  └────────────────────────────────────────┘
                                       │
                                       ▼
       ┌───────────────────────┬───────┴───────────────┬──────────────────────┐
       ▼                       ▼                       ▼                      ▼
┌──────────────┐       ┌──────────────┐        ┌──────────────┐       ┌──────────────┐
│  Emotion &   │       │ Retriever A  │        │ Retriever B  │       │ Retriever C  │
│  Intent IDs  │       │ (Misconcep-  │        │ (Explanation │       │  (Mastered   │
│ (Llama 8B)   │       │  tion & Rub- │        │  Style Lens) │       │   Bridges)   │
│              │       │  ric Chunks) │        │              │       │              │
└──────┬───────┘       └──────┬───────┘        └──────┬───────┘       └──────┬───────┘
       │                      │                       │                      │
       │                      └───────────┬───────────┘                      │
       │                                  ▼                                  │
       │                         Local Reranker (TF-IDF)                     │
       │                                  │                                  │
       │                                  ▼                                  │
       │                         Top 6 Selected Chunks                       │
       │                                  │                                  │
       └──────────────────────────────────┼──────────────────────────────────┘
                                          ▼
                               ┌─────────────────────┐
                               │   Context Sandwich  │
                               │   Prompt Generator  │
                               └─────────────────────┘
```

---

## 2. Ingestion & Deterministic Chunking

The ingestion utility ([ingestConcept.ts](file:///c:/Users/anush/Desktop/AetherED/lib/rag/ingestConcept.ts)) validates incoming concepts against [conceptSchema.ts](file:///c:/Users/anush/Desktop/AetherED/lib/schemas/conceptSchema.ts) and parses them into deterministic RAG chunks.

### 2.1. Deterministic ID Design
To ensure idempotence, all chunk IDs are derived programmatically. Re-running ingestion replaces existing database records in place without duplicating records:
*   **Core**: `{concept_id}_core`
*   **Explanations**: `{concept_id}_explanation_{thinking_style}`
*   **Misconceptions**: `{concept_id}_misconception_{misconception_id}`
*   **Viva Questions**: `{concept_id}_question_{question_type}_{question_id}`
*   **Rubric**: `{concept_id}_rubric`
*   **Anchors**: `{concept_id}_anchor_{anchor_id}`
*   **Bridges**: `{concept_id}_bridge_from_{from_concept_id}`
*   **Challenges**: `{concept_id}_challenge_{challenge_id}`
*   **Visual Triggers**: `{concept_id}_visual_{visual_id}`
*   **Professor Notes**: `{concept_id}_professor_notes`

### 2.2. Structured Prose Generation
Raw JSON is terrible for semantic search. The chunker converts JSON arrays and key-values into structured human-readable markdown prose before vectorization:

```markdown
-- Example Output for a Misconception Chunk --
Concept: Gradient Descent
Misconception: Learning rate has no impact on convergence speed.

Why students believe this: They confuse step count with step size.
Typical emotional state: confused
Detection question: What happens if we double the learning rate value?
Socratic hook: Imagine taking giant steps on a steep hill.
Correct intuition: Step size controls update bounds directly.
Red-flag phrases to watch for: rate is ignored; rate only handles directions
```

---

## 3. Parallel Retriever Orchestration

The system uses three parallel retrievers to fetch targeted pedagogical context for the Socratic engine:

### 3.1. Retriever A: Misconception & Rubric
*   **Targets**: `misconception`, `scoring_rubric`, and `viva_question` layers.
*   **Behavior**: Identifies rubrics and misconceptions that match the semantic content of the student's answer to help the AI detect incorrect logic.

### 3.2. Retriever B: Explanation Style Lens
*   **Targets**: `explanation` layer.
*   **Behavior**: Prioritizes the explanation variant matching the student's active tab selection or default recommended style (`analogy_first` or `math_first`). If unavailable, falls back to the highest scoring general explanation chunk.

### 3.3. Retriever C: Mastered Bridges
*   **Targets**: `bridge` layer.
*   **Behavior**: Retrieves explanation bridges linking the current topic to prior concepts. Crucially, **it only retrieves bridges for concepts the student has already mastered** (mastery probability $> 0.8$ in the student model).
*   *Pedagogical Rationale*: Avoids confusing the student by referencing concepts they have not yet studied.

---

## 4. Local Tokenization & Reranking Engine

Before vector database deployment, the system uses a fast, local keyword-matching algorithm to test prompt retrieval quality:

1.  **Tokenization**: The input is stripped of punctuation, converted to lowercase, and split into terms.
2.  **Stop Word Filtering**: Common English structural words (e.g., *a, the, this, with, does*) are discarded to isolate key nouns and verbs.
3.  **TF Score Calculation**:
    *   Each chunk is scanned for term matches.
    *   Matches in the chunk content add $+1.0$ to the score.
    *   Matches in the chunk ID (representing layer names and concepts) add $+2.0$ to the score.
4.  **Pedagogical Modifiers**:
    *   **Pedagogical Weight**: Multiplied by $1.5$ and added to the score to prioritize higher-quality core definitions.
    *   **Layer Preference**: $+3.0$ points if the chunk belongs to the preferred layers requested by the retriever.
    *   **Style Match**: $+2.0$ points if the chunk's thinking style matches the student's preference.

---

## 5. The Socratic Context Sandwich

The retrieved and reranked chunks (capped at a maximum of 6 to prevent LLM context dilution) are passed to the prompt assembler to construct the **Context Sandwich**:

```
┌──────────────────────────────────────────────────────────────┐
│  TOP LAYER: SYSTEM PROMPT & TONE INSTRUCTIONS                │
│  - Tutor identity ("Perfect Professor")                      │
│  - Emotion tone adaptations (e.g., patient for frustrated)   │
├──────────────────────────────────────────────────────────────┤
│  MIDDLE LAYER: RETRIEVED PEDAGOGICAL REFERENCES              │
│  - Chunks: Misconceptions, Rubrics, explanation style        │
│  - Conversation history & Student's current response         │
├──────────────────────────────────────────────────────────────┤
│  BOTTOM LAYER: PROGRESS CONTROLS & OUTPUT SCHEMA             │
│  - Strike checks (Socratic guidance vs. Tactical Retreat)    │
│  - JSON schema output requirement                            │
└──────────────────────────────────────────────────────────────┘
```

---

## 6. Supabase pgvector Integration Roadmap

When moving to production, replace the local in-memory retrievers with a Supabase vector search:

### 6.1. SQL Vector Similarity Function
Create a custom database function to handle cosine distance matches over the vectorized chunks:
```sql
CREATE OR REPLACE FUNCTION match_content_chunks (
  query_embedding VECTOR(1536),
  match_threshold FLOAT,
  match_count INT,
  filter_concept_id TEXT,
  filter_layer_types TEXT[]
)
RETURNS TABLE (
  id UUID,
  concept_id TEXT,
  chunk_id TEXT,
  layer_type TEXT,
  content TEXT,
  metadata JSONB,
  similarity FLOAT
)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    content_chunks.id,
    content_chunks.concept_id,
    content_chunks.chunk_id,
    content_chunks.layer_type,
    content_chunks.content,
    content_chunks.metadata,
    1 - (content_chunks.embedding <=> query_embedding) AS similarity
  FROM content_chunks
  WHERE 
    content_chunks.concept_id = filter_concept_id
    AND content_chunks.layer_type = ANY(filter_layer_types)
    AND 1 - (content_chunks.embedding <=> query_embedding) > match_threshold
  ORDER BY content_chunks.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
```

### 6.2. Ingestion Updates
During ingestion, call the OpenAI Embedding API to generate the vector for each chunk:
```typescript
import { generateEmbedding } from "@/lib/ai/embeddingClient";

const vector = await generateEmbedding(chunk.content);

// Update Supabase content_chunks table:
const { error } = await supabase
  .from("content_chunks")
  .upsert({
    ...chunk,
    embedding: vector
  });
```
