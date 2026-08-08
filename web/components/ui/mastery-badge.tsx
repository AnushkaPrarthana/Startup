import { Badge } from "@/web/components/ui/badge";

export type MasteryDepth = "wrong" | "surface" | "conceptual" | "principled";

const DEPTH_CONFIG: Record<
  MasteryDepth,
  { label: string; variant: "destructive" | "warning" | "secondary" | "success" }
> = {
  wrong: { label: "Needs Review", variant: "destructive" },
  surface: { label: "Surface", variant: "warning" },
  conceptual: { label: "Conceptual", variant: "secondary" },
  principled: { label: "Principled", variant: "success" },
};

export function MasteryBadge({ depth }: { depth: string }) {
  const config = DEPTH_CONFIG[depth as MasteryDepth] ?? DEPTH_CONFIG.surface;
  return <Badge variant={config.variant}>{config.label}</Badge>;
}
