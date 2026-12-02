import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  NvrOption,
  SiteDetail,
  SitePin,
  SiteProvenance,
  SiteSummary,
  SiteUpdateInput,
} from "../types/site.types";

/** Canonical TanStack Query key for the sites summary list. */
export const SITES_QUERY_KEY = ["sites"] as const;

/** Canonical TanStack Query key for a single site detail record. */
export const siteDetailKey = (siteId: number) =>
  ["sites", "detail", siteId] as const;

/** Canonical TanStack Query key for a site's provenance lineage. */
export const siteProvenanceKey = (siteId: number) =>
  ["sites", "provenance", siteId] as const;

/** Canonical TanStack Query key for the optional NVR options list. */
export const NVRS_QUERY_KEY = ["nvrs"] as const;

/** HTTP service client for `/sites` and `/nvrs` endpoints on the analyzer backend. */
export const sitesService = {
  /** Fetch all sites sorted descending by 24h track count (`tracks_24h ?? 0`). */
  async list(signal?: AbortSignal): Promise<SiteSummary[]> {
    const sites = await analyzerHttp.get<SiteSummary[]>("/sites", { signal });
    return [...sites].sort(
      (a, b) => (b.tracks_24h ?? 0) - (a.tracks_24h ?? 0),
    );
  },

  /** Fetch full configuration and zones for a site by ID. */
  getById(siteId: number, signal?: AbortSignal): Promise<SiteDetail> {
    return analyzerHttp.get<SiteDetail>(`/sites/${siteId}`, { signal });
  },

  /** Persist site identity, layers, NVR, channels, pins, and notes. */
  update(siteId: number, payload: SiteUpdateInput): Promise<SiteDetail> {
    return analyzerHttp.put<SiteDetail>(`/sites/${siteId}`, payload);
  },

  /** Rename a site's visible display name (empty string restores source name). */
  rename(siteId: number, name: string): Promise<SiteDetail> {
    return analyzerHttp.put<SiteDetail>(`/sites/${siteId}`, { name });
  },

  /** Estimate radar antenna position(s) from site detections. */
  estimateRadar(siteId: number): Promise<SitePin[]> {
    return analyzerHttp.post<SitePin[]>(`/sites/${siteId}/estimate-radar`);
  },

  /** Fetch data lineage and sensor provenance details for a site. */
  getProvenance(
    siteId: number,
    signal?: AbortSignal,
  ): Promise<SiteProvenance> {
    return analyzerHttp.get<SiteProvenance>(`/sites/${siteId}/provenance`, {
      signal,
    });
  },

  /** Fetch configured NVRs, gracefully returning `[]` when NVR integration is unavailable. */
  async listNvrs(signal?: AbortSignal): Promise<NvrOption[]> {
    try {
      return await analyzerHttp.get<NvrOption[]>("/nvrs", { signal });
    } catch {
      return [];
    }
  },
};
