// server/validators/video.validator.ts
//
// Request schemas for /api/video/* (Guidelines §5.2).

import { z } from 'zod';

/**
 * POST /api/video/checkpoint
 *
 * `percentageWatched` is now required to be a real number. The previous guard only
 * checked `!== undefined`, so a null or string slipped through to recordCheckpoint()
 * and failed downstream as a 500. Rejecting it here is the correct 400.
 */
export const RecordCheckpointSchema = z.object({
  conceptId: z.string().min(1),
  percentageWatched: z.number().min(0).max(100),
});

export type RecordCheckpointInput = z.infer<typeof RecordCheckpointSchema>;

/** GET /api/video/checkpoint?conceptId=… */
export const CheckpointQuerySchema = z.object({
  conceptId: z.string().min(1),
});

/** GET /api/video/signed-url?conceptId=…&variant=… — variant is optional. */
export const SignedUrlQuerySchema = z.object({
  conceptId: z.string().min(1),
  variant: z.string().min(1).optional(),
});
