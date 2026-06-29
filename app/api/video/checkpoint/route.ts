import { NextRequest } from "next/server";
import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import {
  recordCheckpoint,
  checkIfVivaUnlocked,
} from "@/lib/video/checkpointManager";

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
    // 1. Parse body
    const { conceptId, percentageWatched } = await request.json();

    if (!conceptId || percentageWatched === undefined) {
      return Response.json(
        { error: "conceptId and percentageWatched required" },
        { status: 400 }
      );
    }

    // 2. Check authentication
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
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
    console.error("checkpoint error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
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
    const { searchParams } = new URL(request.url);
    const conceptId = searchParams.get("conceptId");

    if (!conceptId) {
      return Response.json(
        { error: "conceptId is required" },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const vivaUnlocked = await checkIfVivaUnlocked(
      session.user.id,
      conceptId
    );

    return Response.json({ vivaUnlocked });
  } catch (error) {
    console.error("checkpoint GET error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
