import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  Zone,
  ZoneCreateInput,
  ZonesBulkDeleteResult,
  ZonesImportResult,
  ZoneUpdateInput,
} from "../types/zone.types";

/** Canonical TanStack Query cache key for the geographic zones list. */
export const ZONES_QUERY_KEY = ["zones"] as const;

/** HTTP service client for `/zones` endpoints on the analyzer backend. */
export const zonesService = {
  /** Fetch all geographic zones. */
  list(signal?: AbortSignal): Promise<Zone[]> {
    return analyzerHttp.get<Zone[]>("/zones", { signal });
  },

  /** Create a new geographic zone. */
  create(payload: ZoneCreateInput): Promise<Zone> {
    return analyzerHttp.post<Zone>("/zones", payload);
  },

  /** Update an existing geographic zone by ID. */
  update(id: string, payload: ZoneUpdateInput): Promise<Zone> {
    return analyzerHttp.put<Zone>(
      `/zones/${encodeURIComponent(id)}`,
      payload,
    );
  },

  /** Delete a single geographic zone by ID. */
  remove(id: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/zones/${encodeURIComponent(id)}`,
    );
  },

  /** Delete multiple geographic zones in one request. */
  bulkDelete(ids: string[]): Promise<ZonesBulkDeleteResult> {
    return analyzerHttp.post<ZonesBulkDeleteResult>("/zones/bulk-delete", {
      ids,
    });
  },

  /** Upload a GeoJSON/JSON file to import zones. */
  importFile(file: File, replace = false): Promise<ZonesImportResult> {
    const fd = new FormData();
    fd.append("file", file);
    return analyzerHttp.upload<ZonesImportResult>("/zones/import", fd, {
      params: replace ? { replace: true } : undefined,
    });
  },

  /** Import zones from an in-memory GeoJSON payload. */
  importJson(geojson: unknown, replace = false): Promise<ZonesImportResult> {
    return analyzerHttp.post<ZonesImportResult>("/zones/import-json", {
      geojson,
      replace,
    });
  },

  /** Export all zones as a GeoJSON FeatureCollection. */
  exportGeoJson(): Promise<GeoJSON.FeatureCollection> {
    return analyzerHttp.get<GeoJSON.FeatureCollection>("/zones/export");
  },
};
