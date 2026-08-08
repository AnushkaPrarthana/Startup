/**
 * chunker.ts
 * -----------
 * Converts a validated Concept into an array of RAG-ready chunks.
 *
 * Design decisions:
 *   - Every chunk ID is deterministic so re-ingestion is idempotent.
 *   - Chunk content is human-readable prose, NOT raw JSON.
 *   - Each chunk is validated against RagChunkSchema before returning.
 *   - The function throws immediately if any chunk fails validation,
 *     providing the exact chunk_id that broke so you can fix it fast.
 */

import type { Concept } from "@/packages/shared-types/conceptSchema";
import { RagChunkSchema, type RagChunk } from "@/packages/shared-types/chunkSchema";

// ─── Helpers ──────────────────────────────────────────────────────

/** Map string difficulty to a 0-1 score for metadata. */
function difficultyToScore(d: string): number {
  switch (d) {
    case "beginner":
      return 0.2;
    case "intermediate":
      return 0.5;
    case "advanced":
      return 0.8;
    default:
      return 0.5;
  }
}

/**
 * Build the base metadata that every chunk from this concept shares.
 * Individual chunk builders can override specific fields.
 */
function baseMetadata(concept: Concept) {
  return {
    difficulty_score: difficultyToScore(concept.difficulty),
    thinking_style_tag: "general",
    prerequisite_ids: concept.prerequisite_concept_ids,
    bridge_concepts: concept.bridges_from.map((b) => b.from_concept_id),
    trust_level: concept.metadata.trust_level as "verified" | "reviewed" | "draft",
    source: concept.metadata.source,
    version: concept.metadata.version,
    last_reviewed: concept.metadata.last_reviewed,
    emotional_register: "neutral",
    pedagogical_weight: 0.5,
  };
}

// ─── Chunk Builders (one per layer type) ──────────────────────────

function buildCoreChunk(concept: Concept): RagChunk {
  const content = [
    `Concept: ${concept.name}`,
    ``,
    `Definition: ${concept.plain_english_definition}`,
    ``,
    `Why it matters: ${concept.why_it_matters}`,
    ``,
    `Cluster: ${concept.cluster}`,
    `Difficulty: ${concept.difficulty}`,
    `Estimated mastery sessions: ${concept.estimated_mastery_sessions}`,
    ``,
    concept.prerequisite_concept_ids.length > 0
      ? `Prerequisites: ${concept.prerequisite_concept_ids.join(", ")}`
      : `Prerequisites: none`,
    concept.unlocks_concept_ids.length > 0
      ? `Unlocks: ${concept.unlocks_concept_ids.join(", ")}`
      : `Unlocks: none`,
  ].join("\n");

  return {
    concept_id: concept.concept_id,
    chunk_id: `${concept.concept_id}_core`,
    layer_type: "core",
    layer_number: 1,
    content,
    metadata: {
      ...baseMetadata(concept),
      pedagogical_weight: 1.0,
      emotional_register: "neutral",
    },
  };
}

function buildExplanationChunks(concept: Concept): RagChunk[] {
  const styles = [
    "analogy_first",
    "math_first",
    "systems_first",
    "code_first",
    "visual_first",
  ] as const;

  return styles.map((style) => {
    const content = [
      `Concept: ${concept.name}`,
      `Explanation style: ${style.replace("_", " ")}`,
      ``,
      concept.explanations[style],
    ].join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_explanation_${style}`,
      layer_type: "explanation" as const,
      layer_number: 2,
      content,
      metadata: {
        ...baseMetadata(concept),
        thinking_style_tag: style,
        pedagogical_weight: 0.8,
        emotional_register: "curious",
      },
    };
  });
}

function buildMisconceptionChunks(concept: Concept): RagChunk[] {
  return concept.misconceptions.map((m) => {
    const content = [
      `Concept: ${concept.name}`,
      `Misconception: ${m.misconception}`,
      ``,
      `Why students believe this: ${m.why_they_believe_it}`,
      ``,
      `Typical emotional state: ${m.emotional_state}`,
      ``,
      `Detection question: ${m.detection_question}`,
      ``,
      `Socratic hook: ${m.socratic_hook}`,
      ``,
      `Correct intuition: ${m.correct_intuition}`,
      ``,
      `Red-flag phrases to watch for: ${m.red_flag_phrases.join("; ")}`,
    ].join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_misconception_${m.misconception_id}`,
      layer_type: "misconception" as const,
      layer_number: 3,
      content,
      metadata: {
        ...baseMetadata(concept),
        thinking_style_tag: "general",
        pedagogical_weight: 0.9,
        emotional_register: m.emotional_state,
        related_misconception_id: m.misconception_id,
      },
    };
  });
}

function buildVivaQuestionChunks(concept: Concept): RagChunk[] {
  return concept.viva_questions.map((q) => {
    const content = [
      `Concept: ${concept.name}`,
      `Viva question [${q.question_type}] (${q.difficulty}):`,
      ``,
      q.question,
      ``,
      `Expected reasoning: ${q.expected_reasoning}`,
      q.target_misconception_id
        ? `\nTargets misconception: ${q.target_misconception_id}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_question_${q.question_type}_${q.question_id}`,
      layer_type: "viva_question" as const,
      layer_number: 4,
      content,
      metadata: {
        ...baseMetadata(concept),
        difficulty_score: difficultyToScore(q.difficulty),
        thinking_style_tag: "general",
        pedagogical_weight: 0.7,
        emotional_register: "neutral",
        question_type: q.question_type,
        related_misconception_id: q.target_misconception_id,
      },
    };
  });
}

