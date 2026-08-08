import { cn } from "@/packages/utils/cn";

export function ScoreRing({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-success/10 text-success"
      : score >= 50
        ? "bg-warning/10 text-warning"
        : "bg-destructive/10 text-destructive";

  return (
    <div
      className={cn(
        "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        tone
      )}
    >
      {score}%
    </div>
  );
}
