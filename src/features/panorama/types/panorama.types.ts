export interface ScopeAvailability {
  bucket_s: number;
  t0: number;
  counts: number[];
  with_data: number;
  observable: number;
  total: number;
  ratio: number | null;
  max_gap_h: number;
  gaps?: Array<{ from: number; to: number; hours: number }>;
  peak: number;
  peak_t: number | null;
}

export interface ScopeSource {
  origin?: string;
  replica?: string;
  mode?: string;
  last_ok?: number | null;
  lag_s?: number | null;
  interval_s?: number | null;
}

export interface ScopeSummaryData {
  since?: number | null;
  until?: number | null;
  positions?: number | null;
  source?: ScopeSource | null;
  availability?: ScopeAvailability | null;
}

export interface BehaviorRuleStat {
  rule_id: string;
  rule_name?: string;
  kind?: string;
  severity?: string;
  n: number;
  last?: number;
}

export interface BehaviorSiteStat {
  site_id: number;
  site_name?: string;
  n: number;
}

export interface BehaviorRecentEvent {
  id: number | string;
  t: number;
  site_id: number;
  site_name?: string;
  track_key?: string;
  rule_name?: string;
  severity?: string;
  clase?: string;
}

export interface BehaviorSummaryData {
  total: number;
  by_severity: Record<string, number>;
  by_status?: Record<string, number>;
  by_rule: BehaviorRuleStat[];
  by_site: BehaviorSiteStat[];
  by_class?: Record<string, number>;
  by_hour?: number[];
  recent: BehaviorRecentEvent[];
  review_rate: number | null;
  discard_rate: number | null;
  engine_since: number | null;
  rules_active?: number | null;
}

export interface PanoramaKpis {
  tracks: number;
  tracks_prev: number | null;
  tracks_delta: number | null;
  embarcaciones: number;
  personas: number;
  sites: number;
  night_share: number | null;
  hours_observed: number;
}

export interface PanoramaClassStat {
  clase: string;
  n: number;
  prev: number | null;
  delta: number | null;
}

export interface PanoramaSiteRow {
  site_id: number;
  centro: string;
  tracks: number;
  embarcaciones: number;
  personas: number;
  noche: number;
  prev: number;
  night_share: number;
  delta: number | null;
  last24: number;
  base_mean: number | null;
  base_std: number | null;
  z: number | null;
}

export interface PanoramaAnomaly {
  site_id: number;
  centro: string;
  h: number;
  hour: number;
  n: number;
  med: number;
  z: number;
  kind: string;
  samples: number;
}

export interface PanoramaAlertsSummary {
  correlaciones?: number;
  alertas?: number;
  alertas_prev?: number | null;
  delta?: number | null;
  alert_rate?: number | null;
  evitables?: number;
  zonas?: Array<{ zona: string; n: number }>;
  centros?: Array<{ site_id: number; centro: string; n: number }>;
}

export interface PanoramaModelSummary {
  labels: number;
  active_model: { id: string; macro_f1?: number | null } | null;
  predicted: number;
  reliable: number;
  fp_filtered: number;
}

export interface PanoramaCloudTag {
  text: string;
  weight: number;
  type: "centro" | "clase" | "radar" | "zona" | "caso" | string;
  ref: string | number;
}

export interface PanoramaDriftInfo {
  changed: boolean;
  new: Array<{ label: string; n: number; share: number; since?: number | null }>;
  gone: Array<{ label: string; prev: number; share_prev: number }>;
  share_new?: number;
  since?: number | null;
}

export interface PanoramaResponse {
  empty?: boolean;
  params?: {
    days: number;
    site_id: number | null;
    tz: string;
    night: [number, number];
  };
  coverage?: {
    from: number;
    to: number;
    tracks_total: number;
    prev_coverage: number;
    curr_coverage: number;
    comparable: boolean;
  };
  kpis?: PanoramaKpis;
  classes?: PanoramaClassStat[];
  daily?: {
    days: string[];
    series: Record<string, number[]>;
  };
  hourly?: {
    t: number[];
    series: Record<string, number[]>;
  };
  heat?: number[][];
  sites?: PanoramaSiteRow[];
  anomalies?: PanoramaAnomaly[];
  alerts?: PanoramaAlertsSummary;
  model?: PanoramaModelSummary;
  video?: {
    total?: number;
    ok?: number;
    pending?: number;
    errors?: number;
    tracks_verified?: number;
    checkable?: number;
    confirmed?: number;
    confirmation_rate?: number | null;
    frames?: number;
    ms_per_frame?: number | null;
  };
  cloud?: PanoramaCloudTag[];
  drift?: PanoramaDriftInfo;
  scope?: ScopeSummaryData;
  behavior?: BehaviorSummaryData;
  narrative?: string[];
  ms?: number;
}

export interface PanoramaQueryParams {
  days: number;
  siteId?: number | null;
}
