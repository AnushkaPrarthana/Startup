import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import questions from '@/content/diagnostic/diagnostic_questions.json';
import { getIntroMessage } from '@/lib/ai/diagnosticPrompts';
import { supabaseAdmin } from '@/lib/db/supabaseClient';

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

    // 2. Check if user already has a completed diagnostic session
    const { data: completedSession, error: completedErr } = await supabase
      .from('diagnostic_sessions')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .limit(1)
      .maybeSingle();

    if (completedErr) {
      console.error('[start/route] Completed session check error:', completedErr);
      return NextResponse.json({ error: 'Database check failed' }, { status: 500 });
    }

    if (completedSession) {
      // Auto-heal check: ensure student_model is also marked complete
      const { data: studentModel } = await supabase
        .from('student_model')
        .select('diagnostic_complete')
        .eq('user_id', userId)
        .eq('diagnostic_complete', true)
        .limit(1)
        .maybeSingle();

      if (!studentModel) {
        console.log('[start/route] Auto-healing student_model diagnostic completion status...');
        const { data: fullSession } = await supabase
          .from('diagnostic_sessions')
          .select('detected_archetype, assigned_track')
          .eq('id', completedSession.id)
          .single();

        if (fullSession) {
          await supabaseAdmin
            .from('student_model')
            .upsert({
              user_id: userId,
              concept_id: 'what_is_a_model',
              thinking_style: fullSession.detected_archetype,
              assigned_track: fullSession.assigned_track,
              diagnostic_complete: true,
              updated_at: new Date().toISOString()
            }, {
              onConflict: 'user_id,concept_id'
            });
        }
      }

      return NextResponse.json({ 
        alreadyCompleted: true, 
        message: 'Diagnostic already completed',
        redirectTo: '/dashboard'
      });
    }

    // 3. Check if user has an in_progress session
    const { data: existingSession, error: existingErr } = await supabase
      .from('diagnostic_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .limit(1)
      .maybeSingle();

    if (existingErr) {
      console.error('[start/route] Existing session check error:', existingErr);
      return NextResponse.json({ error: 'Database check failed' }, { status: 500 });
    }

    if (existingSession) {
      const currentIdx = existingSession.current_question_index;
      return NextResponse.json({
        sessionId: existingSession.id,
        currentQuestionIndex: currentIdx,
        firstQuestion: questions.questions[currentIdx] || null,
        totalQuestions: questions.questions.length,
        isResuming: true
      });
    }

    // 4. Create new diagnostic session in Supabase using supabaseAdmin
    const { data: newSession, error: createErr } = await supabaseAdmin
      .from('diagnostic_sessions')
      .insert({
        user_id: userId,
        status: 'in_progress',
        current_question_index: 0,
        answers: []
      })
      .select('*')
      .single();

    if (createErr || !newSession) {
      console.error('[start/route] Failed to create new session:', createErr);
      return NextResponse.json({ error: 'Failed to initialize session' }, { status: 500 });
    }

    // 5. Return 200 with new session info
    return NextResponse.json({
      sessionId: newSession.id,
      firstQuestion: questions.questions[0],
      totalQuestions: questions.questions.length,
      introMessage: getIntroMessage(),
      isResuming: false
    });

  } catch (error) {
    console.error('[start/route] Uncaught error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
