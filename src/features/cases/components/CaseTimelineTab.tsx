import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtDur } from "@/utils/format";
import { useCaseTimeline } from "../hooks/useCases";
import type { CaseTimelineEvent } from "../types/cases.types";

const LANES = [
  { id: "elementos", label: "Elementos", color: "#a78bfa" },
  { id: "radar", label: "Radar", color: "#22d3ee" },
  { id: "alertas", label: "Súper alertas", color: "#ef4444" },
  { id: "video", label: "Video NVR", color: "#f59e0b" },
  { id: "videoanalitica", label: "YOLO", color: "#facc15" },
] as const;

interface CaseTimelineTabProps {
  caseId: string;
  onOpenItem: (itemId: string) => void;
}

/** 5-lane SVG case reconstruction timeline with zoom and track/item navigation. */
export function CaseTimelineTab({ caseId, onOpenItem }: CaseTimelineTabProps) {
  const navigate = useNavigate();
  const timelineQuery = useCaseTimeline(caseId, true);
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const [hovered, setHovered] = useState<CaseTimelineEvent | null>(null);

  const d = timelineQuery.data;

  const layout = useMemo(() => {
    if (!d) return null;
    const [lo, hi] = zoomRange ?? d.range;
    const span = Math.max(60, hi - lo);
    const width = 960;
    const left = 120;
    const right = 12;
    const mapX = (t: number) => left + ((t - lo) / span) * (width - left - right);
    let y = 26;

    const lanes = LANES.map((laneDef) => {
      const evs = d.events.filter(
        (e) => e.lane === laneDef.id && (e.end ?? e.t) >= lo && e.t <= hi,
      );
      const rowEnds: number[] = [];
      const placed = evs.map((ev) => {
        const x0 = Math.max(left, mapX(ev.t));
        const x1 = Math.max(x0 + 5, Math.min(width - right, mapX(ev.end ?? ev.t)));
        let r = rowEnds.findIndex((end) => end < x0 - 2);
        if (r < 0 || r > 7) {
          r =
            rowEnds.length < 8
              ? rowEnds.length
              : rowEnds.indexOf(Math.min(...rowEnds));
        }
        rowEnds[r] = x1;
        return { ev, x0, x1, r };
      });
      const h = Math.max(1, rowEnds.length) * 14 + 14;
      const lane = { ...laneDef, y, h, placed };
      y += h + 6;
      return lane;
    });

    const ticks = Array.from({ length: 7 }, (_, i) => lo + (span * i) / 6);
    return { lanes, ticks, mapX, width, height: y + 6, left, lo, span };
  }, [d, zoomRange]);

  if (timelineQuery.isError) {
    return (
      <Alert variant="error">
        <strong>No se pudo construir la línea de tiempo:</strong>{" "}
        {getErrorMessage(timelineQuery.error)}
      </Alert>
    );
  }

  if (timelineQuery.isLoading) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-8 text-center text-xs text-secondary">
        Construyendo línea de tiempo del caso…
      </div>
    );
  }

  if (!d || !layout) return null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary">
          Línea de tiempo del caso
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs text-secondary">
          <span>
            {d.counts.radar} tracks · {d.counts.alertas} súper alertas de{" "}
            {d.counts.correlaciones} correlaciones
          </span>
          {zoomRange && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setZoomRange(null)}
            >
              Restablecer período
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setZoomRange(d.full)}
          >
            Ver rango completo
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="min-w-[700px] w-full select-none"
        >
          {layout.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={layout.mapX(tick)}
                x2={layout.mapX(tick)}
                y1={16}
                y2={layout.height}
                stroke="rgba(148, 163, 184, 0.16)"
              />
              <text
                x={layout.mapX(tick)}
                y={11}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="10"
              >
                {new Date(tick * 1000).toLocaleString(
                  "es-CL",
                  layout.span > 3 * 86400
                    ? { day: "2-digit", month: "2-digit" }
                    : { day: "2-digit", hour: "2-digit", minute: "2-digit" },
                )}
              </text>
            </g>
          ))}

          {layout.lanes.map((lane) => (
            <g key={lane.id}>
              <rect
                x={0}
                y={lane.y}
                width={layout.width}
                height={lane.h}
                fill="currentColor"
                fillOpacity={0.07}
                className="text-secondary"
                rx={4}
              />
              <text
                x={8}
                y={lane.y + 16}
                fill="currentColor"
                className="text-primary"
                fontSize="11"
                fontWeight="600"
              >
                {lane.label}
              </text>
              <text x={8} y={lane.y + 30} fill="#94a3b8" fontSize="10">
                {lane.placed.length}
              </text>
              {lane.placed.map(({ ev, x0, x1, r }) => (
                <rect
                  key={`${ev.id}-${ev.t}`}
                  x={x0}
                  y={lane.y + 6 + r * 14}
                  width={x1 - x0}
                  height={10}
                  rx={2}
                  fill={lane.color}
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(ev)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (ev.lane === "elementos") onOpenItem(ev.id);
                    else if (ev.lane === "radar") {
                      navigate(`/revision?track=${encodeURIComponent(ev.id)}`);
                    }
                  }}
                >
                  <title>{ev.title}</title>
                </rect>
              ))}
            </g>
          ))}
        </svg>
      </div>

      <div className="min-h-5 text-xs text-secondary">
        {hovered ? (
          <span>
            <strong className="text-primary">{hovered.title}</strong> ·{" "}
            {fmtDate(hovered.t)}
            {hovered.end && hovered.end !== hovered.t
              ? ` (${fmtDur(hovered.end - hovered.t)})`
              : ""}
          </span>
        ) : (
          <span>
            Período {fmtDate(layout.lo)} → {fmtDate(layout.lo + layout.span)}
          </span>
        )}
      </div>
    </div>
  );
}
