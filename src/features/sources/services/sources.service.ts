import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  ConnectionNamespacesResponse,
  ConnectionPayload,
  ConnectionRecord,
  ConnectionTestResult,
  DatasetSummaryItem,
  EnginesMap,
  ExplorerObjectDescription,
  ExplorerObjectItem,
  ExplorerQueryResult,
  RepoConfig,
  RepoStatusResponse,
  SchemaMapResponse,
  TransferJob,
  ZoneSyncStatusResponse,
} from "../types/sources.types";

export const ENGINES_QUERY_KEY = ["sources", "engines"] as const;
export const CONNECTIONS_QUERY_KEY = ["sources", "connections"] as const;
export const JOBS_QUERY_KEY = ["sources", "jobs"] as const;
export const REPO_STATUS_QUERY_KEY = ["sources", "repo"] as const;
export const ZONESYNC_QUERY_KEY = ["sources", "zonesync"] as const;
export const WORKSPACE_DATASETS_SUMMARY_KEY = ["workspace", "datasets"] as const;

function buildNsQuery(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/** HTTP client for engines, connections, explorer, transfer jobs, live `/repo`, and `/zonesync`. */
export const sourcesService = {
  getEngines(signal?: AbortSignal): Promise<EnginesMap> {
    return analyzerHttp.get<EnginesMap>("/engines", signal ? { signal } : undefined);
  },

  listConnections(signal?: AbortSignal): Promise<ConnectionRecord[]> {
    return analyzerHttp.get<ConnectionRecord[]>(
      "/connections",
      signal ? { signal } : undefined,
    );
  },

  createConnection(payload: ConnectionPayload): Promise<ConnectionRecord> {
    return analyzerHttp.post<ConnectionRecord>("/connections", payload);
  },

  updateConnection(connId: string, payload: ConnectionPayload): Promise<ConnectionRecord> {
    return analyzerHttp.put<ConnectionRecord>(
      `/connections/${encodeURIComponent(connId)}`,
      payload,
    );
  },

  testUnsavedConnection(payload: ConnectionPayload): Promise<ConnectionTestResult> {
    return analyzerHttp.post<ConnectionTestResult>("/connections/test", payload);
  },

  testConnection(connId: string): Promise<ConnectionTestResult> {
    return analyzerHttp.post<ConnectionTestResult>(
      `/connections/${encodeURIComponent(connId)}/test`,
    );
  },

  duplicateConnection(connId: string, name?: string): Promise<ConnectionRecord> {
    return analyzerHttp.post<ConnectionRecord>(
      `/connections/${encodeURIComponent(connId)}/duplicate`,
      name ? { name } : {},
    );
  },

  deleteConnection(connId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/connections/${encodeURIComponent(connId)}`,
    );
  },

  getNamespaces(
    connId: string,
    signal?: AbortSignal,
  ): Promise<ConnectionNamespacesResponse> {
    return analyzerHttp.get<ConnectionNamespacesResponse>(
      `/connections/${encodeURIComponent(connId)}/namespaces`,
      signal ? { signal } : undefined,
    );
  },

  listObjects(
    connId: string,
    namespace?: string,
    signal?: AbortSignal,
  ): Promise<ExplorerObjectItem[]> {
    return analyzerHttp.get<ExplorerObjectItem[]>(
      `/connections/${encodeURIComponent(connId)}/objects${buildNsQuery({ namespace })}`,
      signal ? { signal } : undefined,
    );
  },

  describeObject(
    connId: string,
    name: string,
    namespace?: string,
    exactCount = false,
    signal?: AbortSignal,
  ): Promise<ExplorerObjectDescription> {
    return analyzerHttp.get<ExplorerObjectDescription>(
      `/connections/${encodeURIComponent(connId)}/objects/${encodeURIComponent(name)}${buildNsQuery({
        namespace,
        exact_count: exactCount ? true : undefined,
      })}`,
      signal ? { signal } : undefined,
    );
  },

  previewObject(
    connId: string,
    name: string,
    namespace?: string,
    limit = 100,
    signal?: AbortSignal,
  ): Promise<ExplorerQueryResult> {
    return analyzerHttp.get<ExplorerQueryResult>(
      `/connections/${encodeURIComponent(connId)}/objects/${encodeURIComponent(name)}/preview${buildNsQuery({
        namespace,
        limit,
      })}`,
      signal ? { signal } : undefined,
    );
  },

  runConnectionQuery(
    connId: string,
    sql: string,
    limit = 1000,
  ): Promise<ExplorerQueryResult> {
    return analyzerHttp.post<ExplorerQueryResult>(
      `/connections/${encodeURIComponent(connId)}/query`,
      { sql, limit },
    );
  },

  getSchemaMap(
    connId: string,
    namespace?: string,
    signal?: AbortSignal,
  ): Promise<SchemaMapResponse> {
    return analyzerHttp.get<SchemaMapResponse>(
      `/connections/${encodeURIComponent(connId)}/schema-map${buildNsQuery({ namespace })}`,
      signal ? { signal } : undefined,
    );
  },

  listJobs(signal?: AbortSignal): Promise<TransferJob[]> {
    return analyzerHttp.get<TransferJob[]>("/jobs", signal ? { signal } : undefined);
  },

  getJob(jobId: string, signal?: AbortSignal): Promise<TransferJob> {
    return analyzerHttp.get<TransferJob>(
      `/jobs/${encodeURIComponent(jobId)}`,
      signal ? { signal } : undefined,
    );
  },

  createJob(payload: {
    name?: string;
    kind: string;
    interval_seconds?: number;
    run_now?: boolean;
    spec: Record<string, unknown>;
  }): Promise<TransferJob> {
    return analyzerHttp.post<TransferJob>("/jobs", payload);
  },

  runJob(jobId: string): Promise<{ submitted: boolean }> {
    return analyzerHttp.post<{ submitted: boolean }>(
      `/jobs/${encodeURIComponent(jobId)}/run`,
    );
  },

  cancelJob(jobId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.post<{ ok: boolean }>(
      `/jobs/${encodeURIComponent(jobId)}/cancel`,
    );
  },

  resetJobState(jobId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.post<{ ok: boolean }>(
      `/jobs/${encodeURIComponent(jobId)}/reset-state`,
    );
  },

  deleteJob(jobId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(`/jobs/${encodeURIComponent(jobId)}`);
  },

  getRepoStatus(signal?: AbortSignal): Promise<RepoStatusResponse> {
    return analyzerHttp.get<RepoStatusResponse>(
      "/repo",
      signal ? { signal } : undefined,
    );
  },

  pollRepoStatus(signal?: AbortSignal): Promise<RepoStatusResponse> {
    return analyzerHttp.poll<RepoStatusResponse>(
      "/repo",
      signal ? { signal } : undefined,
    );
  },

  saveRepoConfig(cfg: Partial<RepoConfig>): Promise<RepoConfig> {
    return analyzerHttp.put<RepoConfig>("/repo", cfg);
  },

  runRepoCycle(): Promise<{ started: boolean; reason?: string }> {
    return analyzerHttp.post<{ started: boolean; reason?: string }>("/repo/run");
  },

  importRepoRange(payload: {
    since: number;
    until: number;
    site_ids?: number[];
    label?: string | null;
    keep?: boolean;
    points?: boolean;
  }): Promise<Record<string, unknown>> {
    return analyzerHttp.post<Record<string, unknown>>("/repo/import", payload);
  },

  unpinRepoRange(pinId: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/repo/pins/${encodeURIComponent(pinId)}`,
    );
  },

  resetRepo(drop = false): Promise<Record<string, unknown>> {
    return analyzerHttp.post<Record<string, unknown>>("/repo/reset", { drop });
  },

  getZoneSyncStatus(signal?: AbortSignal): Promise<ZoneSyncStatusResponse> {
    return analyzerHttp.get<ZoneSyncStatusResponse>(
      "/zonesync",
      signal ? { signal } : undefined,
    );
  },

  runZoneSync(dryRun = false): Promise<Record<string, unknown>> {
    return analyzerHttp.post<Record<string, unknown>>("/zonesync/run", {
      dry_run: dryRun,
    });
  },

  listDatasetsSummary(signal?: AbortSignal): Promise<DatasetSummaryItem[]> {
    return analyzerHttp.get<DatasetSummaryItem[]>(
      "/workspace/datasets",
      signal ? { signal } : undefined,
    );
  },
};
