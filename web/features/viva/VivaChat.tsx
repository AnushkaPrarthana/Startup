'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface VivaChatProps {
  conceptId: string;
  sessionId: string;
  firstQuestion: string;
  thinkingStyle: string;
  totalQuestions: number;
  onVivaComplete: (scores: QuestionScore[], finalScore?: VivaFinalScore) => void;
}

interface QuestionScore {
  question_id: string;
  question_text: string;
  student_main_answer: string;
  socratic_probe_text: string;
  student_probe_answer: string;
  quality: string;
}

// The structured result returned by /api/viva/score (LLM final evaluation).
interface VivaFinalScore {
  understanding_depth: 'wrong' | 'surface' | 'conceptual' | 'principled';
  mastery_score: number;
  thinking_style?: string;
  misconceptions_detected?: string[];
  confidence_gap?: string;
  path_recommendation?: string;
  evidence?: string;
}

interface RespondApiResponse {
  success: boolean;
  aiResponse: string;
  phase: 'socratic_probe' | 'main_question' | 'completed';
  answerQuality?: string;
  emotionDetected?: string;
  currentQuestionIndex: number;
  totalQuestions: number;
  isComplete: boolean;
  scoresMetadata?: QuestionScore[];
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function VivaChat({
  conceptId,
  sessionId,
  firstQuestion,
  thinkingStyle,
  totalQuestions,
  onVivaComplete,
}: VivaChatProps) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [currentQuestion, setCurrentQuestion] = useState(firstQuestion);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [phase, setPhase] = useState<'main_question' | 'socratic_probe'>('main_question');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [isSessionComplete, setIsSessionComplete] = useState(false);

  // ── Refs ───────────────────────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mediaRecorderRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  // ── Helpers ────────────────────────────────────────────────────────────────

