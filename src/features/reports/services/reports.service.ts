import { analyzerHttp, triggerBlobDownload } from "@/services/analyzerHttp";
import type {
  ReportJob,
  ReportKind,
  ReportOptionsResponse,
  SystemInfoResponse,
} from "../types/reports.types";

export const REPORTS_HISTORY_KEY = ["reports", "history"] as const;
export const REPORTS_ACTIVE_KEY = ["reports", "active"] as const;
export const SYSTEM_INFO_KEY = ["system", "info"] as const;

export function reportJobKey(id: string) {
  return ["reports", "job", id] as const;
}

export function reportOptionsKey(dataset: string) {
  return ["reports", "options", dataset] as const;
}

/** HTTP client for asynchronous PDF/Excel/CSV reports, progress polling, and `Blob` downloads. */
export const reportsService = {
  listHistory(signal?: AbortSignal): Promise<ReportJob[]> {
    return analyzerHttp.get<ReportJob[]>(
      "/reports",
      signal ? { signal } : undefined,
    );
  },

  getOptions(dataset: string, signal?: AbortSignal): Promise<ReportOptionsResponse> {
    return analyzerHttp.get<ReportOptionsResponse>(
      `/reports/options/${encodeURIComponent(dataset)}`,
      signal ? { signal } : undefined,
    );
  },

  prewarm(spec: Record<string, unknown>): Promise<{ started: boolean }> {
    return analyzerHttp.post<{ started: boolean }>("/reports/prewarm", spec);
  },

  startJob(kind: ReportKind, spec: Record<string, unknown>): Promise<ReportJob> {
    return analyzerHttp.post<ReportJob>("/reports/jobs", { kind, spec });
  },

  getActiveJobs(signal?: AbortSignal): Promise<ReportJob[]> {
    return analyzerHttp.poll<ReportJob[]>(
      "/reports/jobs/active",
      signal ? { signal } : undefined,
    );
  },

  getJob(reportId: string, signal?: AbortSignal): Promise<ReportJob> {
    return analyzerHttp.poll<ReportJob>(
      `/reports/jobs/${encodeURIComponent(reportId)}`,
      signal ? { signal } : undefined,
    );
  },

  cancelJob(reportId: string): Promise<ReportJob> {
    return analyzerHttp.post<ReportJob>(
      `/reports/jobs/${encodeURIComponent(reportId)}/cancel`,
    );
  },

  async downloadFile(reportId: string, fmt: string): Promise<void> {
    const { blob, filename } = await analyzerHttp.downloadBlob(
      `/reports/${encodeURIComponent(reportId)}/download/${encodeURIComponent(fmt)}`,
    );
    triggerBlobDownload(blob, `informe-${reportId}.${fmt}`, filename);
  },

  deleteReport(reportId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/reports/${encodeURIComponent(reportId)}`,
    );
  },

  getSystemInfo(signal?: AbortSignal): Promise<SystemInfoResponse> {
    return analyzerHttp.get<SystemInfoResponse>(
      "/system",
      signal ? { signal } : undefined,
    );
  },
};
