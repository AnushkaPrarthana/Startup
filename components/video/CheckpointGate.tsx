"use client";

import React, { useState, useEffect } from "react";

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
      <div className="w-full py-12 flex items-center justify-center">
        <div className="text-gray-400 text-sm animate-pulse">
          Checking progress...
        </div>
      </div>
    );
  }

  // ── Unlocked: render children ──
  if (isUnlocked) {
    return <>{children}</>;
  }

  // ── Locked overlay ──
  return (
    <div className="relative w-full">
      {/* Blurred/greyed children behind the overlay */}
      <div className="opacity-20 pointer-events-none select-none blur-sm">
        {children}
      </div>

      {/* Lock overlay */}
      <div className="absolute inset-0 bg-gray-900/80 backdrop-blur-sm rounded-lg flex flex-col items-center justify-center">
        {/* Lock icon */}
        <svg
          className="w-12 h-12 text-gray-400 mb-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
          />
        </svg>

        <p className="text-gray-300 text-lg font-medium">
          Complete the video to unlock your Viva
        </p>
        <p className="text-gray-500 text-sm mt-2">
          Watch at least 80% of the concept video to continue
        </p>
      </div>
    </div>
  );
}

// Named export so parent components can call unlockGate imperatively
export { CheckpointGate };
