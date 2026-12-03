import { analyzerHttp, triggerBlobDownload } from "@/services/analyzerHttp";
import type {
  CorrelateResponse,
  DiscoverRelationsResponse,
  GeoColumnsSelection,
  GeoDensityResponse,
  GeoSampleResponse,
  GeoZonesAnalysisResponse,
  WorkspaceDatasetItem,
  WorkspaceRowsResponse,
  WorkspaceSqlResponse,
  ZoneColumnsDetectResponse,
  ZonesFromDatasetResponse,
} from "../types/workspace.types";

export const WORKSPACE_DATASETS_KEY = ["workspace", "datasets"] as const;

export function workspaceDatasetDetailKey(name: string) {
  return ["workspace", "dataset", name] as const;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const q = sp.toString();
  return q ? `?${q}` : "";
}

/** HTTP client for DuckDB Workspace, GeoAnalysis, Relations, and Zones-from-dataset endpoints. */
export const workspaceService = {
  listDatasets(signal?: AbortSignal): Promise<WorkspaceDatasetItem[]> {
    return analyzerHttp.get<WorkspaceDatasetItem[]>(
      "/workspace/datasets",
      signal ? { signal } : undefined,
    );
  },

  getDataset(name: string, signal?: AbortSignal): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.get<WorkspaceDatasetItem>(
      `/workspace/datasets/${encodeURIComponent(name)}`,
      signal ? { signal } : undefined,
    );
  },

  reprofileDataset(name: string): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.post<WorkspaceDatasetItem>(
      `/workspace/datasets/${encodeURIComponent(name)}/profile`,
    );
  },

  getDatasetRows(
    name: string,
    opts?: { limit?: number; offset?: number; where?: string; order?: string },
    signal?: AbortSignal,
  ): Promise<WorkspaceRowsResponse> {
    return analyzerHttp.get<WorkspaceRowsResponse>(
      `/workspace/datasets/${encodeURIComponent(name)}/rows${buildQuery({
        limit: opts?.limit,
        offset: opts?.offset,
        where: opts?.where,
        order: opts?.order,
      })}`,
      signal ? { signal } : undefined,
    );
  },

  dropDataset(name: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/workspace/datasets/${encodeURIComponent(name)}`,
    );
  },

  renameDataset(name: string, newName: string): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.post<WorkspaceDatasetItem>(
      `/workspace/datasets/${encodeURIComponent(name)}/rename`,
      { name: newName },
    );
  },

  runSql(sql: string, limit = 2000): Promise<WorkspaceSqlResponse> {
    return analyzerHttp.post<WorkspaceSqlResponse>("/workspace/sql", { sql, limit });
  },

  saveSql(name: string, sql: string): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.post<WorkspaceDatasetItem>("/workspace/sql/save", {
      name,
      sql,
    });
  },

  uploadFile(file: File, name?: string): Promise<WorkspaceDatasetItem> {
    const fd = new FormData();
    fd.append("file", file);
    if (name) {
      fd.append("name", name);
    }
    return analyzerHttp.upload<WorkspaceDatasetItem>("/workspace/upload", fd);
  },

  async downloadExport(
    name: string,
    fmt: "json" | "csv" | "parquet" | "geojson",
    where?: string,
  ): Promise<void> {
    const path = `/workspace/datasets/${encodeURIComponent(name)}/export${buildQuery({
      fmt,
      where,
    })}`;
    const { blob, filename } = await analyzerHttp.downloadBlob(path);
    triggerBlobDownload(blob, `${name}.${fmt}`, filename);
  },

  geoDensity(payload: {
    dataset: string;
    lat?: string;
    lon?: string;
    where?: string;
  }): Promise<GeoDensityResponse> {
    return analyzerHttp.post<GeoDensityResponse>("/geo/density", payload);
  },

  geoSample(payload: {
    dataset: string;
    n?: number;
    where?: string;
  } & GeoColumnsSelection): Promise<GeoSampleResponse> {
    return analyzerHttp.post<GeoSampleResponse>("/geo/sample", payload);
  },

  geoZonesAnalysis(payload: {
    dataset: string;
    zone_ids?: string[];
    where?: string;
    max_gap_s?: number;
    save?: boolean;
  } & GeoColumnsSelection): Promise<GeoZonesAnalysisResponse> {
    return analyzerHttp.post<GeoZonesAnalysisResponse>("/geo/zones-analysis", payload);
  },

  discoverRelations(payload: {
    datasets?: string[];
    min_score?: number;
    include_derived?: boolean;
  }): Promise<DiscoverRelationsResponse> {
    return analyzerHttp.post<DiscoverRelationsResponse>("/relations/discover", payload);
  },

  createJoin(payload: {
    left_dataset: string;
    left_column: string;
    right_dataset: string;
    right_column: string;
    how?: string;
  }): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.post<WorkspaceDatasetItem>("/relations/join", payload);
  },

  correlate(payload: {
    dataset_a: string;
    dataset_b: string;
    distance_m?: number;
    time_s?: number;
    cols_a?: GeoColumnsSelection;
    cols_b?: GeoColumnsSelection;
    save?: boolean;
  }): Promise<CorrelateResponse> {
    return analyzerHttp.post<CorrelateResponse>("/relations/correlate", payload);
  },

  harmonize(payload: {
    datasets: string[];
    name: string;
  }): Promise<WorkspaceDatasetItem> {
    return analyzerHttp.post<WorkspaceDatasetItem>("/relations/harmonize", payload);
  },

  detectZoneColumns(
    dataset: string,
    signal?: AbortSignal,
  ): Promise<ZoneColumnsDetectResponse> {
    return analyzerHttp.get<ZoneColumnsDetectResponse>(
      `/zones/detect/${encodeURIComponent(dataset)}`,
      signal ? { signal } : undefined,
    );
  },

  zonesFromDataset(payload: {
    dataset: string;
    geometry_column?: string;
    name_template?: string;
    color_column?: string;
    key_column?: string;
    where?: string;
    replace?: boolean;
    dry_run?: boolean;
  }): Promise<ZonesFromDatasetResponse> {
    return analyzerHttp.post<ZonesFromDatasetResponse>("/zones/from-dataset", payload);
  },
};
