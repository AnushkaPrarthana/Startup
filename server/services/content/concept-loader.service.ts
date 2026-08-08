// server/services/content/concept-loader.service.ts
//
// Concept metadata resolver. Concepts are authored as JSON files under
// content/concepts/. The app was designed to read concepts from a `concepts`
// DB table; this module is the fallback so lesson pages render from the JSON
// content when the DB table is absent or a concept hasn't been seeded.

import m1IntroAi from '@/content/concepts/m1_intro_ai.json';
import m1Prompting from '@/content/concepts/m1_prompting.json';
import m1AdvancedPrompting from '@/content/concepts/m1_advanced_prompting.json';
import m1AiCoding from '@/content/concepts/m1_ai_coding.json';
import m1DataWorkflows from '@/content/concepts/m1_data_workflows.json';
import m1ImageVideo from '@/content/concepts/m1_image_video.json';
import m1AudioVoice from '@/content/concepts/m1_audio_voice.json';
import m1Multimodal from '@/content/concepts/m1_multimodal.json';
import m1Capstone from '@/content/concepts/m1_capstone.json';

import m2MlParadigms from '@/content/concepts/m2_ml_paradigms.json';
import m2EdaStats from '@/content/concepts/m2_eda_stats.json';
import m2Regression from '@/content/concepts/m2_regression.json';
import m2Ensembles from '@/content/concepts/m2_ensembles.json';
import m2Unsupervised from '@/content/concepts/m2_unsupervised.json';
import m2Validation from '@/content/concepts/m2_validation.json';
import m2NeuralNetworks from '@/content/concepts/m2_neural_networks.json';
import m2Deployment from '@/content/concepts/m2_deployment.json';
import m2Capstone from '@/content/concepts/m2_capstone.json';

export interface ConceptMeta {
  name: string;
  cluster: string;
  difficulty: number; // 1–5 scale used by DifficultyDots
  prerequisite_ids: string[];
}

// Named difficulty → numeric level, matching the 1–5 UI scale.
const DIFFICULTY_TO_LEVEL: Record<string, number> = {
  beginner: 1,
  easy: 2,
  intermediate: 3,
  advanced: 4,
  expert: 5,
};

// All authored concept content, keyed by concept_id.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CONTENT_CONCEPTS: Record<string, any> = {
  m1_intro_ai: m1IntroAi,
  m1_prompting: m1Prompting,
  m1_advanced_prompting: m1AdvancedPrompting,
  m1_ai_coding: m1AiCoding,
  m1_data_workflows: m1DataWorkflows,
  m1_image_video: m1ImageVideo,
  m1_audio_voice: m1AudioVoice,
  m1_multimodal: m1Multimodal,
  m1_capstone: m1Capstone,

  m2_ml_paradigms: m2MlParadigms,
  m2_eda_stats: m2EdaStats,
  m2_regression: m2Regression,
  m2_ensembles: m2Ensembles,
  m2_unsupervised: m2Unsupervised,
  m2_validation: m2Validation,
  m2_neural_networks: m2NeuralNetworks,
  m2_deployment: m2Deployment,
  m2_capstone: m2Capstone,
};

export interface ConceptMetaWithId extends ConceptMeta {
  concept_id: string;
}

/**
 * All authored concepts, in curriculum order, as metadata rows.
 * Used by the dashboard (mastery map, stats, next-action) since the `concepts`
 * DB table is empty in this deployment — JSON is the source of truth.
 */
export function getAllConceptMetas(): ConceptMetaWithId[] {
  return Object.keys(CONTENT_CONCEPTS)
    .map((id) => {
      const meta = getConceptMetaFromContent(id);
      return meta ? { concept_id: id, ...meta } : null;
    })
    .filter((m): m is ConceptMetaWithId => m !== null);
}

export function getConceptMetaFromContent(
  conceptId: string
): ConceptMeta | null {
  const c = CONTENT_CONCEPTS[conceptId];
  if (!c) return null;

  const difficulty =
    typeof c.difficulty === 'number'
      ? c.difficulty
      : DIFFICULTY_TO_LEVEL[String(c.difficulty).toLowerCase()] ?? 3;

  return {
    name: c.name ?? conceptId.replace(/_/g, ' '),
    cluster: c.cluster ?? 'general',
    difficulty,
    prerequisite_ids: c.prerequisite_concept_ids ?? c.prerequisite_ids ?? [],
  };
}
