// ─────────────────────────────────────────────────────────────────────────────
// server/services/deep-dive/deep-dive-router.service.ts
//
// Pure functions for resolving which deep dive content style to recommend or serve.
// Maps thinking style archetypes → deep dive style keys.
//
// Zero external dependencies. Fully testable.
// ─────────────────────────────────────────────────────────────────────────────

import deepDiveData from '@/content/deep_dives/deep_dive_registry.json';

// ─── Types ───────────────────────────────────────────────────────────────────

export type DeepDiveStyle = 'analogy_first' | 'math_first';

export interface DeepDiveVariantInfo {
  title: string;
  content: string;
  flowchart_mermaid: string;
}

export interface ConceptDeepDiveVariants {
  analogy_first: DeepDiveVariantInfo;
  math_first: DeepDiveVariantInfo;
}

export interface DeepDiveRouterResult extends DeepDiveVariantInfo {
  styleKey: DeepDiveStyle;
}

// ─── Archetype → Style Mapping ─────────────────────────────────────────────

/**
 * Maps a thinking style archetype to its recommended deep dive style.
 *
 * Mapping rationale:
 * - analogy, trial_error, systems → analogy_first (story-driven, intuition-building)
 * - math, code → math_first (precision-driven, derivation-focused)
 *
 * @param archetype The student's detected thinking style.
 * @returns The recommended deep dive style key.
 */
export function getRecommendedStyle(archetype: string): DeepDiveStyle {
  switch (archetype) {
    case 'math':
    case 'code':
      return 'math_first';

    case 'analogy':
    case 'trial_error':
    case 'systems':
    default:
      return 'analogy_first';
  }
}

// ─── Main Selector ───────────────────────────────────────────────────────────

/**
 * Resolves the deep dive content variant for a given concept.
 *
 * @param conceptId     The concept ID being viewed (e.g. 'gradient_descent').
 * @param activeStyle   The user's active selected style tab ('analogy_first' or 'math_first').
 * @returns             The title, content prose, and flowchart.
 */
export function getDeepDiveForConcept(
  conceptId: string,
  activeStyle: DeepDiveStyle
): DeepDiveRouterResult {
  const conceptEntries = (deepDiveData.concepts as Record<string, ConceptDeepDiveVariants>)[conceptId];

  if (!conceptEntries) {
    // Return a safe fallback if the concept doesn't have deep dive entries
    return {
      styleKey: activeStyle,
      title: `${conceptId.replace(/_/g, ' ')} — Deep Dive`,
      content: 'Deep dive content for this concept will be added soon.',
      flowchart_mermaid: '',
    };
  }

  const variant = conceptEntries[activeStyle] || conceptEntries.analogy_first;

  return {
    styleKey: activeStyle,
    title: variant.title,
    content: variant.content,
    flowchart_mermaid: variant.flowchart_mermaid,
  };
}
