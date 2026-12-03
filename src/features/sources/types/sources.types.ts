/** Supported connector engine metadata from `GET /engines`. */
export interface EngineDefinition {
  label: string;
  default_port?: number | null;
}

export type EnginesMap = Record<string, EngineDefinition>;

export interface ConnectionSshOptions {
  enabled?: boolean;
  host?: string;
  port?: number | string;
  username?: string;
  password?: string;
  has_password?: boolean;
  private_key_path?: string;
}

export interface ConnectionOptions {
  ssl?: boolean;
  ssl_ca?: string;
  read_only?: boolean;
  schema?: string;
  auth_source?: string;
  uri?: string;
  replica_set?: string;
  ssh?: ConnectionSshOptions;
}

export interface ConnectionRecord {
  id: string;
  name: string;
  engine: string;
  profile?: string | null;
  host?: string | null;
  port?: number | null;
  database?: string | null;
  username?: string | null;
  password?: string;
  has_password?: boolean;
  tags?: string[] | string;
  metadata?: Record<string, unknown>;
  options?: ConnectionOptions;
}

export type ConnectionPayload = Omit<ConnectionRecord, "id"> & { id?: string };

export interface ConnectionTestResult {
  ok: boolean;
  version?: string | null;
  query_ms?: number | null;
  namespaces?: string[] | null;
  error?: string | null;
  network?: {
    scope?: string;
    via?: string;
    latency_ms?: number | null;
    detail?: string | null;
  } | null;
  ssh?: {
    detail?: string | null;
    reachable?: boolean;
    latency_ms?: number | null;
    error?: string | null;
  } | null;
}

export interface ConnectionNamespacesResponse {
  namespaces: string[];
  default?: string | null;
}

export interface ExplorerObjectItem {
  name: string;
  type: string;
  rows_estimate?: number | null;
}

export interface ExplorerColumnInfo {
  name: string;
  type: string;
  generic?: string;
  nullable?: boolean;
  pk?: boolean;
  presence?: number | null;
}

export interface ExplorerForeignKey {
  columns: string[];
  ref_table: string;
  ref_columns: string[];
}

export interface ExplorerIndexInfo {
  name: string;
  columns: string[];
  unique?: boolean;
}

export interface ExplorerObjectDescription {
  columns: ExplorerColumnInfo[];
  row_count?: number | null;
  primary_key?: string[];
  foreign_keys?: ExplorerForeignKey[];
  indexes?: ExplorerIndexInfo[];
}

export interface ExplorerQueryResult {
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

export interface SchemaMapResponse {
  tables: Array<{
    name: string;
    type?: string;
    rows_estimate?: number | null;
    columns?: number;
    primary_key?: string[];
    foreign_keys?: ExplorerForeignKey[];
    error?: string;
  }>;
}

export type TransferJobKind = "import" | "clone" | "migrate" | "replicate" | "transfer";

export interface JobObjectProgress {
  status: string;
  target?: string;
  rows?: number;
  estimate?: number;
  mode?: string;
  reader?: string;
}

export interface TransferJob {
  id: string;
  name: string;
  kind: TransferJobKind;
  status: string;
  interval_seconds?: number | null;
  next_run_at?: number | null;
  created_at?: number | null;
  started_at?: number | null;
  finished_at?: number | null;
  error?: string | null;
  log?: string | null;
  spec?: Record<string, unknown>;
  state?: Record<string, { watermark?: unknown }>;
  progress?: {
    rows?: number;
    rate?: number;
    objects_done?: number;
    objects_total?: number;
    current?: string;
    objects?: Record<string, JobObjectProgress>;
  };
}

export interface JobPreset {
  kind?: TransferJobKind;
  source?: string;
  namespace?: string;
  objects?: string[];
  query?: string;
}

export interface RepoConfig {
  enabled: boolean;
  connection_id?: string | null;
  namespace?: string | null;
  interval_s: number;
  backfill_hours: number;
  retention_days: number;
  track_retention_days?: number;
  site_ids?: Array<string | number>;
  auto_predict?: boolean;
}

export interface RepoPin {
  id: string;
  label?: string | null;
  since?: number | null;
  until?: number | null;
  site_ids?: number[] | null;
  ref?: string | null;
}

export interface RepoImportState {
  running?: boolean;
  started?: boolean;
  since?: number | null;
  until?: number | null;
  read?: number;
  inserted?: number;
  tracks?: number;
  error?: string | null;
  progress?: {
    chunk: number;
    chunks: number;
  } | null;
}

export interface RepoStatusResponse {
  config: RepoConfig;
  state: {
    running?: boolean;
    phase?: string | null;
    last_error?: string | null;
    progress?: {
      chunk?: number;
      chunks?: number;
      read?: number;
    } | null;
  };
  lag_s?: number | null;
  next_in_s?: number | null;
  tables?: Record<string, { rows?: number; from?: number | null; to?: number | null }>;
  sites_24h?: Array<{
    site_id: number | string;
    centro?: string | null;
    tracks?: number;
    last?: number | null;
  }>;
  pins?: RepoPin[];
  import?: RepoImportState;
}

export interface ZoneSyncStatusResponse {
  config: {
    path?: string;
    interval_s?: number;
    categories?: string[];
  };
  state: {
    last_run?: number | null;
    last_error?: string | null;
    result?: {
      origin?: string;
      kept?: number;
      excluded_by_category?: number;
      by_category?: Record<string, number>;
    };
  };
}

export interface DatasetSummaryItem {
  name: string;
  rows?: number | null;
  suggested?: {
    lat?: string | null;
    lon?: string | null;
    time?: string | null;
    entity?: string | null;
  } | null;
}
