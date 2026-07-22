import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import questions from '@/content/diagnostic/diagnostic_questions.json';
import { getTransitionMessage } from '@/lib/ai/diagnosticPrompts';
import { RespondDiagnosticRequestSchema } from '@/lib/schemas/diagnosticSchema';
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

    // 2. Parse and validate body with RespondDiagnosticRequestSchema.safeParse()
    const bodyText = await request.text();
    let bodyJson: any;
    try {
      bodyJson = JSON.parse(bodyText);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const validation = RespondDiagnosticRequestSchema.safeParse(bodyJson);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.format() },
        { status: 400 }
      );
    }

    const body = validation.data;

    // 3. Load diagnostic session from Supabase
    const { data: sessionData, error: sessionErr } = await supabase
      .from('diagnostic_sessions')
      .select('*')
      .eq('id', body.sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (sessionErr) {
      console.error('[respond/route] Session load error:', sessionErr);
      return NextResponse.json({ error: 'Database query failed' }, { status: 500 });
    }

    if (!sessionData) {
      return NextResponse.json({ error: 'Diagnostic session not found' }, { status: 404 });
    }

    if (sessionData.status !== 'in_progress') {
      return NextResponse.json({ error: 'Diagnostic session is not in progress' }, { status: 400 });
    }

    // 4. Build new answer object
    const newAnswer = {
      questionId: body.questionId,
      questionOrder: body.questionOrder,
      questionText: body.questionText,
      studentAnswer: body.studentAnswer,
      answeredAt: new Date().toISOString()
    };

    // 5. Append to existing answers array
    const existingAnswers = Array.isArray(sessionData.answers) ? sessionData.answers : [];
    // Ensure we don't duplicate answer if client sent it twice
    const filteredAnswers = existingAnswers.filter((ans: any) => ans.questionId !== body.questionId);
    const updatedAnswers = [...filteredAnswers, newAnswer];
    
    // Sort answers by questionOrder to ensure proper sequence
    updatedAnswers.sort((a, b) => a.questionOrder - b.questionOrder);

    // Calculate new current_question_index = body.questionOrder
    const newIndex = body.questionOrder;

    // 6. Determine if this is the last answer
    const isLastQuestion = body.questionOrder >= questions.questions.length;

    // 7. Update diagnostic_sessions using supabaseAdmin
    const { error: updateErr } = await supabaseAdmin
      .from('diagnostic_sessions')
      .update({
        answers: updatedAnswers,
        current_question_index: newIndex,
        status: isLastQuestion ? 'completed' : 'in_progress',
        completed_at: isLastQuestion ? new Date().toISOString() : null
      })
      .eq('id', body.sessionId);

    if (updateErr) {
      console.error('[respond/route] Session update error:', updateErr);
      return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 });
    }

    // 8. Return response based on completion status
    if (isLastQuestion) {
      return NextResponse.json({
        sessionComplete: true,
        sessionId: body.sessionId,
        totalAnswers: updatedAnswers.length,
        nextStep: 'score'
      });
    } else {
      const nextQuestion = questions.questions[body.questionOrder];
      return NextResponse.json({
        sessionComplete: false,
        sessionId: body.sessionId,
        nextQuestion,
        questionNumber: body.questionOrder + 1,
        totalQuestions: questions.questions.length,
        transitionMessage: getTransitionMessage(body.questionOrder)
      });
    }

  } catch (error) {
    console.error('[respond/route] Uncaught error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