function buildRubricChunk(concept: Concept): RagChunk {
  const r = concept.scoring_rubric;
  const content = [
    `Concept: ${concept.name}`,
    `Scoring Rubric`,
    ``,
    `Wrong: ${r.wrong}`,
    ``,
    `Surface: ${r.surface}`,
    ``,
    `Conceptual: ${r.conceptual}`,
    ``,
    `Principled: ${r.principled}`,
    ``,
    `Minimum passing threshold: ${r.minimum_passing_threshold}`,
    ``,
    `Critical red flags: ${r.critical_red_flags.join("; ")}`,
  ].join("\n");

  return {
    concept_id: concept.concept_id,
    chunk_id: `${concept.concept_id}_rubric`,
    layer_type: "scoring_rubric",
    layer_number: 5,
    content,
    metadata: {
      ...baseMetadata(concept),
      pedagogical_weight: 0.9,
      emotional_register: "neutral",
    },
  };
}

function buildCognitiveAnchorChunks(concept: Concept): RagChunk[] {
  return concept.cognitive_anchors.map((a) => {
    const content = [
      `Concept: ${concept.name}`,
      `Cognitive Anchor: ${a.hook}`,
      ``,
      `Why it sticks: ${a.why_it_sticks}`,
    ].join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_anchor_${a.anchor_id}`,
      layer_type: "cognitive_anchor" as const,
      layer_number: 6,
      content,
      metadata: {
        ...baseMetadata(concept),
        thinking_style_tag: "general",
        pedagogical_weight: 0.6,
        emotional_register: "curious",
      },
    };
  });
}

function buildBridgeChunks(concept: Concept): RagChunk[] {
  return concept.bridges_from.map((b) => {
    const content = [
      `Concept: ${concept.name}`,
      `Bridge from: ${b.from_concept_name}`,
      ``,
      b.bridge_text,
    ].join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_bridge_from_${b.from_concept_id}`,
      layer_type: "bridge" as const,
      layer_number: 7,
      content,
      metadata: {
        ...baseMetadata(concept),
        thinking_style_tag: "general",
        pedagogical_weight: 0.6,
        emotional_register: "neutral",
        bridge_concepts: [b.from_concept_id],
      },
    };
  });
}

function buildPracticalChallengeChunks(concept: Concept): RagChunk[] {
  return concept.practical_challenges.map((c) => {
    const content = [
      `Concept: ${concept.name}`,
      `Practical Challenge: ${c.title}`,
      `Difficulty: ${c.difficulty}`,
      ``,
      c.description,
      ``,
      `Expected outcome: ${c.expected_outcome}`,
    ].join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_challenge_${c.challenge_id}`,
      layer_type: "practical_challenge" as const,
      layer_number: 8,
      content,
      metadata: {
        ...baseMetadata(concept),
        difficulty_score: difficultyToScore(c.difficulty),
        thinking_style_tag: "code_first",
        pedagogical_weight: 0.7,
        emotional_register: "curious",
      },
    };
  });
}

function buildVisualTriggerChunks(concept: Concept): RagChunk[] {
  return concept.visual_triggers.map((v) => {
    const content = [
      `Concept: ${concept.name}`,
      `Visual Trigger: ${v.description}`,
      `Asset type: ${v.asset_type}`,
      v.reference_url ? `Reference: ${v.reference_url}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    return {
      concept_id: concept.concept_id,
      chunk_id: `${concept.concept_id}_visual_${v.visual_id}`,
      layer_type: "visual_trigger" as const,
      layer_number: 9,
      content,
      metadata: {
        ...baseMetadata(concept),
        thinking_style_tag: "visual_first",
        pedagogical_weight: 0.4,
        emotional_register: "curious",
        visual_asset_id: v.visual_id,
      },
    };
  });
}

function buildProfessorNotesChunk(concept: Concept): RagChunk {
  const content = [
    `Concept: ${concept.name}`,
    `Professor Notes`,
    ``,
    concept.professor_notes,
  ].join("\n");

  return {
    concept_id: concept.concept_id,
    chunk_id: `${concept.concept_id}_professor_notes`,
    layer_type: "professor_notes",
    layer_number: 10,
    content,
    metadata: {
      ...baseMetadata(concept),
      pedagogical_weight: 0.8,
      emotional_register: "neutral",
    },
  };
}

// ─── Main Chunker ─────────────────────────────────────────────────

/**
 * Convert a validated Concept into an array of RAG-ready chunks.
 *
 * Every chunk is validated against RagChunkSchema before it is
 * added to the output. If any chunk fails, the function throws
 * with the chunk_id and Zod error details so you can fix it fast.
 */
export function chunkConcept(concept: Concept): RagChunk[] {
  // Collect chunks from all 10 layers
  const rawChunks: RagChunk[] = [
    buildCoreChunk(concept),
    ...buildExplanationChunks(concept),
    ...buildMisconceptionChunks(concept),
    ...buildVivaQuestionChunks(concept),
    buildRubricChunk(concept),
    ...buildCognitiveAnchorChunks(concept),
    ...buildBridgeChunks(concept),
    ...buildPracticalChallengeChunks(concept),
    ...buildVisualTriggerChunks(concept),
    buildProfessorNotesChunk(concept),
  ];

  // Validate every chunk
  const validatedChunks: RagChunk[] = [];

  for (const chunk of rawChunks) {
    const result = RagChunkSchema.safeParse(chunk);

    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `  → ${i.path.join(".")}: ${i.message}`)
        .join("\n");

      throw new Error(
        `Chunk validation failed for "${chunk.chunk_id}":\n${issues}`
      );
    }

    validatedChunks.push(result.data);
  }

  return validatedChunks;
}
