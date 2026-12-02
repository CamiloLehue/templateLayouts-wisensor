import { DeltaChip } from "@/features/panorama";
import { fmtDur, fmtNum } from "@/utils/format";
import type { Site360Response } from "../types/siteIntel.types";

interface SitePulseTilesProps {
  data: Site360Response;
}

/** Monthly pulse cards, calendar intensity strip, and core period KPIs for Centro 360. */
export function SitePulseTiles({ data }: SitePulseTilesProps) {
  const { pulse, kpis, classes, raw_labels, calendar, trend, alerts } = data;
  const maxDay = Math.max(1, ...(calendar?.days ?? []).map((d) => d.total));

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Pulso del mes y actividad reciente"
        className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-primary">
            Pulso del mes ({pulse.month}) · día {pulse.day_of_month} de {pulse.days_in_month}
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
              pulse.live
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-border bg-background text-secondary"
            }`}
          >
            {pulse.live ? "Transmitiendo en vivo" : "Sin actividad en últimos 15 min"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border/70 bg-background/50 p-3">
            <span className="text-xs text-secondary">Hoy (día local)</span>
            <div className="mt-1 text-2xl font-bold text-primary">{fmtNum(pulse.today)}</div>
            <div className="mt-0.5 text-[11px] text-secondary">
              Últimas 24 h: <strong className="text-primary">{fmtNum(pulse.last24)}</strong>{" "}
              <DeltaChip value={pulse.last24_vs_avg} />
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-background/50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-secondary">Acumulado del mes</span>
              <DeltaChip value={pulse.mtd_delta} />
            </div>
            <div className="mt-1 text-2xl font-bold text-cyan-300">{fmtNum(pulse.mtd)}</div>
            <div className="mt-0.5 text-[11px] text-secondary">
              {fmtNum(pulse.mtd_embarcaciones)} emb. · {fmtNum(pulse.mtd_personas)} pers.
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-background/50 p-3">
            <span className="text-xs text-secondary">Proyección de cierre</span>
            <div className="mt-1 text-2xl font-bold text-primary">
              {pulse.projection !== null ? fmtNum(pulse.projection) : "—"}
            </div>
            <div className="mt-0.5 text-[11px] text-secondary">
              {pulse.projection_reliable
                ? `Ritmo sobre ${pulse.mtd_covered_days.toFixed(1)} días`
                : `Preliminar (${pulse.mtd_covered_days.toFixed(1)} d observados)`}
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-background/50 p-3">
            <span className="text-xs text-secondary">Tendencia del período</span>
            <div className="mt-1 text-lg font-bold text-primary capitalize">
              {trend?.reliable ? trend.direction : "Muestra corta"}
            </div>
            <div className="mt-0.5 text-[11px] text-secondary">
              {trend?.reliable && trend.slope_per_day !== undefined
                ? `${trend.slope_per_day > 0 ? "+" : ""}${trend.slope_per_day} tracks/d (p=${trend.p_value})`
                : "Requiere ≥ 5 días completos"}
            </div>
          </div>
        </div>

        {calendar?.days?.length > 0 && (
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] text-secondary">
              Actividad diaria en {calendar.name}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:grid-cols-16 md:grid-cols-31">
              {calendar.days.map((day) => {
                const ratio = day.total > 0 ? 0.25 + 0.75 * Math.sqrt(day.total / maxDay) : 0;
                return (
                  <div
                    key={day.day}
                    title={`Día ${day.day}: ${fmtNum(day.total)} tracks (${fmtNum(day.embarcaciones)} emb, ${fmtNum(day.personas)} pers)`}
                    className={`flex h-9 flex-col items-center justify-center rounded border text-[10px] font-mono ${
                      day.covered ? "border-border/70" : "border-border/30 opacity-45"
                    }`}
                    style={{
                      backgroundColor:
                        day.total > 0 ? `rgba(56, 189, 248, ${ratio.toFixed(2)})` : undefined,
                    }}
                  >
                    <span className={day.total > 0 ? "font-bold text-slate-950" : "text-secondary"}>
                      {day.day}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section
        aria-label="Métricas operativas y desglose por clase"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-primary">KPIs del período</h3>
          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Tracks totales</dt>
              <dd className="text-base font-bold text-primary">{fmtNum(kpis.tracks)}</dd>
            </div>
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Cadencia media</dt>
              <dd className="text-base font-bold text-primary">{fmtNum(kpis.per_hour, 1)} / h</dd>
            </div>
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Duración mediana</dt>
              <dd className="text-base font-bold text-primary">{fmtDur(kpis.dur_median)}</dd>
            </div>
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Distancia acumulada</dt>
              <dd className="text-base font-bold text-primary">{fmtNum(kpis.dist_total_km, 1)} km</dd>
            </div>
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Actividad nocturna</dt>
              <dd className="text-base font-bold text-sky-300">
                {kpis.night_share !== null ? `${Math.round(kpis.night_share * 100)}%` : "—"}
              </dd>
            </div>
            <div className="rounded bg-background/50 p-2">
              <dt className="text-secondary">Súper alertas</dt>
              <dd className="text-base font-bold text-amber-300">
                {fmtNum(alerts?.super_alertas ?? 0)} / {fmtNum(alerts?.correlaciones ?? 0)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-primary">Clases normalizadas</h3>
          <div className="flex flex-col gap-2">
            {classes.map((cls) => (
              <div key={cls.clase} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-primary">{cls.label}</span>
                  <span className="font-mono text-secondary">
                    {fmtNum(cls.n)} ({Math.round(cls.share * 100)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(4, Math.round(cls.share * 100))}%`,
                      backgroundColor: cls.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-primary">Etiquetas de origen</h3>
          <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
            {raw_labels.slice(0, 12).map((row) => (
              <div
                key={`${row.model}-${row.raw}`}
                className="flex items-center justify-between rounded border border-border/60 bg-background/40 px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-primary">{row.raw}</div>
                  <div className="text-[11px] text-secondary">
                    {row.model} → {row.clase}
                  </div>
                </div>
                <span className="font-mono font-semibold text-secondary">
                  {fmtNum(row.n)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
