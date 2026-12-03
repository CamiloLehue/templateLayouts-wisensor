import { useState } from "react";
import { IconPlayerPlay, IconPlayerStop, IconPlus, IconRefresh, IconTrash } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtDur, fmtNum } from "@/utils/format";
import { useJobActions } from "../hooks/useSources";
import type { TransferJob } from "../types/sources.types";

const JOB_STATUS_STYLE: Record<string, string> = {
  done: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  running: "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  queued: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  error: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  cancelled: "border-border bg-background text-secondary",
};

export interface JobsTabProps {
  jobs: TransferJob[];
  isLoading: boolean;
  error: unknown;
  canMutate: boolean;
  onNewJob: () => void;
}

/** Batch clone / migrate / replicate / workspace import job monitor with logs and watermarks. */
export function JobsTab({ jobs, isLoading, error, canMutate, onNewJob }: JobsTabProps) {
  const { run, cancel, resetState, remove } = useJobActions();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-secondary">
          Traspaso por lotes SQL ↔ SQL, SQL ↔ MongoDB o hacia el workspace DuckDB local.
        </p>
        {canMutate && (
          <Button
            type="button"
            size="sm"
            variant="solid"
            leftIcon={<IconPlus size={14} />}
            onClick={onNewJob}
          >
            Nuevo job
          </Button>
        )}
      </div>

      {Boolean(error) && (
        <Alert variant="error">
          {getErrorMessage(error, "No se pudieron cargar los jobs")}
        </Alert>
      )}

      {isLoading && !jobs.length && (
        <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
          Cargando cola de jobs…
        </div>
      )}

      {!isLoading && !jobs.length && (
        <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
          No hay jobs registrados todavía.
        </div>
      )}

      <div className="space-y-3">
        {jobs.map((job) => {
          const p = job.progress ?? {};
          const objs = Object.entries(p.objects ?? {});
          const totalEst = objs.reduce((sum, [, o]) => sum + (o.estimate ?? 0), 0);
          const pct =
            job.status === "done"
              ? 100
              : totalEst > 0
                ? Math.min(100, ((p.rows ?? 0) / totalEst) * 100)
                : p.objects_total
                  ? ((p.objects_done ?? 0) / p.objects_total) * 100
                  : 0;
          const isOpen = Boolean(expanded[job.id]);
          const isActive = job.status === "running" || job.status === "queued";

          return (
            <article
              key={job.id}
              className="space-y-2.5 rounded-xl border border-border bg-foreground p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm font-semibold text-primary">{job.name}</strong>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      JOB_STATUS_STYLE[job.status] ?? JOB_STATUS_STYLE.cancelled
                    }`}
                  >
                    {job.status}
                  </span>
                  <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                    {job.kind}
                  </span>
                  {job.interval_seconds ? (
                    <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-300">
                      cada {fmtDur(job.interval_seconds)}
                    </span>
                  ) : null}
                  {job.next_run_at ? (
                    <span className="text-[11px] text-secondary">
                      próxima: {fmtDate(job.next_run_at)}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-secondary">
                    {fmtNum(p.rows ?? 0)} filas · {fmtNum(p.rate ?? 0)} filas/s
                  </span>
                  {canMutate && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={<IconPlayerPlay size={13} />}
                        disabled={isActive || run.isPending}
                        onClick={() => void run.mutateAsync(job.id)}
                      >
                        Ejecutar
                      </Button>
                      {(isActive || Boolean(job.interval_seconds)) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          leftIcon={<IconPlayerStop size={13} />}
                          onClick={() => void cancel.mutateAsync(job.id)}
                        >
                          Detener
                        </Button>
                      )}
                    </>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [job.id]: !prev[job.id] }))
                    }
                  >
                    {isOpen ? "Ocultar" : "Detalle"}
                  </Button>
                  {canMutate && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (window.confirm(`¿Eliminar job ${job.name}?`)) {
                          void remove.mutateAsync(job.id);
                        }
                      }}
                    >
                      <IconTrash size={13} />
                    </Button>
                  )}
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full bg-brand-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                />
              </div>

              <p className="text-[11px] text-secondary">
                {p.objects_done ?? 0}/{p.objects_total ?? 0} objetos
                {p.current ? ` · procesando ${p.current}` : ""} · creado {fmtDate(job.created_at)}
                {job.finished_at && job.started_at
                  ? ` · duración ${fmtDur(job.finished_at - job.started_at)}`
                  : ""}
              </p>

              {job.error && (
                <p className="font-mono text-[11px] text-rose-600 dark:text-rose-400">
                  {job.error}
                </p>
              )}

              {isOpen && (
                <div className="grid gap-4 border-t border-border/60 pt-3 lg:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="font-semibold text-primary">Objetos</h4>
                    {objs.map(([name, o]) => (
                      <div key={name} className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px]">
                          {o.status}
                        </span>
                        <span className="text-primary">{name}</span>
                        <span className="text-secondary">→ {o.target || "workspace"}</span>
                        <span className="text-secondary">
                          ({fmtNum(o.rows ?? 0)}
                          {o.estimate ? ` / ${fmtNum(o.estimate)}` : ""})
                        </span>
                      </div>
                    ))}

                    {job.state && Object.keys(job.state).length > 0 && (
                      <div className="space-y-1 pt-2">
                        <h4 className="font-semibold text-primary">Marcas de agua</h4>
                        {Object.entries(job.state).map(([k, v]) => (
                          <p key={k} className="font-mono text-[11px] text-secondary">
                            {k}: {String(v.watermark)}
                          </p>
                        ))}
                        {canMutate && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            leftIcon={<IconRefresh size={13} />}
                            onClick={() => void resetState.mutateAsync(job.id)}
                          >
                            Reiniciar marcas
                          </Button>
                        )}
                      </div>
                    )}

                    <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-[10px] text-secondary">
                      {JSON.stringify(job.spec ?? {}, null, 2)}
                    </pre>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-semibold text-primary">Registro</h4>
                    <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-[10px] text-secondary">
                      {job.log || "—"}
                    </pre>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
