// app/dashboard/page.tsx
// Server component — Student dashboard

import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Code2,
  Eye,
  Link2,
  Network,
  PartyPopper,
  type LucideIcon,
} from "lucide-react";
import LogoutButton from "@/web/features/auth/LogoutButton";
import LearningPath from "@/web/features/dashboard/LearningPath";
import { getAllConceptMetas } from "@/server/services/content/concept-loader.service";
import { ThemeToggle } from "@/web/components/ui/theme-toggle";
import { cn } from "@/packages/utils/cn";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/web/components/ui/card";
import { Alert, AlertDescription } from "@/web/components/ui/alert";
import { Badge } from "@/web/components/ui/badge";
import { Button } from "@/web/components/ui/button";
import { StatCard } from "@/web/components/ui/stat-card";
import { ProgressBar } from "@/web/components/ui/progress-bar";
import { MasteryBadge } from "@/web/components/ui/mastery-badge";
import { ScoreRing } from "@/web/components/ui/score-ring";
import { EmptyState } from "@/web/components/ui/empty-state";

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

const THINKING_STYLE_MAP: Record<string, { label: string; icon: LucideIcon }> = {
  analogy: { label: "Analogy Thinker", icon: Link2 },
  math: { label: "Mathematical Thinker", icon: Calculator },
  systems: { label: "Systems Thinker", icon: Network },
  code: { label: "Code-First Thinker", icon: Code2 },
  visual: { label: "Visual Thinker", icon: Eye },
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
  searchParams: Promise<{ start?: string }>;
}

// ─── Server Page Component ──────────────────────────────────────────────────

