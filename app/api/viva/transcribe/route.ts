import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import Groq from 'groq-sdk';
import {
  AuthError,
  ValidationError,
  UnprocessableError,
  toErrorResponse,
} from '@/server/errors';

/** Groq's Whisper endpoint rejects uploads above this size. */
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    // Step 1: Authenticate
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabaseAuth.auth.getSession();

    if (!session) {
      throw new AuthError();
    }

    // Step 2: Parse the audio from request.
    //   Multipart, so this is validated directly rather than via a zod body schema.
    const formData = await request.formData();
    const audio = formData.get('audio') as File | null;

    if (!audio) {
      throw new ValidationError('No audio provided');
    }

    // Step 3: Validate file size
    if (audio.size > MAX_AUDIO_BYTES) {
      throw new ValidationError('Audio file too large. Maximum 25MB.');
    }

    // Step 4: Convert File to the format Groq expects
    const audioBuffer = await audio.arrayBuffer();
    const audioFile = new File([audioBuffer], 'recording.webm', {
      type: audio.type || 'audio/webm',
    });

    // Step 5: Call Groq Whisper
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const transcription = (await groq.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-large-v3-turbo',
      language: 'en',
      response_format: 'verbose_json',
      prompt:
        'This is a student answering questions about artificial intelligence and machine learning concepts.',
    })) as any;

    // Step 6: Clean the transcription
    const rawText = transcription.text.trim();

    if (!rawText) {
      throw new UnprocessableError('Could not transcribe audio. Please try again.');
    }

    // Step 7: Return transcription
    return Response.json(
      {
        success: true,
        text: rawText,
        duration: transcription.duration,
        language: transcription.language,
      },
      { status: 200 }
    );
  } catch (err) {
    return toErrorResponse(err, 'POST /api/viva/transcribe');
  }
}
