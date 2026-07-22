/**
 * remediationLoader.ts
 * --------------------
 * Loads the per-question adaptive-remediation blocks authored inside a viva
 * concept file (content/concepts/[conceptId].json).
 *
 * The viva engine (chunker/ConceptSchema) ignores the extra `remediation` key
 * — Zod strips unknown fields — but the raw JSON on disk keeps it. This loader
 * reads that raw JSON and returns a map keyed by question_id so the results
 * screen can show the RIGHT next step based on how the student actually did:
 *
 *   wrong / surface  → rewatch the source video
 *   conceptual       → read an alternate analogy (a second mental model)
 *   principled       → read the research paper (source material)
 */

import { readFile } from 'fs/promises';
import path from 'path';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface RemediationVideo {
  concept_id: string;
  title: string;
  part?: string;
}

export interface RemediationAnalogy {
  title: string;
  content: string;
}

export interface RemediationPaper {
  title: string;
  authors?: string;
  year?: string;
  url: string;
  why?: string;
}

export interface QuestionRemediation {
  source_concept_id?: string;
  source_module?: string;
  video?: RemediationVideo;
  alternate_analogy?: RemediationAnalogy;
  research_paper?: RemediationPaper;
}

interface RawVivaQuestion {
  question_id: string;
  remediation?: QuestionRemediation;
}

interface RawConceptFile {
  viva_questions?: RawVivaQuestion[];
}

// ─── Loader ─────────────────────────────────────────────────────────────────

/**
 * Returns a map of question_id → remediation for the given viva concept.
 * Returns an empty object if the file is missing, unparsable, or has no
 * remediation blocks (older concepts simply won't have them).
 */
export async function loadRemediationMap(
  conceptId: string
): Promise<Record<string, QuestionRemediation>> {
  try {
    const filePath = path.join(
      process.cwd(),
      'content',
      'concepts',
      `${conceptId}.json`
    );
    const raw = await readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as RawConceptFile;

    const map: Record<string, QuestionRemediation> = {};
    for (const q of parsed.viva_questions ?? []) {
      if (q.question_id && q.remediation) {
        map[q.question_id] = q.remediation;
      }
    }
    return map;
  } catch (error) {
    console.error(
      `[remediationLoader] Failed to load remediation for "${conceptId}":`,
      error
    );
    return {};
  }
}
