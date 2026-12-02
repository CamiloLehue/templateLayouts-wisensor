export type LiveSiteStatus =
  | "en_vivo"
  | "retrasado"
  | "detenido"
  | "sin_datos";

export interface LiveSyncState {
  enabled: boolean;
  interval_s: number | null;
  lag_s: number | null;
  last_ok: number | null;
  last_error: string | null;
  last_cycle: {
    tracks_touched?: number;
    [key: string]: unknown;
  } | null;
}

export interface LiveTimeSeries {
  t: number[];
  positions: number[];
  tracks: number[];
}

export interface LiveClassBucket {
  clase: string;
  label: string;
  color: string;
  n: number;
}

export interface LiveOverviewSite {
  id: number;
  name: string;
  empresa?: string | null;
  artefactos: string[];
  models: string[];
  lat: number | null;
  lon: number | null;
  last: number | null;
  status: LiveSiteStatus;
  tracks_10m: number;
  tracks_60m: number;
  tracks_24h: number;
  positions_10m: number;
  relevant_10m: number;
  nvr: boolean;
}

export interface LiveOverviewResponse {
  now: number;
  sites: LiveOverviewSite[];
  by_status: Partial<Record<LiveSiteStatus, number>>;
  totals: {
    tracks_10m: number;
    tracks_60m: number;
    positions_10m: number;
    relevant_10m: number;
  };
  series: LiveTimeSeries;
  classes: LiveClassBucket[];
  sync: LiveSyncState;
  ms: number;
}

export interface LiveTrailItem {
  track_key: string;
  site_id?: number;
  clase: string;
  raw?: string | null;
  color: string;
  /** Backend `[lat, lon][]` points. */
  pts: Array<[number, number]>;
  ts: number[];
  t0: number;
  t1: number;
  age_s?: number;
  speed: number | null;
  heading: number | null;
  n: number;
  active?: boolean;
}

export interface LiveZoneItem {
  id: number | string;
  site_id?: number;
  name: string;
  category: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface LiveRecentTrackItem {
  track_key: string;
  track_id: number | string;
  t: number;
  clase: string;
  raw?: string | null;
  model?: string | null;
  duracion: number;
  distancia: number;
}

export interface LiveSiteKpis {
  active_now: number;
  tracks_window: number;
  relevant_window: number;
  positions_window: number;
  positions_last_min: number;
  tracks_60m: number;
  last_point: number | null;
  status: LiveSiteStatus;
}

export interface LiveSiteDetailResponse {
  site: {
    id: number;
    name: string | null;
    empresa?: string | null;
  };
  now: number;
  minutes: number;
  trails: LiveTrailItem[];
  /** Backend `[lat, lon, weight][]` heatmap grid cells. */
  heat: Array<[number, number, number]>;
  series: LiveTimeSeries;
  classes: LiveClassBucket[];
  recent: LiveRecentTrackItem[];
  zones: LiveZoneItem[];
  sync: LiveSyncState;
  kpis?: LiveSiteKpis;
  ms?: number;
}

export interface LiveZonesResponse {
  zones: LiveZoneItem[];
  origin?: string;
}

export interface LiveTracksBBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface LiveTracksResponse {
  now: number;
  minutes: number;
  trails: LiveTrailItem[];
  latest: number | null;
  sync: LiveSyncState;
  ms?: number;
}

export type AlertSeverity = "baja" | "media" | "alta" | "critica";

export type AlertStatus = "nueva" | "reconocida" | "descartada";

export interface AlertRuleKindParam {
  key: string;
  label: string;
  default: number;
  min?: number;
  max?: number;
  step?: number;
}

export interface AlertRuleKind {
  id: string;
  label: string;
  desc: string;
  zone: boolean;
  params: AlertRuleKindParam[];
}

export interface AlertMetaClass {
  id: string;
  label: string;
  color: string;
}

export interface AlertMetaResponse {
  kinds: AlertRuleKind[];
  severities: AlertSeverity[];
  zone_categories: string[];
  classes: AlertMetaClass[];
}

export interface AlertRuleParams {
  hours_from?: number | null;
  hours_to?: number | null;
  [key: string]: number | string | null | undefined;
}

export interface AlertRule {
  id: string;
  name: string;
  kind: string;
  severity: AlertSeverity;
  enabled: boolean;
  site_ids: number[];
  classes: string[];
  zone_categories: string[];
  params: AlertRuleParams;
  events_24h: number;
  last_event: number | null;
  kind_label?: string;
  created_by?: string | null;
  created_at?: number;
  updated_at?: number;
}

export interface AlertRuleInput {
  name: string;
  kind: string;
  severity: AlertSeverity;
  enabled: boolean;
  site_ids: number[];
  classes: string[];
  zone_categories: string[];
  params: AlertRuleParams;
}

export type AlertRulePatch = Partial<AlertRuleInput>;

export type AlertEventDetails = Record<
  string,
  number | string | null | undefined
>;

export interface AlertEvent {
  id: string;
  rule_id?: string;
  rule_name: string;
  severity: AlertSeverity;
  status: AlertStatus;
  site_id: number;
  site_name: string;
  track_key: string;
  clase?: string | null;
  zone?: string | null;
  lat: number | null;
  lon: number | null;
  t: number;
  details?: AlertEventDetails;
  ack_by?: string | null;
  ack_at?: number | null;
  note?: string | null;
}

export interface AlertSummary {
  new: number;
  new_by_severity: Partial<Record<AlertSeverity, number>>;
  last_24h: number;
  last_t: number | null;
}

export interface AlertEngineState {
  running: boolean;
  watermark: number | null;
  last_eval: number | null;
  last_ms: number | null;
  last_error: string | null;
  last_new: number;
  rules_active: number;
  evaluated_tracks: number;
  tick_s: number;
  lookback_s: number;
}

export interface AlertEventsResponse {
  events: AlertEvent[];
  summary: AlertSummary;
  engine: AlertEngineState;
}

export interface AlertEventsQuery {
  since?: number;
  status?: AlertStatus | null;
  siteId?: number | null;
  limit?: number;
}

export interface AlertTestSampleItem {
  t: number;
  site_id: number;
  site_name: string;
  clase?: string | null;
  zone?: string | null;
  track_key: string;
  details?: AlertEventDetails;
}

export interface AlertTestResponse {
  hours: number;
  positions: number;
  tracks: number;
  events: number;
  per_hour: number;
  by_site: Array<{ site_id: number; site_name: string; n: number }>;
  sample: AlertTestSampleItem[];
  ms: number;
}

export interface LiveLayerVisibility {
  zones: boolean;
  tracks: boolean;
  alerts: boolean;
  labels: boolean;
  sound: boolean;
}

export interface LivePlaybackClock {
  clock: number;
  delay: number;
  active: number;
}
