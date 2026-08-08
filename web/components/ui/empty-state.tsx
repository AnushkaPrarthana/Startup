import type { LucideIcon } from "lucide-react";
import { cn } from "@/packages/utils/cn";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  className,
  children,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 py-10 text-center",
        className
      )}
    >
      {Icon && <Icon className="mb-1 size-6 text-muted-foreground" />}
      <p className="text-subtitle font-medium text-foreground">{title}</p>
      {description && (
        <p className="max-w-sm text-caption text-muted-foreground">
          {description}
        </p>
      )}
      {children}
    </div>
  );
}
