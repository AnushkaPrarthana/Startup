import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { supabase, supabaseAdmin } from '@/lib/db/supabaseClient';
import { queryRag } from '@/lib/rag/queryRag';
import { callGroqLLM, type ChatMessage } from '@/lib/ai/llmClient';
import { detectEmotion } from '@/lib/cognition/detectEmotion';
import {
  determineResponseStrategy,
  formatStrategyForLLM,
  type EmotionState,
  type AnswerQuality,
} from '@/lib/cognition/empathyMatrix';
import { loadVivaQuestions, loadScoringRubric } from '@/lib/viva/questionLoader';
import type { Message } from '@/lib/rag/contextBuilder';

// ─── Request / Session Types ──────────────────────────────────────────────────

interface RequestBody {
  sessionId: string;
  studentAnswer: string;
  conceptId: string;
}

interface VivaSessionRow {
  id: string;
  student_id: string;
  concept_id: string;
  status: string;
  strike_number: number;
  session_history: Message[];
  scores_metadata: QuestionScore[];
  thinking_style: string | null;
  emotion_state: string | null;
  version: number; // Fix 2: optimistic lock — read on every request, included in every UPDATE
}

interface QuestionScore {
  question_id: string;
  question_text: string;
  student_main_answer: string;
  socratic_probe_text: string;
  student_probe_answer: string;
  quality: string;
}

// ─── Evaluate Answer Quality via LLM ──────────────────────────────────────────

async function evaluateAnswerQuality(
  studentAnswer: string,
  expectedReasoning: string,
  rubricText: string,
  conceptId: string
): Promise<AnswerQuality> {
  const systemPrompt = `You are an expert educational grading engine.
Compare the Student's Answer against the Expected Reasoning and the Scoring Rubric.
Classify the quality of the student's answer into exactly one of: "wrong", "surface", "conceptual", "principled".

Expected Reasoning:
${expectedReasoning}

Scoring Rubric:
${rubricText}

Return JSON only in this format:
{
  "answer_quality": "wrong" | "surface" | "conceptual" | "principled"
}`;

  try {
    const rawResponse = await callGroqLLM(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: studentAnswer },
      ],
      {
        temperature: 0.0,
        maxTokens: 60,
        responseFormat: { type: 'json_object' },
        timeoutMs: 10000,
        retries: 2,
        allowMock: false, // grading must be real, not the keyword mock
      }
    );

    let cleaned = rawResponse.trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    }

    const parsed = JSON.parse(cleaned);
    const validQualities = new Set(['wrong', 'surface', 'conceptual', 'principled']);
    if (parsed.answer_quality && validQualities.has(parsed.answer_quality)) {
      return parsed.answer_quality as AnswerQuality;
    }
    return 'surface';
  } catch (error) {
    console.error('[evaluateAnswerQuality] Failed:', error);
    return 'surface';
  }
}

