import { cn } from "@/packages/utils/cn";

interface DifficultyDotsProps {
  level: number;
  max?: number;
  size?: "sm" | "md";
}

export function DifficultyDots({
  level,
  max = 5,
  size = "sm",
}: DifficultyDotsProps) {
  const dotSize = size === "sm" ? "size-2.5" : "size-3";

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={cn(
            "inline-block rounded-full",
            dotSize,
            i < level ? "bg-primary" : "bg-muted"
          )}
        />
      ))}
    </div>
  );
}
