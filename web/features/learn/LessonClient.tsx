"use client";

import dynamic from "next/dynamic";
import ConceptVideoPlayer from "@/web/features/video/ConceptVideoPlayer";
import { type DeepDiveStyle } from "@/server/services/deep-dive/deep-dive-router.service";

// The deep-dive panel pulls in mermaid + react-markdown + katex (a large
// bundle). Lazy-load it so the video paints first and this hydrates after,
// off the critical path.
const ConceptDeepDive = dynamic(
  () => import("@/web/features/deep-dive/ConceptDeepDive"),
  {
    ssr: false,
    loading: () => (
      <div className="mt-6 text-caption text-muted-foreground">
        Loading deep dive…
      </div>
    ),
  }
);

interface LessonClientProps {
  conceptId: string;
  /** The recommended deep dive style matching the student's thinking archetype. */
  recommendedStyle: DeepDiveStyle;
}

/**
 * LessonClient
 * ------------
 * A lesson is a video + a personalized deep-dive panel. There is NO per-video
 * viva — the course has exactly three cumulative module vivas (after Modules 2,
 * 4, 5), reached from the dashboard. The video still records watch progress so
 * the dashboard can show completion.
 */
export default function LessonClient({
  conceptId,
  recommendedStyle,
}: LessonClientProps) {
  return (
    <div>
      {/* Core Video Player */}
      <ConceptVideoPlayer conceptId={conceptId} onCheckpointReached={() => {}} />

      {/* Interactive Personalized Deep Dive Panel */}
      <ConceptDeepDive conceptId={conceptId} recommendedStyle={recommendedStyle} />
    </div>
  );
}
