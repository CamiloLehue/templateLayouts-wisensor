import { useZonesList } from "@/features/zones";
import { fmtDate, fmtNum } from "@/utils/format";
import type { ConnectionRecord, DatasetSummaryItem, TransferJob } from "../types/sources.types";

const GUIDE_STEPS = [
  {
    tab: "connections" as const,
    title: "1. Conectar fuentes",
    desc: "Registra MySQL, PostgreSQL, MongoDB, SQL Server o SQLite por IP local, privada, pública o túnel SSH.",
  },
  {
    tab: "explorer" as const,
    title: "2. Explorar",
    desc: "Revisa esquemas, colecciones, claves foráneas y ejecuta consultas SQL directamente en el origen.",
  },
  {
    tab: "jobs" as const,
    title: "3. Clonar / migrar / importar",
    desc: "Copia bases completas, traspasa tablas o configura réplicas incrementales hacia DuckDB.",
  },
  {
    tab: "repo" as const,
    title: "4. Réplica en vivo (/repo)",
    desc: "Sincroniza detecciones, tracks, correlaciones y zonas vigentes desde MongoDB.",
  },
];

export interface SourcesOverviewTabProps {
  connections: ConnectionRecord[];
  jobs: TransferJob[];
  datasets: DatasetSummaryItem[];
  onSwitchTab: (tab: "repo" | "connections" | "explorer" | "jobs") => void;
}

/** Architectural overview (`Dashboard.jsx` parity) with KPIs, workflow cards, recent jobs, and DuckDB datasets. */
export function SourcesOverviewTab({
  connections,
  jobs,
  datasets,
  onSwitchTab,
}: SourcesOverviewTabProps) {
  const zonesQuery = useZonesList();
  const profilesCount = new Set(connections.map((c) => c.profile || "default")).size;
  const totalRows = datasets.reduce((sum, d) => sum + (d.rows ?? 0), 0);
  const geoDatasets = datasets.filter((d) => Boolean(d.suggested?.lat)).length;
  const scheduledReplicas = jobs.filter((j) => Boolean(j.interval_seconds)).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-foreground p-3.5 text-xs">
          <p className="text-secondary">Conexiones</p>
          <p className="mt-1 text-2xl font-bold text-primary">{connections.length}</p>
          <p className="text-[11px] text-secondary">{profilesCount} perfil(es)</p>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 text-xs">
          <p className="text-secondary">Datasets locales</p>
          <p className="mt-1 text-2xl font-bold text-primary">{datasets.length}</p>
          <p className="text-[11px] text-secondary">
            {fmtNum(totalRows)} filas · {geoDatasets} con coordenadas
          </p>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 text-xs">
          <p className="text-secondary">Zonas</p>
          <p className="mt-1 text-2xl font-bold text-primary">
            {zonesQuery.data?.length ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-foreground p-3.5 text-xs">
          <p className="text-secondary">Jobs</p>
          <p className="mt-1 text-2xl font-bold text-primary">{jobs.length}</p>
          <p className="text-[11px] text-secondary">
            {scheduledReplicas} réplica(s) programada(s)
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {GUIDE_STEPS.map((step) => (
          <button
            key={step.tab}
            type="button"
            onClick={() => onSwitchTab(step.tab)}
            className="rounded-xl border border-border bg-foreground p-4 text-left text-xs transition hover:border-brand-500/60"
          >
            <strong className="text-sm font-semibold text-primary">{step.title}</strong>
            <p className="mt-1.5 text-secondary">{step.desc}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">Últimos jobs</h3>
          {jobs.slice(0, 8).map((j) => (
            <div
              key={j.id}
              className="flex items-center justify-between gap-2 border-b border-border/40 py-1.5 last:border-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                  {j.status}
                </span>
                <span className="truncate font-medium text-primary">{j.name}</span>
              </div>
              <span className="shrink-0 text-[11px] text-secondary">
                {fmtNum(j.progress?.rows ?? 0)} filas · {fmtDate(j.created_at)}
              </span>
            </div>
          ))}
          {!jobs.length && <p className="text-secondary">Sin jobs registrados.</p>}
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">Datasets recientes</h3>
          {datasets.slice(0, 8).map((d) => (
            <div
              key={d.name}
              className="flex items-center justify-between gap-2 border-b border-border/40 py-1.5 last:border-none"
            >
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <strong className="truncate font-mono text-primary">{d.name}</strong>
                {d.suggested?.lat && (
                  <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-300">
                    geo
                  </span>
                )}
                {d.suggested?.time && (
                  <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-secondary">
                    tiempo
                  </span>
                )}
                {d.suggested?.entity && (
                  <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] text-secondary">
                    entidad: {d.suggested.entity}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-mono text-[11px] text-secondary">
                {fmtNum(d.rows ?? 0)} filas
              </span>
            </div>
          ))}
          {!datasets.length && <p className="text-secondary">Sin datasets locales.</p>}
        </section>
      </div>
    </div>
  );
}
