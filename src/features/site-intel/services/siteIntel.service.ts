import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  GeneratedReportRecord,
  GenerateSiteReportInput,
  Site360Comparison,
  Site360Response,
  Site360SiteItem,
} from "../types/siteIntel.types";

export const SITE360_SITES_QUERY_KEY = ["site360", "sites"] as const;
export const SITE360_DETAIL_QUERY_KEY = ["site360", "detail"] as const;

export interface FetchSite360Options {
  siteId: number;
  period: string;
  since?: number;
  until?: number;
  lite?: boolean;
  withMap?: boolean;
  signal?: AbortSignal;
}

/** HTTP client for Centro 360 (`/site360*`) and real PDF generation (`/reports*`). */
export const siteIntelService = {
  listSites(signal?: AbortSignal): Promise<Site360SiteItem[]> {
    return analyzerHttp.get<Site360SiteItem[]>("/site360", { signal });
  },

  getOverview({
    siteId,
    period,
    since,
    until,
    lite = false,
    withMap = true,
    signal,
  }: FetchSite360Options): Promise<Site360Response> {
    const params: Record<string, string | number> = {
      period,
      map: withMap ? 1 : 0,
    };
    if (lite) params.lite = 1;
    if (period === "custom" && since !== undefined && until !== undefined) {
      params.since = since;
      params.until = until;
    }
    return analyzerHttp.get<Site360Response>(`/site360/${siteId}`, {
      params,
      signal,
    });
  },

  compareSensors(
    siteIds: number[],
    period: string,
    since?: number,
    until?: number,
    signal?: AbortSignal,
  ): Promise<Site360Comparison> {
    const params: Record<string, string | number> = {
      ids: siteIds.join(","),
      period,
    };
    if (period === "custom" && since !== undefined && until !== undefined) {
      params.since = since;
      params.until = until;
    }
    return analyzerHttp.get<Site360Comparison>("/site360/compare/sensors", {
      params,
      signal,
    });
  },

  generateSiteReport({
    siteId,
    period,
    since,
    until,
    kind = "ejecutivo",
  }: GenerateSiteReportInput): Promise<GeneratedReportRecord> {
    const endpoint = kind === "operativo" ? "/reports/operational" : "/reports/site";
    const payload: Record<string, unknown> = {
      site_id: siteId,
      period,
    };
    if (period === "custom" && since !== undefined && until !== undefined) {
      payload.since = since;
      payload.until = until;
    }
    if (kind === "operativo") {
      payload.formats = ["pdf"];
    }
    return analyzerHttp.post<GeneratedReportRecord>(endpoint, payload);
  },

  async downloadReport(
    reportId: string,
    fmt: "pdf" | "xlsx" | "csv" = "pdf",
  ): Promise<void> {
    const { blob, filename } = await analyzerHttp.downloadBlob(
      `/reports/${encodeURIComponent(reportId)}/download/${fmt}`,
    );
    if (typeof window !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename ?? `informe-${reportId}.${fmt}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    }
  },
};
