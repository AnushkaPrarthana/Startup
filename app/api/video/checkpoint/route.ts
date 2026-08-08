import { NextRequest } from "next/server";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import {
  recordCheckpoint,
  checkIfVivaUnlocked,
} from "@/server/services/video/checkpoint.service";
import { AuthError, toErrorResponse } from "@/server/errors";
import { parseJsonBody, parseQuery } from "@/server/validators/parseRequest";
import {
  RecordCheckpointSchema,
  CheckpointQuerySchema,
} from "@/server/validators/video.validator";

/**
 * POST /api/video/checkpoint
 *
 * Records a video watch checkpoint and returns whether the viva
 * is now unlocked (>= 80% watched).
 *
 * Body: { conceptId: string, percentageWatched: number }
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Parse and validate body at the edge (§5.2)
    const { conceptId, percentageWatched } = await parseJsonBody(
      request,
      RecordCheckpointSchema,
      "conceptId and percentageWatched required"
    );

    // 2. Check authentication
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    const userId = session.user.id;

    // 3. Record the checkpoint
    await recordCheckpoint(userId, conceptId, percentageWatched);

    // 4. Check if Viva is now unlocked (>= 80% watched)
    const vivaUnlocked = await checkIfVivaUnlocked(userId, conceptId);

    return Response.json({
      success: true,
      vivaUnlocked: vivaUnlocked,
      percentageWatched: percentageWatched,
    });
  } catch (error) {
    return toErrorResponse(error, "POST /api/video/checkpoint");
  }
}

/**
 * GET /api/video/checkpoint?conceptId=xxx
 *
 * Checks whether the current user has already unlocked the viva
 * for the given concept (i.e. watched >= 80%).
 */
export async function GET(request: NextRequest) {
  try {
    const { conceptId } = parseQuery(
      request,
      CheckpointQuerySchema,
      "conceptId is required"
    );

    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    const vivaUnlocked = await checkIfVivaUnlocked(
      session.user.id,
      conceptId
    );

    return Response.json({ vivaUnlocked });
  } catch (error) {
    return toErrorResponse(error, "GET /api/video/checkpoint");
  }
}
