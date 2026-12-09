import { useState } from "react";
import { IconActivityHeartbeat, IconBuilding, IconRefresh, IconServer } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { AnalyzerSessionBridge } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { ServicesPanel } from "@/template/services-panel";
import { fmtNum } from "@/utils/format";
import { ServiceStatusDot } from "../components/ServiceStatusDot";
import { useServices } from "../hooks/useServices";
import type { SystemServiceInfo } from "../types/servicesStatus.types";

type ServicesTab = "infra" | "company";

const CATEGORY_LABELS: Record<string, string> = {
  runtime: "Runtime y API",
  database: "Motores de Base de Datos",
  ai: "Inteligencia Artificial y Visión",
  ingestion: "Ingesta y API Externa",
  worker: "Workers en Segundo Plano",
};

const CATEGORY_ORDER = ["runtime", "database", "ai", "ingestion", "worker"];

function StatusTextBadge({ status }: { status: SystemServiceInfo["status"] }) {
  const styles =
    status === "green"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : status === "yellow"
        ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300";
  const text =
    status === "green" ? "Operativo" : status === "yellow" ? "Atención" : "Error";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles}`}>
      <ServiceStatusDot status={status} pulse={status === "green"} />
      <span>{text}</span>
    </span>
  );
}

/**
 * Administration Services diagnostics page (`/template/servicios`), displaying
 * live system infrastructure (Python, PostgreSQL, DuckDB, MongoDB, ML, workers)
 * plus company-assigned template services and logs.
 */
export function ServicesStatusPage() {
  const [tab, setTab] = useState<ServicesTab>("infra");
  const {
    services,
    summary,
    counts,
    overall,
    isLoading,
    isFetching,
    isError,
    error,
    refreshNow,
  } = useServices();
  const [manualSpin, setManualSpin] = useState(false);

  const handleRefresh = async () => {
    setManualSpin(true);
    try {
      await refreshNow();
    } finally {
      setManualSpin(false);
    }
  };

  const grouped = CATEGORY_ORDER.map((cat) => ({
    cat,
    title: CATEGORY_LABELS[cat] ?? cat,
    items: services.filter((s) => s.category === cat),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <IconServer size={18} className="text-primary" />
            <h1 className="text-lg font-bold text-primary">Servicios del Sistema</h1>
            {services.length > 0 && <StatusTextBadge status={overall} />}
          </div>
          <p className="text-xs text-secondary">
            Monitoreo en tiempo real de runtime Python, DuckDB, PostgreSQL, MongoDB, modelos IA y workers activos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs">
            <ServiceStatusDot status="green" label={`${counts.green} OK`} />
            <ServiceStatusDot status="yellow" label={`${counts.yellow} Atención`} />
            <ServiceStatusDot status="red" label={`${counts.red} Error`} />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={<IconRefresh size={14} />}
            isLoading={manualSpin || isFetching}
            onClick={() => void handleRefresh()}
          >
            Actualizar estado
          </Button>
        </div>
      </header>

      <nav className="flex flex-wrap gap-1.5" aria-label="Vistas de servicios">
        <Button
          type="button"
          size="sm"
          variant={tab === "infra" ? "solid" : "outline"}
          leftIcon={<IconActivityHeartbeat size={14} />}
          onClick={() => setTab("infra")}
        >
          Infraestructura y motores ({counts.total})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "company" ? "solid" : "outline"}
          leftIcon={<IconBuilding size={14} />}
          onClick={() => setTab("company")}
        >
          Servicios asignados y logs
        </Button>
      </nav>

      {tab === "infra" && (
        <div className="space-y-5">
          {isError && (
            <Alert variant="error">
              {getErrorMessage(error, "No se pudo consultar el estado de los servicios.")}
            </Alert>
          )}

          {isLoading && services.length === 0 ? (
            <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
              Consultando servicios activos del backend…
            </div>
          ) : (
            grouped.map((group) => (
              <section key={group.cat} className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-secondary">
                  {group.title}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((svc) => (
                    <article
                      key={svc.id}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-foreground p-4 text-xs shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-primary">
                            {svc.name}
                          </h3>
                          <p className="mt-0.5 font-mono text-[11px] text-secondary">
                            {svc.version}
                          </p>
                        </div>
                        <StatusTextBadge status={svc.status} />
                      </div>

                      <p className="text-secondary">{svc.summary}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-secondary">
                        <span className="font-mono">id: {svc.id}</span>
                        <span>
                          {svc.latency_ms != null ? `${fmtNum(svc.latency_ms, 1)} ms` : "—"}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))
          )}

          {summary && (
            <p className="text-right font-mono text-[11px] text-secondary">
              Diagnóstico completado en {fmtNum(summary.ms, 1)} ms · actualización automática cada 30 s
            </p>
          )}
        </div>
      )}

      {tab === "company" && <ServicesPanel />}
    </div>
  );
}
