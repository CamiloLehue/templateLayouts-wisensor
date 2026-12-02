import { useMemo } from "react";
import { fmtDur, fmtEpoch, fmtNum } from "@/utils/format";
import type { ScopeAvailability, ScopeSummaryData } from "../types/panorama.types";

interface AvailabilityStripProps {
  availability?: ScopeAvailability | null;
}

/** Compact horizontal bar showing per-bucket data presence and missing gaps. */
export function AvailabilityStrip({ availability }: AvailabilityStripProps) {
  const counts = availability?.counts;
  const countLen = counts?.length ?? 0;
  const step = Math.max(1, Math.ceil(countLen / 96));

  const cells = useMemo(() => {
    const out: Array<{ v: number; t: number }> = [];
    if (!availability || !counts || !counts.length) return out;
    for (let i = 0; i < counts.length; i += step) {
      const slice = counts.slice(i, i + step);
      const val = slice.every((x) => x < 0)
        ? -1
        : Math.max(...slice.filter((x) => x >= 0), 0);
      out.push({ v: val, t: availability.t0 + i * availability.bucket_s });
    }
    return out;
  }, [availability, counts, step]);

  if (!availability || !counts || !counts.length) return null;

  const maxVal = Math.max(1, ...cells.map((c) => Math.max(0, c.v)));
  const bucketLabel =
    availability.bucket_s >= 86400 ? "1 d" : `${Math.round(availability.bucket_s / 3600)} h`;

  return (
    <div className="mt-2.5 flex flex-col gap-1.5">
      <div
        className="flex h-3.5 items-stretch gap-px overflow-hidden rounded bg-background/80 p-0.5"
        role="img"
        aria-label="Cobertura horaria de la ventana analizada"
      >
        {cells.map((cell) => {
          if (cell.v < 0) {
            return (
              <span
                key={cell.t}
                className="flex-1 rounded-[1px] bg-slate-700/35"
                title={`${fmtEpoch(cell.t)}: previo al historial replicado`}
              />
            );
          }
          if (cell.v === 0) {
            return (
              <span
                key={cell.t}
                className="flex-1 rounded-[1px] bg-rose-500/45"
                title={`${fmtEpoch(cell.t)}: sin tracks`}
              />
            );
          }
          const alpha = 0.28 + 0.72 * Math.sqrt(cell.v / maxVal);
          return (
            <span
              key={cell.t}
              className="flex-1 rounded-[1px]"
              style={{ backgroundColor: `rgba(56, 189, 248, ${alpha.toFixed(2)})` }}
              title={`${fmtEpoch(cell.t)}: ${fmtNum(cell.v)} tracks`}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-secondary">
        <span>
          {fmtEpoch(availability.t0)} → {fmtEpoch(availability.t0 + counts.length * availability.bucket_s)} · resolución {bucketLabel}/celda
        </span>
        {availability.max_gap_h > 0 && availability.gaps?.[0] ? (
          <span className="text-amber-300">
            Mayor vacío: {fmtNum(availability.max_gap_h, 1)} h ({fmtEpoch(availability.gaps[0].from)} →{" "}
            {fmtEpoch(availability.gaps[0].to)})
          </span>
        ) : (
          <span className="text-emerald-300">Sin vacíos en la ventana</span>
        )}
      </div>
    </div>
  );
}

interface ScopeSummaryProps {
  scope?: ScopeSummaryData | null;
  tracks?: number | null;
  extraCell?: { label: string; value: string; hint?: string } | null;
}

/** 6-cell transparency strip describing window, tracks read, availability, and source replica. */
export function ScopeSummary({ scope, tracks, extraCell }: ScopeSummaryProps) {
  if (!scope?.availability) return null;
  const av = scope.availability;
  const src = scope.source;
  const ratioPct = av.ratio !== null && av.ratio !== undefined ? `${Math.round(av.ratio * 100)}%` : "—";

  return (
    <section
      aria-label="Alcance de este análisis"
      className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-secondary">
          Alcance de este análisis
        </h2>
        {src?.lag_s !== null && src?.lag_s !== undefined && (
          <span className="text-xs text-secondary">
            Réplica {src.replica ?? "DuckDB"} · retraso {fmtDur(src.lag_s)}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">Ventana consultada</div>
          <div className="mt-0.5 text-xs font-semibold text-primary">
            {fmtEpoch(scope.since)} → {fmtEpoch(scope.until)}
          </div>
          <div className="mt-0.5 text-[11px] text-secondary">Zona America/Santiago</div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">Tracks leídos</div>
          <div className="mt-0.5 text-sm font-semibold text-primary">{fmtNum(tracks)}</div>
          <div className="mt-0.5 text-[11px] text-secondary">
            {scope.positions !== null && scope.positions !== undefined
              ? `${fmtNum(scope.positions)} detecciones de posición`
              : "Solo tabla principal"}
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">Disponibilidad</div>
          <div className="mt-0.5 text-sm font-semibold text-primary">{ratioPct}</div>
          <div className="mt-0.5 text-[11px] text-secondary">
            {fmtNum(av.with_data)} / {fmtNum(av.observable)} con datos
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">Pico horario</div>
          <div className="mt-0.5 text-sm font-semibold text-primary">{fmtNum(av.peak)} tracks</div>
          <div className="mt-0.5 text-[11px] text-secondary">
            {av.peak_t ? fmtEpoch(av.peak_t) : "Sin actividad"}
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">Fuente de verdad</div>
          <div className="mt-0.5 text-xs font-semibold text-primary">
            {src?.origin ?? "MongoDB"}
          </div>
          <div className="mt-0.5 text-[11px] text-secondary">
            Lectura desde {src?.replica ?? "DuckDB"}
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
          <div className="text-[11px] text-secondary">{extraCell?.label ?? "Cobertura base"}</div>
          <div className="mt-0.5 text-sm font-semibold text-primary">
            {extraCell?.value ?? ratioPct}
          </div>
          <div className="mt-0.5 text-[11px] text-secondary">
            {extraCell?.hint ?? "Horizonte observable del analizador"}
          </div>
        </div>
      </div>

      <AvailabilityStrip availability={av} />
    </section>
  );
}
