// app/viva/[conceptId]/page.tsx
// Server component — Viva examination page

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import VivaPageClient from "@/web/features/viva/VivaPageClient";
import { isModuleViva } from "@/server/services/viva/module-viva.service";
import { loadConceptData } from "@/server/services/viva/question-loader.service";

// ─── Page Props ─────────────────────────────────────────────────────────────

interface PageProps {
  params: { conceptId: string };
}

// ─── Server Page Component ──────────────────────────────────────────────────

export default async function VivaPage({ params }: PageProps) {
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

  // ── Checkpoint guard: must have watched >= 80% ──
  //   Module-level vivas (e.g. module_2_viva) are cumulative exams not tied to
  //   a single video, so they skip the per-video checkpoint gate.
  const moduleViva = isModuleViva(conceptId);

  if (!moduleViva) {
    const { data: checkpoint } = await supabase
      .from("video_checkpoints")
      .select("percentage_watched")
      .eq("concept_id", conceptId)
      .eq("user_id", session.user.id)
      .gte("percentage_watched", 80)
      .limit(1)
      .single();

    if (!checkpoint) {
      redirect(`/learn/${conceptId}`);
    }
  }

  // ── Fetch concept name for display ──
  //   The `concepts` DB table is empty in this deployment, so resolve the name
  //   from the concept JSON file (module vivas + authored concepts) first.
  const conceptData = await loadConceptData(conceptId);
  let conceptName: string =
    conceptData?.name ?? conceptId.replace(/_/g, " ");

  if (!conceptData) {
    const { data: concept } = await supabase
      .from("concepts")
      .select("name")
      .eq("concept_id", conceptId)
      .limit(1)
      .single();
    conceptName = (concept as { name: string } | null)?.name ?? conceptName;
  }

  // ── Get student thinking style ──
  const { data: studentModel } = await supabase
    .from("student_model")
    .select("thinking_style")
    .eq("user_id", session.user.id)
    .limit(1)
    .single();

  const thinkingStyle: string =
    (studentModel as { thinking_style: string | null } | null)?.thinking_style
    ?? "analogy";

  // ── Render ──
  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center gap-4">
            <Link
              href={`/learn/${conceptId}`}
              className="text-sm text-gray-500 hover:text-gray-700 transition font-medium"
            >
              ← Back to Lesson
            </Link>
            <div className="h-5 w-px bg-gray-300 hidden sm:block" />
            <div>
              <h1 className="text-lg font-bold text-gray-900">
                Viva: {conceptName}
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Speak your answers. Take your time. Think out loud.
              </p>
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-2">
            This session is recorded for your Proof of Intuition
          </p>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── Left / Center: Viva Client ── */}
          <div className="lg:col-span-2">
            <VivaPageClient
              conceptId={conceptId}
              userId={session.user.id}
              thinkingStyle={thinkingStyle}
            />
          </div>

          {/* ── Right Sidebar: Tips (desktop only) ── */}
          <div className="hidden lg:block lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sticky top-24">
              <h2 className="text-base font-semibold text-gray-900 mb-4">
                How this works
              </h2>
              <ul className="space-y-3">
                {[
                  "Tap the microphone, speak your answer, tap again to stop",
                  "There are no wrong attempts — only deeper questions",
                  "The AI will never give you the answer directly",
                  "If you get stuck, a coding challenge will help",
                  "You can type instead if audio isn't working",
                ].map((tip, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-sm text-gray-600 leading-relaxed">
                      {tip}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
