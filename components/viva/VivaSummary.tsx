'use client';

import Link from 'next/link';

// ─── Types ──────────────────────────────────────────────────────────────────

interface QuestionScore {
  question_id: string;
  question_text: string;
  student_main_answer: string;
  socratic_probe_text: string;
  student_probe_answer: string;
  quality: string;
}

interface VivaSummaryProps {
  conceptId: string;
  scores: QuestionScore[];
  onRetakeViva: () => void;
}

// ─── Quality Config ─────────────────────────────────────────────────────────

const QUALITY_CONFIG: Record<
  string,
  { label: string; badge: string; icon: string; actionLabel: string; actionDescription: string }
> = {
  wrong: {
    label: 'Needs Review',
    badge: 'bg-red-50 text-red-700 border-red-200',
    icon: '🔴',
    actionLabel: 'Re-watch the Video',
    actionDescription:
      'Your answer shows a fundamental gap. Re-watch the concept video and pay close attention to the core mechanism before attempting this question again.',
  },
  surface: {
    label: 'Surface',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: '🟡',
    actionLabel: 'Re-watch the Video',
    actionDescription:
      'You recalled the right terms but did not explain the underlying mechanism. Re-watch the video focusing on the "why" behind each step.',
  },
  conceptual: {
    label: 'Conceptual',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: '🔵',
    actionLabel: 'Explore a Different Analogy',
    actionDescription:
      'Solid understanding! To deepen your intuition, read the alternative analogy below. It will give you a second mental model for the same concept.',
  },
  principled: {
    label: 'Principled',
    badge: 'bg-green-50 text-green-700 border-green-200',
    icon: '🟢',
    actionLabel: 'Read the Research Paper',
    actionDescription:
      'Excellent mastery. You are ready to engage with the academic source material. Read the recommended paper to understand the theoretical foundations and cutting-edge developments.',
  },
};

// ─── Overall Grade Calculation ──────────────────────────────────────────────

function calculateOverallGrade(scores: QuestionScore[]): {
  label: string;
  color: string;
  percentage: number;
} {
  const qualityValues: Record<string, number> = {
    wrong: 0,
    surface: 33,
    conceptual: 66,
    principled: 100,
  };

  if (scores.length === 0) {
    return { label: 'No Data', color: 'text-gray-500', percentage: 0 };
  }

  const total = scores.reduce(
    (sum, s) => sum + (qualityValues[s.quality] ?? 0),
    0
  );
  const avg = Math.round(total / scores.length);

  if (avg >= 80) return { label: 'Principled', color: 'text-green-600', percentage: avg };
  if (avg >= 55) return { label: 'Conceptual', color: 'text-blue-600', percentage: avg };
  if (avg >= 25) return { label: 'Surface', color: 'text-amber-600', percentage: avg };
  return { label: 'Needs Review', color: 'text-red-600', percentage: avg };
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function VivaSummary({
  conceptId,
  scores,
  onRetakeViva,
}: VivaSummaryProps) {
  const overallGrade = calculateOverallGrade(scores);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* ── Overall Score Card ──────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
          <svg
            className="w-8 h-8 text-green-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-gray-900">Viva Complete</h2>

        <div className="mt-4">
          <p className="text-5xl font-extrabold text-gray-900">
            {overallGrade.percentage}
            <span className="text-xl font-normal text-gray-400">%</span>
          </p>
          <p className={`mt-2 text-lg font-semibold ${overallGrade.color}`}>
            {overallGrade.label}
          </p>
        </div>

        <p className="mt-4 text-sm text-gray-500">
          {scores.length} question{scores.length !== 1 ? 's' : ''} answered
        </p>
      </div>

      {/* ── Per-Question Breakdown ─────────────────────────────────────── */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900">
          Question-by-Question Review
        </h3>

        {scores.map((score, idx) => {
          const config =
            QUALITY_CONFIG[score.quality] ?? QUALITY_CONFIG['surface'];

          return (
            <div
              key={score.question_id}
              className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
            >
              {/* Question Header */}
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-lg">{config.icon}</span>
                  <span className="text-sm font-semibold text-gray-800">
                    Question {idx + 1}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold px-3 py-1 rounded-full border ${config.badge}`}
                >
                  {config.label}
                </span>
              </div>

              {/* Question & Answers */}
              <div className="px-6 py-5 space-y-4">
                {/* The question */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                    Question
                  </p>
                  <p className="text-sm text-gray-800 leading-relaxed">
                    {score.question_text}
                  </p>
                </div>

                {/* Student's main answer */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                    Your Answer
                  </p>
                  <p className="text-sm text-gray-600 leading-relaxed bg-gray-50 rounded-xl p-3">
                    {score.student_main_answer || (
                      <span className="italic text-gray-400">No answer provided</span>
                    )}
                  </p>
                </div>

                {/* Socratic probe */}
                {score.socratic_probe_text && (
                  <div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                      Follow-up Probe
                    </p>
                    <p className="text-sm text-blue-800 leading-relaxed bg-blue-50 rounded-xl p-3">
                      {score.socratic_probe_text}
                    </p>
                  </div>
                )}

                {/* Student's probe answer */}
                {score.student_probe_answer && (
                  <div>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                      Your Follow-up Answer
                    </p>
                    <p className="text-sm text-gray-600 leading-relaxed bg-gray-50 rounded-xl p-3">
                      {score.student_probe_answer}
                    </p>
                  </div>
                )}

                {/* Recommended Action */}
                <div className="pt-2 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                    Recommended Action
                  </p>
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-sm ${config.badge}`}
                    >
                      →
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        {config.actionLabel}
                      </p>
                      <p className="text-sm text-gray-500 mt-0.5 leading-relaxed">
                        {config.actionDescription}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Action Buttons ─────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4 pb-8">
        <button
          onClick={onRetakeViva}
          className="px-6 py-3 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition"
        >
          Re-take Viva
        </button>
        <Link
          href={`/learn/${conceptId}`}
          className="px-6 py-3 rounded-xl text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition text-center"
        >
          Back to Lesson
        </Link>
        <Link
          href="/dashboard"
          className="px-6 py-3 rounded-xl text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition text-center"
        >
          View Dashboard
        </Link>
      </div>
    </div>
  );
}
