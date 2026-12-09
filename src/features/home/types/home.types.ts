export interface HomeHourlyBucket {
  h: number;
  n: number;
  persona: number;
  embarcacion: number;
}

export interface HomeTopSite {
  site_id: number;
  name: string;
  tracks: number;
  persona: number;
  embarcacion: number;
  last: number | null;
}

export interface HomeHistorySummary {
  tracks: number;
  from: number | null;
  sites: number;
  persona: number;
  embarcacion: number;
  days: number;
  points?: number;
  correlaciones?: number;
  retention_days?: number | null;
  track_retention_days?: number | null;
}

export interface HomeLiveSummary {
  tracks: number;
  persona: number;
  embarcacion: number;
  synced_at?: number | null;
}

export interface HomeRecentAlert {
  id: string;
  rule_name: string;
  severity: "baja" | "media" | "alta" | "critica";
  site_id: number;
  site_name?: string;
  clase?: string | null;
  t: number;
}

export interface HomeReplicaState {
  lag_s: number | null;
  last_ok: number | null;
  error: string | null;
  phase?: string | null;
}

export interface HomeOverviewResponse {
  now: number;
  age_s?: number;
  tracks: number;
  tracks_prev: number | null;
  tracks_last_hour: number;
  sites_active: number;
  sites_quiet: number;
  classes: Record<string, number>;
  by_hour: HomeHourlyBucket[];
  top_sites: HomeTopSite[];
  history?: HomeHistorySummary;
  live?: HomeLiveSummary;
  alerts?: {
    new?: number;
    last_24h?: number;
  };
  alerts_today?: {
    total: number;
    by_severity?: Record<string, number>;
    recent: HomeRecentAlert[];
  } | null;
  replica?: HomeReplicaState;
  import?: {
    running?: boolean;
    label?: string | null;
    error?: string | null;
  };
}

export type CoverageDayStatus =
  | "completo"
  | "parcial"
  | "faltante"
  | "sin_verificar"
  | "fuera_retencion";

export interface CoverageCollectionRow {
  key: string;
  label: string;
  what?: string;
  table: string;
  local_rows: number;
  source_rows: number | null;
  ratio: number | null;
  local_from?: number | null;
  local_to?: number | null;
  synced_at?: number | null;
  missing_days?: string[];
  outside_retention?: string[];
  fields_replicated?: number;
  fields_total?: number;
  omitted?: Array<{ field: string; reason: string }>;
}

export interface CoverageDayEntry {
  day: string;
  status: CoverageDayStatus;
  local: number;
  source?: number | null;
}

export interface CoverageResponse {
  retention_days?: number;
  source_error?: string | null;
  collections: CoverageCollectionRow[];
  days?: CoverageDayEntry[];
  import?: {
    running?: boolean;
    label?: string | null;
    since?: number | null;
    until?: number | null;
    read?: number;
    inserted?: number;
    tracks?: number;
    error?: string | null;
    progress?: {
      chunk?: number;
      chunks?: number;
      until?: number | null;
    } | null;
  };
  audit?: {
    running?: boolean;
    error?: string | null;
    progress?: { day?: string | null } | null;
  };
}