export default async function DashboardPage({ searchParams }: PageProps) {
  const { start: startParam } = await searchParams;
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

  // ── Recommended starting module from the diagnostic ──
  // Prefer the ?start= param (fresh from the results page), then the persisted
  // value if that column exists, else the very beginning of the curriculum.
  let dbStartingModule: string | null = null;
  {
    const { data: startRow } = await supabase
      .from("student_model")
      .select("starting_module")
      .eq("user_id", userId)
      .not("starting_module", "is", null)
      .limit(1)
      .maybeSingle();
    dbStartingModule =
      (startRow as { starting_module?: string } | null)?.starting_module ??
      null;
  }
  const recommendedPart = startParam ?? dbStartingModule ?? "module_1_part_a";

  // Concepts come from JSON (the `concepts` DB table is empty in this
  // deployment). Everything the dashboard renders — mastery map, stats,
  // next-action — is derived from this list joined with the user's rows.
  const concepts = getAllConceptMetas() as ConceptRow[];

  // ── Fetch all per-user data in parallel ──
  const [
    { data: studentModelData },
    { data: recentSessionsData },
    { data: reviewDueData },
    { count: totalVivasCount },
  ] = await Promise.all([
    // Query A: Student model records
    supabase
      .from("student_model")
      .select("concept_id, mastery_probability, thinking_style, viva_count, review_due_at")
      .eq("user_id", userId),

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
  const recentSessions = (recentSessionsData ?? []) as VivaSessionRow[];
  const reviewDue = (reviewDueData ?? []) as Pick<StudentModelRow, "concept_id" | "mastery_probability" | "review_due_at">[];
  const vivasCompleted = totalVivasCount ?? 0;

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
  const thinkingStyleConfig = latestThinkingStyle
    ? THINKING_STYLE_MAP[latestThinkingStyle]
    : null;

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
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-8 sm:px-6 lg:px-8">
          <div>
            <h1 className="text-h2 font-heading text-foreground">Welcome back</h1>
            <p className="mt-1 text-caption text-muted-foreground">{dateString}</p>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* ── Your Learning Path (personalized from the diagnostic) ── */}
        <LearningPath
          recommendedPart={recommendedPart}
          autoScroll={Boolean(startParam)}
        />

        {/* ── Stats Strip ── */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Concepts Mastered"
            value={masteredConcepts}
            unit={totalConcepts > 0 ? `/${totalConcepts}` : undefined}
            progress={
              totalConcepts > 0
                ? Math.round((masteredConcepts / totalConcepts) * 100)
                : undefined
            }
            tone="primary"
          />
          <StatCard
            label="Average Mastery"
            value={Math.round(averageMastery * 100)}
            unit="%"
            progress={Math.round(averageMastery * 100)}
            tone="success"
          />
          <StatCard
            label="Vivas Completed"
            value={vivasCompleted}
          />
          <StatCard
            label="Due for Review"
            value={conceptsDueForReview}
            emphasize={conceptsDueForReview > 0}
          />
        </div>

        {/* ── Review Alert Banner ── */}
        {conceptsDueForReview > 0 && (
          <Alert variant="warning">
            <AlertTriangle />
            <AlertDescription>
              <p className="font-medium text-foreground">
                You have {conceptsDueForReview} concept
                {conceptsDueForReview > 1 ? "s" : ""} due for review. Reviewing
                now prevents forgetting.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {reviewDue.slice(0, 8).map((item) => {
                  const conceptName =
                    conceptMap.get(item.concept_id)?.name ??
                    item.concept_id.replace(/_/g, " ");
                  return (
                    <Badge
                      key={item.concept_id}
                      variant="warning"
                      render={<Link href={`/viva/${item.concept_id}`} />}
                    >
                      {conceptName}
                    </Badge>
                  );
                })}
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* ── Two Column Layout ── */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* ── Left Column ── */}
          <div className="space-y-8 lg:col-span-2">
            {/* Mastery Map */}
            <Card>
              <CardHeader>
                <CardTitle>Mastery Map</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {concepts.map((concept) => {
                    const mastery = masteryMap.get(concept.concept_id) ?? 0;
                    const masteryPct = Math.round(mastery * 100);
                    const isMastered = mastery > 0.8;
                    const isStarted = masteryMap.has(concept.concept_id);

                    return (
                      <Link
                        key={concept.concept_id}
                        href={`/learn/${concept.concept_id}`}
                        className={cn(
                          "group rounded-md border p-3 transition-colors hover:border-primary/40",
                          isMastered
                            ? "border-success/30 bg-success/5"
                            : isStarted
                              ? "border-primary/30 bg-primary/5"
                              : "border-border bg-muted/30"
                        )}
                      >
                        <p className="truncate text-subtitle font-medium text-foreground group-hover:text-primary">
                          {concept.name}
                        </p>
                        <ProgressBar
                          value={masteryPct}
                          caption={`${masteryPct}%`}
                          tone={isMastered ? "success" : "primary"}
                          className="mt-2"
                        />
                        <span className="mt-1 block text-caption text-muted-foreground">
                          {concept.cluster}
                        </span>
                      </Link>
                    );
                  })}
                  {concepts.length === 0 && (
                    <EmptyState
                      className="col-span-full"
                      title="No concepts found"
                      description="Check back soon."
                    />
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Recent Viva Sessions */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Viva Sessions</CardTitle>
              </CardHeader>
              <CardContent>
                {recentSessions.length > 0 ? (
                  <div className="space-y-3">
                    {recentSessions.map((vivaSession) => {
                      const conceptName =
                        conceptMap.get(vivaSession.concept_id)?.name ??
                        vivaSession.concept_id.replace(/_/g, " ");
                      const score = vivaSession.final_score ?? 0;
                      const depth =
                        vivaSession.score_details?.understanding_depth ??
                        "surface";

                      // Module vivas (e.g. module_2_viva) have no lesson page —
                      // link back to the viva; regular concepts go to the lesson.
                      const href = /_viva$/.test(vivaSession.concept_id)
                        ? `/viva/${vivaSession.concept_id}`
                        : `/learn/${vivaSession.concept_id}`;

                      return (
                        <Link
                          key={vivaSession.id}
                          href={href}
                          className="group flex items-center justify-between rounded-md border border-border p-4 transition-colors hover:bg-muted/50"
                        >
                          <div className="flex min-w-0 items-center gap-4">
                            <ScoreRing score={score} />
                            <div className="min-w-0">
                              <p className="truncate text-subtitle font-medium text-foreground group-hover:text-primary">
                                {conceptName}
                              </p>
                              <p className="mt-0.5 text-caption text-muted-foreground">
                                {formatDate(vivaSession.completed_at)}
                              </p>
                            </div>
                          </div>
                          <MasteryBadge depth={depth} />
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    title="No Viva sessions yet"
                    description="Start learning to take your first Viva!"
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* ── Right Column ── */}
          <div className="space-y-6 lg:col-span-1">
            {/* Next Action Card */}
            <Card>
              <CardHeader>
                <CardTitle>What to do next</CardTitle>
              </CardHeader>
              <CardContent>
                {nextAction ? (
                  <div className="space-y-3">
                    <div>
                      <p className="text-subtitle font-medium text-foreground">
                        {nextAction.name}
                      </p>
                      <p className="mt-1 text-caption text-muted-foreground">
                        {nextAction.cluster} · Difficulty {nextAction.difficulty}/5
                      </p>
                      <ProgressBar
                        value={Math.round(nextAction.mastery * 100)}
                        caption={`${Math.round(nextAction.mastery * 100)}%`}
                        className="mt-2"
                      />
                    </div>
                    <Button
                      className="w-full"
                      size="lg"
                      nativeButton={false}
                      render={<Link href={`/learn/${nextAction.concept_id}`} />}
                    >
                      Start Learning →
                    </Button>
                  </div>
                ) : (
                  <EmptyState
                    icon={PartyPopper}
                    title="All concepts mastered!"
                  />
                )}
              </CardContent>
            </Card>

            {/* Due for Review */}
            <Card>
              <CardHeader>
                <CardTitle>Due for Review</CardTitle>
              </CardHeader>
              <CardContent>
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
                          className="group flex items-center justify-between rounded-md border border-border p-3 transition-colors hover:bg-muted/50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-subtitle font-medium text-foreground group-hover:text-primary">
                              {conceptName}
                            </p>
                            <p className="mt-0.5 text-caption text-destructive">
                              {overdueDays === 0
                                ? "Due today"
                                : `${overdueDays} day${overdueDays > 1 ? "s" : ""} overdue`}
                            </p>
                          </div>
                          <span className="flex-shrink-0 text-caption font-medium text-primary">
                            Review →
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No reviews due"
                    className="py-4"
                  />
                )}
              </CardContent>
            </Card>

            {/* Thinking Style Card */}
            <Card>
              <CardHeader>
                <CardTitle>Your Thinking Style</CardTitle>
              </CardHeader>
              <CardContent>
                {thinkingStyleConfig ? (
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-full bg-accent/40 text-accent-foreground">
                      <thinkingStyleConfig.icon className="size-5" />
                    </div>
                    <div>
                      <p className="text-subtitle font-medium text-foreground">
                        {thinkingStyleConfig.label}
                      </p>
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        Detected from your Viva responses
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-caption text-muted-foreground">
                    Not yet determined — complete a Viva to find out
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
