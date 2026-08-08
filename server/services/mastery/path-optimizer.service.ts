// ─────────────────────────────────────────────────────────────────────────────
// server/services/mastery/path-optimizer.service.ts
//
// Determines the student's next learning path after a Viva score is received.
// Outputs one of four decisions: ADVANCE, ALTERNATE_ANALOGY, REVISIT, or
// STRETCH_PAPER — and resolves the next concept ID when applicable.
// ─────────────────────────────────────────────────────────────────────────────

import { supabase } from '@/server/db/supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

export type PathDecision = 'ADVANCE' | 'ALTERNATE_ANALOGY' | 'REVISIT' | 'STRETCH_PAPER';

export interface PathResult {
  decision: PathDecision;
  reason: string;
  nextConceptId: string | null;
  currentConceptId: string;
  masteryProbability: number;
}

// ─── Internal Types ───────────────────────────────────────────────────────────

interface ContentChunkRow {
  concept_id: string;
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Resolves the PathDecision and its human-readable reason from a mastery
 * probability. STRETCH_PAPER overrides ADVANCE when mastery > 0.90.
 */
function resolveDecision(mastery: number): { decision: PathDecision; reason: string } {
  // Override: highest mastery tier unlocks research-level stretch material.
  if (mastery > 0.90) {
    return {
      decision: 'STRETCH_PAPER',
      reason: 'Excellent mastery. Here is a research-level resource to go deeper.',
    };
  }

  if (mastery > 0.80) {
    return {
      decision: 'ADVANCE',
      reason: 'You demonstrated strong understanding. Time to move forward.',
    };
  }

  if (mastery >= 0.50) {
    return {
      decision: 'ALTERNATE_ANALOGY',
      reason: 'You are getting there. Let us try explaining this from a different angle.',
    };
  }

  return {
    decision: 'REVISIT',
    reason: 'This concept needs more practice before moving forward.',
  };
}

/**
 * Queries content_chunks for the next easiest concept the student has not yet
 * mastered. Uses layer_number asc as a difficulty proxy because difficulty_score
 * is stored inside the metadata JSON column rather than as a top-level column.
 */
async function findNextConceptId(currentConceptId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('content_chunks')
    .select('concept_id')
    .neq('concept_id', currentConceptId)
    .eq('layer_type', 'core')
    .order('layer_number', { ascending: true })
    .limit(1)
    .single();

  if (error || !data) {
    return null;
  }

  return (data as ContentChunkRow).concept_id;
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Determines the student's next learning path after a Viva is scored.
 *
 * Decision ladder (checked top-to-bottom):
 *   mastery > 0.90  → STRETCH_PAPER  (research-level resource)
 *   mastery > 0.80  → ADVANCE        (move to the next concept)
 *   mastery >= 0.50 → ALTERNATE_ANALOGY (retry with a different explanation)
 *   mastery < 0.50  → REVISIT        (stay on current concept, more practice)
 *
 * @param userId                      The student's user ID (reserved for future personalisation).
 * @param conceptId                   The concept just assessed.
 * @param masteryProbability          The probability value from masteryUpdate (0.1 – 1.0).
 * @param pathRecommendationFromScore The natural-language recommendation from the scoring LLM.
 * @returns                           A fully resolved {@link PathResult}.
 */
export async function determineNextPath(
  userId: string,
  conceptId: string,
  masteryProbability: number,
  pathRecommendationFromScore: string,
): Promise<PathResult> {
  try {
    // Step 1: Resolve decision and reason from mastery probability
    const { decision, reason } = resolveDecision(masteryProbability);

    // Step 2: Find next concept when the student is ready to advance
    let nextConceptId: string | null = null;

    if (decision === 'ADVANCE' || decision === 'STRETCH_PAPER') {
      nextConceptId = await findNextConceptId(conceptId);
      // nextConceptId === null means the student has completed all known concepts.
    }

    // Step 3: ALTERNATE_ANALOGY and REVISIT keep the student on the same concept.
    // nextConceptId remains null — already initialised above.

    // Step 4: Return the resolved PathResult
    return {
      decision,
      reason,
      nextConceptId,
      currentConceptId: conceptId,
      masteryProbability,
    };
  } catch (err) {
    console.error('[pathOptimizer] Unexpected error in determineNextPath:', err);

    // Safe fallback: direct the student to revisit — never leave them stuck silently.
    return {
      decision: 'REVISIT',
      reason:
        'Something went wrong while calculating your path. Please continue practising this concept.',
      nextConceptId: null,
      currentConceptId: conceptId,
      masteryProbability,
    };
  }
}
