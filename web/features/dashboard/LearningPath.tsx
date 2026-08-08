'use client';

// Dashboard "Your Learning Path" — renders the full 24-video catalog grouped
// by module + part. The recommended starting part (from the diagnostic) is
// highlighted, earlier parts are marked optional, and EVERY video stays
// browsable so a student can watch ahead or revisit basics at will.

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import manifest from '@/content/modules/module_manifest.json';
import { cn } from '@/packages/utils/cn';
import { Card, CardContent, CardHeader, CardTitle } from '@/web/components/ui/card';
import { CheckCircle2, Play, Sparkles, GraduationCap } from 'lucide-react';

interface ManifestVideo {
  video_id: string;
  concept_id?: string;
  order: number;
  title: string;
  duration: string;
}
interface ManifestPart {
  part_id: string;
  name: string;
  description: string;
  video_count: number;
  videos: ManifestVideo[];
}
interface ManifestModule {
  module_id: string;
  name: string;
  order: number;
  total_videos: number;
  parts: ManifestPart[];
  has_viva?: boolean;
  viva_concept_id?: string;
}

const MODULES = (manifest.modules as ManifestModule[])
  .slice()
  .sort((a, b) => a.order - b.order);

function locateStart(recommendedPart: string) {
  for (const mod of MODULES) {
    const partIdx = mod.parts.findIndex((p) => p.part_id === recommendedPart);
    if (partIdx !== -1) return { moduleOrder: mod.order, partIndex: partIdx };
  }
  return { moduleOrder: MODULES[0]?.order ?? 1, partIndex: 0 };
}

export default function LearningPath({
  recommendedPart,
  autoScroll = false,
}: {
  recommendedPart: string;
  autoScroll?: boolean;
}) {
  const startRef = useRef<HTMLDivElement>(null);
  const start = locateStart(recommendedPart);

  useEffect(() => {
    if (autoScroll && startRef.current) {
      const t = window.setTimeout(() => {
        startRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 350);
      return () => window.clearTimeout(t);
    }
  }, [autoScroll]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Learning Path</CardTitle>
        <p className="text-caption text-muted-foreground">
          Start at the highlighted module. Everything else stays open — watch
          ahead or revisit the basics anytime.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {MODULES.map((mod) => {
          const isBeforeStart = mod.order < start.moduleOrder;
          const isStartModule = mod.order === start.moduleOrder;

          return (
            <div key={mod.module_id} className="space-y-3">
              <div className="flex items-center gap-2 pt-1">
                <span className="text-subtitle font-semibold text-foreground">
                  Module {mod.order}: {mod.name}
                </span>
                {isBeforeStart && (
                  <span className="text-caption text-muted-foreground">
                    · optional
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {mod.parts.map((part, partIdx) => {
                  const isRecommended =
                    isStartModule && partIdx === start.partIndex;
                  const isOptional =
                    isBeforeStart ||
                    (isStartModule && partIdx < start.partIndex);

                  return (
                    <div
                      key={part.part_id}
                      ref={isRecommended ? startRef : undefined}
                      className={cn(
                        'rounded-lg border p-4 transition-colors',
                        isRecommended
                          ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/30'
                          : isOptional
                            ? 'border-border bg-muted/30'
                            : 'border-border bg-card'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {isRecommended ? (
                            <Sparkles className="size-4 flex-shrink-0 text-primary" />
                          ) : isOptional ? (
                            <CheckCircle2 className="size-4 flex-shrink-0 text-muted-foreground" />
                          ) : (
                            <Play className="size-4 flex-shrink-0 text-muted-foreground" />
                          )}
                          <span
                            className={cn(
                              'truncate text-subtitle font-medium',
                              isOptional
                                ? 'text-muted-foreground'
                                : 'text-foreground'
                            )}
                          >
                            {part.name}
                          </span>
                          <span className="flex-shrink-0 text-caption text-muted-foreground">
                            {part.video_count} videos
                          </span>
                        </div>
                        {isRecommended && (
                          <span className="flex-shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-caption font-semibold text-primary-foreground">
                            Start here
                          </span>
                        )}
                        {isOptional && (
                          <span className="flex-shrink-0 text-caption text-muted-foreground">
                            You likely know this
                          </span>
                        )}
                      </div>

                      {part.videos.length > 0 ? (
                        <ul className="mt-3 space-y-1.5">
                          {part.videos.map((v) => {
                            const row = (
                              <>
                                <Play className="size-3 flex-shrink-0 text-muted-foreground/60" />
                                <span className="truncate">{v.title}</span>
                                <span className="flex-shrink-0 text-muted-foreground">
                                  · {v.duration}
                                </span>
                              </>
                            );
                            const rowClass = cn(
                              'flex items-center gap-2 text-caption',
                              isOptional
                                ? 'text-muted-foreground'
                                : 'text-foreground/80'
                            );
                            return (
                              <li key={v.video_id}>
                                {v.concept_id ? (
                                  <Link
                                    href={`/learn/${v.concept_id}`}
                                    className={cn(
                                      rowClass,
                                      'rounded transition-colors hover:text-primary'
                                    )}
                                  >
                                    {row}
                                  </Link>
                                ) : (
                                  <span className={rowClass}>{row}</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="mt-2 text-caption text-muted-foreground italic">
                          {part.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Module-level viva CTA (e.g. after Module 2). Only shown once
                  the module has authored videos + a viva concept id. */}
              {mod.has_viva && mod.viva_concept_id && mod.total_videos > 0 && (
                <Link
                  href={`/viva/${mod.viva_concept_id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/5 p-4 transition-colors hover:bg-primary/10"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <GraduationCap className="size-4 flex-shrink-0 text-primary" />
                    <span className="truncate text-subtitle font-medium text-foreground">
                      Module {mod.order} Viva — oral exam
                    </span>
                    <span className="hidden flex-shrink-0 text-caption text-muted-foreground sm:inline">
                      · covers Module 1 &amp; 2
                    </span>
                  </div>
                  <span className="flex-shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-caption font-semibold text-primary-foreground">
                    Start viva →
                  </span>
                </Link>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
