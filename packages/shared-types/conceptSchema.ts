/**
 * conceptSchema.ts
 * -----------------
 * Strict Zod schema for a single learning concept in Intuition Engine.
 *
 * A concept has 10 content layers:
 *   1. Concept Core          – identity, definition, prerequisites
 *   2. Multi-Style Explanations – five explanation styles for different thinkers
 *   3. Misconception Bank     – common wrong mental models
 *   4. Viva Question Bank     – Socratic questions at varying depth
 *   5. Scoring Rubric         – how to grade a student answer
 *   6. Cognitive Anchors      – memorable hooks that stick
 *   7. Bridge Layer           – connections from prior knowledge
 *   8. Practical Challenge Bank – hands-on tasks
 *   9. Visual Trigger IDs     – references to diagrams / animations
 *  10. Professor Notes        – pedagogical guidance for the AI tutor
 */

import { z } from "zod";

// ─── Shared Enums ──────────────────────────────────────────────────

/** The student's detected emotional state during a viva. */
export const EmotionalStateEnum = z.enum([
  "frustrated",
  "confident",
  "confused",
  "curious",
]);

/** Which thinking style an explanation targets. */
export const ThinkingStyleEnum = z.enum([
  "analogy_first",
  "math_first",
  "systems_first",
  "code_first",
  "visual_first",
]);

/** Depth level of a viva question. */
export const QuestionTypeEnum = z.enum([
  "surface",
  "conceptual",
  "application",
  "synthesis",
  "debugging",
]);

/** Difficulty tier for a concept or question. */
export const DifficultyEnum = z.enum([
  "beginner",
  "intermediate",
  "advanced",
]);

/** How much we trust this content. */
export const TrustLevelEnum = z.enum([
  "verified",
  "reviewed",
  "draft",
]);

// ─── Layer 3: Misconception ────────────────────────────────────────

export const MisconceptionSchema = z.object({
  misconception_id: z
    .string()
    .min(1, "misconception_id cannot be empty"),
  misconception: z.string().min(1),
  why_they_believe_it: z.string().min(1),
  emotional_state: EmotionalStateEnum,
  detection_question: z.string().min(1),
  socratic_hook: z.string().min(1),
  correct_intuition: z.string().min(1),
  red_flag_phrases: z.array(z.string()).min(1),
});

// ─── Layer 4: Viva Question ───────────────────────────────────────

export const VivaQuestionSchema = z.object({
  question_id: z.string().min(1, "question_id cannot be empty"),
  question_type: QuestionTypeEnum,
  difficulty: DifficultyEnum,
  question: z.string().min(1),
  target_misconception_id: z.string().optional(),
  expected_reasoning: z.string().min(1),
});

// ─── Layer 5: Scoring Rubric ──────────────────────────────────────

export const ScoringRubricSchema = z.object({
  wrong: z.string().min(1),
  surface: z.string().min(1),
  conceptual: z.string().min(1),
  principled: z.string().min(1),
  minimum_passing_threshold: z.enum(["surface", "conceptual", "principled"]),
  critical_red_flags: z.array(z.string()).min(1),
});

// ─── Layer 2: Explanations (one per thinking style) ───────────────

export const ExplanationsSchema = z.object({
  analogy_first: z.string().min(1),
  math_first: z.string().min(1),
  systems_first: z.string().min(1),
  code_first: z.string().min(1),
  visual_first: z.string().min(1),
});

// ─── Layer 6: Cognitive Anchor ────────────────────────────────────

export const CognitiveAnchorSchema = z.object({
  anchor_id: z.string().min(1),
  hook: z.string().min(1),
  why_it_sticks: z.string().min(1),
});

// ─── Layer 7: Bridge ──────────────────────────────────────────────

export const BridgeSchema = z.object({
  from_concept_id: z.string().min(1),
  from_concept_name: z.string().min(1),
  bridge_text: z.string().min(1),
});

// ─── Layer 8: Practical Challenge ─────────────────────────────────

export const PracticalChallengeSchema = z.object({
  challenge_id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  difficulty: DifficultyEnum,
  expected_outcome: z.string().min(1),
});

// ─── Layer 9: Visual Trigger ──────────────────────────────────────

export const VisualTriggerSchema = z.object({
  visual_id: z.string().min(1),
  description: z.string().min(1),
  asset_type: z.enum(["diagram", "animation", "interactive", "video_clip"]),
  reference_url: z.string().optional(),
});

// ─── Layer 10 + Metadata ──────────────────────────────────────────

export const ConceptMetadataSchema = z.object({
  trust_level: TrustLevelEnum,
  source: z.string().min(1),
  version: z.string().min(1),
  last_reviewed: z.string().min(1), // ISO date string
});

// ─── Full Concept Schema ──────────────────────────────────────────

export const ConceptSchema = z.object({
  // Layer 1: Concept Core
  concept_id: z.string().min(1, "concept_id cannot be empty"),
  name: z.string().min(1),
  plain_english_definition: z.string().min(1),
  why_it_matters: z.string().min(1),
  prerequisite_concept_ids: z.array(z.string()),
  unlocks_concept_ids: z.array(z.string()),
  cluster: z.string().min(1),
  difficulty: DifficultyEnum,
  estimated_mastery_sessions: z.number().int().positive(),

  // Layer 2: Multi-Style Explanations
  explanations: ExplanationsSchema,

  // Layer 3: Misconception Bank
  misconceptions: z.array(MisconceptionSchema).min(1),

  // Layer 4: Viva Question Bank
  viva_questions: z.array(VivaQuestionSchema).min(1),

  // Layer 5: Scoring Rubric
  scoring_rubric: ScoringRubricSchema,

  // Layer 6: Cognitive Anchors
  cognitive_anchors: z.array(CognitiveAnchorSchema).min(1),

  // Layer 7: Bridge Layer
  bridges_from: z.array(BridgeSchema),

  // Layer 8: Practical Challenge Bank
  practical_challenges: z.array(PracticalChallengeSchema).min(1),

  // Layer 9: Visual Trigger IDs
  visual_triggers: z.array(VisualTriggerSchema),

  // Layer 10: Professor Notes
  professor_notes: z.string().min(1),

  // Metadata
  metadata: ConceptMetadataSchema,
});

/** TypeScript type inferred from the Zod schema. */
export type Concept = z.infer<typeof ConceptSchema>;
