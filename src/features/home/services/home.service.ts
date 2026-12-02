import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  CoverageResponse,
  HomeOverviewResponse,
} from "../types/home.types";

export const HOME_OVERVIEW_QUERY_KEY = ["home", "overview"] as const;
export const REPO_COVERAGE_QUERY_KEY = ["repo", "coverage"] as const;

const HOME_CACHE_KEY = "wa.home.cache";
const HOME_CACHE_TTL_S = 6 * 3600;

/** Safely read persisted `/home` overview snapshot when fresher than 6 hours. */
export function readCachedOverview(): HomeOverviewResponse | undefined {
  try {
    const raw = localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as HomeOverviewResponse;
    if (
      parsed &&
      typeof parsed.now === "number" &&
      Date.now() / 1000 - parsed.now < HOME_CACHE_TTL_S
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return undefined;
}

/** Persist latest `/home` summary snapshot for instantaneous re-entry. */
export function writeCachedOverview(data: HomeOverviewResponse): void {
  try {
    localStorage.setItem(HOME_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

/** HTTP client for `/home` and `/repo/coverage*` summary endpoints. */
export const homeService = {
  getOverview(signal?: AbortSignal): Promise<HomeOverviewResponse> {
    return analyzerHttp.get<HomeOverviewResponse>("/home", { signal });
  },

  pollOverview(signal?: AbortSignal): Promise<HomeOverviewResponse> {
    return analyzerHttp.poll<HomeOverviewResponse>("/home", { signal });
  },

  getCoverage(
    refresh = false,
    signal?: AbortSignal,
  ): Promise<CoverageResponse> {
    return analyzerHttp.poll<CoverageResponse>("/repo/coverage", {
      params: refresh ? { refresh: true } : undefined,
      signal,
    });
  },

  triggerCoverageAudit(): Promise<{ ok?: boolean }> {
    return analyzerHttp.post<{ ok?: boolean }>("/repo/coverage/audit");
  },

  triggerCoverageComplete(): Promise<{ ok?: boolean }> {
    return analyzerHttp.post<{ ok?: boolean }>("/repo/coverage/complete");
  },

  cancelImport(): Promise<{ ok?: boolean }> {
    return analyzerHttp.post<{ ok?: boolean }>("/repo/import/cancel");
  },
};
