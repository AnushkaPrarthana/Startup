// app/learn/[conceptId]/page.tsx
// Server component — lesson page for a single concept
// Fetches the student's diagnosed thinking style to resolve the recommended Deep Dive style.

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import LessonClient from "./LessonClient";
import { getRecommendedStyle, type DeepDiveStyle } from "@/lib/deep_dive/deepDiveRouter";

// ─── Page Props ─────────────────────────────────────────────────────────────

interface PageProps {
  params: { conceptId: string };
}

// ─── Difficulty Dots Helper ─────────────────────────────────────────────────

function DifficultyDots({ level }: { level: number }) {
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={`inline-block w-2.5 h-2.5 rounded-full ${
            i < level ? "bg-blue-600" : "bg-gray-300"
          }`}
        />
      ))}
    </div>
  );
}

// ─── Progress Bar Helper ────────────────────────────────────────────────────

function ProgressBar({ percentage }: { percentage: number }) {
  const clamped = Math.min(100, Math.max(0, percentage));

  return (
    <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
      <div
        className="h-full rounded-full bg-blue-600 transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

// ─── Server Page Component ──────────────────────────────────────────────────
export default async function LearnConceptPage({ params }: PageProps) {
  const { conceptId } = await params;

  // ── Supabase client ──
  const cookieStore = await cookies();
  const supabase = createServerComponentClient({ cookies: (() => cookieStore) as any });

  // ── Auth check ──
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect("/login");
  }

  // ── Fetch concept metadata ──
  const { data: concept, error: conceptError } = await supabase
    .from("concepts")
    .select("name, cluster, difficulty, prerequisite_ids")
    .eq("concept_id", conceptId)
    .limit(1)
    .single();

  if (conceptError || !concept) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-800 mb-2">
            Concept not found
          </h1>
          <p className="text-gray-500 mb-6">
            The concept &ldquo;{conceptId}&rdquo; does not exist.
          </p>
          <Link
            href="/dashboard"
            className="text-blue-600 hover:text-blue-700 font-medium"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const { name, cluster, difficulty, prerequisite_ids } = concept as {
    name: string;
    cluster: string;
    difficulty: number;
    prerequisite_ids: string[] | null;
  };

  // ── Resolve the recommended deep dive style ──
  // 1. Get the student's thinking style from the diagnostic quiz
  const { data: studentModel } = await supabase
    .from("student_model")
    .select("thinking_style")
    .eq("user_id", session.user.id)
    .limit(1)
    .single();

  const thinkingStyle = studentModel?.thinking_style ?? "analogy";

  // 2. Map archetype to Deep Dive recommended style (Analogy First vs Math First)
  const recommendedStyle: DeepDiveStyle = getRecommendedStyle(thinkingStyle);

  // ── Check if student already has >= 80% checkpoint ──
  const { data: checkpoint } = await supabase
    .from("video_checkpoints")
    .select("percentage_watched")
    .eq("concept_id", conceptId)
    .eq("user_id", session.user.id)
    .gte("percentage_watched", 80)
    .limit(1)
    .single();

  const initiallyUnlocked: boolean = !!checkpoint;

  // ── Fetch highest watch percentage for progress display ──
  const { data: progressData } = await supabase
    .from("video_checkpoints")
    .select("percentage_watched")
    .eq("concept_id", conceptId)
    .eq("user_id", session.user.id)
    .order("percentage_watched", { ascending: false })
    .limit(1)
    .single();

  const watchPercentage: number = progressData?.percentage_watched ?? 0;

  // ── Render ──
  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Top Bar ── */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-4 flex-wrap">
          <Link
            href="/dashboard"
            className="text-sm text-gray-500 hover:text-gray-700 transition font-medium"
          >
            ← Dashboard
          </Link>

          <div className="h-5 w-px bg-gray-300 hidden sm:block" />

          <h1 className="text-lg font-bold text-gray-900 truncate">
            {name}
          </h1>

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
            {cluster}
          </span>

          <DifficultyDots level={difficulty} />
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── Left Column: Video + Viva Gate + Deep Dive Exploration ── */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden p-6">
              <LessonClient
                conceptId={conceptId}
                initiallyUnlocked={initiallyUnlocked}
                recommendedStyle={recommendedStyle}
              />
            </div>
          </div>

          {/* ── Right Column: Info + Progress ── */}
          <div className="lg:col-span-1 space-y-6">
            {/* Concept Info Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                About this concept
              </h2>

              {/* Cluster */}
              <div className="mb-4">
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                  Cluster
                </p>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium bg-gray-100 text-gray-700">
                  {cluster}
                </span>
              </div>

              {/* Difficulty */}
              <div className="mb-4">
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">
                  Difficulty
                </p>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: 5 }, (_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-3 h-3 rounded-full ${
                        i < difficulty
                          ? "bg-blue-600"
                          : "bg-gray-200 border border-gray-300"
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-sm text-gray-500">
                    {difficulty}/5
                  </span>
                </div>
              </div>

              {/* Prerequisites */}
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
                  Prerequisites
                </p>
                {prerequisite_ids && prerequisite_ids.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {prerequisite_ids.map((prereqId: string) => (
                      <Link
                        key={prereqId}
                        href={`/learn/${prereqId}`}
                        className="inline-flex items-center px-3 py-1 rounded-lg text-sm
                                   bg-blue-50 text-blue-700 hover:bg-blue-100 transition font-medium"
                      >
                        {prereqId.replace(/_/g, " ")}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">No prerequisites</p>
                )}
              </div>
            </div>

            {/* Progress Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                Your Progress
              </h2>

              <ProgressBar percentage={watchPercentage} />

              <p className="text-sm text-gray-600 mt-3 font-medium">
                {Math.round(watchPercentage)}% watched
              </p>

              {watchPercentage >= 80 ? (
                <div className="mt-4 flex items-center gap-2 text-green-600">
                  {/* Green checkmark */}
                  <svg
                    className="w-5 h-5"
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
                  <span className="text-sm font-semibold">Viva Unlocked</span>
                </div>
              ) : (
                <p className="mt-4 text-sm text-gray-400">
                  Watch 80% to unlock Viva
                </p>
              )}
            </div>

            {/* Style Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-900 mb-3">
                Recommended Deep Dive
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-lg">
                  {recommendedStyle === 'analogy_first' ? '⭐' : '📐'}
                </span>
                <span className="text-sm font-medium text-gray-700">
                  {recommendedStyle === 'analogy_first' ? 'Real-World Story' : 'Math First'}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Based on your diagnosed learning style. Switch styles anytime directly below the video player.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
