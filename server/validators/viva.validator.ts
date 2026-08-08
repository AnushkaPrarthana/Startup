// server/validators/viva.validator.ts
//
// Request schemas for /api/viva/* (Guidelines §5.2).

import { z } from 'zod';

/** POST /api/viva/start */
export const StartVivaSchema = z.object({
  conceptId: z.string().min(1),
});

export type StartVivaInput = z.infer<typeof StartVivaSchema>;

/** POST /api/viva/respond */
export const RespondVivaSchema = z.object({
  sessionId: z.string().min(1),
  studentAnswer: z.string().min(1),
  conceptId: z.string().min(1),
});

export type RespondVivaInput = z.infer<typeof RespondVivaSchema>;

/** POST /api/viva/score */
export const ScoreVivaSchema = z.object({
  sessionId: z.string().min(1),
  conceptId: z.string().min(1),
});

export type ScoreVivaInput = z.infer<typeof ScoreVivaSchema>;

/** GET /api/viva/remediation?conceptId=… */
export const RemediationQuerySchema = z.object({
  conceptId: z.string().min(1),
});
