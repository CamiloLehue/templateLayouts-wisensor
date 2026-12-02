import type {
  BehaviorSummaryData,
  ScopeSummaryData,
} from "@/features/panorama";

export interface Site360SiteItem {
  id: number;
  name: string;
  source_name?: string;
  empresa?: string | null;
  models: string[];
  artefactos: string[];
  last24: number;
  total: number;
  last: number | null;
  live: boolean;
}

export interface Site360SensorSummary {
  model: string;
  serial: string;
  tracks: number;
  first?: number;
  last?: number;
}

export interface Site360Pulse {
  today: number;
  last24: number;
  mtd: number;
  mtd_embarcaciones: number;
  mtd_personas: number;
  month: string;
  day_of_month: number;
  days_in_month: number;
  month_elapsed_pct: number;
  projection: number | null;
  mtd_covered_days: number;
  projection_reliable: boolean;
  prev_month_same_date: number | null;
  prev_month_total: number | null;
  mtd_delta: number | null;
  daily_avg_7d: number | null;
  last24_vs_avg: number | null;
  last_seen: number | null;
  live: boolean;
}

export interface Site360Kpis {
  tracks: number;
  days: number;
  per_hour: number;
  per_day: number;
  dur_mean: number | null;
  dur_median: number | null;
  dur_total_h: number;
  dist_mean: number | null;
  dist_median: number | null;
  dist_total_km: number;
  snr_mean: number | null;
  night: number;
  night_share: number | null;
  jumps: number;
  jump_share: number | null;
  relevant: number;
  relevant_share: number | null;
  raw_labels: number;
  first_in_period?: number;
  last_in_period?: number;
  coverage: number;
}

export interface Site360ClassStat {
  clase: string;
  label: string;
  n: number;
  share: number;
  color: string;
  dur_mean: number | null;
  dist_mean: number | null;
  raw: Array<{ raw: string; n: number }>;
}

export interface Site360RawLabelStat {
  raw: string;
  model: string;
  clase: string;
  n: number;
  share: number;
}

export interface Site360DistributionHist {
  labels: string[];
  counts: number[];
  n: number;
  mean: number | null;
  p50: number | null;
  p90: number | null;
  max: number | null;
}

export interface Site360Hotspot {
  id: number;
  lat: number;
  lon: number;
  radius_m: number;
  tracks: number;
  classes: Record<string, number>;
  dominant: string;
  relevant: number;
  night_share: number;
  dur_median: number | null;
  zone: string | null;
  zone_dist_m: number | null;
  inside: boolean;
}

export interface Site360KinematicsRow {
  clase: string;
  label: string;
  color: string;
  tracks: number;
  v_mean: number | null;
  v_max_p90: number | null;
  giro: number | null;
  acc: number | null;
  rect: number | null;
  dur: number | null;
  dist: number | null;
  night_share: number;
}

export interface Site360ScatterPoint {
  k: string;
  c: string;
  d: number;
  m: number;
  v: number | null;
}

export interface Site360Advanced {
  window_days: number;
  tracks: number;
  sample?: number;
  kinematics?: Site360KinematicsRow[];
  rose?: {
    sectors: string[];
    series: Record<string, number[]>;
  };
  hotspots?: Site360Hotspot[];
  scatter?: Site360ScatterPoint[];
  error?: string;
}

export interface Site360MapTrack {
  track_key: string;
  clase: string;
  color: string;
  pts: Array<[number, number]>;
}

