import { NextRequest } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import Groq from 'groq-sdk';

export async function POST(request: NextRequest) {
  try {
    // Step 1: Authenticate
    const cookieStore = await cookies();
    const supabaseAuth = createRouteHandlerClient({ cookies: (() => cookieStore) as any });
    const {
      data: { session },
    } = await supabaseAuth.auth.getSession();

    if (!session) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Step 2: Parse the audio from request
    const formData = await request.formData();
    const audio = formData.get('audio') as File | null;

    if (!audio) {
      return Response.json({ error: 'No audio provided' }, { status: 400 });
    }

    // Step 3: Validate file size (25MB max)
    if (audio.size > 25 * 1024 * 1024) {
      return Response.json(
        { error: 'Audio file too large. Maximum 25MB.' },
        { status: 400 }
      );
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
      return Response.json(
        { error: 'Could not transcribe audio. Please try again.' },
        { status: 422 }
      );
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
    console.error('[POST /api/viva/transcribe] Unexpected error:', err);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
