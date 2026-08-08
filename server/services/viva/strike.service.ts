// ─────────────────────────────────────────────────────────────────────────────
// server/services/viva/strike.service.ts
//
// Manages the strike counter for Viva sessions.
// Three-Strike Rule: Mirror (1) → Analogy (2) → Bridge (3) → Tactical Retreat/Challenge (4).
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from '@/server/db/supabase';

// ─── getCurrentStrike ─────────────────────────────────────────────────────────

/** Fetches the current strike_number for a given Viva session from the database. */
export async function getCurrentStrike(sessionId: string): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin
      .from('viva_sessions')
      .select('strike_number')
      .eq('id', sessionId)
      .single();

    if (error) {
      console.error(`[strikeManager] Failed to fetch strike for session ${sessionId}:`, error);
      return 0;
    }

    if (!data) {
      return 0;
    }

    return data.strike_number as number;
  } catch (err) {
    console.error(`[strikeManager] Unexpected error in getCurrentStrike for session ${sessionId}:`, err);
    return 0;
  }
}

// ─── incrementStrike ──────────────────────────────────────────────────────────

/** Increments the strike counter by 1 (capped at 4) and persists the update to the database. */
export async function incrementStrike(sessionId: string): Promise<number> {
  try {
    const current = await getCurrentStrike(sessionId);

    if (current >= 4) {
      return 4;
    }

    const newStrike = current + 1;

    const { error } = await supabaseAdmin
      .from('viva_sessions')
      .update({
        strike_number: newStrike,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId);

    if (error) {
      console.error(`[strikeManager] Failed to increment strike for session ${sessionId}:`, error);
      return current;
    }

    return newStrike;
  } catch (err) {
    console.error(`[strikeManager] Unexpected error in incrementStrike for session ${sessionId}:`, err);
    return 0;
  }
}

// ─── resetStrike ──────────────────────────────────────────────────────────────

/** Resets the strike counter to 0 when the student answers correctly, without ending the session. */
export async function resetStrike(sessionId: string): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('viva_sessions')
      .update({ strike_number: 0 })
      .eq('id', sessionId);

    if (error) {
      console.error(`[strikeManager] Failed to reset strike for session ${sessionId}:`, error);
    }
  } catch (err) {
    console.error(`[strikeManager] Unexpected error in resetStrike for session ${sessionId}:`, err);
  }
}

// ─── shouldTriggerTacticalRetreat ────────────────────────────────────────────

/** Returns true when the strike count has reached 4, signalling that a tactical retreat or challenge should be triggered. */
export function shouldTriggerTacticalRetreat(currentStrike: number): boolean {
  return currentStrike >= 4;
}
