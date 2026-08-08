"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Play } from "lucide-react";
import { Skeleton } from "@/web/components/ui/skeleton";
import { Button } from "@/web/components/ui/button";

interface ConceptVideoPlayerProps {
  conceptId: string;
  onCheckpointReached: () => void;
}

interface SignedUrlResponse {
  url: string;
  provider?: "bunny" | "mock";
  isMock?: boolean;
  error?: string;
}

// The watch fraction that unlocks the viva.
const UNLOCK_THRESHOLD = 80;

/**
 * ConceptVideoPlayer
 * -------------------
 * Plays a concept video from Bunny Stream when a GUID is configured for the
 * concept (see content/video/video_map.json), tracking real watch progress via
 * the iframe player.js protocol and unlocking the viva at 80%.
 *
 * When no video is configured yet it falls back to a placeholder with a
 * "Simulate 80% watched" control so the rest of the flow stays testable.
 */
export default function ConceptVideoPlayer({
  conceptId,
  onCheckpointReached,
}: ConceptVideoPlayerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isRealVideo, setIsRealVideo] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const reportedRef = useRef<boolean>(false); // ensures we POST the checkpoint once

  // ── Report the 80% checkpoint to the server, then unlock the gate ──
  const reportCheckpoint = useCallback(
    async (percentage: number) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      setSubmitting(true);
      try {
        const res = await fetch("/api/video/checkpoint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conceptId, percentageWatched: percentage }),
        });
        const data = await res.json();
        if (data.vivaUnlocked) onCheckpointReached();
      } catch (err) {
        console.error("checkpoint report error:", err);
        reportedRef.current = false; // allow a retry if it failed
      } finally {
        setSubmitting(false);
      }
    },
    [conceptId, onCheckpointReached]
  );

  // ── Fetch the embed / signed URL on mount ──
  useEffect(() => {
    let cancelled = false;
    async function fetchUrl() {
      try {
        const res = await fetch(
          `/api/video/signed-url?conceptId=${encodeURIComponent(conceptId)}`
        );
        const data: SignedUrlResponse = await res.json();
        if (cancelled) return;

        if (!res.ok) {
          setError(data.error || "Failed to load video");
        } else {
          setSignedUrl(data.url);
          setIsRealVideo(data.provider === "bunny" && !data.isMock);
        }
      } catch (err) {
        if (!cancelled) setError("Network error: " + (err as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchUrl();
    return () => {
      cancelled = true;
    };
  }, [conceptId]);

  // ── Track real progress via the Bunny iframe player.js protocol ──
  useEffect(() => {
    if (!isRealVideo) return;

    const LISTENER = `aethered-${conceptId}`;

    function post(method: string, value?: string) {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        JSON.stringify({
          context: "player.js",
          version: "0.0.11",
          method,
          value,
          listener: LISTENER,
        }),
        "*"
      );
    }

    function onMessage(event: MessageEvent) {
      let data: any = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || data.context !== "player.js") return;

      // When the player is ready, subscribe to time + end events.
      if (data.event === "ready") {
        post("addEventListener", "timeupdate");
        post("addEventListener", "ended");
        return;
      }

      if (data.event === "timeupdate" && data.value) {
        const { seconds, duration } = data.value as {
          seconds: number;
          duration: number;
        };
        if (duration > 0) {
          const pct = Math.min(100, Math.round((seconds / duration) * 100));
          setProgress(pct);
          if (pct >= UNLOCK_THRESHOLD) reportCheckpoint(pct);
        }
      }

      if (data.event === "ended") {
        setProgress(100);
        reportCheckpoint(100);
      }
    }

    window.addEventListener("message", onMessage);
    // Some players are already "ready" before we attach — nudge a subscription.
    const t = window.setTimeout(() => {
      post("addEventListener", "timeupdate");
      post("addEventListener", "ended");
    }, 1200);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(t);
    };
  }, [isRealVideo, conceptId, reportCheckpoint]);

  // ── Manual fallback: mock "simulate", real "mark as watched" ──
  async function handleManualUnlock() {
    setProgress(UNLOCK_THRESHOLD);
    await reportCheckpoint(UNLOCK_THRESHOLD);
  }

  // ── Loading state ──
  if (loading) {
    return <Skeleton className="aspect-video w-full rounded-lg" />;
  }

  // ── Error state ──
  if (error) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-danger-800 bg-neutral-900">
        <div className="text-center">
          <p className="text-caption text-danger-400">{error}</p>
          <p className="mt-2 text-caption text-neutral-500">
            Make sure you are logged in
          </p>
        </div>
      </div>
    );
  }

  // ── Real Bunny Stream player ──
  if (isRealVideo && signedUrl) {
    return (
      <div className="w-full overflow-hidden rounded-lg border border-neutral-700">
        <div className="relative aspect-video w-full bg-black">
          <iframe
            ref={iframeRef}
            src={signedUrl}
            title={`Lesson video – ${conceptId}`}
            loading="lazy"
            className="absolute inset-0 h-full w-full"
            allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;"
            allowFullScreen
          />
        </div>

        {/* Progress + manual unlock */}
        <div className="bg-neutral-900 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="w-10 text-caption text-neutral-400">
              {progress}%
            </span>
            <div className="h-1 flex-1 overflow-hidden rounded-lg bg-neutral-700">
              <div
                className="h-full rounded-lg bg-primary-400 transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="w-10 text-right text-caption text-neutral-400">
              {UNLOCK_THRESHOLD}%
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-caption text-neutral-500">
              {progress >= UNLOCK_THRESHOLD
                ? "Lesson complete — nice work!"
                : "Watch to 80% to mark this lesson complete"}
            </p>
            {progress < UNLOCK_THRESHOLD && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleManualUnlock}
                disabled={submitting}
              >
                {submitting ? "Saving..." : "Mark as watched"}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Placeholder player (no video configured yet) ──
  return (
    <div className="w-full overflow-hidden rounded-lg border border-neutral-700">
      <div className="relative flex aspect-video w-full flex-col items-center justify-center bg-neutral-800">
        <Play className="mb-4 size-16 text-neutral-500" fill="currentColor" />
        <p className="text-title font-medium text-neutral-300">
          Video Player – {conceptId}
        </p>
        <p className="mt-1 text-caption text-neutral-500">
          No video uploaded yet — see docs/bunny_setup.md
        </p>
      </div>

      {/* Progress bar + simulate control */}
      <div className="bg-neutral-900 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="w-8 text-caption text-neutral-400">{progress}%</span>
          <input
            type="range"
            min="0"
            max="100"
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="h-1 flex-1 cursor-pointer appearance-none rounded-lg bg-neutral-700 accent-primary-400"
          />
          <span className="w-8 text-caption text-neutral-400">100%</span>
        </div>

        <div className="mt-3 flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleManualUnlock}
            disabled={submitting}
          >
            {submitting ? "Simulating..." : "Simulate 80% watched"}
          </Button>
        </div>
      </div>
    </div>
  );
}
