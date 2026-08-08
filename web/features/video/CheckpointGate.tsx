"use client";

import React, { useState, useEffect } from "react";
import { Lock } from "lucide-react";

interface CheckpointGateProps {
  conceptId: string;
  children: React.ReactNode;
  initiallyUnlocked?: boolean;
}

/**
 * CheckpointGate
 * ---------------
 * Wraps content (typically the Viva section) behind a lock that
 * only opens once the student has watched >= 80% of the concept video.
 */
export default function CheckpointGate({
  conceptId,
  children,
  initiallyUnlocked = false,
}: CheckpointGateProps) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(initiallyUnlocked);
  const [checking, setChecking] = useState<boolean>(!initiallyUnlocked);

  // ── Sync with the prop ──
  // The parent (LessonClient) flips `initiallyUnlocked` to true the moment the
  // video reports >= 80% watched. Because useState only seeds from a prop on
  // mount, we need this effect so the gate opens in real time instead of
  // waiting for a page refresh.
  useEffect(() => {
    if (initiallyUnlocked) {
      setIsUnlocked(true);
      setChecking(false);
    }
  }, [initiallyUnlocked]);

  // Check unlock status on mount
  useEffect(() => {
    if (initiallyUnlocked) return;

    async function checkStatus() {
      try {
        const res = await fetch(
          `/api/video/checkpoint?conceptId=${encodeURIComponent(conceptId)}`
        );
        const data = await res.json();

        if (data.vivaUnlocked) {
          setIsUnlocked(true);
        }
      } catch (err) {
        console.error("CheckpointGate status check error:", err);
      } finally {
        setChecking(false);
      }
    }

    checkStatus();
  }, [conceptId, initiallyUnlocked]);

  /**
   * Programmatically unlock the gate.
   * Called by ConceptVideoPlayer's onCheckpointReached callback.
   */
  function unlockGate() {
    setIsUnlocked(true);
  }

  // ── Loading state ──
  if (checking) {
    return (
      <div className="flex w-full items-center justify-center py-12">
        <div className="animate-pulse text-caption text-neutral-400">
          Checking progress...
        </div>
      </div>
    );
  }

  // ── Unlocked: render children (fade in for instant, smooth feedback) ──
  if (isUnlocked) {
    return (
      <div className="motion-safe:animate-[gateReveal_0.4s_ease-out]">
        <style>{`
          @keyframes gateReveal {
            from { opacity: 0; transform: translateY(6px); }
            to   { opacity: 1; transform: translateY(0); }
          }
        `}</style>
        {children}
      </div>
    );
  }

  // ── Locked overlay ──
  return (
    <div className="relative w-full">
      {/* Blurred/greyed children behind the overlay */}
      <div className="pointer-events-none blur-sm select-none opacity-20">
        {children}
      </div>

      {/* Lock overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-lg bg-neutral-900/80 backdrop-blur-sm">
        <Lock className="mb-4 size-12 text-neutral-400" strokeWidth={1.5} />

        <p className="text-title font-medium text-neutral-300">
          Complete the video to unlock your Viva
        </p>
        <p className="mt-2 text-caption text-neutral-500">
          Watch at least 80% of the concept video to continue
        </p>
      </div>
    </div>
  );
}

// Named export so parent components can call unlockGate imperatively
export { CheckpointGate };
