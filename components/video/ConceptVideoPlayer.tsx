"use client";

// Replace placeholder with Video.js player when videos are ready

import React, { useState, useEffect } from "react";

interface ConceptVideoPlayerProps {
  conceptId: string;
  onCheckpointReached: () => void;
}

/**
 * ConceptVideoPlayer
 * -------------------
 * Placeholder video player for development and testing.
 *
 * When real videos are available:
 *   1. Install Video.js:  npm install video.js
 *   2. Replace the grey placeholder div with a <video> element
 *   3. Use the signedUrl from the API to set the HLS source
 *   4. Hook into Video.js timeupdate events to report real progress
 */
export default function ConceptVideoPlayer({
  conceptId,
  onCheckpointReached,
}: ConceptVideoPlayerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [simulating, setSimulating] = useState<boolean>(false);

  // Fetch signed URL on mount
  useEffect(() => {
    async function fetchUrl() {
      try {
        const res = await fetch(
          `/api/video/signed-url?conceptId=${encodeURIComponent(conceptId)}`
        );
        const data = await res.json();

        if (!res.ok) {
          setError(data.error || "Failed to load video");
        } else {
          setSignedUrl(data.url);
        }
      } catch (err) {
        setError("Network error: " + (err as Error).message);
      } finally {
        setLoading(false);
      }
    }

    fetchUrl();
  }, [conceptId]);

  // Handle "Simulate 80% watched" button
  async function handleSimulate80() {
    setSimulating(true);
    try {
      const res = await fetch("/api/video/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId, percentageWatched: 80 }),
      });
      const data = await res.json();

      if (data.vivaUnlocked && onCheckpointReached) {
        onCheckpointReached();
      }

      setProgress(80);
    } catch (err) {
      console.error("Simulate checkpoint error:", err);
    } finally {
      setSimulating(false);
    }
  }

  // ── Loading state ──
  if (loading) {
    return (
      <div className="w-full aspect-video bg-gray-800 rounded-lg flex items-center justify-center">
        <div className="text-gray-400 text-sm animate-pulse">
          Loading video player...
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (error) {
    return (
      <div className="w-full aspect-video bg-gray-900 rounded-lg flex items-center justify-center border border-red-800">
        <div className="text-center">
          <p className="text-red-400 text-sm">{error}</p>
          <p className="text-gray-500 text-xs mt-2">
            Make sure you are logged in
          </p>
        </div>
      </div>
    );
  }

  // ── Placeholder player ──
  return (
    <div className="w-full rounded-lg overflow-hidden border border-gray-700">
      {/* 16:9 video area */}
      <div className="w-full aspect-video bg-gray-800 flex flex-col items-center justify-center relative">
        {/* Play icon */}
        <svg
          className="w-16 h-16 text-gray-500 mb-4"
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M8 5v14l11-7z" />
        </svg>

        <p className="text-gray-300 text-lg font-medium">
          Video Player – {conceptId}
        </p>
        <p className="text-gray-500 text-sm mt-1">
          Real video will load here when available
        </p>

        {/* Signed URL debug info (dev only) */}
        {signedUrl && (
          <p className="text-gray-600 text-xs mt-4 max-w-md truncate px-4">
            URL: {signedUrl}
          </p>
        )}
      </div>

      {/* Progress bar */}
      <div className="bg-gray-900 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="text-gray-400 text-xs w-8">{progress}%</span>
          <input
            type="range"
            min="0"
            max="100"
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="flex-1 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <span className="text-gray-400 text-xs w-8">100%</span>
        </div>

        {/* Simulate button */}
        <div className="mt-3 flex justify-center">
          <button
            onClick={handleSimulate80}
            disabled={simulating}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 
                       text-white text-sm rounded-md transition-colors"
          >
            {simulating ? "Simulating..." : "Simulate 80% watched"}
          </button>
        </div>
      </div>
    </div>
  );
}
