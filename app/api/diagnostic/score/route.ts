import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { supabaseAdmin } from '@/lib/db/supabaseClient';
import { scoreDiagnosticTranscript } from '@/lib/cognition/diagnosticScorer';
import rubric from '@/content/diagnostic/thinking_style_rubric.json';

export async function POST(request: NextRequest) {
  try {
    // 1. Auth check with createRouteHandlerClient
    const cookieStore = await (cookies as any)();
    const supabase = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const userId = session.user.id;

    // 2. Parse body. Return 400 if sessionId missing.
    let sessionId: string;
    try {
      const body = await request.json();
      sessionId = body.sessionId;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
    }

    // 3. Load session from diagnostic_sessions where id = sessionId AND user_id = userId
    const { data: sessionData, error: sessionErr } = await supabase
      .from('diagnostic_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (sessionErr) {
      console.error('[score/route] Session fetch error:', sessionErr);
      return NextResponse.json({ error: 'Database fetch failed' }, { status: 500 });
    }

    if (!sessionData) {
      return NextResponse.json({ error: 'Diagnostic session not found' }, { status: 404 });
    }

    // 4. If session.detected_archetype already exists: return cached result
    if (sessionData.detected_archetype) {
      const archetype = sessionData.detected_archetype as keyof typeof rubric.archetypes;
      const archetypeProfile = rubric.archetypes[archetype];

      return NextResponse.json({
        success: true,
        sessionId,
        result: {
          archetype: sessionData.detected_archetype,
          confidence: sessionData.archetype_confidence ?? 1.0,
          distribution: sessionData.archetype_distribution ?? {},
          assignedTrack: sessionData.assigned_track,
          reasoning: 'Cached diagnostic result',
          startingConceptId: 'what_is_a_model'
        },
        archetypeProfile,
        redirectTo: '/diagnostic/results'
      });
    }

    // 5. Load the answers array from session. Return 400 if empty.
    const answers = sessionData.answers;
    if (!answers || !Array.isArray(answers) || answers.length === 0) {
      return NextResponse.json({ error: 'Cannot score session with no answers' }, { status: 400 });
    }

    // 6. Call scoreDiagnosticTranscript
    const result = await scoreDiagnosticTranscript(answers);

    // 7. Update diagnostic_sessions with score results
    const { error: sessionUpdateErr } = await supabase
      .from('diagnostic_sessions')
      .update({
        detected_archetype: result.detectedArchetype,
        archetype_confidence: result.archetypeConfidence,
        archetype_distribution: result.archetypeDistribution,
        thinking_style: result.detectedArchetype,
        assigned_track: result.assignedTrack,
        status: 'completed',
        completed_at: new Date().toISOString()
      })
      .eq('id', sessionId);

    if (sessionUpdateErr) {
      console.error('[score/route] Diagnostic session save failure:', sessionUpdateErr);
      return NextResponse.json({ error: 'Failed to save scored diagnostic results' }, { status: 500 });
    }

    // 8. Update student_model using Admin Client (bypassing RLS)
    const { error: studentModelErr } = await supabaseAdmin
      .from('student_model')
      .upsert({
        user_id: userId,
        concept_id: 'what_is_a_model',
        thinking_style: result.detectedArchetype,
        assigned_track: result.assignedTrack,
        diagnostic_complete: true,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id,concept_id'
      });

    if (studentModelErr) {
      console.error('[score/route] Student model update failure:', studentModelErr);
      return NextResponse.json({ error: 'Failed to update student model' }, { status: 500 });
    }

    // 9. Load archetype profile from rubric config
    const detectedArch = result.detectedArchetype as keyof typeof rubric.archetypes;
    const archetypeProfile = rubric.archetypes[detectedArch];

    // 10. Return 200 with result payload
    return NextResponse.json({
      success: true,
      sessionId,
      result: {
        archetype: result.detectedArchetype,
        confidence: result.archetypeConfidence,
        distribution: result.archetypeDistribution,
        assignedTrack: result.assignedTrack,
        reasoning: result.reasoning,
        startingConceptId: result.startingConceptId
      },
      archetypeProfile,
      redirectTo: '/diagnostic/results'
    });

  } catch (error) {
    // Ensure we never expose raw error messages to clients
    console.error('[score/route] Uncaught scorer route handler error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