  const showError = (msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 4000);
  };

  // ── Microphone permission ──────────────────────────────────────────────────

  const requestMicPermission = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setPermissionDenied(false);
    } catch {
      setPermissionDenied(true);
    }
  }, []);

  useEffect(() => {
    requestMicPermission();

    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t: MediaStreamTrack) => t.stop());
      window.speechSynthesis.cancel();
    };
  }, [requestMicPermission]);

  // ── TextToSpeech ────────────────────────────────────────────────────────────

  function speakText(text: string) {
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // TTS is optional
    }
  }

  // ── Recording ─────────────────────────────────────────────────────────────

  async function startRecording() {
    if (!streamRef.current) {
      await requestMicPermission();
      if (!streamRef.current) return;
    }

    audioChunksRef.current = [];

    const mediaRecorder = new (window as Window & typeof globalThis & {
      MediaRecorder: typeof MediaRecorder;
    }).MediaRecorder(streamRef.current, { mimeType: 'audio/webm' });

    mediaRecorder.ondataavailable = (e: BlobEvent) => {
      if (e.data.size > 0) audioChunksRef.current.push(e.data);
    };

    mediaRecorder.start(100);
    mediaRecorderRef.current = mediaRecorder;
    setIsRecording(true);
  }

  async function stopRecordingAndTranscribe() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    setIsRecording(false);
    setIsTranscribing(true);

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });

    try {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');

      const res = await fetch('/api/viva/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error('Transcription failed');

      const data = await res.json();
      const transcribedText = data.text || '';
      setLiveTranscript(transcribedText);
      setIsTranscribing(false);
    } catch {
      setIsTranscribing(false);
      showError('Could not transcribe your answer. Please try again or use the text fallback.');
    }
  }

  function handleMicButtonClick() {
    if (isRecording) {
      stopRecordingAndTranscribe();
    } else {
      startRecording();
    }
  }

  // ── Submit answer ─────────────────────────────────────────────────────────

  async function handleSubmitAnswer() {
    const answerText = liveTranscript.trim() || typedAnswer.trim();
    if (!answerText) return;

    setIsLoading(true);
    setLiveTranscript('');
    setTypedAnswer('');

    try {
      const res = await fetch('/api/viva/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, studentAnswer: answerText, conceptId }),
      });

      if (!res.ok) throw new Error('Response API failed');

      const data: RespondApiResponse = await res.json();

      if (data.isComplete) {
        // Session finished. Show the "loading results" screen, then run final
        // scoring server-side. /api/viva/score is what persists the LLM mastery
        // score, updates student_model + spaced repetition, and upserts
        // misconceptions — so it MUST be called here, not skipped.
        setIsSessionComplete(true);
        const finalScores = data.scoresMetadata ?? [];

        try {
          const scoreRes = await fetch('/api/viva/score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, conceptId }),
          });

          if (scoreRes.ok) {
            const scoreData = await scoreRes.json();
            onVivaComplete(finalScores, scoreData.score as VivaFinalScore);
          } else {
            // Scoring failed — still show the per-question summary (it falls
            // back to a client-side grade) rather than trapping the student.
            console.error('[VivaChat] Final scoring failed:', scoreRes.status);
            onVivaComplete(finalScores);
          }
        } catch (scoreErr) {
          console.error('[VivaChat] Final scoring request errored:', scoreErr);
          onVivaComplete(finalScores);
        }
        return;
      }

      // Update the display based on what phase we are in now
      if (data.phase === 'socratic_probe') {
        setPhase('socratic_probe');
        setCurrentQuestion(data.aiResponse);
        speakText(data.aiResponse);
      } else if (data.phase === 'main_question') {
        setPhase('main_question');
        setCurrentQuestionIndex(data.currentQuestionIndex);
        setCurrentQuestion(data.aiResponse);
        speakText(data.aiResponse);
      }
    } catch {
      showError('Failed to get AI response. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  // ── Text fallback submit ───────────────────────────────────────────────────

  async function handleTextSubmit() {
    if (!typedAnswer.trim()) return;
    setLiveTranscript(typedAnswer.trim());
    await handleSubmitAnswer();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PERMISSION ERROR
  // ─────────────────────────────────────────────────────────────────────────

  if (permissionDenied) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md text-center space-y-6">
          <div className="text-6xl">🎤</div>
          <h2 className="text-2xl font-bold text-gray-900">Microphone Required</h2>
          <p className="text-gray-600 leading-relaxed">
            Microphone access is required for the Viva. Please allow microphone access in
            your browser settings and refresh the page.
          </p>
          <button
            onClick={requestMicPermission}
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SESSION COMPLETE
  // ─────────────────────────────────────────────────────────────────────────

  if (isSessionComplete) {
    return (
      <div className="text-center space-y-2 py-12">
        <div className="text-4xl">🎓</div>
        <p className="text-slate-600 font-medium">Viva Complete — Loading your results…</p>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // MAIN LAYOUT
  // ─────────────────────────────────────────────────────────────────────────

  const answerReady = !!(liveTranscript.trim() || typedAnswer.trim());

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 flex flex-col">

      {/* Error toast */}
      {errorToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-red-600 text-white px-5 py-3 rounded-xl shadow-lg text-sm font-medium">
          {errorToast}
        </div>
      )}

      {/* ── HEADER with progress bar ────────────────────────────────── */}
      <header className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-40">
        <div className="max-w-3xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-bold text-slate-800 text-sm sm:text-base truncate max-w-[200px] capitalize">
              {conceptId.replace(/_/g, ' ')}
            </h1>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">
                Question {currentQuestionIndex + 1} of {totalQuestions}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                phase === 'socratic_probe'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {phase === 'socratic_probe' ? 'Follow-up' : 'Main'}
              </span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-2 w-full bg-slate-200 rounded-full h-1.5">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500"
              style={{
                width: `${((currentQuestionIndex + (phase === 'socratic_probe' ? 0.5 : 0)) / totalQuestions) * 100}%`,
              }}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6 flex flex-col gap-6">

        {/* ── CURRENT QUESTION DISPLAY ──────────────────────────────── */}
        <section
          aria-label="Current question"
          className="bg-white rounded-2xl shadow-md border border-slate-100 p-6 sm:p-8 text-center"
        >
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">
            {phase === 'socratic_probe' ? 'Follow-up Probe' : `Question ${currentQuestionIndex + 1}`}
          </p>
          <p className="text-xl sm:text-2xl text-slate-800 font-medium leading-relaxed">
            {currentQuestion}
          </p>
        </section>

        {/* ── TRANSCRIPTION DISPLAY ─────────────────────────────────── */}
        {(isTranscribing || liveTranscript) && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
              {isTranscribing ? 'Transcribing…' : 'Your Answer'}
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">
              {liveTranscript || 'Processing your audio…'}
            </p>
          </div>
        )}

        {/* ── VOICE INPUT CONTROLS ──────────────────────────────────── */}
        <section aria-label="Voice input" className="flex flex-col items-center gap-4 py-2">

          {isLoading ? (
            <>
              <div className="w-20 h-20 rounded-full bg-slate-200 flex items-center justify-center opacity-50 cursor-not-allowed">
                <span className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="w-2 h-2 bg-slate-500 rounded-full animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </span>
              </div>
              <p className="text-sm text-slate-500 font-medium">AI is thinking…</p>
            </>

          ) : isTranscribing ? (
            <>
              <div className="w-20 h-20 rounded-full bg-slate-200 flex items-center justify-center opacity-50 cursor-not-allowed">
                <svg className="w-8 h-8 text-slate-400 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
              </div>
              <p className="text-sm text-slate-500 font-medium">Transcribing your answer…</p>
            </>

          ) : isRecording ? (
            <>
              <button
                onClick={handleMicButtonClick}
                className="w-20 h-20 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-lg animate-pulse transition-transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-red-300"
                aria-label="Stop recording"
              >
                <svg className="w-9 h-9 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              </button>

              <div className="flex items-end gap-1 h-8" aria-hidden="true">
                {[2, 5, 3, 7, 4, 6, 2, 5, 3].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 bg-red-400 rounded-full animate-pulse"
                    style={{
                      height: `${h * 4}px`,
                      animationDelay: `${i * 0.08}s`,
                    }}
                  />
                ))}
              </div>

              <p className="text-sm text-slate-600 font-medium">Recording… tap to stop</p>
            </>

          ) : (
            <>
              <button
                onClick={handleMicButtonClick}
                className="w-20 h-20 rounded-full bg-blue-600 hover:bg-blue-700 flex items-center justify-center shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-blue-300"
                aria-label="Start recording"
              >
                <svg className="w-9 h-9 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                  <path d="M19 10a1 1 0 00-2 0 5 5 0 01-10 0 1 1 0 00-2 0 7 7 0 006 6.93V19H9a1 1 0 000 2h6a1 1 0 000-2h-2v-2.07A7 7 0 0019 10z" />
                </svg>
              </button>
              <p className="text-sm text-slate-500 font-medium">Tap to speak</p>
            </>
          )}
        </section>

        {/* ── SUBMIT ANSWER BUTTON ──────────────────────────────────── */}
        {answerReady && !isLoading && !isRecording && !isTranscribing && (
          <div className="flex justify-center">
            <button
              onClick={handleSubmitAnswer}
              className="px-8 py-3.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition shadow-sm"
            >
              Submit Answer →
            </button>
          </div>
        )}

        {/* ── TEXT FALLBACK ─────────────────────────────────────────── */}
        {!isSessionComplete && (
          <div className="text-center">
            <button
              onClick={() => setShowTextFallback((v) => !v)}
              className="text-xs text-slate-400 hover:text-slate-600 underline underline-offset-2 transition-colors"
            >
              Having trouble with audio? Type instead →
            </button>

            {showTextFallback && (
              <div className="mt-3 flex gap-2 max-w-lg mx-auto">
                <textarea
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleTextSubmit();
                    }
                  }}
                  placeholder="Type your answer here…"
                  disabled={isLoading || isTranscribing}
                  rows={2}
                  className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50"
                />
                <button
                  onClick={handleTextSubmit}
                  disabled={!typedAnswer.trim() || isLoading || isTranscribing}
                  className="self-end px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-40 transition-colors"
                >
                  Send
                </button>
              </div>
            )}
          </div>
        )}

      </main>
    </div>
  );
}
