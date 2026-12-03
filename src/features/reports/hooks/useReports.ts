import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { toLocalIsoInput } from "../libs/reportFormat";
import {
  REPORTS_ACTIVE_KEY,
  REPORTS_HISTORY_KEY,
  SYSTEM_INFO_KEY,
  reportJobKey,
  reportOptionsKey,
  reportsService,
} from "../services/reports.service";
import type { ReportJob, ReportKind } from "../types/reports.types";

export const REPORT_ACTIVE_STATUSES = new Set(["queued", "running"]);
const NOTIFIED_STORAGE_KEY = "wa.jobs.notified";

function readNotifiedSet(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveNotifiedSet(set: Set<string>): void {
  try {
    localStorage.setItem(
      NOTIFIED_STORAGE_KEY,
      JSON.stringify(Array.from(set).slice(-200)),
    );
  } catch {
    // storage unavailable
  }
}

export function computeReportTimes(job: ReportJob, nowSec = Date.now() / 1000) {
  const active = REPORT_ACTIVE_STATUSES.has(job.status);
  const start = job.started_at || job.progress?.started || job.created_at;
  const end = active ? nowSec : job.finished_at || nowSec;
  const elapsed = start ? Math.max(0, end - start) : null;
  const pct = job.progress?.pct ?? 0;
  const eta =
    job.status === "running" && pct >= 4 && elapsed
      ? (elapsed * (100 - pct)) / pct
      : null;
  return { elapsed, eta };
}

/** Polls `/reports/jobs/active` rapidly while running and notifies on transition to done/error. */
export function useActiveReportJobs(enabled = true) {
  const qc = useQueryClient();
  const toast = useToast();
  const prevRef = useRef<Map<string, string> | null>(null);

  const query = useQuery({
    queryKey: REPORTS_ACTIVE_KEY,
    enabled,
    queryFn: ({ signal }) => reportsService.getActiveJobs(signal),
    refetchInterval: (q) => {
      const list = Array.isArray(q.state.data) ? q.state.data : [];
      const busy = list.some((j) => REPORT_ACTIVE_STATUSES.has(j.status));
      return busy ? 1_200 : 20_000;
    },
    retry: false,
  });

  useEffect(() => {
    const list = query.data;
    if (!Array.isArray(list)) return;

    const prev = prevRef.current;
    const notified = readNotifiedSet();
    let changed = false;
    let statusTransitioned = false;

    for (const job of list) {
      if (!job || typeof job.id !== "string" || typeof job.status !== "string") continue;
      const oldStatus = prev?.get(job.id);
      if (oldStatus && oldStatus !== job.status) {
        statusTransitioned = true;
      }
      if (
        prev &&
        oldStatus &&
        REPORT_ACTIVE_STATUSES.has(oldStatus) &&
        !REPORT_ACTIVE_STATUSES.has(job.status) &&
        !notified.has(job.id)
      ) {
        notified.add(job.id);
        changed = true;
        if (job.status === "done") {
          toast.success(`Informe listo: ${job.title}`);
        } else if (job.status === "error") {
          toast.error(`${job.title}: ${job.error || "Error al generar"}`);
        }
      }
    }

    if (changed) saveNotifiedSet(notified);
    if (statusTransitioned) {
      void qc.invalidateQueries({ queryKey: REPORTS_HISTORY_KEY });
    }
    prevRef.current = new Map(
      list
        .filter((j) => j && typeof j.id === "string" && typeof j.status === "string")
        .map((j) => [j.id, j.status]),
    );
  }, [query.data, qc, toast]);

  return query;
}

export function useReportsHistory() {
  return useQuery({
    queryKey: REPORTS_HISTORY_KEY,
    queryFn: ({ signal }) => reportsService.listHistory(signal),
  });
}

export function useSystemInfo() {
  return useQuery({
    queryKey: SYSTEM_INFO_KEY,
    queryFn: ({ signal }) => reportsService.getSystemInfo(signal),
    staleTime: 60_000,
    retry: false,
  });
}

export function useReportOptions(dataset: string) {
  return useQuery({
    queryKey: reportOptionsKey(dataset),
    enabled: Boolean(dataset),
    queryFn: ({ signal }) => reportsService.getOptions(dataset, signal),
  });
}

export function useReportJobDetail(id: string | null, liveStatus?: string) {
  return useQuery({
    queryKey: reportJobKey(id ?? ""),
    enabled: Boolean(id),
    queryFn: ({ signal }) => reportsService.getJob(id!, signal),
    refetchInterval: () =>
      liveStatus && REPORT_ACTIVE_STATUSES.has(liveStatus) ? 1_500 : false,
  });
}

export function useReportActions() {
  const qc = useQueryClient();
  const toast = useToast();

  const invalidate = async (id?: string) => {
    await qc.invalidateQueries({ queryKey: REPORTS_ACTIVE_KEY });
    await qc.invalidateQueries({ queryKey: REPORTS_HISTORY_KEY });
    if (id) {
      await qc.invalidateQueries({ queryKey: reportJobKey(id) });
    }
  };

  const start = useMutation({
    mutationFn: ({ kind, spec }: { kind: ReportKind; spec: Record<string, unknown> }) =>
      reportsService.startJob(kind, spec),
    onSuccess: async (job) => {
      toast.info(`Informe en marcha: ${job.title}`);
      await invalidate(job.id);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo iniciar informe")),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => reportsService.cancelJob(id),
    onSuccess: async (_, id) => {
      toast.info("Informe cancelado");
      await invalidate(id);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo cancelar")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => reportsService.deleteReport(id),
    onSuccess: async (_, id) => {
      toast.success("Informe eliminado del historial");
      await invalidate(id);
    },
    onError: (err) => toast.error(getErrorMessage(err, "No se pudo eliminar")),
  });

  return { start, cancel, remove };
}

export function useReportPeriod(initial = "vida") {
  const [period, setPeriod] = useState(initial);
  const [since, setSince] = useState(() =>
    toLocalIsoInput(new Date(Date.now() - 30 * 86_400_000)),
  );
  const [until, setUntil] = useState(() => toLocalIsoInput(new Date()));

  const buildSpec = () =>
    period === "custom"
      ? {
          period,
          since: new Date(since).getTime() / 1000,
          until: new Date(until).getTime() / 1000,
        }
      : { period };

  return { period, setPeriod, since, setSince, until, setUntil, buildSpec };
}
