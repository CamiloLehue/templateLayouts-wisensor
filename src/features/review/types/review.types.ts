import type { SiteZone } from "@/features/sites";

/** Single label definition from `GET /taxonomy`. */
export interface TaxonomyLabel {
  id: string;
  label: string;
  color: string;
  key: string;
}

/** Response payload returned by `GET /taxonomy`. */
export interface TaxonomyResponse {
  labels: TaxonomyLabel[];
  radar_classes: string[];
  sorts: string[];
}

/** Supported priority sort keys for `POST /review/tracks`. */
export type ReviewSortKey =
  | "recientes"
  | "incertidumbre"
  | "desacuerdo"
  | "largos"
  | "alertas"
  | "confiables";

/** Filter and pagination parameters sent to `POST /review/tracks`. */
export interface ReviewTracksQuery {
  site_id?: number | null;
  hours?: number | null;
  since?: number | null;
  until?: number | null;
  source_class?: string | null;
  pred?: string | null;
  behavior?: string | null;
  min_points?: number;
  unlabeled?: boolean;
  label?: string | null;
  sort?: ReviewSortKey | string;
  search?: string | null;
  limit?: number;
  offset?: number;
}

/** Single prioritized track row returned by `POST /review/tracks`. */
export interface ReviewTrackRow {
  track_key: string;
  site_id: number | null;
  centro?: string | null;
  id_correlacion?: string | null;
  n_points: number;
  t_start: number;
  t_end: number;
  duration_s: number;
  speed_mean?: number | null;
  rcs_mean?: number | null;
  clase_fuente?: string | null;
  clasificacion?: string | null;
  frac_salto?: number | null;
  pred?: string | null;
  conf?: number | null;
  reliable?: boolean | null;
  probs?: string | Record<string, number> | null;
  super_alerta?: number | boolean | null;
  estado?: string | null;
  label?: string | null;
  radar_top?: string | null;
  radar_top_conf?: number | null;
}

/** Aggregated counts for the filtered review queue. */
export interface ReviewTracksSummary {
  by_source: Record<string, number>;
  by_pred?: Record<string, number>;
  labeled: number;
  reliable?: number;
}

/** Response payload returned by `POST /review/tracks`. */
export interface ReviewTracksResponse {
  total: number;
  rows: ReviewTrackRow[];
  summary: ReviewTracksSummary;
}

/** Single telemetry sample along a reviewed track trajectory. */
export interface ReviewTrackPoint {
  t: number;
  lat: number;
  lon: number;
  velocidad?: number | null;
  heading?: number | null;
  rcs?: number | null;
  snr?: number | null;
  zona?: string | null;
}

/** Track header metadata from `rt_tracks`. */
export interface ReviewTrackHeader {
  track_key?: string;
  track_id?: string | number | null;
  track_id_radar?: string | number | null;
  id_correlacion?: string | null;
  corr_key?: string | null;
  codigo_centro?: number | null;
  centro?: string | null;
  centro_origen?: string | null;
  clasificacion?: string | null;
  model?: string | null;
  serial?: string | null;
  artefacto_naval?: string | null;
  empresa?: string | null;
  [key: string]: unknown;
}

/** Computed behavioral and signal features for a track. */
export interface ReviewTrackFeatures {
  t_start?: number | null;
  t_end?: number | null;
  duration_s?: number | null;
  path_m?: number | null;
  displacement_m?: number | null;
  straightness?: number | null;
  speed_mean?: number | null;
  speed_max?: number | null;
  heading_change_mean?: number | null;
  snr_mean?: number | null;
  rcs_mean?: number | null;
  point_rate_hz?: number | null;
  radius_gyration_m?: number | null;
  frac_modulo?: number | null;
  clase_fuente?: string | null;
  behavior?: string | null;
  [key: string]: unknown;
}

/** Active ML model prediction attached to a track detail. */
export interface ReviewTrackPrediction {
  pred: string;
  conf: number;
  margin?: number;
  reliable: boolean;
  probs: Record<string, number> | string;
  model_id?: string;
}

/** Zone dwell summary crossed by a track. */
export interface ReviewTrackZoneCrossing {
  zone_id: string;
  zone: string;
  category?: string;
  points: number;
  first: number;
  last: number;
  dwell_s: number;
}

/** Validated human label stored in SQLite (`labels`). */
export interface ReviewTrackLabelRecord {
  track_key: string;
  label: string;
  source?: string;
  notes?: string | null;
  created_at?: number;
  updated_at?: number;
}

/** Video evidence item attached to a track (consumed by Fase 6 slot). */
export interface ReviewTrackEvidenceItem {
  id: string;
  status: string;
  channel?: number | string;
  start_ts?: number;
  end_ts?: number;
  pre_s?: number;
  post_s?: number;
  bytes?: number | null;
  error?: string | null;
  [key: string]: unknown;
}

/** Zone shape embedded inside `ReviewTrackDetail.site`. */
export type ReviewSiteZone = Omit<SiteZone, "active" | "color"> & {
  active?: boolean;
  color?: string;
};

/** Site metadata returned inside `GET /review/tracks/{key}`. */
export interface ReviewTrackDetailSite {
  id: number;
  name: string;
  empresa?: string | null;
  nvr_id?: string | null;
  pre_s?: number;
  post_s?: number;
  zones?: ReviewSiteZone[];
}

/** Full track inspection payload returned by `GET /review/tracks/{key}`. */
export interface ReviewTrackDetail {
  track_key: string;
  site_id?: number | null;
  site?: ReviewTrackDetailSite | null;
  header?: ReviewTrackHeader | null;
  correlation?: Record<string, unknown> | null;
  points: ReviewTrackPoint[];
  points_total?: number;
  features?: ReviewTrackFeatures | null;
  prediction?: ReviewTrackPrediction | null;
  radar_mean?: Record<string, number | null> | null;
  zones?: ReviewTrackZoneCrossing[];
  label?: ReviewTrackLabelRecord | null;
  evidence?: ReviewTrackEvidenceItem[];
  siblings?: string[];
  expired?: boolean;
}

/** Parameters accepted by `POST /review/tracks/{key}/similar`. */
export interface ReviewSimilarParams {
  k?: number;
  hours?: number;
  same_site?: boolean;
  unlabeled_only?: boolean;
}

/** Neighbor track returned by `POST /review/tracks/{key}/similar`. */
export interface ReviewSimilarTrackItem {
  track_key: string;
  site_id?: number | null;
  n_points: number;
  duration_s?: number | null;
  path_speed_ms?: number | null;
  radius_gyration_m?: number | null;
  rcs_mean?: number | null;
  clase_fuente?: string | null;
  behavior?: string | null;
  radar_top?: string | null;
  t_start: number;
  distance: number;
  similarity?: number;
}

/** Response returned by `POST /review/tracks/{key}/similar`. */
export interface ReviewSimilarResponse {
  reference: string;
  pool?: number;
  results: ReviewSimilarTrackItem[];
}

/** Response returned by `POST /labels`. */
export interface ReviewSetLabelResponse {
  saved: number;
  label: string;
}

/** Response returned by `DELETE /labels/{key}`. */
export interface ReviewDeleteLabelResponse {
  ok: boolean;
}
