import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { supabase, supabaseAdmin } from '@/server/db/supabase';
import { callGroqLLM, type ChatMessage } from '@/server/ai/clients/llm.client';
import type { Message } from '@/server/ai/prompts/context-builder';
import { updateMastery, type VivaScore } from '@/server/services/mastery/mastery-update.service';
import {
  AuthError,
  NotFoundError,
  InternalError,
  toErrorResponse,
} from '@/server/errors';
import { parseJsonBody } from '@/server/validators/parseRequest';
import { ScoreVivaSchema } from '@/server/validators/viva.validator';

// ─── Types ────────────────────────────────────────────────────────────────────

interface VivaSessionRow {
  id: string;
  student_id: string;
  session_history: Message[];
}

interface ContentChunkRow {
  content: string;
}

// ─── Scoring System Prompt ────────────────────────────────────────────────────

const DEFAULT_RUBRIC =
  'Evaluate understanding depth as wrong, surface, conceptual, or principled based on the student responses.';

type MasterySyncStatus = 'synced' | 'failed';

function buildScoringPrompt(transcript: string, rubric: string, conceptId: string): string {
  return `You are an expert educational assessment engine for an AI-powered Viva (oral exam) platform.

Your task is to evaluate a student's performance in a Socratic Viva session on the concept: "${conceptId}".

## Scoring Rubric
${rubric}

## Viva Transcript
${transcript}

## Instructions
Analyse the entire transcript above and produce a comprehensive performance score.

Return ONLY a valid JSON object with no markdown fences or extra text, matching this schema exactly:
{
  "understanding_depth": "wrong | surface | conceptual | principled",
  "mastery_score": <integer 0-100>,
  "thinking_style": "exactly one of: analogy | math | systems | code | trial_error",
  "misconceptions_detected": ["<misconception string>", ...],
  "confidence_gap": "<description of the gap between the student's confidence and their actual understanding>",
  "path_recommendation": "<actionable next step for this student, e.g. rewatch video section X, review prerequisite Y>",
  "evidence": "<one or two direct quotes from the transcript that most strongly support your mastery_score>"
}`;
}

/**
 * Retries updateMastery up to 3 times with a brief wait between attempts.
 * Treats both thrown errors and { updated: false } as failure.
 */
async function updateMasteryWithRetry(
  userId: string,
  conceptId: string,
  vivaScore: VivaScore
): Promise<{ newMasteryProbability: number; updated: boolean }> {
  const maxAttempts = 3;
  const delayMs = 200;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await updateMastery(userId, conceptId, vivaScore);
      if (result.updated) {
        return result;
      }
      lastError = new Error('updateMastery returned updated: false');
    } catch (err) {
      lastError = err;
    }

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError || new Error('updateMastery failed after retries');
}

// ─── Route Handler ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    // Step 1: Parse and validate request body (§5.2)
    const { sessionId, conceptId } = await parseJsonBody(
      request,
      ScoreVivaSchema,
      'sessionId and conceptId are required'
    );

    // Step 2: Authenticate the student
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabaseAuth.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    const userId = session.user.id;

    // Step 3: Load full session from viva_sessions using supabaseAdmin
    const { data: sessionData, error: sessionError } = await supabaseAdmin
      .from('viva_sessions')
      .select('id, student_id, session_history')
      .eq('id', sessionId)
      .eq('student_id', userId)
      .single();

    if (sessionError || !sessionData) {
      throw new NotFoundError('Session not found', { context: sessionError });
    }

    const vivaSession = sessionData as VivaSessionRow;
    const sessionHistory: Message[] = vivaSession.session_history ?? [];

    // Step 4: Load scoring rubric from content_chunks
    const { data: chunkData } = await supabase
      .from('content_chunks')
      .select('content')
      .eq('concept_id', conceptId)
      .eq('layer_type', 'scoring_rubric')
      .limit(1)
      .single();

    const rubric: string =
      (chunkData as ContentChunkRow | null)?.content ?? DEFAULT_RUBRIC;

    // Step 5: Convert session history to a readable transcript string
    const transcriptString = sessionHistory
      .map((msg) => {
        const speaker =
          msg.role === 'student' || msg.role === 'user' ? '[STUDENT]' : '[AI TUTOR]';
        return `${speaker}: ${msg.content}`;
      })
      .join('\n');

    // Step 6: Call LLM scoring (scoreVivaSession via callGroqLLM)
    // The spec references scoreVivaSession from llmClient.ts, but that function
    // does not exist in the file. We call callGroqLLM directly with a structured
    // scoring prompt — functionally identical.
    const scoringMessages: ChatMessage[] = [
      {
        role: 'system',
        content: buildScoringPrompt(transcriptString, rubric, conceptId),
      },
    ];

    const rawScoreResponse = await callGroqLLM(scoringMessages, {
      temperature: 0.0,
      maxTokens: 512,
      responseFormat: { type: 'json_object' },
      timeoutMs: 15000,
      retries: 2,
      allowMock: false, // a mock here yields NaN mastery_score — must be real
    });

    let parsedScore: VivaScore;
    try {
      const cleaned = rawScoreResponse
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/```$/, '')
        .trim();
      parsedScore = JSON.parse(cleaned) as VivaScore;
    } catch (parseErr) {
      // Malformed model output. Kept as a 500 to preserve the existing contract;
      // UpstreamError (502) is arguably more accurate — see TECH_DEBT F5 follow-up.
      throw new InternalError('Internal server error', {
        context: { reason: 'Failed to parse LLM score response', parseErr, rawScoreResponse },
      });
    }

    // Step 7: Update viva_sessions with the final score using supabaseAdmin
    const { error: updateError } = await supabaseAdmin
      .from('viva_sessions')
      .update({
        status: 'completed',
        final_score: parsedScore.mastery_score,
        score_details: parsedScore,
        completed_at: new Date().toISOString(),
      })
      .eq('id', sessionId);

    if (updateError) {
      console.error(
        '[POST /api/viva/score] Failed to persist score to viva_sessions:',
        updateError
      );
    }

    // Step 7.5: Update student's mastery model and space repetition schedule
    let masterySyncStatus: MasterySyncStatus = 'synced';
    try {
      await updateMasteryWithRetry(userId, conceptId, parsedScore);
    } catch (masteryErr) {
      console.error(
        '[POST /api/viva/score] Failed to update student model mastery after retries:',
        masteryErr
      );
      masterySyncStatus = 'failed';

      // Update viva_sessions.score_details to include sync failure details
      const { error: sessionUpdateError } = await supabaseAdmin
        .from('viva_sessions')
        .update({
          score_details: {
            ...parsedScore,
            mastery_sync_status: 'failed',
            mastery_sync_error: 'updateMastery failed after retries',
          },
        })
        .eq('id', sessionId);

      if (sessionUpdateError) {
        console.error(
          '[POST /api/viva/score] Failed to update viva_sessions with sync failure details:',
          sessionUpdateError
        );
      }
    }

    // Step 8: Return score to frontend
    return Response.json(
      {
        success: true,
        sessionId,
        conceptId,
        score: parsedScore,
        transcript: transcriptString,
        masterySyncStatus,
      },
      { status: 200 }
    );
  } catch (err) {
    return toErrorResponse(err, 'POST /api/viva/score');
  }
}
