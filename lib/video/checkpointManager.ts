/**
 * checkpointManager.ts
 * ---------------------
 * Manages video watch progress and viva unlock logic.
 *
 * These functions use REAL Supabase queries (not mocked) because the
 * checkpoint system is independent of the video provider — it only
 * needs a userId, conceptId, and a percentage number.
 */

import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
);

/**
 * Record a video watch checkpoint for a student.
 *
 * Inserts a row into the video_checkpoints table each time the
 * frontend reports progress. Multiple rows per user+concept are
 * expected (one per report interval).
 *
 * @param userId            - Supabase auth user ID
 * @param conceptId         - The concept being watched
 * @param percentageWatched - 0-100 how far the student watched
 */
export async function recordCheckpoint(
  userId: string,
  conceptId: string,
  percentageWatched: number
): Promise<{ success: boolean }> {
  const { error } = await supabase.from("video_checkpoints").insert({
    user_id: userId,
    concept_id: conceptId,
    percentage_watched: percentageWatched,
    watched_at: new Date(),
  });

  if (error) {
    console.error("recordCheckpoint error:", error);
    throw error;
  }

  return { success: true };
}

/**
 * Check whether a student has watched enough of the concept video
 * to unlock the viva assessment.
 *
 * The threshold is 80% — if ANY checkpoint record for this user+concept
 * has percentage_watched >= 80, the viva is considered unlocked.
 *
 * @param userId
 * @param conceptId
 */
export async function checkIfVivaUnlocked(
  userId: string,
  conceptId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("video_checkpoints")
    .select("id")
    .eq("user_id", userId)
    .eq("concept_id", conceptId)
    .gte("percentage_watched", 80)
    .limit(1);

  if (error) {
    console.error("checkIfVivaUnlocked error:", error);
    throw error;
  }

  return data !== null && data.length > 0;
}

/**
 * Get the highest watch percentage a student has reached for a concept.
 *
 * Returns the single highest percentage_watched value across all
 * checkpoint records. Returns 0 if the student has never watched.
 *
 * @param userId
 * @param conceptId
 */
export async function getWatchProgress(
  userId: string,
  conceptId: string
): Promise<number> {
  const { data, error } = await supabase
    .from("video_checkpoints")
    .select("percentage_watched")
    .eq("user_id", userId)
    .eq("concept_id", conceptId)
    .order("percentage_watched", { ascending: false })
    .limit(1);

  if (error) {
    console.error("getWatchProgress error:", error);
    throw error;
  }

  if (data && data.length > 0) {
    return data[0].percentage_watched;
  }

  return 0;
}
