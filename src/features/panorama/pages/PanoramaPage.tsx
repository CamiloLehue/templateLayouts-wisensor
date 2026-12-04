import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { IconAlertTriangle, IconRadar } from "@tabler/icons-react";
import { Alert, Button, HelpHint } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge } from "@/features/auth";
import { useSitesList } from "@/features/sites";
import { getErrorMessage } from "@/services/analyzerHttp";
import { colorFor, fmtEpoch, fmtNum } from "@/utils/format";
import { ActivityHeatGrid } from "../components/ActivityHeatGrid";
import { BehaviorSummaryPanel } from "../components/BehaviorSummaryPanel";
import { DeltaChip } from "../components/DeltaChip";
import { ScopeSummary } from "../components/ScopeSummary";
import { TagCloudCard } from "../components/TagCloudCard";
import { TrendCharts } from "../components/TrendCharts";
import { usePanoramaOverview } from "../hooks/usePanorama";
import type { PanoramaAnomaly, PanoramaSiteRow } from "../types/panorama.types";

const PERIODS = [
  { label: "24 h", days: 1 },
  { label: "7 días", days: 7 },
  { label: "14 días", days: 14 },
  { label: "30 días", days: 30 },
  { label: "90 días", days: 90 },
] as const;

/**
 * Panorama consolidated analytics page (`/panorama`, fed by `GET /insights`).
 */
