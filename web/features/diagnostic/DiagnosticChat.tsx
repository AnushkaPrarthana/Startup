'use client';

// MCQ-based diagnostic. No voice, no text input, no API calls.
// Questions are imported statically; the result is computed in the browser.

import { useMemo, useState } from 'react';
import questionsData from '@/content/diagnostic/diagnostic_questions.json';
import {
  computeDiagnosticResult,
  type DiagnosticResult,
  type SelectedAnswer,
} from '@/packages/diagnostic-scoring';

// ─── Local shapes for the imported JSON ─────────────────────────────────────

interface QuestionOption {
  id: string;
  text: string;
  maps_to: string;
  points?: number;
}

interface Question {
  id: string;
  order: number;
  section: 'knowledge' | 'thinking_style';
  text: string;
  options: QuestionOption[];
}

const QUESTIONS = (questionsData.questions as Question[]).sort(
  (a, b) => a.order - b.order
);
const TOTAL = QUESTIONS.length;

interface DiagnosticChatProps {
  onComplete: (result: DiagnosticResult) => void;
}

export default function DiagnosticChat({ onComplete }: DiagnosticChatProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<SelectedAnswer[]>([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const question = QUESTIONS[index];
  const questionNumber = index + 1;
  const progressPercent = (questionNumber / TOTAL) * 100;

  const sectionLabel = useMemo(
    () =>
      question?.section === 'knowledge'
        ? 'Getting to know you…'
        : 'How do you learn best?',
    [question]
  );

  function handleSelect(option: QuestionOption) {
    if (selectedOptionId || transitioning || analyzing) return;

    setSelectedOptionId(option.id);

    const answer: SelectedAnswer = {
      questionId: question.id,
      questionOrder: question.order,
      section: question.section,
      selectedOptionId: option.id,
      maps_to: option.maps_to,
      points: option.points,
    };
    const nextAnswers = [...answers, answer];

    // Brief highlight, then fade to the next question.
    window.setTimeout(() => {
      setTransitioning(true);

      window.setTimeout(() => {
        setAnswers(nextAnswers);

        if (index + 1 >= TOTAL) {
          // Cosmetic "Analyzing…" beat before computing + handing off.
          setAnalyzing(true);
          window.setTimeout(() => {
            const result = computeDiagnosticResult(nextAnswers);
            onComplete(result);
          }, 1600);
        } else {
          setIndex((i) => i + 1);
          setSelectedOptionId(null);
          setTransitioning(false);
        }
      }, 260);
    }, 400);
  }

  // ── Analyzing state ────────────────────────────────────────────────────────
  if (analyzing) {
    return (
      <div className="min-h-[70vh] flex flex-col justify-center items-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 max-w-md w-full text-center space-y-6">
          <svg
            className="w-10 h-10 text-blue-600 animate-spin mx-auto"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            />
          </svg>
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-gray-900">
              Analyzing how you think…
            </h3>
            <p className="text-gray-500 text-sm">Building your learning path</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Question state ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-[70vh] flex flex-col justify-center items-center p-4">
      <div className="max-w-2xl w-full">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Progress bar */}
          <div className="w-full bg-gray-100 h-1.5">
            <div
              className="bg-blue-600 h-1.5 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="p-6 sm:p-8">
            {/* Meta row */}
            <div className="flex items-center justify-between mb-6">
              <span className="text-xs font-semibold text-blue-600 uppercase tracking-widest">
                {sectionLabel}
              </span>
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
                {questionNumber} of {TOTAL}
              </span>
            </div>

            {/* Question + options, wrapped for fade transition */}
            <div
              className={`transition-all duration-300 ${
                transitioning
                  ? 'opacity-0 translate-y-2'
                  : 'opacity-100 translate-y-0'
              }`}
            >
              <h2 className="text-xl sm:text-2xl text-gray-900 font-semibold leading-snug mb-6">
                {question.text}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {question.options.map((option) => {
                  const isSelected = selectedOptionId === option.id;
                  return (
                    <button
                      key={option.id}
                      onClick={() => handleSelect(option)}
                      disabled={!!selectedOptionId}
                      className={`group relative text-left rounded-xl border p-4 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-300 ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50 shadow-sm'
                          : 'border-gray-200 bg-white hover:border-blue-300 hover:-translate-y-0.5 hover:shadow-md'
                      } ${
                        selectedOptionId && !isSelected
                          ? 'opacity-50'
                          : 'opacity-100'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border transition-colors ${
                            isSelected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-gray-300 text-transparent group-hover:border-blue-400'
                          }`}
                        >
                          <svg
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M4.5 12.75l6 6 9-13.5"
                            />
                          </svg>
                        </span>
                        <span
                          className={`text-sm sm:text-base font-medium leading-relaxed ${
                            isSelected ? 'text-blue-900' : 'text-gray-700'
                          }`}
                        >
                          {option.text}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Tap an answer to continue — there are no wrong answers.
        </p>
      </div>
    </div>
  );
}
