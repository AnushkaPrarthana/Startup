// app/dashboard/page.tsx
// Server component — Student dashboard

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/dashboard/LogoutButton";

// ─── Types ──────────────────────────────────────────────────────────────────

interface StudentModelRow {
  concept_id: string;
  mastery_probability: number;
  thinking_style: string | null;
  viva_count: number;
  review_due_at: string | null;
}

interface ConceptRow {
  concept_id: string;
  name: string;
  cluster: string;
  difficulty: number;
  prerequisite_ids: string[] | null;
}

interface VivaSessionRow {
  id: string;
  concept_id: string;
  final_score: number | null;
  score_details: {
    understanding_depth?: string;
    mastery_score?: number;
  } | null;
  completed_at: string;
  status: string;
}

// ─── Thinking Style Display Config ──────────────────────────────────────────

const THINKING_STYLE_MAP: Record<string, string> = {
  analogy: "Analogy Thinker 🔗",
  math: "Mathematical Thinker 📐",
  systems: "Systems Thinker 🏗️",
  code: "Code-First Thinker 💻",
  visual: "Visual Thinker 👁️",
};

// ─── Understanding Depth Badge Config ───────────────────────────────────────

const DEPTH_BADGE: Record<string, { label: string; classes: string }> = {
  wrong: { label: "Needs Review", classes: "bg-red-50 text-red-600" },
  surface: { label: "Surface", classes: "bg-amber-50 text-amber-600" },
  conceptual: { label: "Conceptual", classes: "bg-blue-50 text-blue-600" },
  principled: { label: "Principled", classes: "bg-green-50 text-green-600" },
};

// ─── Helper: format relative date ──────────────────────────────────────────