export interface Site360MapZone {
  id: string;
  name: string;
  category: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface Site360MapPayload {
  zones: Site360MapZone[];
  tracks: Site360MapTrack[];
  density: Array<[number, number, number]>;
  hotspots?: Site360Hotspot[];
  cell_deg?: number;
  window_days: number;
}

export interface Site360Peer {
  id: number;
  name: string;
  models: string[];
  tracks_30d: number;
  km: number | null;
}

export interface Site360ComparisonMatch {
  a: number;
  b: number;
  a_name: string;
  b_name: string;
  window?: [number, number];
  tracks_a: number;
  tracks_b: number;
  matched_a: number;
  matched_b: number;
  pct_a_in_b: number | null;
  pct_b_in_a: number | null;
  class_agreement: number | null;
  class_agreement_known: number | null;
  pairs_known: number;
  only_a: Record<string, number>;
  only_b: Record<string, number>;
  match_m: number;
  slack_s: number;
  mean_offset_m: number | null;
}

export interface Site360Comparison {
  error?: string;
  window?: [number, number];
  hours?: number;
  sites?: Array<{
    id: number;
    name: string;
    models: string[];
    tracks: number;
    per_hour: number;
  }>;
  matches?: Site360ComparisonMatch[];
}

export interface Site360TopTrack {
  track_key: string;
  track_id: number;
  clase: string;
  raw: string | null;
  model: string | null;
  t: number;
  duracion: number | null;
  distancia: number | null;
  desplazamiento: number | null;
  snr: number | null;
}

export interface Site360LifecycleRow {
  mes: string;
  label: string;
  tracks: number;
  personas: number;
  embarcaciones: number;
  otras: number;
  dias: number;
  per_day: number | null;
  night_share: number | null;
  super_alertas?: number;
}

export interface Site360Response {
  site: {
    id: number;
    name: string;
    empresa?: string | null;
    artefactos?: string[];
    nvr_id?: string | null;
  };
  period: {
    period: string;
    since: number;
    until: number;
    label: string;
    hours: number;
    bucket: "hour" | "day" | string;
  };
  data_from: number;
  data_to: number;
  data_total: number;
  sensors: Site360SensorSummary[];
  pulse: Site360Pulse;
  kpis: Site360Kpis;
  classes: Site360ClassStat[];
  raw_labels: Site360RawLabelStat[];
  series: {
    bucket: string;
    x: string[];
    series: Record<string, number[]>;
  };
  profile: Record<string, number[]>;
  heat: number[][];
  calendar: {
    year: number;
    month: number;
    name: string;
    first_weekday: number;
    days: Array<{
      day: number;
      total: number;
      embarcaciones: number;
      personas: number;
      noche: number;
      covered: boolean;
    }>;
  };
  distributions: Record<string, Site360DistributionHist>;
  top_tracks: Site360TopTrack[];
  lifecycle: Site360LifecycleRow[];
  points?: {
    points?: number;
    tracks?: number;
    points_per_track?: number | null;
    interval_median_s?: number | null;
    interval_p90_s?: number | null;
    fields?: Record<string, number>;
    zones?: Array<{ zona: string; n: number }>;
  };
  alerts?: {
    correlaciones: number;
    super_alertas?: number;
    dur_mean?: number | null;
    alert_rate?: number | null;
    zonas?: Array<{ zona: string; correlaciones: number; alertas: number }>;
    recent?: Array<{
      corr_key: string;
      zona: string;
      clasificacion?: string;
      t: number;
      duracion: number;
      n_tracks: number;
    }>;
  };
  peers?: Site360Peer[];
  partial?: boolean;
  comparison?: Site360Comparison;
  advanced?: Site360Advanced | null;
  trend?: {
    days: number;
    reliable: boolean;
    slope_per_day?: number;
    pct_per_day?: number;
    ci?: [number, number];
    tau?: number;
    p_value?: number;
    significant?: boolean;
    mean?: number;
    direction?: string;
  } | null;
  map?: Site360MapPayload;
  scope?: ScopeSummaryData;
  behavior?: BehaviorSummaryData;
  narrative?: string[];
  ms?: number;
  cached_s?: number;
}

export interface Site360QueryArgs {
  siteId: number;
  period: string;
  since?: number;
  until?: number;
}

export interface GeneratedReportRecord {
  id: string;
  title?: string;
  kind?: "ejecutivo" | "operativo" | string;
  status?: string;
  files?: Record<string, { name?: string; size?: number }>;
}

export interface GenerateSiteReportInput {
  siteId: number;
  period: string;
  since?: number;
  until?: number;
  kind?: "ejecutivo" | "operativo";
}
