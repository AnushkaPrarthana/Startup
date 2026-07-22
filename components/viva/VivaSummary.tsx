'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

// ─── Types ──────────────────────────────────────────────────────────────────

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

// Per-question adaptive remediation, loaded from /api/viva/remediation.
interface RemediationVideo {
  concept_id: string;
  title: string;
  part?: string;
}
interface RemediationAnalogy {
  title: string;
  content: string;
}
interface RemediationPaper {
  title: string;
  authors?: string;
  year?: string;
  url: string;
  why?: string;
}
interface QuestionRemediation {
  source_concept_id?: string;
  source_module?: string;
  video?: RemediationVideo;
  alternate_analogy?: RemediationAnalogy;
  research_paper?: RemediationPaper;
}

interface VivaSummaryProps {
  conceptId: string;
  scores: QuestionScore[];
  /** Authoritative LLM score from /api/viva/score. Falls back to a client
   *  heuristic over per-question qualities when absent. */
  finalScore?: VivaFinalScore | null;
  onRetakeViva: () => void;
}

// Maps the LLM's understanding_depth to the overall grade badge.
const DEPTH_GRADE: Record<string, { label: string; color: string }> = {
  principled: { label: 'Principled', color: 'text-green-600' },
  conceptual: { label: 'Conceptual', color: 'text-blue-600' },
  surface: { label: 'Surface', color: 'text-amber-600' },
  wrong: { label: 'Needs Review', color: 'text-red-600' },
};

// ─── Quality Config ─────────────────────────────────────────────────────────
// `remedy` decides WHICH real next-step block renders for this quality tier:
//   'video'   → rewatch the source video (answered poorly)
//   'analogy' → read an alternate analogy (answered okay)
//   'paper'   → read the research paper (answered exceptionally)

type Remedy = 'video' | 'analogy' | 'paper';

const QUALITY_CONFIG: Record<
  string,
  { label: string; badge: string; icon: string; remedy: Remedy }