function daysOverdue(reviewDueAt: string): number {
  const due = new Date(reviewDueAt);
  const now = new Date();
  return Math.max(0, Math.floor((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)));
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ─── Page Props ─────────────────────────────────────────────────────────────

interface PageProps {
  params: Record<string, never>;
}

// ─── Server Page Component ──────────────────────────────────────────────────

export default async function DashboardPage(_props: PageProps) {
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

  const userId = session.user.id;

  // ── Fetch all data in parallel ──
  const [
    { data: studentModelData },
    { data: conceptsData },
    { data: recentSessionsData },
    { data: reviewDueData },
    { data: totalVivasData },
  ] = await Promise.all([
    // Query A: Student model records
    supabase
      .from("student_model")
      .select("concept_id, mastery_probability, thinking_style, viva_count, review_due_at")
      .eq("user_id", userId),

    // Query B: All concepts
    supabase
      .from("concepts")
      .select("concept_id, name, cluster, difficulty, prerequisite_ids"),

    // Query C: Recent completed viva sessions (last 5)
    supabase
      .from("viva_sessions")
      .select("id, concept_id, final_score, score_details, completed_at, status")
      .eq("student_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(5),

    // Query D: Concepts due for spaced repetition review
    supabase
      .from("student_model")
      .select("concept_id, mastery_probability, review_due_at")
      .eq("user_id", userId)
      .lte("review_due_at", new Date().toISOString())
      .order("review_due_at", { ascending: true }),

    // Query E: Total completed vivas count
    supabase
      .from("viva_sessions")
      .select("id", { count: "exact", head: true })
      .eq("student_id", userId)
      .eq("status", "completed"),
  ]);

  const studentModel = (studentModelData ?? []) as StudentModelRow[];
  const concepts = (conceptsData ?? []) as ConceptRow[];
  const recentSessions = (recentSessionsData ?? []) as VivaSessionRow[];
  const reviewDue = (reviewDueData ?? []) as Pick<StudentModelRow, "concept_id" | "mastery_probability" | "review_due_at">[];
  const vivasCompleted = totalVivasData?.length ?? 0;

  // ── Build concept lookup for name resolution ──
  const conceptMap = new Map<string, ConceptRow>();
  for (const c of concepts) {
    conceptMap.set(c.concept_id, c);
  }

  // ── Calculate stats ──
  const totalConcepts = concepts.length;
  const masteredConcepts = studentModel.filter(
    (m) => m.mastery_probability > 0.8
  ).length;
  const averageMastery =
    studentModel.length > 0
      ? studentModel.reduce((sum, m) => sum + m.mastery_probability, 0) /
        studentModel.length
      : 0;
  const conceptsDueForReview = reviewDue.length;

  // ── Find next action: concept with lowest mastery where prerequisites are met ──
  const masteryMap = new Map<string, number>();
  for (const m of studentModel) {
    masteryMap.set(m.concept_id, m.mastery_probability);
  }

  function prerequisitesMet(concept: ConceptRow): boolean {
    if (!concept.prerequisite_ids || concept.prerequisite_ids.length === 0) {
      return true;
    }
    return concept.prerequisite_ids.every((prereqId) => {
      const mastery = masteryMap.get(prereqId);
      // Met if mastery > 0.5 OR if the prereq hasn't been started yet
      return mastery === undefined || mastery > 0.5;
    });
  }

  const eligibleConcepts = concepts
    .filter((c) => prerequisitesMet(c))
    .map((c) => ({
      ...c,
      mastery: masteryMap.get(c.concept_id) ?? 0,
    }))
    .sort((a, b) => a.mastery - b.mastery);

  const nextAction = eligibleConcepts.length > 0 ? eligibleConcepts[0] : null;

  // ── Detect thinking style from latest student_model record ──
  const latestThinkingStyle =
    studentModel.find((m) => m.thinking_style)?.thinking_style ?? null;

  // ── Current date ──
  const now = new Date();
  const dateString = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // ── Render ──
  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Welcome back</h1>
            <p className="text-sm text-gray-500 mt-1">{dateString}</p>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* ── Stats Strip ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Concepts Mastered */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Concepts Mastered
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-2">
              {masteredConcepts}
              <span className="text-lg font-normal text-gray-400">
                /{totalConcepts}
              </span>
            </p>
            {totalConcepts > 0 && (
              <div className="mt-3 w-full bg-gray-100 rounded-full h-1.5">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{
                    width: `${Math.round((masteredConcepts / totalConcepts) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>

          {/* Card 2: Average Mastery */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Average Mastery
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-2">
              {Math.round(averageMastery * 100)}
              <span className="text-lg font-normal text-gray-400">%</span>
            </p>
            <div className="mt-3 w-full bg-gray-100 rounded-full h-1.5">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.round(averageMastery * 100)}%` }}
              />
            </div>
          </div>

          {/* Card 3: Vivas Completed */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Vivas Completed
            </p>
            <p className="text-3xl font-bold text-gray-900 mt-2">
              {vivasCompleted}
            </p>
            <p className="text-xs text-gray-400 mt-3">
              Oral examinations taken
            </p>
          </div>

          {/* Card 4: Due for Review */}
          <div
            className={`bg-white rounded-xl shadow-sm p-6 border ${
              conceptsDueForReview > 0
                ? "border-red-200 bg-red-50/30"
                : "border-gray-100"
            }`}
          >
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Due for Review
            </p>
            <p
              className={`text-3xl font-bold mt-2 ${
                conceptsDueForReview > 0 ? "text-red-600" : "text-gray-900"
              }`}
            >
              {conceptsDueForReview}
            </p>
            <p className="text-xs text-gray-400 mt-3">
              {conceptsDueForReview > 0
                ? "Spaced repetition overdue"
                : "All caught up!"}
            </p>
          </div>
        </div>

        {/* ── Review Alert Banner ── */}
        {conceptsDueForReview > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
            <div className="flex items-start gap-3">
              <svg
                className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
                />
              </svg>
              <div>
                <p className="text-sm font-semibold text-amber-800">
                  You have {conceptsDueForReview} concept
                  {conceptsDueForReview > 1 ? "s" : ""} due for review.
                  Reviewing now prevents forgetting.
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {reviewDue.slice(0, 8).map((item) => {
                    const conceptName =
                      conceptMap.get(item.concept_id)?.name ??
                      item.concept_id.replace(/_/g, " ");
                    return (
                      <Link
                        key={item.concept_id}
                        href={`/viva/${item.concept_id}`}
                        className="inline-flex items-center px-3 py-1 rounded-lg text-sm
                                   bg-amber-100 text-amber-800 hover:bg-amber-200 transition font-medium"
                      >
                        {conceptName}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Two Column Layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── Left Column ── */}
          <div className="lg:col-span-2 space-y-8">
            {/* Mastery Map */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                Mastery Map
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {concepts.map((concept) => {
                  const mastery = masteryMap.get(concept.concept_id) ?? 0;
                  const masteryPct = Math.round(mastery * 100);
                  const isMastered = mastery > 0.8;
                  const isStarted = masteryMap.has(concept.concept_id);

                  return (
                    <Link
                      key={concept.concept_id}
                      href={`/learn/${concept.concept_id}`}
                      className={`group relative rounded-lg p-3 border transition-all hover:shadow-md ${
                        isMastered
                          ? "border-green-200 bg-green-50/50"
                          : isStarted
                            ? "border-blue-200 bg-blue-50/30"
                            : "border-gray-200 bg-gray-50/50"
                      }`}
                    >
                      <p className="text-sm font-medium text-gray-800 truncate group-hover:text-blue-700 transition">
                        {concept.name}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isMastered ? "bg-green-500" : "bg-blue-500"
                            }`}
                            style={{ width: `${masteryPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-500 font-medium">
                          {masteryPct}%
                        </span>
                      </div>
                      <span className="text-xs text-gray-400 mt-1 block">
                        {concept.cluster}
                      </span>
                    </Link>
                  );
                })}
                {concepts.length === 0 && (
                  <p className="text-sm text-gray-400 col-span-full py-8 text-center">
                    No concepts found. Check back soon.
                  </p>
                )}
              </div>
            </div>

            {/* Recent Viva Sessions */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                Recent Viva Sessions
              </h2>
              {recentSessions.length > 0 ? (
                <div className="space-y-3">
                  {recentSessions.map((vivaSession) => {
                    const conceptName =
                      conceptMap.get(vivaSession.concept_id)?.name ??
                      vivaSession.concept_id.replace(/_/g, " ");
                    const score = vivaSession.final_score ?? 0;
                    const depth =
                      vivaSession.score_details?.understanding_depth ?? "surface";
                    const depthBadge =
                      DEPTH_BADGE[depth] ?? DEPTH_BADGE["surface"];

                    return (
                      <Link
                        key={vivaSession.id}
                        href={`/learn/${vivaSession.concept_id}`}
                        className="flex items-center justify-between p-4 rounded-lg border border-gray-100
                                   hover:bg-gray-50 transition group"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          {/* Score circle */}
                          <div
                            className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-sm ${
                              score >= 80
                                ? "bg-green-50 text-green-700"
                                : score >= 50
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-red-50 text-red-600"
                            }`}
                          >
                            {score}%
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate group-hover:text-blue-700 transition">
                              {conceptName}
                            </p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {formatDate(vivaSession.completed_at)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${depthBadge.classes}`}
                        >
                          {depthBadge.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-sm text-gray-400">
                    No Viva sessions yet. Start learning to take your first Viva!
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ── Right Column ── */}
          <div className="lg:col-span-1 space-y-6">
            {/* Next Action Card */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                What to do next
              </h2>
              {nextAction ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium text-gray-800">
                      {nextAction.name}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {nextAction.cluster} · Difficulty {nextAction.difficulty}/5
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{
                            width: `${Math.round(nextAction.mastery * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">
                        {Math.round(nextAction.mastery * 100)}%
                      </span>
                    </div>
                  </div>
                  <Link
                    href={`/learn/${nextAction.concept_id}`}
                    className="block w-full text-center px-4 py-3 bg-blue-600 text-white
                               rounded-xl text-sm font-semibold hover:bg-blue-700 transition"
                  >
                    Start Learning →
                  </Link>
                </div>
              ) : (
                <p className="text-sm text-gray-400">
                  All concepts mastered! 🎉
                </p>
              )}
            </div>

            {/* Due for Review */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                Due for Review
              </h2>
              {reviewDue.length > 0 ? (
                <div className="space-y-3">
                  {reviewDue.slice(0, 5).map((item) => {
                    const conceptName =
                      conceptMap.get(item.concept_id)?.name ??
                      item.concept_id.replace(/_/g, " ");
                    const overdueDays = item.review_due_at
                      ? daysOverdue(item.review_due_at)
                      : 0;

                    return (
                      <Link
                        key={item.concept_id}
                        href={`/viva/${item.concept_id}`}
                        className="flex items-center justify-between p-3 rounded-lg border border-gray-100
                                   hover:bg-gray-50 transition group"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate group-hover:text-blue-700 transition">
                            {conceptName}
                          </p>
                          <p className="text-xs text-red-500 mt-0.5">
                            {overdueDays === 0
                              ? "Due today"
                              : `${overdueDays} day${overdueDays > 1 ? "s" : ""} overdue`}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-blue-600 flex-shrink-0">
                          Review →
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4">
                  <p className="text-sm text-gray-400">No reviews due ✓</p>
                </div>
              )}
            </div>

            {/* Thinking Style Card */}
            <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <h2 className="text-base font-semibold text-gray-900 mb-3">
                Your Thinking Style
              </h2>
              {latestThinkingStyle ? (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-lg">
                    {THINKING_STYLE_MAP[latestThinkingStyle]?.slice(-2) ?? "🧠"}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">
                      {THINKING_STYLE_MAP[latestThinkingStyle] ??
                        latestThinkingStyle}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Detected from your Viva responses
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-400">
                  Not yet determined — complete a Viva to find out
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