// ─── Route Handler ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    // Step 1: Parse and validate request body
    const body: Partial<RequestBody> = await request.json();

    if (!body.sessionId || !body.studentAnswer || !body.conceptId) {
      return Response.json(
        { error: 'sessionId, studentAnswer, and conceptId are required' },
        { status: 400 }
      );
    }

    const { sessionId, studentAnswer, conceptId } = body as RequestBody;

    // Step 2: Authenticate the student
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabaseAuth.auth.getSession();

    if (!session) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    // Step 3: Load the current Viva session from Supabase using supabaseAdmin
    const { data: sessionData, error: sessionError } = await supabaseAdmin
      .from('viva_sessions')
      .select(
        'id, student_id, concept_id, status, strike_number, session_history, scores_metadata, thinking_style, emotion_state, version'
      )
      .eq('id', sessionId)
      .eq('student_id', userId)
      .single();

    if (sessionError || !sessionData) {
      return Response.json({ error: 'Session not found' }, { status: 404 });
    }

    const vivaSession = sessionData as VivaSessionRow;

    if (vivaSession.status !== 'active') {
      return Response.json({ error: 'Session is not active' }, { status: 400 });
    }

    const sessionHistory: Message[] = vivaSession.session_history ?? [];
    const scoresMetadata: QuestionScore[] = vivaSession.scores_metadata ?? [];
    const thinkingStyle: string = vivaSession.thinking_style ?? 'analogy_first';
    const currentVersion: number = vivaSession.version; // Fix 2: captured for optimistic lock

    // Step 4: Load questions and rubric from the concept JSON file
    const questions = await loadVivaQuestions(conceptId);
    const rubric = await loadScoringRubric(conceptId);
    const totalQuestions = questions.length;

    if (totalQuestions === 0) {
      return Response.json(
        { error: 'No viva questions found for this concept' },
        { status: 404 }
      );
    }

    // Step 5: Determine the current position in the linear sequence.
    //
    // The session_history follows a strict 4-message block per question:
    //   [0] assistant (main question)
    //   [1] user     (student answer to main question)  <-- sub_step after this message = 2
    //   [2] assistant (socratic probe)
    //   [3] user     (student answer to probe)          <-- sub_step after this message = 0 of next block
    //
    // When this endpoint is called, the student has just submitted an answer.
    // We need to figure out if they answered the MAIN question or the PROBE.
    //
    // Before appending the new student message:
    //   messageCount = sessionHistory.length (number of messages ALREADY saved)
    //
    // If messageCount % 4 === 1 → The last saved message was a main question (assistant).
    //   The student is answering the MAIN QUESTION. We need to:
    //     a) Evaluate their answer quality
    //     b) Generate ONE Socratic follow-up probe
    //     c) Return the probe
    //
    // If messageCount % 4 === 3 → The last saved message was a Socratic probe (assistant).
    //   The student is answering the PROBE. We need to:
    //     a) Save the score entry for this completed question
    //     b) Advance to the next question (or finish if all done)
    //     c) Return the next main question (or completion flag)

    const messageCount = sessionHistory.length;
    const phase = messageCount % 4;

    // ─── PHASE A: Student answered the MAIN QUESTION ──────────────────────────
    if (phase === 1) {
      const questionIndex = Math.floor(messageCount / 4);
      const currentQuestion = questions[questionIndex];

      if (!currentQuestion) {
        return Response.json({ error: 'Question index out of bounds' }, { status: 500 });
      }

      // 5a. Evaluate answer quality using the LLM
      const rubricText = rubric
        ? `Wrong: ${rubric.wrong}\nSurface: ${rubric.surface}\nConceptual: ${rubric.conceptual}\nPrincipled: ${rubric.principled}`
        : '';

      const answerQuality = await evaluateAnswerQuality(
        studentAnswer,
        currentQuestion.expected_reasoning,
        rubricText,
        conceptId
      );

      // 5b. Detect emotion
      const recentHistory = sessionHistory.slice(-3);
      const emotionResult = await detectEmotion(studentAnswer, recentHistory);
      const emotion = emotionResult.emotion as EmotionState;

      // 5c. Get empathy matrix strategy for the Socratic probe
      const strategy = determineResponseStrategy(
        emotion,
        'answering',
        answerQuality,
        vivaSession.strike_number
      );
      const strategyInstruction = formatStrategyForLLM(strategy);

      // 5d. Generate ONE Socratic follow-up probe using RAG + LLM
      const ragResult = await queryRag({
        studentAnswer,
        conceptId,
        thinkingStyle,
        masteredConceptIds: [],
        strikeNumber: vivaSession.strike_number,
        emotionState: emotion,
        sessionHistory,
      });

      const probeSystemPrompt = `${ragResult.sandwich.fullPrompt}

========================================
## Empathy Matrix Strategy
${strategyInstruction}

## CRITICAL INSTRUCTION
You are generating exactly ONE Socratic follow-up probe question.
The student just answered a main Viva question. Based on their answer quality (${answerQuality}),
generate a single targeted follow-up that tests whether they truly understand or just guessed.
Do NOT give them the answer. Ask ONE question only.

Return JSON:
{
  "response_text": "Your single Socratic follow-up question here"
}`;

      const probeMessages: ChatMessage[] = [
        { role: 'system', content: probeSystemPrompt },
        { role: 'user', content: studentAnswer },
      ];

      const rawProbeResponse = await callGroqLLM(probeMessages, {
        temperature: 0.4,
        maxTokens: 256,
        responseFormat: { type: 'json_object' },
        timeoutMs: 12000,
        retries: 2,
        allowMock: false, // a mock "probe" would be an emotion/intent blob, not a question
      });

      let probeText: string;
      try {
        const cleaned = rawProbeResponse
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/```$/, '')
          .trim();
        const parsed = JSON.parse(cleaned);
        probeText = parsed.response_text || rawProbeResponse;
      } catch {
        probeText = rawProbeResponse;
      }

      // 5e. Update session history: append the student's main answer + the probe.
      //     Fix 3: each new message gets a unique turn_id UUID.
      const newHistory: Message[] = [
        ...sessionHistory,
        { turn_id: randomUUID(), role: 'user',      content: studentAnswer },
        { turn_id: randomUUID(), role: 'assistant', content: probeText },
      ];

      // Store the quality temporarily in scores_metadata (probe answer will be added later)
      const partialScore: QuestionScore = {
        question_id: currentQuestion.question_id,
        question_text: currentQuestion.question,
        student_main_answer: studentAnswer,
        socratic_probe_text: probeText,
        student_probe_answer: '', // Will be filled in Phase B
        quality: answerQuality,
      };

      const updatedScores = [...scoresMetadata, partialScore];

      // Fix 2: optimistic lock — only update if version hasn't changed since we read it.
      //   If a concurrent request already wrote to this session, count === 0 → 409.
      const { data: phaseAUpdated, error: phaseAError } = await supabaseAdmin
        .from('viva_sessions')
        .update({
          session_history: newHistory,
          scores_metadata: updatedScores,
          emotion_state: emotion,
          version: currentVersion + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId)
        .eq('version', currentVersion)
        .select('id');

      if (phaseAError || !phaseAUpdated || phaseAUpdated.length === 0) {
        return Response.json(
          { error: 'Session was modified concurrently. Please retry.' },
          { status: 409 }
        );
      }

      return Response.json(
        {
          success: true,
          sessionId,
          aiResponse: probeText,
          phase: 'socratic_probe',
          answerQuality,
          emotionDetected: emotion,
          currentQuestionIndex: questionIndex,
          totalQuestions,
          isComplete: false,
        },
        { status: 200 }
      );
    }

    // ─── PHASE B: Student answered the SOCRATIC PROBE ─────────────────────────
    if (phase === 3) {
      const questionIndex = Math.floor(messageCount / 4);
      const nextQuestionIndex = questionIndex + 1;
      const isLastQuestion = nextQuestionIndex >= totalQuestions;

      // 6a. Update the last score entry with the probe answer
      const updatedScores = [...scoresMetadata];
      if (updatedScores.length > 0) {
        updatedScores[updatedScores.length - 1].student_probe_answer = studentAnswer;
      }

      // 6b. Append the student's probe answer to history.
      //     Fix 3: stamp a turn_id on the new user message.
      const newHistory: Message[] = [
        ...sessionHistory,
        { turn_id: randomUUID(), role: 'user', content: studentAnswer },
      ];

      if (isLastQuestion) {
        // All questions answered — mark session as completed.
        // Fix 2: version-locked update.
        const { data: lastUpdated, error: lastError } = await supabaseAdmin
          .from('viva_sessions')
          .update({
            session_history: newHistory,
            scores_metadata: updatedScores,
            status: 'completed',
            version: currentVersion + 1,
            completed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('version', currentVersion)
          .select('id');

        if (lastError || !lastUpdated || lastUpdated.length === 0) {
          return Response.json(
            { error: 'Session was modified concurrently. Please retry.' },
            { status: 409 }
          );
        }

        return Response.json(
          {
            success: true,
            sessionId,
            aiResponse: '',
            phase: 'completed',
            currentQuestionIndex: questionIndex,
            totalQuestions,
            isComplete: true,
            scoresMetadata: updatedScores,
          },
          { status: 200 }
        );
      }

      // 6c. Load the next main question.
      //     Fix 3: stamp a turn_id on the next assistant message.
      const nextQuestion = questions[nextQuestionIndex];
      newHistory.push({ turn_id: randomUUID(), role: 'assistant', content: nextQuestion.question });

      // Fix 2: version-locked update.
      const { data: nextUpdated, error: nextError } = await supabaseAdmin
        .from('viva_sessions')
        .update({
          session_history: newHistory,
          scores_metadata: updatedScores,
          version: currentVersion + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId)
        .eq('version', currentVersion)
        .select('id');

      if (nextError || !nextUpdated || nextUpdated.length === 0) {
        return Response.json(
          { error: 'Session was modified concurrently. Please retry.' },
          { status: 409 }
        );
      }

      return Response.json(
        {
          success: true,
          sessionId,
          aiResponse: nextQuestion.question,
          phase: 'main_question',
          currentQuestionIndex: nextQuestionIndex,
          totalQuestions,
          isComplete: false,
        },
        { status: 200 }
      );
    }

    // ─── Unexpected phase — should not happen ─────────────────────────────────
    return Response.json(
      { error: `Unexpected session state. Message count: ${messageCount}, phase: ${phase}` },
      { status: 500 }
    );
  } catch (err) {
    console.error('[POST /api/viva/respond] Unexpected error:', err);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
