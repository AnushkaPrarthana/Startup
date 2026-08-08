'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ThinkingStyleReveal from '@/web/features/diagnostic/ThinkingStyleReveal';
import rubric from '@/content/diagnostic/thinking_style_rubric.json';
import manifest from '@/content/modules/module_manifest.json';
import type {
  DiagnosticResult,
  KnowledgeTier,
  ThinkingStyle,
} from '@/packages/diagnostic-scoring';

// ─── Types for the imported manifest ────────────────────────────────────────

interface ManifestVideo {
  video_id: string;
  order: number;
  title: string;
  duration: string;
}
interface ManifestPart {
  part_id: string;
  name: string;
  description: string;
  video_count: number;
  videos: ManifestVideo[];
}
interface ManifestModule {
  module_id: string;
  name: string;
  order: number;
  total_videos: number;
  parts: ManifestPart[];
}

const MODULES = (manifest.modules as ManifestModule[])
  .slice()
  .sort((a, b) => a.order - b.order);

const TIER_LABEL: Record<KnowledgeTier, string> = {
  foundations: 'New to AI',
  ml: 'Knows AI Basics',
  rag: 'Comfortable with ML',
  agents: 'Knows RAG & Retrieval',
  mlops: 'Advanced / Production',
};

// Locate the module + part that a starting part_id belongs to.
function locateStart(startingModule: string) {
  for (const mod of MODULES) {
    const partIdx = mod.parts.findIndex((p) => p.part_id === startingModule);
    if (partIdx !== -1) {
      return { moduleOrder: mod.order, partIndex: partIdx };
    }
  }
  // Fallback: very start of the curriculum.
  return { moduleOrder: MODULES[0]?.order ?? 1, partIndex: 0 };
}

export default function ResultsPageClient() {
  const router = useRouter();
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem('diagnostic_result');
    if (!raw) {
      setNotFound(true);
      return;
    }
    try {
      setResult(JSON.parse(raw) as DiagnosticResult);
    } catch {
      setNotFound(true);
    }
  }, []);

  const start = useMemo(
    () => (result ? locateStart(result.startingModule) : null),
    [result]
  );

  function scrollToPath() {
    document
      .getElementById('learning-path')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function startLearning() {
    const target = result?.startingModule ?? 'module_1_part_a';
    router.push(`/dashboard?start=${target}`);
  }

  // ── No result found — likely a direct visit / expired session ──────────────
  if (notFound) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 max-w-md space-y-4">
          <div className="text-4xl">🧭</div>
          <h1 className="text-xl font-bold text-gray-900">
            No results to show yet
          </h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            We couldn&apos;t find your diagnostic results. Let&apos;s take the
            quick diagnostic so we can personalize your path.
          </p>
          <button
            onClick={() => router.push('/diagnostic')}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition"
          >
            Take the diagnostic
          </button>
        </div>
      </div>
    );
  }

  if (!result || !start) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <svg
          className="w-8 h-8 text-blue-600 animate-spin"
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
      </div>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const archetypeProfile = (rubric.archetypes as any)[result.thinkingStyle];

  return (
    <>
      {/* 1. The animated thinking-style reveal. Its CTA scrolls to the path. */}
      {archetypeProfile && (
        <ThinkingStyleReveal
          archetype={result.thinkingStyle}
          confidence={result.confidence}
          distribution={result.distribution}
          archetypeProfile={archetypeProfile}
          assignedTrack={result.assignedTrack}
          onContinue={scrollToPath}
        />
      )}

      {/* 2. Personalized learning path. */}
      <section id="learning-path" className="bg-gray-50 px-4 pb-20 pt-4">
        <div className="max-w-2xl mx-auto space-y-6">
          <header className="text-center space-y-2">
            <p className="text-gray-400 font-semibold tracking-widest text-xs uppercase">
              🎯 Your personalized learning path
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
              Here&apos;s where you&apos;ll start
            </h2>
            <p className="text-sm text-gray-500">
              Based on your level:{' '}
              <span className="font-semibold text-blue-600">
                {TIER_LABEL[result.knowledgeTier]}
              </span>
              . You can always watch earlier videos too.
            </p>
          </header>

          <div className="space-y-4">
            {MODULES.map((mod) => {
              const isBeforeStart = mod.order < start.moduleOrder;
              const isStartModule = mod.order === start.moduleOrder;

              // Module fully behind the starting point.
              if (isBeforeStart) {
                return (
                  <ModuleCard
                    key={mod.module_id}
                    module={mod}
                    tone="covered"
                    badge="Optional · you likely know this"
                  />
                );
              }

              // The module that contains the starting part.
              if (isStartModule) {
                return (
                  <ModuleCard
                    key={mod.module_id}
                    module={mod}
                    tone="start"
                    badge="Start here"
                    startPartIndex={start.partIndex}
                  />
                );
              }

              // A later module — coming up.
              return (
                <ModuleCard
                  key={mod.module_id}
                  module={mod}
                  tone="upcoming"
                  badge="Up next"
                />
              );
            })}
          </div>

          <button
            onClick={startLearning}
            className="w-full py-4 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-blue-100 hover:shadow-blue-200 transition-all hover:scale-[1.01] active:scale-95 flex items-center justify-center gap-2"
          >
            Start Learning
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
              />
            </svg>
          </button>
          <p className="text-center text-xs text-gray-400">
            You&apos;ll land on your dashboard with this module highlighted —
            every video stays browsable.
          </p>
        </div>
      </section>
    </>
  );
}

