// app/learn/[conceptId]/page.tsx
// Server component — lesson page for a single concept
// Fetches the student's diagnosed thinking style to resolve the recommended Deep Dive style.

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, SearchX, Sparkles, Calculator } from "lucide-react";
import LessonClient from "@/web/features/learn/LessonClient";
import { getRecommendedStyle, type DeepDiveStyle } from "@/server/services/deep-dive/deep-dive-router.service";
import { getConceptMetaFromContent, type ConceptMeta } from "@/server/services/content/concept-loader.service";
import { ThemeToggle } from "@/web/components/ui/theme-toggle";
import { Button } from "@/web/components/ui/button";
import { Badge } from "@/web/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/web/components/ui/card";
import { DifficultyDots } from "@/web/components/ui/difficulty-dots";
import { ProgressBar } from "@/web/components/ui/progress-bar";
import { EmptyState } from "@/web/components/ui/empty-state";

// ─── Page Props ─────────────────────────────────────────────────────────────

interface PageProps {
  params: { conceptId: string };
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
  // Concepts are authored in JSON (the `concepts` DB table is empty in this
  // deployment), so resolve from content first — that's a synchronous, zero
  // round-trip lookup. Only fall back to the DB table if JSON has no entry.
  let concept: ConceptMeta | null = getConceptMetaFromContent(conceptId);

  if (!concept) {
    const { data: dbConcept } = await supabase
      .from("concepts")
      .select("name, cluster, difficulty, prerequisite_ids")
      .eq("concept_id", conceptId)
      .limit(1)
      .maybeSingle();

    if (dbConcept) {
      concept = {
        name: (dbConcept as { name: string }).name,
        cluster: (dbConcept as { cluster: string }).cluster,
        difficulty: (dbConcept as { difficulty: number }).difficulty,
        prerequisite_ids:
          (dbConcept as { prerequisite_ids: string[] | null })
            .prerequisite_ids ?? [],
      };
    }
  }

  if (!concept) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <EmptyState
          icon={SearchX}
          title="Concept not found"
          description={`The concept "${conceptId}" does not exist.`}
        >
          <Button
            variant="link"
            className="mt-2"
            nativeButton={false}
            render={<Link href="/dashboard" />}
          >
            ← Back to Dashboard
          </Button>
        </EmptyState>
      </div>
    );
  }

  const { name, cluster, difficulty, prerequisite_ids } = concept;

  // ── Fetch the two independent per-user reads in parallel ──
  //   1. thinking style (for the recommended deep-dive lens)
  //   2. highest watch % (one query yields BOTH the unlock flag and the
  //      progress bar — no need for a separate >=80 query)
  const [studentRes, progressRes] = await Promise.all([
    supabase
      .from("student_model")
      .select("thinking_style")
      .eq("user_id", session.user.id)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("video_checkpoints")
      .select("percentage_watched")
      .eq("concept_id", conceptId)
      .eq("user_id", session.user.id)
      .order("percentage_watched", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const thinkingStyle = studentRes.data?.thinking_style ?? "analogy";
  const recommendedStyle: DeepDiveStyle = getRecommendedStyle(thinkingStyle);

  const watchPercentage: number = progressRes.data?.percentage_watched ?? 0;

  // ── Render ──
  return (
    <div className="min-h-screen bg-background">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-10 border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            className="text-caption font-medium text-muted-foreground transition hover:text-foreground"
          >
            ← Dashboard
          </Link>

          <div className="hidden h-5 w-px bg-border sm:block" />

          <h1 className="truncate text-title font-heading text-foreground">
            {name}
          </h1>

          <Badge variant="secondary">{cluster}</Badge>

          <DifficultyDots level={difficulty} />

          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* ── Left Column: Video + Viva Gate + Deep Dive Exploration ── */}
          <div className="space-y-6 lg:col-span-2">
            <Card className="p-6">
              <LessonClient
                conceptId={conceptId}
                recommendedStyle={recommendedStyle}
              />
            </Card>
          </div>

          {/* ── Right Column: Info + Progress ── */}
          <div className="space-y-6 lg:col-span-1">
            {/* Concept Info Card */}
            <Card>
              <CardHeader>
                <CardTitle>About this concept</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Cluster */}
                <div>
                  <p className="mb-1 text-label uppercase tracking-wide text-muted-foreground">
                    Cluster
                  </p>
                  <Badge variant="secondary">{cluster}</Badge>
                </div>

                {/* Difficulty */}
                <div>
                  <p className="mb-1 text-label uppercase tracking-wide text-muted-foreground">
                    Difficulty
                  </p>
                  <div className="flex items-center gap-1.5">
                    <DifficultyDots level={difficulty} size="md" />
                    <span className="ml-2 text-caption text-muted-foreground">
                      {difficulty}/5
                    </span>
                  </div>
                </div>

                {/* Prerequisites */}
                <div>
                  <p className="mb-2 text-label uppercase tracking-wide text-muted-foreground">
                    Prerequisites
                  </p>
                  {prerequisite_ids && prerequisite_ids.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {prerequisite_ids.map((prereqId: string) => (
                        <Badge
                          key={prereqId}
                          variant="secondary"
                          render={<Link href={`/learn/${prereqId}`} />}
                        >
                          {prereqId.replace(/_/g, " ")}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-caption text-muted-foreground">
                      No prerequisites
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Progress Card */}
            <Card>
              <CardHeader>
                <CardTitle>Your Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <ProgressBar
                  value={watchPercentage}
                  caption={`${Math.round(watchPercentage)}%`}
                />
                <p className="mt-3 text-caption font-medium text-muted-foreground">
                  {Math.round(watchPercentage)}% watched
                </p>

                {watchPercentage >= 80 ? (
                  <div className="mt-4 flex items-center gap-2 text-success">
                    <CheckCircle2 className="size-5" />
                    <span className="text-caption font-semibold">Lesson Complete</span>
                  </div>
                ) : (
                  <p className="mt-4 text-caption text-muted-foreground">
                    Watch 80% to mark this lesson complete
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Style Card */}
            <Card>
              <CardHeader>
                <CardTitle>Recommended Deep Dive</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  {recommendedStyle === "analogy_first" ? (
                    <Sparkles className="size-4 text-accent-600" />
                  ) : (
                    <Calculator className="size-4 text-accent-600" />
                  )}
                  <span className="text-subtitle font-medium text-foreground">
                    {recommendedStyle === "analogy_first"
                      ? "Real-World Story"
                      : "Math First"}
                  </span>
                </div>
                <p className="mt-2 text-caption text-muted-foreground">
                  Based on your diagnosed learning style. Switch styles anytime directly below the video player.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
