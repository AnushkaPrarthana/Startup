/**
 * questionLoader.ts
 * -----------------
 * Loads hardcoded Viva questions from concept JSON files stored in
 * content/concepts/[conceptId].json.
 *
 * These questions are authored by the content team and are NOT generated
 * by the LLM. The LLM's role is limited to evaluating the student's
 * answers against the expected reasoning and generating one Socratic
 * follow-up probe per question.
 */

import { readFile } from 'fs/promises';
import path from 'path';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface VivaQuestion {
  question_id: string;
  question_type: string;
  difficulty: string;
  question: string;
  expected_reasoning: string;
  target_misconception_id?: string;
}

export interface ScoringRubric {
  wrong: string;
  surface: string;
  conceptual: string;
  principled: string;
  minimum_passing_threshold: string;
  critical_red_flags: string[];
}

export interface ConceptQuestionsData {
  concept_id: string;
  name: string;
  viva_questions: VivaQuestion[];
  scoring_rubric: ScoringRubric;
  explanations: Record<string, string>;
  misconceptions: Array<{
    misconception_id: string;
    misconception: string;
    correct_intuition: string;
    socratic_hook: string;
  }>;
}

// ─── Loader ─────────────────────────────────────────────────────────────────

/**
 * Loads the full concept data from the JSON file on disk.
 * Returns null if the file does not exist or cannot be parsed.
 */
export async function loadConceptData(
  conceptId: string
): Promise<ConceptQuestionsData | null> {
  try {
    const filePath = path.join(
      process.cwd(),
      'content',
      'concepts',
      `${conceptId}.json`
    );
    const raw = await readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed as ConceptQuestionsData;
  } catch (error) {
    console.error(
      `[questionLoader] Failed to load concept data for "${conceptId}":`,
      error
    );
    return null;
  }
}

/**
 * Loads only the viva questions array for a given concept.
 * Returns an empty array if the concept file is missing or has no questions.
 */
export async function loadVivaQuestions(
  conceptId: string
): Promise<VivaQuestion[]> {
  const data = await loadConceptData(conceptId);
  return data?.viva_questions ?? [];
}

/**
 * Loads the scoring rubric for a given concept.
 * Returns null if the concept file is missing.
 */
export async function loadScoringRubric(
  conceptId: string
): Promise<ScoringRubric | null> {
  const data = await loadConceptData(conceptId);
  return data?.scoring_rubric ?? null;
}

/**
 * Retrieves a specific question by index from the concept's question bank.
 * Returns null if the index is out of bounds.
 */
export async function getQuestionByIndex(
  conceptId: string,
  index: number
): Promise<VivaQuestion | null> {
  const questions = await loadVivaQuestions(conceptId);
  if (index < 0 || index >= questions.length) {
    return null;
  }
  return questions[index];
}

/**
 * Returns the total number of viva questions available for a concept.
 */
export async function getQuestionCount(conceptId: string): Promise<number> {
  const questions = await loadVivaQuestions(conceptId);
  return questions.length;
}
