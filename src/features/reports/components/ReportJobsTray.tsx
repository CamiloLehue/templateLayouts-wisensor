import { useState } from "react";
import { IconCheck, IconChevronDown, IconChevronUp, IconLoader2, IconX } from "@tabler/icons-react";
import { Link, useInRouterContext } from "react-router";
import { Button } from "@/components/ui";
import { usePermissions } from "@/features/auth";
import { fmtNum } from "@/utils/format";
import { REPORT_ACTIVE_STATUSES, computeReportTimes, useActiveReportJobs, useReportActions } from "../hooks/useReports";
import { fmtReportDuration } from "../libs/reportFormat";
import {
  ReportFilesBar,
  ReportStatusBadge,
} from "./ReportProgressCard";

const DISMISSED_STORAGE_KEY = "wa.jobs.dismissed";

function readDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeDismissed(set: Set<string>): void {
  try {
    localStorage.setItem(
      DISMISSED_STORAGE_KEY,
      JSON.stringify(Array.from(set).slice(-200)),
    );
  } catch {
    // storage unavailable
  }
}

export interface ReportJobsTrayProps {
  enabled?: boolean;
  initialMinimized?: boolean;
}

/**
 * Floating bottom-right tray displaying active and recently completed report jobs
 * with live ETA, cancel button, and authenticated `Blob` download triggers.
 */
export function ReportJobsTray({
  enabled = true,
  initialMinimized = false,
}: ReportJobsTrayProps) {
  const inRouter = useInRouterContext();
  const { canMutate } = usePermissions();
  const activeQuery = useActiveReportJobs(enabled);
  const { cancel } = useReportActions();

  const [minimized, setMinimized] = useState(initialMinimized);
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed());

  const rawList = Array.isArray(activeQuery.data) ? activeQuery.data : [];
  const jobs = rawList.filter(
    (j) =>
      j &&
      typeof j.id === "string" &&
      typeof j.title === "string" &&
      typeof j.status === "string",
  );

  const visible = jobs.filter(
    (j) => REPORT_ACTIVE_STATUSES.has(j.status) || !dismissed.has(j.id),
  );
  if (!visible.length) return null;

  const activeCount = visible.filter((j) => REPORT_ACTIVE_STATUSES.has(j.status)).length;
  const firstRunningPct =
    visible.find((j) => j.status === "running")?.progress?.pct ?? 0;

  const dismiss = (id: string) => {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeDismissed(next);
      return next;
    });
  };

  return (
    <aside
      aria-label="Cola de informes"
      className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-foreground/95 text-xs shadow-xl backdrop-blur-md"
    >
      <button
        type="button"
        onClick={() => setMinimized((m) => !m)}
        className="flex w-full items-center gap-2 border-b border-border/60 bg-background/70 px-3 py-2 text-left font-semibold text-primary"
      >
        {activeCount > 0 ? (
          <IconLoader2 size={14} className="animate-spin text-cyan-400" />
        ) : (
          <IconCheck size={14} className="text-emerald-400" />
        )}
        <span className="flex-1 truncate">
          {activeCount > 0
            ? `Generando ${activeCount} informe${activeCount > 1 ? "s" : ""}`
            : "Informes listos"}
        </span>
        {minimized && activeCount > 0 && (
          <span className="font-mono text-[11px] text-secondary">
            {fmtNum(firstRunningPct, 0)}%
          </span>
        )}
        {minimized ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
      </button>

      {!minimized && (
        <div className="max-h-80 space-y-2.5 overflow-auto p-3">
          {visible.map((job) => {
            const active = REPORT_ACTIVE_STATUSES.has(job.status);
            const pct = job.status === "done" ? 100 : job.progress?.pct ?? 0;
            const { elapsed, eta } = computeReportTimes(job);

            return (
              <div
                key={job.id}
                className="space-y-1.5 rounded-lg border border-border/70 bg-background/70 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <strong className="line-clamp-2 text-primary">{job.title}</strong>
                  <div className="flex shrink-0 items-center gap-1">
                    <ReportStatusBadge status={job.status} />
                    {!active && (
                      <button
                        type="button"
                        aria-label={`Ocultar ${job.title}`}
                        onClick={() => dismiss(job.id)}
                        className="rounded p-0.5 text-secondary hover:text-primary"
                      >
                        <IconX size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {active && (
                  <>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground">
                      <div
                        className="h-full rounded-full bg-cyan-500 transition-all"
                        style={{ width: `${Math.max(job.status === "queued" ? 0 : 4, pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-secondary">
                      <span className="truncate">
                        {job.progress?.stage || "Preparando"}
                        {job.progress?.detail ? ` · ${job.progress.detail}` : ""}
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {fmtNum(pct, 0)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-secondary">
                        {fmtReportDuration(elapsed)}
                        {eta != null ? ` · ~${fmtReportDuration(eta)}` : ""}
                      </span>
                      {canMutate && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => cancel.mutate(job.id)}
                        >
                          Cancelar
                        </Button>
                      )}
                    </div>
                  </>
                )}

                {job.status === "done" && <ReportFilesBar job={job} />}
                {job.status === "error" && (
                  <p className="text-[11px] text-rose-500">{job.error || "Error"}</p>
                )}
              </div>
            );
          })}

          <div className="border-t border-border/60 pt-1.5 text-right">
            {inRouter ? (
              <Link to="/informes" className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400">
                Abrir historial en Informes →
              </Link>
            ) : (
              <a href="/informes" className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400">
                Abrir historial en Informes →
              </a>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
