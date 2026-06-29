'use client';

import { useEffect, useRef, useState } from 'react';

interface DiagnosticChatProps {
  onComplete: (sessionId: string, result: any) => void;
}

export default function DiagnosticChat({ onComplete }: DiagnosticChatProps) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<any | null>(null);
  const [questionNumber, setQuestionNumber] = useState<number>(1);
  const [totalQuestions, setTotalQuestions] = useState<number>(8);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [textInput, setTextInput] = useState<string>('');
  const [showTextFallback, setShowTextFallback] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [introMessage, setIntroMessage] = useState<string | null>(null);
  const [isInitialising, setIsInitialising] = useState<boolean>(true);
  const [sessionComplete, setSessionComplete] = useState<boolean>(false);
  const [showIntro, setShowIntro] = useState<boolean>(false);

  // ── Refs ───────────────────────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mediaRecorderRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  // ── Functions ──────────────────────────────────────────────────────────────

  async function initDiagnostic() {
    setIsInitialising(true);
    setError(null);
    try {
      const res = await fetch('/api/diagnostic/start', {
        method: 'POST',
      });

      if (!res.ok) {
        throw new Error('Failed to connect to diagnostic start server.');
      }

      const data = await res.json();
      if (data.error) {
        throw new Error(data.error);
      }

      // If already completed, handle redirection (handled by response payload)
      if (data.alreadyCompleted) {
        window.location.href = data.redirectTo || '/dashboard';
        return;
      }

      setSessionId(data.sessionId);
      setCurrentQuestion(data.firstQuestion);
      setTotalQuestions(data.totalQuestions);
      setQuestionNumber(data.currentQuestionIndex !== undefined ? data.currentQuestionIndex + 1 : 1);
      setIntroMessage(data.introMessage || null);

      if (data.introMessage && !data.isResuming) {
        setShowIntro(true);
        setTimeout(() => {
          setShowIntro(false);
        }, 3000);
      }
    } catch (err: any) {
      console.error('[DiagnosticChat] Init error:', err);
      setError(err.message || 'Failed to initialize the diagnostic session. Please try again.');
    } finally {
      setIsInitialising(false);
    }
  }

  async function startRecording() {
    setError(null);
    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch (err) {
      setShowTextFallback(true);
      setError('Microphone permission denied. Please allow microphone access or type your answer.');
      return;
    }

    audioChunksRef.current = [];

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mediaRecorder = new (window as any).MediaRecorder(streamRef.current, { mimeType: 'audio/webm' });
      mediaRecorder.ondataavailable = (e: any) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };
      mediaRecorder.start(100);
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
    } catch (err: any) {
      console.error('[DiagnosticChat] Failed to start MediaRecorder:', err);
      setError('Recording failed. Please type your answer instead.');
      setShowTextFallback(true);
    }
  }

  async function stopAndTranscribe() {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    setIsRecording(false);
    setIsTranscribing(true);
    setError(null);

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });

    try {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');

      // POST to the existing transcription route
      const res = await fetch('/api/viva/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        throw new Error('Could not translate speech. Please try typing your answer.');
      }

      const data = await res.json();
      const transcribedText = data.text || '';
      if (!transcribedText.trim()) {
        throw new Error('No speech detected. Please speak louder or type your answer.');
      }

      await submitAnswer(transcribedText);
    } catch (err: any) {
      console.error('[DiagnosticChat] Transcription error:', err);
      setError(err.message || 'Could not transcribe your answer. Please try again or type.');
      setShowTextFallback(true);
    } finally {
      setIsTranscribing(false);
    }
  }

  async function submitAnswer(answerText: string) {
    if (!sessionId || !currentQuestion) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/diagnostic/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          questionOrder: questionNumber,
          questionText: currentQuestion.text,
          studentAnswer: answerText,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to submit answer. Server responded with error.');
      }

      const data = await res.json();

      if (data.sessionComplete) {
        setSessionComplete(true);
        // Call score endpoint when complete
        const scoreRes = await fetch('/api/diagnostic/score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        });

        if (!scoreRes.ok) {
          throw new Error('Calculation of your cognitive score failed.');
        }

        const scoreResult = await scoreRes.json();
        onComplete(sessionId, scoreResult);
      } else {
        setCurrentQuestion(data.nextQuestion);
        setQuestionNumber(data.questionNumber);
      }
    } catch (err: any) {
      console.error('[DiagnosticChat] Submit answer error:', err);
      setError(err.message || 'Failed to submit answer. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleTextSubmit() {
    if (textInput.trim().length < 5) {
      setError('Your answer must be at least 5 characters long to analyze.');
      return;
    }
    const textToSubmit = textInput;
    setTextInput('');
    await submitAnswer(textToSubmit);
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  useEffect(() => {
    initDiagnostic();

    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // ── Render States ──────────────────────────────────────────────────────────

  // 1. Loading State
  if (isInitialising) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
        <div className="flex flex-col items-center gap-3">
          <svg className="w-8 h-8 text-blue-600 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <p className="text-gray-600 font-medium animate-pulse">Setting up your diagnostic...</p>
        </div>
      </div>
    );
  }

  // 2. Error State (Initialisation / No fallback)
  if (error && !showTextFallback && !sessionId) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-md w-full text-center space-y-4">
          <div className="text-red-500 text-4xl">⚠️</div>
          <h3 className="text-lg font-bold text-gray-900">Connection Error</h3>
          <p className="text-gray-600 text-sm leading-relaxed">{error}</p>
          <button
            onClick={initDiagnostic}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  // 3. Session Complete Scoring State
  if (sessionComplete) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-md w-full text-center space-y-6">
          <svg className="w-10 h-10 text-blue-600 animate-spin mx-auto" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-gray-900">Analyzing how you think...</h3>
            <p className="text-gray-500 text-sm">This takes just a moment</p>
          </div>
        </div>
      </div>
    );
  }

  // 4. Intro Message State
  if (showIntro && introMessage && questionNumber === 1) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-md w-full text-center space-y-5">
          <div className="text-4xl animate-bounce">👋</div>
          <p className="text-gray-800 text-lg font-medium leading-relaxed">{introMessage}</p>
        </div>
      </div>
    );
  }

  // 5. Main Conversation State
  const progressPercent = (questionNumber / totalQuestions) * 100;

  const renderMicButton = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center gap-3">
          <button
            disabled
            className="w-16 h-16 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center cursor-not-allowed border border-gray-200"
          >
            <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </button>
          <span className="text-sm font-medium text-gray-500">Loading next question...</span>
        </div>
      );
    }

    if (isTranscribing) {
      return (
        <div className="flex flex-col items-center gap-3">
          <button
            disabled
            className="w-16 h-16 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center cursor-not-allowed border border-gray-200"
          >
            <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </button>
          <span className="text-sm font-medium text-gray-500">Processing your answer...</span>
        </div>
      );
    }

    if (isRecording) {
      return (
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={stopAndTranscribe}
            className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-lg shadow-red-100 transition-all hover:scale-105 active:scale-95 animate-pulse focus:outline-none focus:ring-4 focus:ring-red-200"
          >
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
              <rect x="6" y="6" width="12" height="12" rx="1.5" />
            </svg>
          </button>
          <span className="text-sm font-medium text-red-600">Recording... tap to stop</span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={startRecording}
          className="w-16 h-16 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-blue-100 hover:shadow-blue-200 transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-blue-200"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
          </svg>
        </button>
        <span className="text-sm font-medium text-gray-500">Tap to speak your answer</span>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
      <div className="max-w-2xl w-full">
        {/* Card container */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          
          {/* 4. Progress Bar (At very top of card) */}
          <div className="w-full bg-gray-100 h-1.5">
            <div 
              className="bg-blue-600 h-1.5 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          
          {/* Card Content */}
          <div className="p-8 space-y-6">
            {/* Question X of Y */}
            <div className="text-center">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
                Question {questionNumber} of {totalQuestions}
              </span>
            </div>

            {/* 5. Current Question Display */}
            <div className="text-center py-4 px-2">
              <h2 className="text-xl sm:text-2xl text-gray-800 font-semibold leading-relaxed">
                {currentQuestion?.text || ''}
              </h2>
            </div>

            {/* Error Message inside Card */}
            {error && (
              <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm font-medium border border-red-100 flex items-start gap-2">
                <svg className="w-5 h-5 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            {/* 6. Voice Input Section */}
            <div className="flex flex-col items-center py-4">
              {renderMicButton()}
            </div>

            {/* 7. Text Fallback Section */}
            <div className="text-center pt-2">
              {!showTextFallback ? (
                <button
                  onClick={() => setShowTextFallback(true)}
                  className="text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2 transition-colors focus:outline-none"
                >
                  Prefer to type? Click here
                </button>
              ) : (
                <div className="space-y-3 max-w-md mx-auto pt-2 text-left">
                  <textarea
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Type your answer here..."
                    className="w-full resize-none rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent transition-all"
                    rows={3}
                  />
                  <div className="flex justify-between items-center">
                    <button
                      onClick={() => setShowTextFallback(false)}
                      className="text-xs text-gray-400 hover:text-gray-600 transition-colors focus:outline-none"
                    >
                      Switch back to speaking
                    </button>
                    <button
                      onClick={handleTextSubmit}
                      disabled={isLoading || isTranscribing}
                      className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 active:scale-95 transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                    >
                      Submit Answer →
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
