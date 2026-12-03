import { useState, type ReactNode } from "react";
import { IconDownload, IconPlayerStop } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import {
  REPORT_ACTIVE_STATUSES,
  computeReportTimes,
  useReportActions,
  useReportJobDetail,
} from "../hooks/useReports";
import {
  REPORT_FORMAT_LABELS,
  fmtFileSize,
  fmtReportDuration,
} from "../libs/reportFormat";
import { reportsService } from "../services/reports.service";
import type { ReportJob } from "../types/reports.types";

const STATUS_META: Record<string, { label: string; cls: string }> = {
  queued: {
    label: "En cola",
    cls: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  running: {
    label: "Generando",
    cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  },
  done: {
    label: "Listo",
    cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  error: {
    label: "Error",
    cls: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
  cancelled: {
    label: "Cancelado",
    cls: "border-border bg-background text-secondary",
  },
};

export function ReportStatusBadge({ status }: { status?: string }) {
  const info = STATUS_META[status ?? ""] ?? {
    label: status || "—",
    cls: "border-border bg-background text-secondary",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${info.cls}`}>
      {info.label}
    </span>
  );
}

/** Triggers authenticated `Blob` download for generated report formats (`pdf`, `xlsx`, `csv`, `zip`). */
export function ReportFilesBar({ job }: { job: ReportJob }) {
  const files = Object.entries(job.files ?? {});
  const [downloadingFmt, setDownloadingFmt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!files.length) return null;

  const handleDownload = async (fmt: string) => {
    setDownloadingFmt(fmt);
    setError(null);
    try {
      await reportsService.downloadFile(job.id, fmt);
    } catch (err) {
      setError(getErrorMessage(err, `Error descargando ${fmt.toUpperCase()}`));
    } finally {
      setDownloadingFmt(null);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {files.map(([fmt, file]) => (
          <Button
            key={fmt}
            type="button"
            size="sm"
            variant="solid"
            leftIcon={<IconDownload size={13} />}
            isLoading={downloadingFmt === fmt}
            onClick={() => void handleDownload(fmt)}
          >
            {REPORT_FORMAT_LABELS[fmt] ?? fmt.toUpperCase()} ({fmtFileSize(file.size)})
          </Button>
        ))}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}

export function ReportDoneSummary({ job }: { job: ReportJob }) {
  const stages: Array<[string, string]> = [
    ["recoleccion", "Datos y análisis"],
    ["pdf", "PDF"],
    ["xlsx", "Excel"],
    ["csv", "CSV"],
    ["total", "Total"],
  ];
  const timings = job.timings ?? {};
  const maxStage = Math.max(
    1,
    ...stages.filter(([k]) => k !== "total").map(([k]) => timings[k] ?? 0),
  );

  return (
    <div className="space-y-3 pt-2">
      {job.summary?.kpis && job.summary.kpis.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {job.summary.kpis.slice(0, 12).map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-lg border border-border bg-background/60 p-2.5 text-xs"
            >
              <p className="text-[11px] text-secondary">{kpi.label}</p>
              <p className="mt-0.5 text-sm font-bold text-primary">{kpi.text}</p>
            </div>
          ))}
        </div>
      )}

      {job.timings && (
        <div className="space-y-1 text-xs">
          <h4 className="font-semibold text-primary">Tiempo de generación</h4>
          {stages
            .filter(([k]) => timings[k] != null)
            .map(([k, lbl]) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-28 text-secondary">{lbl}</span>
                {k !== "total" ? (
                  <div className="h-2 flex-1 overflow-hidden rounded bg-background">
                    <div
                      className="h-full rounded bg-cyan-500"
                      style={{ width: `${Math.min(100, ((timings[k] ?? 0) / maxStage) * 100)}%` }}
                    />
                  </div>
                ) : (
                  <div className="flex-1" />
                )}
                <span className="w-16 text-right font-mono text-primary">
                  {(timings[k] ?? 0) >= 1000
                    ? `${fmtNum((timings[k] ?? 0) / 1000, 2)} s`
                    : `${fmtNum(timings[k] ?? 0, 0)} ms`}
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Live progress and completion card for an asynchronous report job. */
export function ReportProgressCard({
  id,
  activeJobs,
  canMutate = true,
  renderDone,
}: {
  id: string;
  activeJobs: ReportJob[];
  canMutate?: boolean;
  renderDone?: (job: ReportJob) => ReactNode;
}) {
  const { cancel } = useReportActions();
  const live = activeJobs.find((j) => j.id === id);
  const detailQuery = useReportJobDetail(id, live?.status);
  const job = live && REPORT_ACTIVE_STATUSES.has(live.status)
    ? { ...detailQuery.data, ...live }
    : detailQuery.data ?? live;

  if (!job) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-6 text-xs text-secondary">
        Preparando informe en el servidor…
      </div>
    );
  }

  const active = REPORT_ACTIVE_STATUSES.has(job.status);
  const pct = job.status === "done" ? 100 : job.progress?.pct ?? 0;
  const { elapsed, eta } = computeReportTimes(job);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-primary">{job.title}</h3>
        <ReportStatusBadge status={job.status} />
      </div>

      {active && (
        <div className="space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full bg-cyan-500 transition-all"
              style={{ width: `${Math.max(job.status === "queued" ? 0 : 3, pct)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-secondary">
            <span>
              {job.progress?.stage || "Preparando"}
              {job.progress?.detail ? ` · ${job.progress.detail}` : ""}
            </span>
            <span className="font-mono font-semibold text-primary">
              {fmtNum(pct, 0)}%
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-secondary">
              Transcurrido: <strong>{fmtReportDuration(elapsed)}</strong>
              {eta != null ? ` · Restante est.: ~${fmtReportDuration(eta)}` : ""}
            </span>
            {canMutate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconPlayerStop size={13} />}
                onClick={() => cancel.mutate(job.id)}
              >
                Cancelar
              </Button>
            )}
          </div>
        </div>
      )}

      {job.status === "done" && (
        <div className="space-y-2">
          <p className="text-secondary">
            Completado en {fmtReportDuration(elapsed)}.
          </p>
          <ReportFilesBar job={job} />
          {renderDone?.(job)}
        </div>
      )}

      {(job.status === "error" || job.status === "cancelled") && (
        <Alert variant="error">{job.error || "El informe no se completó."}</Alert>
      )}
    </div>
  );
}
