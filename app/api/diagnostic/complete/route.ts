import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/db/supabaseClient';

/**
 * POST /api/diagnostic/complete
 *
 * Persists the MCQ diagnostic result to student_model.
 *
 * Why server-side: migration 008 revoked client INSERT/UPDATE RLS policies on
 * student_model — all writes to this "computed state" table must go through the
 * service-role admin client, which bypasses RLS. The client therefore cannot
 * write this row directly; it calls this route instead.
 *
 * Identity comes from the verified auth cookie (getUser), never from the body,
 * so a caller can only ever write their own row.
 *
 * Body: { thinkingStyle, assignedTrack, knowledgeTier, startingModule }
 */

const DIAGNOSTIC_CONCEPT_ID = 'what_is_a_model';
const VALID_STYLES = ['analogy', 'math', 'systems', 'code', 'trial_error'];
const VALID_TRACKS = ['beginner', 'coder', 'cs'];
const VALID_TIERS = ['foundations', 'ml', 'rag', 'agents', 'mlops'];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { thinkingStyle, assignedTrack, knowledgeTier, startingModule } =
      body ?? {};

    // Validate against the DB CHECK constraints so we fail loudly, not silently.
    if (
      !VALID_STYLES.includes(thinkingStyle) ||
      !VALID_TRACKS.includes(assignedTrack)
    ) {
      return Response.json(
        { error: 'Invalid diagnostic result payload' },
        { status: 400 }
      );
    }

    // Authenticate — getUser() verifies the token with the Auth server.
    const cookieStore = await cookies();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Core write via the admin client (bypasses RLS, per migration 008 design).
    // starting_module is unconstrained TEXT (migration 010) and is what the
    // dashboard reads for returning users, so it goes in the guaranteed write.
    const { error } = await supabaseAdmin.from('student_model').upsert(
      {
        user_id: user.id,
        concept_id: DIAGNOSTIC_CONCEPT_ID,
        thinking_style: thinkingStyle,
        assigned_track: assignedTrack,
        diagnostic_complete: true,
        starting_module: startingModule ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,concept_id' }
    );

    if (error) {
      console.error('diagnostic/complete upsert error:', error);
      return Response.json(
        { error: 'Failed to save diagnostic result' },
        { status: 500 }
      );
    }

    // Best-effort: knowledge_tier has a CHECK constraint (migrations 010/011).
    // Written separately so a stale constraint can't block the core save above.
    if (knowledgeTier && VALID_TIERS.includes(knowledgeTier)) {
      const { error: enrichErr } = await supabaseAdmin
        .from('student_model')
        .update({ knowledge_tier: knowledgeTier })
        .eq('user_id', user.id)
        .eq('concept_id', DIAGNOSTIC_CONCEPT_ID);

      if (enrichErr) {
        console.warn(
          'diagnostic/complete knowledge_tier skipped (run migration 011):',
          enrichErr.message
        );
      }
    }

    return Response.json({ success: true });
  } catch (err) {
    console.error('diagnostic/complete error:', err);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
