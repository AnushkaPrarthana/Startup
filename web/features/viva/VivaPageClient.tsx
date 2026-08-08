"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import VivaChat from "@/web/features/viva/VivaChat";
import VivaSummary from "@/web/features/viva/VivaSummary";

// ─── Types ──────────────────────────────────────────────────────────────────

interface VivaPageClientProps {
  conceptId: string;
  userId: string;
  thinkingStyle: string;
}

interface StartSessionResponse {
  success: boolean;
  sessionId: string;
  firstQuestion: string;
  thinkingStyle: string;
  totalQuestions: number;
  currentQuestionIndex: number;
}

interface QuestionScore {
  question_id: string;
  question_text: string;
  student_main_answer: string;
  socratic_probe_text: string;
  student_probe_answer: string;
  quality: string;
}

interface VivaFinalScore {
  understanding_depth: 'wrong' | 'surface' | 'conceptual' | 'principled';
  mastery_score: number;
  thinking_style?: string;
  misconceptions_detected?: string[];
  confidence_gap?: string;
  path_recommendation?: string;
  evidence?: string;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function VivaPageClient({
  conceptId,
  userId,
  thinkingStyle,
}: VivaPageClientProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [firstQuestion, setFirstQuestion] = useState<string | null>(null);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [isInitialising, setIsInitialising] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vivaComplete, setVivaComplete] = useState(false);
  const [scores, setScores] = useState<QuestionScore[]>([]);
  const [finalScore, setFinalScore] = useState<VivaFinalScore | null>(null);

  // ── Initialise session ──
  const initialiseSession = useCallback(async () => {
    setIsInitialising(true);
    setError(null);
    setVivaComplete(false);
    setScores([]);
    setFinalScore(null);

    try {
      const res = await fetch("/api/viva/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const message =
          (data as { error?: string }).error ?? "Failed to start Viva session";
        throw new Error(message);
      }

      const data: StartSessionResponse = await res.json();
      setSessionId(data.sessionId);
      setFirstQuestion(data.firstQuestion);
      setTotalQuestions(data.totalQuestions);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsInitialising(false);
    }
  }, [conceptId]);

  // Guard against React Strict Mode's double-invoked effect firing two
  // concurrent /api/viva/start calls on mount (which race on the one-active-
  // session unique index). The "Try again" button calls initialiseSession
  // directly, so retries are unaffected.
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    initialiseSession();
  }, [initialiseSession]);

  // ── Loading State ──
  if (isInitialising) {
    return (
      <div className="flex flex-col items-center justify-center py-24 space-y-6">
        {/* Spinner */}
        <div className="relative">
          <div className="w-16 h-16 rounded-full border-4 border-gray-200" />
          <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
        </div>
        <div className="text-center space-y-2">
          <p className="text-lg font-semibold text-gray-800">
            Preparing your Viva session...
          </p>
          <p className="text-sm text-gray-500">
            Loading your questions...
          </p>
        </div>
      </div>
    );
  }

  // ── Error State ──
  if (error) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 max-w-lg mx-auto mt-12">
        <div className="text-center space-y-4">
          {/* Error icon */}
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
            <svg
              className="w-6 h-6 text-red-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
              />
            </svg>
          </div>

          <h2 className="text-lg font-bold text-gray-900">
            Unable to Start Viva
          </h2>
          <p className="text-sm text-gray-600">{error}</p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              href={/_viva$/.test(conceptId) ? '/dashboard' : `/learn/${conceptId}`}
              className="px-5 py-2.5 rounded-xl text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition"
            >
              {/_viva$/.test(conceptId) ? 'Back to dashboard' : 'Go back to lesson'}
            </Link>
            <button
              onClick={initialiseSession}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Completion State — VivaSummary ──
  if (vivaComplete && scores.length > 0) {
    return (
      <div className="py-8 px-4">
        <VivaSummary
          conceptId={conceptId}
          scores={scores}
          finalScore={finalScore}
          onRetakeViva={initialiseSession}
        />
      </div>
    );
  }

  // ── Active Viva Session ──
  if (sessionId && firstQuestion) {
    return (
      <VivaChat
        conceptId={conceptId}
        sessionId={sessionId}
        firstQuestion={firstQuestion}
        thinkingStyle={thinkingStyle}
        totalQuestions={totalQuestions}
        onVivaComplete={(
          completedScores: QuestionScore[],
          completedFinalScore?: VivaFinalScore
        ) => {
          setScores(completedScores);
          setFinalScore(completedFinalScore ?? null);
          setVivaComplete(true);
        }}
      />
    );
  }

  // Fallback — should not reach here
  return null;
}
