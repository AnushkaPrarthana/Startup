// packages/diagnostic-scoring/index.ts
//
// Deterministic, hardcoded scoring for the MCQ diagnostic.
// NO API CALLS — this runs entirely in the browser from the selected answers.
//
// Q1–Q5 (knowledge)      → knowledge tier → which of the 5 modules to start at
// Q6–Q10 (thinking_style) → dominant archetype → curriculum track / video lens

export type KnowledgeTier = 'foundations' | 'ml' | 'rag' | 'agents' | 'mlops';

export type ThinkingStyle =
  | 'analogy'
  | 'math'
  | 'systems'
  | 'code'
  | 'trial_error';

export type Track = 'beginner' | 'coder' | 'cs';

export interface SelectedAnswer {
  questionId: string;
  questionOrder: number;
  section: 'knowledge' | 'thinking_style';
  selectedOptionId: string;
  maps_to: string; // KnowledgeTier for knowledge Qs, ThinkingStyle for style Qs
  points?: number; // only for knowledge questions (0–3)
}

export interface DiagnosticResult {
  knowledgeTier: KnowledgeTier;
  startingModule: string; // e.g. "module_3_part_a"
  thinkingStyle: ThinkingStyle;
  confidence: number;
  distribution: Record<ThinkingStyle, number>;
  assignedTrack: Track;
}

// ─── Knowledge tier → module starting point ─────────────────────────────────

export const STARTING_POINT_MAP: Record<KnowledgeTier, string> = {
  foundations: 'module_1_part_a',
  ml: 'module_2_part_a',
  rag: 'module_3_part_a',
  agents: 'module_4_part_a',
  mlops: 'module_5_part_a',
};

export const TIER_ORDER: KnowledgeTier[] = [
  'foundations',
  'ml',
  'rag',
  'agents',
  'mlops',
];

// ─── Archetype → curriculum track ───────────────────────────────────────────
// Track values must satisfy the student_model.assigned_track CHECK constraint
// ('beginner' | 'coder' | 'cs').

export const TRACK_MAP: Record<ThinkingStyle, Track> = {
  analogy: 'beginner',
  math: 'coder',
  systems: 'cs',
  code: 'coder',
  trial_error: 'beginner',
};

const ALL_STYLES: ThinkingStyle[] = [
  'analogy',
  'math',
  'systems',
  'code',
  'trial_error',
];

// ─── Knowledge scoring (Q1–Q5) ──────────────────────────────────────────────

export function scoreKnowledgeLevel(answers: SelectedAnswer[]): KnowledgeTier {
  const knowledgeAnswers = answers.filter((a) => a.section === 'knowledge');
  const totalPoints = knowledgeAnswers.reduce(
    (sum, a) => sum + (a.points ?? 0),
    0
  );
  // Max possible = 5 questions × 3 points = 15
  if (totalPoints <= 2) return 'foundations'; // 0–2   → Module 1
  if (totalPoints <= 5) return 'ml'; // 3–5   → Module 2
  if (totalPoints <= 8) return 'rag'; // 6–8   → Module 3
  if (totalPoints <= 11) return 'agents'; // 9–11  → Module 4
  return 'mlops'; // 12–15 → Module 5
}

// ─── Thinking style scoring (Q6–Q10) ────────────────────────────────────────

export interface ThinkingStyleResult {
  detectedArchetype: ThinkingStyle;
  confidence: number;
  distribution: Record<ThinkingStyle, number>;
  assignedTrack: Track;
}

export function scoreThinkingStyle(
  answers: SelectedAnswer[]
): ThinkingStyleResult {
  const styleAnswers = answers.filter((a) => a.section === 'thinking_style');

  const counts: Record<ThinkingStyle, number> = {
    analogy: 0,
    math: 0,
    systems: 0,
    code: 0,
    trial_error: 0,
  };

  for (const ans of styleAnswers) {
    if (ans.maps_to in counts) {
      counts[ans.maps_to as ThinkingStyle]++;
    }
  }

  const total = styleAnswers.length || 1;

  // Dominant style — stable tie-break by ALL_STYLES order (analogy fallback).
  let detectedArchetype: ThinkingStyle = 'analogy';
  let best = -1;
  for (const style of ALL_STYLES) {
    if (counts[style] > best) {
      best = counts[style];
      detectedArchetype = style;
    }
  }

  const confidence = best / total;

  const distribution = {
    analogy: counts.analogy / total,
    math: counts.math / total,
    systems: counts.systems / total,
    code: counts.code / total,
    trial_error: counts.trial_error / total,
  };

  return {
    detectedArchetype,
    confidence,
    distribution,
    assignedTrack: TRACK_MAP[detectedArchetype] ?? 'beginner',
  };
}

// ─── Combined result ────────────────────────────────────────────────────────

export function computeDiagnosticResult(
  answers: SelectedAnswer[]
): DiagnosticResult {
  const knowledgeTier = scoreKnowledgeLevel(answers);
  const style = scoreThinkingStyle(answers);

  return {
    knowledgeTier,
    startingModule: STARTING_POINT_MAP[knowledgeTier],
    thinkingStyle: style.detectedArchetype,
    confidence: style.confidence,
    distribution: style.distribution,
    assignedTrack: style.assignedTrack,
  };
}