export default function PanoramaPage() {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(7);
  const [siteId, setSiteId] = useState<number | null>(null);

  const sitesQuery = useSitesList();
  const overviewQuery = usePanoramaOverview({ days, siteId });

  const d = overviewQuery.data;
  const k = d?.kpis;
  const al = d?.alerts;
  const cov = d?.coverage;
  const clsList = useMemo(() => (d?.classes ?? []).map((c) => c.clase), [d?.classes]);

  const siteColumns = useMemo<TableColumn<PanoramaSiteRow>[]>(
    () => [
      {
        key: "centro",
        header: "Centro",
        sortable: true,
        render: (_, row) => (
          <span className="font-medium text-primary">{row.centro}</span>
        ),
      },
      {
        key: "tracks",
        header: "Tracks",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum(Number(val))}</span>,
      },
      {
        key: "embarcaciones",
        header: "Embarcaciones",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum(Number(val))}</span>,
      },
      {
        key: "personas",
        header: "Personas",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum(Number(val))}</span>,
      },
      {
        key: "night_share",
        header: "Noche",
        sortable: true,
        render: (val) => <span>{Math.round(Number(val) * 100)}%</span>,
      },
      {
        key: "last24",
        header: "Últ. 24 h",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum(Number(val))}</span>,
      },
      {
        key: "z",
        header: "Estado (z)",
        sortable: true,
        render: (val) => {
          if (val === null || val === undefined) {
            return <span className="text-secondary">—</span>;
          }
          const num = Number(val);
          if (Math.abs(num) < 1.5) {
            return <span className="text-secondary">Normal</span>;
          }
          const tone =
            num > 0
              ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
              : "border-sky-500/30 bg-sky-500/10 text-sky-300";
          return (
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
              {num > 0 ? `+${num.toFixed(1)}σ` : `${num.toFixed(1)}σ`}
            </span>
          );
        },
      },
    ],
    [],
  );

  const anomalyColumns = useMemo<TableColumn<PanoramaAnomaly>[]>(
    () => [
      {
        key: "h",
        header: "Hora",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtEpoch(Number(val))}</span>,
      },
      {
        key: "centro",
        header: "Centro",
        sortable: true,
        render: (_, row) => <span className="font-medium text-primary">{row.centro}</span>,
      },
      {
        key: "n",
        header: "Observado",
        sortable: true,
        render: (val) => <span className="font-mono font-semibold">{fmtNum(Number(val))}</span>,
      },
      {
        key: "med",
        header: "Mediana habitual",
        sortable: true,
        render: (val) => <span className="font-mono text-secondary">{fmtNum(Number(val), 1)}</span>,
      },
      {
        key: "kind",
        header: "Desviación",
        sortable: true,
        render: (val, row) => (
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              val === "alza"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-sky-500/30 bg-sky-500/10 text-sky-300"
            }`}
          >
            {String(val)} ({row.z > 0 ? `+${row.z.toFixed(1)}` : row.z.toFixed(1)}σ)
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <section
        aria-label="Filtros de Panorama"
        className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center"
      >
        <div>
          <h1 className="text-xl font-bold text-primary">Panorama operativo</h1>
          <p className="text-xs text-secondary">
            Qué está pasando en el conjunto de centros y por qué · ventana móvil sobre réplica DuckDB.
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Qué muestra Panorama?"
              description="Compara el tráfico entre centros respecto a su línea base habitual para detectar picos de intrusión nocturna o cambios bruscos en el clasificador fuente."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            {PERIODS.map((period) => (
              <button
                key={period.days}
                type="button"
                onClick={() => setDays(period.days)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  days === period.days
                    ? "bg-contrast text-contrast-100"
                    : "text-secondary hover:text-primary"
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filtrar por centro"
            value={siteId ?? ""}
            onChange={(e) => setSiteId(e.target.value ? Number(e.target.value) : null)}
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-primary focus:border-accent focus:outline-none"
          >
            <option value="">Todos los centros</option>
            {(sitesQuery.data ?? []).map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>

          {d?.ms !== undefined && (
            <span className="font-mono text-[11px] text-secondary">{fmtNum(d.ms, 0)} ms</span>
          )}
        </div>
      </section>

      {overviewQuery.isError && (
        <Alert variant="error">
          <strong>No se pudo cargar Panorama:</strong> {getErrorMessage(overviewQuery.error)}
        </Alert>
      )}

      {overviewQuery.isLoading && !d && (
        <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
          Cargando análisis consolidado…
        </div>
      )}

      {d?.empty && (
        <section
          aria-label="Sin datos replicados"
          className="flex flex-col items-center gap-3 rounded-xl border border-border bg-foreground p-8 text-center shadow-xs"
        >
          <IconRadar size={28} className="text-sky-400" />
          <h2 className="text-base font-semibold text-primary">
            Sin datos replicados en este analizador
          </h2>
          <p className="max-w-lg text-xs text-secondary">
            El panel consolidado necesita al menos datos en vivo o una importación histórica desde MongoDB.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/live")}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            >
              Ir a En vivo
            </button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate("/repositorio")}
            >
              Revisar repositorio
            </Button>
          </div>
        </section>
      )}

      {d && !d.empty && k && (
        <>
          {d.narrative && d.narrative.length > 0 && (
            <section
              aria-label="Lectura ejecutiva"
              className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
            >
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                Resumen automático del período
              </div>
              <ul className="flex flex-col gap-1 text-sm text-primary">
                {d.narrative.map((line, idx) => (
                  <li key={idx}>• {line}</li>
                ))}
              </ul>
            </section>
          )}

          {d.drift?.changed && (
            <Alert variant="warning">
              <span className="flex flex-col gap-1 text-xs">
                <strong>Cambio de clasificador en la fuente</strong>
                {d.drift.new.length > 0 && (
                  <span>
                    Aparecen etiquetas nuevas en este período:{" "}
                    {d.drift.new
                      .slice(0, 6)
                      .map((n) => `«${n.label}» (${fmtNum(n.n)})`)
                      .join(", ")}
                    .
                  </span>
                )}
                {d.drift.gone.length > 0 && (
                  <span>
                    Etiquetas que dejan de observarse:{" "}
                    {d.drift.gone
                      .slice(0, 6)
                      .map((g) => `«${g.label}»`)
                      .join(", ")}
                    .
                  </span>
                )}
              </span>
            </Alert>
          )}

          <ScopeSummary scope={d.scope} tracks={k.tracks} />

          <section
            aria-label="Indicadores del período"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-secondary">Tracks totales</span>
                <DeltaChip value={k.tracks_delta} />
              </div>
              <div className="mt-1 text-2xl font-bold text-primary">{fmtNum(k.tracks)}</div>
              <div className="mt-1 text-[11px] text-secondary">
                {cov?.comparable
                  ? `vs ${fmtNum(k.tracks_prev)} en período anterior`
                  : "Comparación pausada (<80% cobertura)"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Embarcaciones</span>
              <div className="mt-1 text-2xl font-bold text-cyan-300">
                {fmtNum(k.embarcaciones)}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                {k.tracks ? `${Math.round((k.embarcaciones / k.tracks) * 100)}% del total` : "—"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Personas</span>
              <div className="mt-1 text-2xl font-bold text-emerald-300">
                {fmtNum(k.personas)}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                {k.tracks ? `${Math.round((k.personas / k.tracks) * 100)}% del total` : "—"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Actividad nocturna (21–07 h)</span>
              <div className="mt-1 text-2xl font-bold text-sky-300">
                {k.night_share !== null ? `${Math.round(k.night_share * 100)}%` : "—"}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                {fmtNum(k.hours_observed, 0)} horas observadas en {fmtNum(k.sites)} centros
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-secondary">Alertas de correlación</span>
                <DeltaChip value={al?.delta} invert />
              </div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {fmtNum(al?.alertas)}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                de {fmtNum(al?.correlaciones)} correlaciones
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Evitables por modelo / etiquetas</span>
              <div className="mt-1 text-2xl font-bold text-rose-300">
                {fmtNum(al?.evitables)}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                Tasa alerta:{" "}
                {al?.alert_rate !== null && al?.alert_rate !== undefined
                  ? `${Math.round(al.alert_rate * 100)}%`
                  : "—"}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Video analizado</span>
              <div className="mt-1 text-2xl font-bold text-primary">
                {fmtNum(d.video?.ok)} analiz.
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                {fmtNum(d.video?.confirmed)} confirmados · {fmtNum(d.video?.frames)} frames
              </div>
            </div>

            <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
              <span className="text-xs text-secondary">Modelo clasificador</span>
              <div className="mt-1 text-2xl font-bold text-violet-300">
                {d.model?.active_model?.macro_f1
                  ? `${Math.round(d.model.active_model.macro_f1 * 100)}% F1`
                  : "Sin modelo"}
              </div>
              <div className="mt-1 text-[11px] text-secondary">
                {fmtNum(d.model?.reliable)} predicciones fiables · {fmtNum(d.model?.fp_filtered)} FP filtrados
              </div>
            </div>
          </section>

          <section aria-label="Tendencias temporales por clase">
            <TrendCharts daily={d.daily} hourly={d.hourly} classes={clsList} />
          </section>

          <section
            aria-label="Distribución horaria y por clase"
            className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]"
          >
            <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-primary">
                  Cuándo ocurren — día vs hora local
                </h2>
                <span className="text-xs text-secondary">America/Santiago</span>
              </div>
              <ActivityHeatGrid matrix={d.heat ?? []} nightRange={d.params?.night} />
            </div>

            <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-primary">Distribución por clase</h2>
              <div className="flex flex-col gap-2.5">
                {(d.classes ?? []).map((cls) => {
                  const pct = k.tracks ? Math.round((cls.n / k.tracks) * 100) : 0;
                  return (
                    <div key={cls.clase} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-primary">{cls.clase}</span>
                        <span className="flex items-center gap-2 font-mono text-secondary">
                          <DeltaChip value={cls.delta} />
                          {fmtNum(cls.n)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-background">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, pct)}%`,
                            backgroundColor: colorFor(cls.clase),
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section aria-label="Centros y anomalías" className="flex flex-col gap-4">
            <DataTableWidget
              title="Centros en este período"
              subtitle="Haz clic en un centro para abrir su análisis detallado 360"
              data={d.sites ?? []}
              columns={siteColumns}
              pageSize={10}
              rowKey={(row) => row.site_id}
              onRowClick={(row) => navigate(`/360?site=${row.site_id}`)}
            />

            {(d.anomalies ?? []).length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                  <IconAlertTriangle size={15} />
                  Horas anómalas recientes (últimas 48 h respecto a la mediana histórica por hora)
                </div>
                <DataTableWidget
                  title="Anomalías detectadas (últimas 48 h)"
                  data={d.anomalies ?? []}
                  columns={anomalyColumns}
                  pageSize={8}
                  rowKey={(row) => `${row.site_id}-${row.h}`}
                  onRowClick={(row) => navigate(`/360?site=${row.site_id}`)}
                />
              </div>
            )}
          </section>

          <section
            aria-label="Zonas de alerta y calidad ML"
            className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          >
            <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-primary">
                Zonas con más alertas en el período
              </h2>
              {!(al?.zonas?.length) ? (
                <p className="text-xs text-secondary">Sin alertas de zona en esta ventana.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {al.zonas.map((z) => (
                    <div
                      key={z.zona}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-primary">{z.zona}</span>
                      <span className="font-mono font-semibold text-amber-300">
                        {fmtNum(z.n)} alertas
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-primary">
                Centros con más alertas de correlación
              </h2>
              {!(al?.centros?.length) ? (
                <p className="text-xs text-secondary">Sin alertas por centro en esta ventana.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {al.centros.map((c) => (
                    <button
                      key={c.site_id}
                      type="button"
                      onClick={() => navigate(`/360?site=${c.site_id}`)}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-left text-xs transition hover:border-accent"
                    >
                      <span className="font-medium text-primary">{c.centro}</span>
                      <span className="font-mono font-semibold text-amber-300">
                        {fmtNum(c.n)} alertas
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <BehaviorSummaryPanel behavior={d.behavior} />

          {(d.cloud ?? []).length > 0 && <TagCloudCard items={d.cloud ?? []} />}
        </>
      )}
    </div>
  );
}
