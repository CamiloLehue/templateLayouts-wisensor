import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  BatchPdfParams,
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

/** HTTP client for Centro 360 (`/site360*`). */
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
    signal?: AbortSignal,
  ): Promise<Site360Comparison> {
    return analyzerHttp.get<Site360Comparison>("/site360/compare/sensors", {
      params: { sites: siteIds.join(","), period },
      signal,
    });
  },

  buildBatchPdfUrl({
    period,
    siteIds,
    maxSites = 20,
    since,
    until,
  }: BatchPdfParams): string {
    const qs = new URLSearchParams();
    qs.set("period", period);
    qs.set("max_sites", String(maxSites));
    if (siteIds && siteIds.length > 0) {
      qs.set("sites", siteIds.join(","));
    }
    if (period === "custom" && since !== undefined && until !== undefined) {
      qs.set("since", String(since));
      qs.set("until", String(until));
    }
    return `/api/site360/report/pdf?${qs.toString()}`;
  },
};
