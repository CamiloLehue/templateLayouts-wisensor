import { BOX_COLORS, VERDICT_META } from "../libs/visionMeta";
import type { VisionAnalysis, VisionAnalysisResult } from "../types/vision.types";

export function VerdictBadge({ result }: { result?: VisionAnalysisResult | null }) {
  if (!result?.verdict) return null;
  const meta = VERDICT_META[result.verdict] ?? {
    label: result.verdict,
    color: "#94a3b8",
    pillClass: "border-border bg-background text-primary",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.pillClass}`}
      title={
        result.expected
          ? `Esperado: ${result.expected} (${result.expected_source ?? "radar"})`
          : undefined
      }
    >
      {meta.label}
    </span>
  );
}

/** Inline status/verdict + object count badges for an individual YOLO analysis. */
export function AnalysisSummaryBadge({
  analysis,
}: {
  analysis?: VisionAnalysis | null;
}) {
  if (!analysis) return null;

  if (analysis.status !== "ok") {
    const isErr = analysis.status === "error";
    return (
      <span
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
          isErr
            ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
            : "border-sky-500/40 bg-sky-500/15 text-sky-300"
        }`}
        title={analysis.error ?? undefined}
      >
        YOLO: {isErr ? "error" : "analizando…"}
      </span>
    );
  }

  const r = analysis.result ?? {};
  const entries = Object.entries(r.summary ?? {}).filter(([, s]) => s.frames > 0);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <VerdictBadge result={r} />
      {entries.map(([cls, stats]) => {
        const hex = BOX_COLORS[cls] ?? "#94a3b8";
        return (
          <span
            key={cls}
            className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium"
            style={{ borderColor: hex, color: hex }}
          >
            {cls} · {stats.presence_s}s · máx {stats.max_count}
          </span>
        );
      })}
      {!r.detected?.length && (
        <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-secondary">
          sin personas ni embarcaciones
        </span>
      )}
    </span>
  );
}