// ─── Module card ────────────────────────────────────────────────────────────

function ModuleCard({
  module,
  tone,
  badge,
  startPartIndex,
}: {
  module: ManifestModule;
  tone: 'covered' | 'start' | 'upcoming';
  badge: string;
  startPartIndex?: number;
}) {
  const toneStyles: Record<
    string,
    { container: string; badge: string; icon: string }
  > = {
    covered: {
      container: 'border-gray-200 bg-gray-100/60 opacity-70',
      badge: 'bg-gray-200 text-gray-600',
      icon: '✅',
    },
    start: {
      container: 'border-blue-300 bg-white ring-2 ring-blue-200 shadow-md',
      badge: 'bg-blue-600 text-white',
      icon: '🟢',
    },
    upcoming: {
      container: 'border-gray-200 bg-white',
      badge: 'bg-indigo-50 text-indigo-600',
      icon: '🔜',
    },
  };
  const s = toneStyles[tone];

  return (
    <div className={`rounded-2xl border p-5 transition ${s.container}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-lg select-none">{s.icon}</span>
          <h3 className="font-bold text-gray-900 truncate">
            Module {module.order}: {module.name}
          </h3>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${s.badge}`}
        >
          {badge}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {module.parts.map((part, partIdx) => {
          const partSkipped =
            tone === 'covered' ||
            (tone === 'start' &&
              startPartIndex !== undefined &&
              partIdx < startPartIndex);
          return (
            <div key={part.part_id}>
              <div className="flex items-center gap-2">
                <span
                  className={`text-sm font-semibold ${
                    partSkipped ? 'text-gray-400' : 'text-gray-800'
                  }`}
                >
                  {part.name}
                </span>
                <span className="text-xs text-gray-400">
                  · {part.video_count} videos
                </span>
                {partSkipped && (
                  <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">
                    optional
                  </span>
                )}
              </div>
              <ul className="mt-1.5 space-y-1 pl-1">
                {part.videos.map((v) => (
                  <li
                    key={v.video_id}
                    className={`flex items-center gap-2 text-xs ${
                      partSkipped ? 'text-gray-400' : 'text-gray-600'
                    }`}
                  >
                    <span className="text-gray-300">▸</span>
                    <span className="truncate">{v.title}</span>
                    <span className="text-gray-300">· {v.duration}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
