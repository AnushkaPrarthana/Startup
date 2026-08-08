// server/validators/diagnostic.validator.ts
//
// Request schemas for /api/diagnostic/* (Guidelines §5.2).
//
// The enums mirror the DB CHECK constraints from migrations 010/011 and the
// ThinkingStyle / Track / KnowledgeTier unions in
// packages/diagnostic-scoring/index.ts. Keep them in step.

import { z } from 'zod';

export const THINKING_STYLES = ['analogy', 'math', 'systems', 'code', 'trial_error'] as const;
export const TRACKS = ['beginner', 'coder', 'cs'] as const;
export const KNOWLEDGE_TIERS = ['foundations', 'ml', 'rag', 'agents', 'mlops'] as const;

/**
 * POST /api/diagnostic/complete
 *
 * `thinkingStyle` and `assignedTrack` are hard-constrained: they are written to
 * columns with CHECK constraints, so an invalid value must fail loudly at the edge.
 *
 * `knowledgeTier` is deliberately permissive here. Its write is a separate
 * best-effort update in the route (it depends on migration 011 having run), and
 * an unrecognized tier is skipped rather than rejected. Constraining it here
 * would turn a silently-skipped enrichment into a 400.
 */
export const CompleteDiagnosticSchema = z.object({
  thinkingStyle: z.enum(THINKING_STYLES),
  assignedTrack: z.enum(TRACKS),
  knowledgeTier: z.string().nullish(),
  startingModule: z.string().nullish(),
});

export type CompleteDiagnosticInput = z.infer<typeof CompleteDiagnosticSchema>;