> = {
  wrong: {
    label: 'Needs Review',
    badge: 'bg-red-50 text-red-700 border-red-200',
    icon: '🔴',
    remedy: 'video',
  },
  surface: {
    label: 'Surface',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: '🟡',
    remedy: 'video',
  },
  conceptual: {
    label: 'Conceptual',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: '🔵',
    remedy: 'analogy',
  },
  principled: {
    label: 'Principled',
    badge: 'bg-green-50 text-green-700 border-green-200',
    icon: '🟢',
    remedy: 'paper',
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

// ─── Adaptive Next-Step Block ───────────────────────────────────────────────

function AdaptiveAction({
  remedy,
  remediation,
}: {
  remedy: Remedy;
  remediation?: QuestionRemediation;
}) {
  // VIDEO — answered poorly → rewatch the exact source video.
  if (remedy === 'video') {
    const v = remediation?.video;
    return (
      <div className="rounded-xl border border-red-100 bg-red-50/60 p-4">
        <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-2">
          ▶ Re-watch this video
        </p>
        {v ? (
          <>
            <p className="text-sm font-semibold text-gray-900">{v.title}</p>
            {v.part && (
              <p className="text-xs text-gray-500 mt-0.5">{v.part}</p>
            )}
            <p className="text-sm text-gray-600 mt-2 leading-relaxed">
              Your answer showed a gap in the core mechanism. Watch this lesson
              again and focus on the &ldquo;why,&rdquo; then re-take the viva.
            </p>
            <Link
              href={`/learn/${v.concept_id}`}
              className="inline-flex items-center gap-1 mt-3 text-sm font-semibold text-red-700 hover:text-red-800"
            >
              Go to lesson →
            </Link>
          </>
        ) : (
          <p className="text-sm text-gray-600 leading-relaxed">
            Re-watch the concept video and pay close attention to the underlying
            mechanism before attempting this question again.
          </p>
        )}
      </div>
    );
  }

  // ANALOGY — answered okay → a second mental model to deepen intuition.
  if (remedy === 'analogy') {
    const a = remediation?.alternate_analogy;
    return (
      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
        <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">
          🔀 Alternate analogy
        </p>
        {a ? (
          <>
            <p className="text-sm font-semibold text-gray-900">{a.title}</p>
            <p className="text-sm text-gray-700 mt-2 leading-relaxed whitespace-pre-line">
              {a.content}
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-600 leading-relaxed">
            Solid understanding. To deepen your intuition, revisit the concept
            through a second mental model in the lesson&rsquo;s deep-dive tab.
          </p>
        )}
      </div>
    );
  }

  // PAPER — answered exceptionally → the academic source material.
  const p = remediation?.research_paper;
  return (
    <div className="rounded-xl border border-green-100 bg-green-50/60 p-4">
      <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
        📄 Read the research paper
      </p>
      {p ? (
        <>
          <p className="text-sm font-semibold text-gray-900">{p.title}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {[p.authors, p.year].filter(Boolean).join(' · ')}
          </p>
          {p.why && (
            <p className="text-sm text-gray-700 mt-2 leading-relaxed">{p.why}</p>
          )}
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 mt-3 text-sm font-semibold text-green-700 hover:text-green-800"
          >
            Open paper ↗
          </a>
        </>
      ) : (
        <p className="text-sm text-gray-600 leading-relaxed">
          Excellent mastery — you&rsquo;re ready for the source material. A
          recommended paper for this topic will appear here.
        </p>
      )}
    </div>
  );
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function VivaSummary({
  conceptId,
  scores,
  finalScore,
  onRetakeViva,
}: VivaSummaryProps) {
  const heuristicGrade = calculateOverallGrade(scores);

  // Load the per-question adaptive remediation for this viva concept.
  const [remediationMap, setRemediationMap] = useState<
    Record<string, QuestionRemediation>
  >({});

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/viva/remediation?conceptId=${encodeURIComponent(conceptId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.remediation) {
          setRemediationMap(data.remediation as Record<string, QuestionRemediation>);
        }
      })
      .catch(() => {
        /* remediation is enhancement-only; the summary still renders without it */
      });
    return () => {
      cancelled = true;
    };
  }, [conceptId]);

  // Prefer the LLM's authoritative mastery score + depth when available.
  const overallGrade =
    finalScore && DEPTH_GRADE[finalScore.understanding_depth]
      ? {
          percentage: Math.round(finalScore.mastery_score),
          ...DEPTH_GRADE[finalScore.understanding_depth],
        }
      : heuristicGrade;

  // Module-level vivas have no single lesson page — send "back" to the dashboard.
  const isModuleViva = /_viva$/.test(conceptId);
  const backHref = isModuleViva ? '/dashboard' : `/learn/${conceptId}`;
  const backLabel = isModuleViva ? 'Back to Dashboard' : 'Back to Lesson';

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

        {/* LLM-derived recommendation (only when final scoring succeeded) */}
        {finalScore?.path_recommendation && (
          <div className="mt-6 text-left bg-gray-50 border border-gray-100 rounded-xl p-4">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
              Recommended next step
            </p>
            <p className="text-sm text-gray-700 leading-relaxed">
              {finalScore.path_recommendation}
            </p>
            {finalScore.confidence_gap && (
              <p className="mt-2 text-xs text-gray-500 leading-relaxed">
                <span className="font-semibold">Confidence gap:</span>{' '}
                {finalScore.confidence_gap}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Per-Question Breakdown ─────────────────────────────────────── */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900">
          Question-by-Question Review
        </h3>

        {scores.map((score, idx) => {
          const config =
            QUALITY_CONFIG[score.quality] ?? QUALITY_CONFIG['surface'];
          const remediation = remediationMap[score.question_id];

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

                {/* Adaptive, real next step keyed to answer quality */}
                <div className="pt-2 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                    Your Personalized Next Step
                  </p>
                  <AdaptiveAction remedy={config.remedy} remediation={remediation} />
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
          href={backHref}
          className="px-6 py-3 rounded-xl text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition text-center"
        >
          {backLabel}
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
