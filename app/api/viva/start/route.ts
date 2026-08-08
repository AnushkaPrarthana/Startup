import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { supabase, supabaseAdmin } from '@/server/db/supabase';
import { checkIfVivaUnlocked } from '@/server/services/video/checkpoint.service';
import { getStudentThinkingStyle } from '@/server/repositories/queries.repository';
import {
  loadVivaQuestions,
  getQuestionCount,
} from '@/server/services/viva/question-loader.service';
import { isModuleViva } from '@/server/services/viva/module-viva.service';
import {
  AuthError,
  ForbiddenError,
  NotFoundError,
  InternalError,
  toErrorResponse,
} from '@/server/errors';
import { parseJsonBody } from '@/server/validators/parseRequest';
import { StartVivaSchema } from '@/server/validators/viva.validator';

export async function POST(request: NextRequest) {
  try {
    // Step 1: Parse and validate request body (§5.2)
    const { conceptId } = await parseJsonBody(
      request,
      StartVivaSchema,
      'conceptId is required'
    );

    // Step 2: Check Supabase authentication
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabaseAuth.auth.getSession();

    if (!session) {
      throw new AuthError();
    }
    const userId = session.user.id;

    // Step 3: Check if the student has watched >= 80% of the video.
    //   Module-level vivas (e.g. module_2_viva) are cumulative exams not tied
    //   to a single video, so the per-video checkpoint gate does not apply.
    if (!isModuleViva(conceptId)) {
      const vivaUnlocked = await checkIfVivaUnlocked(userId, conceptId);
      if (!vivaUnlocked) {
        // `vivaLocked` rides along in the response body — the client branches on it.
        throw new ForbiddenError(
          'Video checkpoint not reached. Watch at least 80% of the video first.',
          { details: { vivaLocked: true } }
        );
      }
    }

    // Step 4: Load the hardcoded questions from the concept JSON file
    const questions = await loadVivaQuestions(conceptId);
    if (questions.length === 0) {
      throw new NotFoundError(`No viva questions found for concept "${conceptId}".`);
    }

    const firstQuestion = questions[0].question;
    const totalQuestions = questions.length;

    // Step 5: Fetch student's thinking style
    const rawThinkingStyle = await getStudentThinkingStyle(userId);
    const thinkingStyle: string = rawThinkingStyle ?? 'analogy';

    // Step 6 (Fix 4): Guard against duplicate active sessions.
    //   If the student double-taps "Start Viva" or the browser retries the request,
    //   we return the existing active session rather than inserting a second one.
    //   The DB also enforces this via the partial unique index
    //   one_active_viva_per_student_concept (migration 007).
    const { data: existingSession } = await supabaseAdmin
      .from('viva_sessions')
      .select('id, session_history, thinking_style')
      .eq('student_id', userId)
      .eq('concept_id', conceptId)
      .eq('status', 'active')
      .maybeSingle();

    if (existingSession) {
      // Active session already exists — return it so the client can resume
      const existingHistory = existingSession.session_history ?? [];
      const resumeQuestion =
        existingHistory.length > 0
          ? existingHistory[existingHistory.length - 1].content
          : firstQuestion;
      const currentQuestionIndex = Math.floor(existingHistory.length / 4);

      return Response.json(
        {
          success: true,
          sessionId: existingSession.id,
          conceptId,
          firstQuestion: resumeQuestion,
          thinkingStyle: existingSession.thinking_style ?? thinkingStyle,
          totalQuestions,
          currentQuestionIndex,
          resumed: true, // flag so the frontend knows this is a resumed session
        },
        { status: 200 }
      );
    }

    // Step 7: Create a new Viva session record in Supabase.
    //   session_history starts with the first hardcoded question as an assistant message.
    //   Each message carries a turn_id UUID (Fix 3) for deduplication and auditing.
    //   scores_metadata is an empty array that will be populated per-question.
    const { data: sessionData, error: sessionError } = await supabaseAdmin
      .from('viva_sessions')
      .insert({
        student_id: userId,
        concept_id: conceptId,
        status: 'active',
        strike_number: 0,
        session_history: [
          { turn_id: randomUUID(), role: 'assistant', content: firstQuestion },
        ],
        scores_metadata: [],
        emotion_state: 'neutral',
        thinking_style: thinkingStyle,
        started_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (sessionError || !sessionData) {
      // A concurrent request (React Strict Mode's double-invoke, a double-tap,
      // a retry, or a second tab) may have created the active session a
      // microsecond earlier, tripping the one_active_viva_per_student_concept
      // unique index (Postgres error 23505). That's not a failure — resume the
      // session that won the race, exactly as migration 007 intends.
      if (sessionError?.code === '23505') {
        const { data: raced } = await supabaseAdmin
          .from('viva_sessions')
          .select('id, session_history, thinking_style')
          .eq('student_id', userId)
          .eq('concept_id', conceptId)
          .eq('status', 'active')
          .maybeSingle();

        if (raced) {
          const racedHistory = raced.session_history ?? [];
          const resumeQuestion =
            racedHistory.length > 0
              ? racedHistory[racedHistory.length - 1].content
              : firstQuestion;

          return Response.json(
            {
              success: true,
              sessionId: raced.id,
              conceptId,
              firstQuestion: resumeQuestion,
              thinkingStyle: raced.thinking_style ?? thinkingStyle,
              totalQuestions,
              currentQuestionIndex: Math.floor(racedHistory.length / 4),
              resumed: true,
            },
            { status: 200 }
          );
        }
      }

      throw new InternalError('Failed to create Viva session', { context: sessionError });
    }
    const sessionId: string = sessionData.id;

    // Step 8: Return success response
    return Response.json(
      {
        success: true,
        sessionId,
        conceptId,
        firstQuestion,
        thinkingStyle,
        totalQuestions,
        currentQuestionIndex: 0,
      },
      { status: 200 }
    );
  } catch (error) {
    return toErrorResponse(error, 'POST /api/viva/start');
  }
}
