// ─────────────────────────────────────────────────────────────────────────────
// server/services/mastery/mastery-update.service.ts
//
// Updates the student model after every Viva score.
// Calculates mastery probability delta, schedules the next spaced repetition
// review using SM-2 simplified, and persists detected misconceptions.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from '@/server/db/supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface VivaScore {
  understanding_depth: 'wrong' | 'surface' | 'conceptual' | 'principled';
  mastery_score: number;
  thinking_style: string;
  misconceptions_detected: string[];
  confidence_gap: string;
  path_recommendation: string;
  evidence: string;
}

interface StudentModelRow {
  user_id: string;
  concept_id: string;
  mastery_probability: number;
  viva_count: number;
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/** Maps understanding_depth to a signed mastery probability delta. */
function calculateDelta(depth: VivaScore['understanding_depth']): number {
  switch (depth) {
    case 'principled': return +0.25;
    case 'conceptual': return +0.15;
    case 'surface':    return +0.05;
    case 'wrong':      return -0.05;
  }
}

/** Returns the next spaced repetition review date using SM-2 simplified. */
function calculateNextReviewDate(newMastery: number): Date {
  const now = new Date();
  let daysUntilReview: number;

  if (newMastery > 0.8) {
    daysUntilReview = 7;
  } else if (newMastery > 0.6) {
    daysUntilReview = 3;
  } else {
    daysUntilReview = 1;
  }

  const nextReview = new Date(now);
  nextReview.setDate(now.getDate() + daysUntilReview);
  return nextReview;
}

// ─── Main Export ──────────────────────────────────────────────────────────────

/**
 * Updates the student's mastery model for a given concept after a completed Viva.
 * Handles mastery probability delta, SM-2 spaced repetition scheduling,
 * and upserts any detected misconceptions into the misconception registry.
 *
 * @param userId    The authenticated student's user ID.
 * @param conceptId The concept that was assessed in the Viva.
 * @param vivaScore The structured score produced by the scoring LLM.
 * @returns         The new mastery probability and a confirmation flag.
 */
export async function updateMastery(
  userId: string,
  conceptId: string,
  vivaScore: VivaScore,
): Promise<{ newMasteryProbability: number; updated: boolean }> {
  try {
    // Step 1: Calculate mastery delta from understanding depth
    const delta = calculateDelta(vivaScore.understanding_depth);

    // Step 2: Get current mastery from student_model
    const { data: existingRow, error: fetchError } = await supabaseAdmin
      .from('student_model')
      .select('user_id, concept_id, mastery_probability, viva_count')
      .eq('user_id', userId)
      .eq('concept_id', conceptId)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      // PGRST116 = "no rows returned" — anything else is a genuine error
      console.error('[masteryUpdate] Failed to fetch student_model row:', fetchError);
    }

    const existing = existingRow as StudentModelRow | null;
    const currentMastery: number = existing?.mastery_probability ?? 0.3;
    const currentVivaCount: number = existing?.viva_count ?? 0;

    // Step 3: Calculate new mastery, clamped to [0.1, 1.0]
    const newMastery = Math.min(Math.max(currentMastery + delta, 0.1), 1.0);

    // Step 4: Calculate next spaced repetition review date (SM-2 simplified)
    const nextReviewDate = calculateNextReviewDate(newMastery);

    // Step 5: Upsert student_model record
    const now = new Date().toISOString();

    // student_model.thinking_style is CHECK-constrained to the diagnosed
    // archetypes (migration 008). The scoring LLM's *observed* style is
    // free-form and often lands outside that enum (e.g. "example_driven"),
    // which would fail the whole upsert — and with it the mastery + spaced
    // repetition write. Only persist the observed style when it's valid;
    // otherwise leave the student's diagnosed style untouched.
    const VALID_THINKING_STYLES = new Set([
      'analogy',
      'math',
      'systems',
      'code',
      'trial_error',
    ]);

    const upsertRow: Record<string, unknown> = {
      user_id: userId,
      concept_id: conceptId,
      mastery_probability: newMastery,
      viva_count: currentVivaCount + 1,
      last_viva_at: now,
      review_due_at: nextReviewDate.toISOString(),
      updated_at: now,
    };
    if (VALID_THINKING_STYLES.has(vivaScore.thinking_style)) {
      upsertRow.thinking_style = vivaScore.thinking_style;
    }

    const { error: upsertError } = await supabaseAdmin
      .from('student_model')
      .upsert(upsertRow, { onConflict: 'user_id,concept_id' });

    if (upsertError) {
      console.error('[masteryUpdate] Failed to upsert student_model:', upsertError);
      return { newMasteryProbability: newMastery, updated: false };
    }

    // Step 6: Upsert each detected misconception into misconception_registry
    if (vivaScore.misconceptions_detected.length > 0) {
      const misconceptionRows = vivaScore.misconceptions_detected.map(
        (misconceptionString) => ({
          user_id: userId,
          concept_id: conceptId,
          misconception: misconceptionString,
          detected_at: now,
        })
      );

      const { error: misconceptionError } = await supabaseAdmin
        .from('misconception_registry')
        .upsert(misconceptionRows, { onConflict: 'user_id,concept_id,misconception' });

      if (misconceptionError) {
        // Non-fatal: mastery was already updated — log and continue.
        console.error(
          '[masteryUpdate] Failed to upsert misconceptions:',
          misconceptionError
        );
      }
    }

    // Step 7: Return result
    return { newMasteryProbability: newMastery, updated: true };
  } catch (err) {
    console.error('[masteryUpdate] Unexpected error in updateMastery:', err);
    return { newMasteryProbability: 0.3, updated: false };
  }
}
