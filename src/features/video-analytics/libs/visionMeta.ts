export const VERDICT_META: Record<
  string,
  { label: string; color: string; pillClass: string }
> = {
  confirmado: {
    label: "video confirma",
    color: "#10b981",
    pillClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  otra_clase: {
    label: "video ve otra clase",
    color: "#f59e0b",
    pillClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  sin_deteccion: {
    label: "no visible en video",
    color: "#ef4444",
    pillClass: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  objeto_visible: {
    label: "objeto visible",
    color: "#38bdf8",
    pillClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  consistente_sin_objeto: {
    label: "sin objeto (consistente)",
    color: "#10b981",
    pillClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  sin_objeto: {
    label: "sin objeto",
    color: "#64748b",
    pillClass: "border-border bg-background text-secondary",
  },
};

export const BOX_COLORS: Record<string, string> = {
  persona: "#facc15",
  embarcacion: "#22d3ee",
};
