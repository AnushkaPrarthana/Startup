"use client";

import { useState } from "react";
import ConceptVideoPlayer from "@/components/video/ConceptVideoPlayer";
import CheckpointGate from "@/components/video/CheckpointGate";
import ConceptDeepDive from "@/components/deep_dive/ConceptDeepDive";
import { type DeepDiveStyle } from "@/lib/deep_dive/deepDiveRouter";

interface LessonClientProps {
  conceptId: string;
  initiallyUnlocked: boolean;
  /** The recommended deep dive style matching the student's thinking archetype. */
  recommendedStyle: DeepDiveStyle;
}

export default function LessonClient({
  conceptId,
  initiallyUnlocked,
  recommendedStyle,
}: LessonClientProps) {
  const [vivaUnlocked, setVivaUnlocked] = useState(initiallyUnlocked);

  return (
    <div>
      {/* Core Video Player */}
      <ConceptVideoPlayer
        conceptId={conceptId}
        onCheckpointReached={() => setVivaUnlocked(true)}
      />
      
      {/* Socratic Viva Gate */}
      <div className="mt-6">
        <CheckpointGate conceptId={conceptId} initiallyUnlocked={vivaUnlocked}>
          <a href={`/viva/${conceptId}`}>
            <button
              className="w-full bg-blue-600 text-white py-4 rounded-xl
                         text-lg font-semibold hover:bg-blue-700 transition"
            >
              Start Viva Examination →
            </button>
          </a>
        </CheckpointGate>
      </div>

      {/* Interactive Personalized Deep Dive Panel */}
      <ConceptDeepDive
        conceptId={conceptId}
        recommendedStyle={recommendedStyle}
      />
    </div>
  );
}
