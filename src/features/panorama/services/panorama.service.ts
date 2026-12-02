import { analyzerHttp } from "@/services/analyzerHttp";
import type { PanoramaResponse } from "../types/panorama.types";

export const PANORAMA_QUERY_KEY = ["panorama", "overview"] as const;

export interface FetchPanoramaOptions {
  days: number;
  siteId?: number | null;
  signal?: AbortSignal;
}

/** HTTP client for consolidated historical analytics (`/insights`). */
export const panoramaService = {
  getOverview({
    days,
    siteId,
    signal,
  }: FetchPanoramaOptions): Promise<PanoramaResponse> {
    const params: Record<string, number> = { days };
    if (siteId !== undefined && siteId !== null) {
      params.site_id = siteId;
    }
    return analyzerHttp.get<PanoramaResponse>("/insights", {
      params,
      signal,
    });
  },
};
