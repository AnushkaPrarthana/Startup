import { cn } from "@/packages/utils/cn";
import { Progress, ProgressIndicator, ProgressTrack } from "@/web/components/ui/progress";

interface ProgressBarProps {
  value: number;
  caption?: string;
  tone?: "primary" | "success" | "warning" | "danger";
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

export function ProgressBar({
  value,
  caption,
  tone = "primary",
  className,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Progress value={clamped} className="flex-1">
        <ProgressTrack className="h-1.5">
          <ProgressIndicator className={TONE_CLASSES[tone]} />
        </ProgressTrack>
      </Progress>
      {caption !== undefined && (
        <span className="text-caption text-muted-foreground tabular-nums">
          {caption}
        </span>
      )}
    </div>
  );
}
