import { cn } from "@/packages/utils/cn";
import { Card } from "@/web/components/ui/card";
import { ProgressBar } from "@/web/components/ui/progress-bar";

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  progress?: number;
  tone?: "primary" | "success" | "warning" | "danger";
  emphasize?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  unit,
  progress,
  tone = "primary",
  emphasize = false,
  className,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "p-6",
        emphasize && "border-warning/40 bg-warning/5",
        className
      )}
    >
      <p className="text-label uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-2 text-h3 font-sans font-semibold tabular-nums",
          emphasize ? "text-warning" : "text-foreground"
        )}
      >
        {value}
        {unit !== undefined && (
          <span className="ml-1 text-title font-sans font-normal text-muted-foreground">
            {unit}
          </span>
        )}
      </p>
      {progress !== undefined && (
        <ProgressBar value={progress} tone={tone} className="mt-3" />
      )}
    </Card>
  );
}
