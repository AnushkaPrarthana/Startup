/**
 * videoMap.ts
 * -----------
 * Resolves a concept_id to its Bunny Stream video GUID.
 *
 * The GUIDs live in content/video/video_map.json so a non-developer can paste
 * them in after uploading, without touching code. A concept may map to a single
 * GUID or to per-variant GUIDs (analogy_first / math_first) for A/B lessons.
 *
 * Returns null when no GUID is configured yet — callers should fall back to the
 * placeholder player in that case.
 */

import videoMapFile from '@/content/video/video_map.json';

type VideoEntry = string | { analogy_first?: string; math_first?: string };

const VIDEO_MAP = (videoMapFile as { videos?: Record<string, VideoEntry> }).videos ?? {};

/**
 * Resolve the Bunny video GUID for a concept (optionally a specific variant).
 * Returns null if nothing is configured.
 */
export function getBunnyVideoId(
  conceptId: string,
  variant?: string | null
): string | null {
  const entry = VIDEO_MAP[conceptId];
  if (!entry) return null;

  if (typeof entry === 'string') {
    return entry.trim() ? entry.trim() : null;
  }

  // Per-variant object: prefer requested variant, then analogy_first, then math_first.
  const chosen =
    (variant && entry[variant as 'analogy_first' | 'math_first']) ||
    entry.analogy_first ||
    entry.math_first;

  return chosen && chosen.trim() ? chosen.trim() : null;
}
