import { useMemo, useState } from "react";
import { IconPlayerStop, IconTrash } from "@tabler/icons-react";
import { useSearchParams } from "react-router";
import { Alert, Button } from "@/components/ui";
import { DataTableWidget } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { BatchReportForm } from "../components/BatchReportForm";
import { DatasetReportForm } from "../components/DatasetReportForm";
import { GlobalReportForm } from "../components/GlobalReportForm";
import { OperationalReportForm } from "../components/OperationalReportForm";
import {
  ReportFilesBar,
  ReportStatusBadge,
} from "../components/ReportProgressCard";
import { fmtReportDuration } from "../libs/reportFormat";
import {
  REPORT_ACTIVE_STATUSES,
  computeReportTimes,
  useActiveReportJobs,
  useReportActions,
  useReportsHistory,
  useSystemInfo,
} from "../hooks/useReports";
import type { ReportJob, ReportKind } from "../types/reports.types";

const MODE_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: "operativo", label: "Informe operativo del centro" },
  { id: "global", label: "Informe general global" },
  { id: "lote", label: "Cierre · todos los centros" },
  { id: "dataset", label: "Informe por dataset" },
];

/**
 * Asynchronous PDF/Excel/CSV reporting center (`/informes`):
 * Operational, global, batch ZIP, and dataset reports with live progress and history table.
 */
export default function ReportsPage() {
  const { canMutate } = usePermissions();
  const [searchParams] = useSearchParams();
  const initialDataset = searchParams.get("dataset") ?? "";
  const initialModeParam = searchParams.get("mode") as ReportKind | null;

  const [mode, setMode] = useState<ReportKind>(
    initialDataset ? "dataset" : initialModeParam ?? "operativo",
  );

  const activeQuery = useActiveReportJobs();
  const historyQuery = useReportsHistory();
  const sysQuery = useSystemInfo();
  const { cancel, remove } = useReportActions();

  const activeJobs = useMemo(
    () => (Array.isArray(activeQuery.data) ? activeQuery.data : []),
    [activeQuery.data],
  );
  const history = useMemo(
    () => (Array.isArray(historyQuery.data) ? historyQuery.data : []),
    [historyQuery.data],
  );

  const liveById = useMemo(() => {
    const map = new Map<string, ReportJob>();
    for (const j of activeJobs) map.set(j.id, j);
    return map;
  }, [activeJobs]);

  const rows = useMemo(
    () =>
      history.map((r) => {
        const live = liveById.get(r.id);
        return live && REPORT_ACTIVE_STATUSES.has(r.status)
          ? { ...r, ...live }
          : r;
      }),
    [history, liveById],
  );

  const sys = sysQuery.data;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">Informes</h1>
          <p className="text-xs text-secondary">
            Informes operativos por centro, consolidados globales, cierres en lote (ZIP) y datasets en PDF, Excel y CSV.
          </p>
        </div>

        {sys?.duckdb && (
          <div className="text-right text-[11px] text-secondary">
            <p>
              Motor: DuckDB {sys.duckdb.threads} hilos · {sys.duckdb.memory_limit}
            </p>
            {sys.cache && (
              <p>
                Caché: {sys.cache.entries} resultados · {sys.cache.hits} aciertos ·{" "}
                {fmtNum(sys.cache.saved_s, 1)} s ahorrados
              </p>
            )}
          </div>
        )}
      </header>

      <nav className="flex flex-wrap gap-1.5" aria-label="Tipos de informe">
        {MODE_TABS.map((t) => (
          <Button
            key={t.id}
            type="button"
            size="sm"
            variant={mode === t.id ? "solid" : "outline"}
            onClick={() => setMode(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </nav>

      {mode === "operativo" && (
        <OperationalReportForm activeJobs={activeJobs} canMutate={canMutate} />
      )}
      {mode === "global" && (
        <GlobalReportForm activeJobs={activeJobs} canMutate={canMutate} />
      )}
      {mode === "lote" && (
        <BatchReportForm activeJobs={activeJobs} canMutate={canMutate} />
      )}
      {mode === "dataset" && (
        <DatasetReportForm
          initialDataset={initialDataset}
          activeJobs={activeJobs}
          canMutate={canMutate}
        />
      )}

      {historyQuery.isError && (
        <Alert variant="error">
          {getErrorMessage(historyQuery.error, "No se pudo cargar historial")}
        </Alert>
      )}

      <DataTableWidget
        title="Historial de informes"
        data={rows}
        pageSize={10}
        rowKey={(r) => r.id}
        columns={[
          { key: "title", header: "Informe" },
          {
            key: "status",
            header: "Estado",
            render: (v, r) => (
              <div className="space-y-1">
                <ReportStatusBadge status={String(v || "done")} />
                {REPORT_ACTIVE_STATUSES.has(r.status) && (
                  <p className="font-mono text-[10px] text-secondary">
                    {fmtNum(r.progress?.pct ?? 0, 0)}% · {r.progress?.stage ?? ""}
                  </p>
                )}
              </div>
            ),
          },
          { key: "dataset", header: "Origen", render: (v) => String(v || "—") },
          {
            key: "created_at",
            header: "Fecha",
            render: (v) => fmtDate(v as number | null),
          },
          {
            key: "timings",
            header: "Tiempo",
            render: (v, r) => {
              if (REPORT_ACTIVE_STATUSES.has(r.status)) {
                return fmtReportDuration(computeReportTimes(r).elapsed);
              }
              const ms = (v as ReportJob["timings"])?.total;
              if (ms == null) return "—";
              return ms >= 1000
                ? `${fmtNum(ms / 1000, 2)} s`
                : `${fmtNum(ms, 0)} ms`;
            },
          },
          {
            key: "files",
            header: "Descargas",
            render: (_, r) => <ReportFilesBar job={r} />,
          },
          {
            key: "id",
            header: "",
            render: (v, r) =>
              !canMutate ? null : REPORT_ACTIVE_STATUSES.has(r.status) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<IconPlayerStop size={13} />}
                  onClick={() => void cancel.mutateAsync(String(v))}
                >
                  Cancelar
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Eliminar ${r.title}`}
                  onClick={() => void remove.mutateAsync(String(v))}
                >
                  <IconTrash size={13} />
                </Button>
              ),
          },
        ]}
      />
    </div>
  );
}
