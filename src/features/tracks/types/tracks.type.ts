/** Similarity distance metric supported by `POST /tracks/similar`. */
export type SimilarityMetric = "dtw" | "frechet" | "hausdorff" | "pointwise";

/** Suggested geographic/temporal/entity column mapping returned by `/workspace/datasets`. */
export interface TrackDatasetSuggestedColumns {
  lat?: string | null;
  lon?: string | null;
  time?: string | null;
  entity?: string | null;
}

/** Dataset option returned by `GET /workspace/datasets`. */
export interface TrackDatasetOption {
  name: string;
  rows?: number;
  columns?: string[];
  suggested?: TrackDatasetSuggestedColumns | null;
}

/** Shared trajectory reconstruction parameters sent to `/tracks*` endpoints. */
export interface TrackBuildParams {
  dataset: string;
  lat?: string;
  lon?: string;
  time?: string;
  entity?: string;
  max_gap_s?: number;
  min_points?: number;
  where?: string;
}

/** Request payload for `POST /tracks`. */
export interface TrackListParams extends TrackBuildParams {
  sort?: string;
  limit?: number;
  offset?: number;
  search?: string;
}

/** Request payload for `POST /tracks/geometry`. */
export interface TrackGeometryParams extends TrackBuildParams {
  track_id: string;
}

/** Request payload for `POST /tracks/similar`. */
export interface TrackSimilarParams extends TrackBuildParams {
  track_id: string;
  metric?: SimilarityMetric;
  top_k?: number;
  radius_m?: number;
  direction_sensitive?: boolean;
}

/** Request payload for `POST /tracks/clusters`. */
export interface TrackClusterParams extends TrackBuildParams {
  threshold_m?: number;
  max_tracks?: number;
  direction_sensitive?: boolean;
}

/** Reconstructed track metadata row returned by `POST /tracks`. */
export interface TrackSummaryRow {
  track_id: string;
  entity: string;
  segment: number;
  points: number;
  start: number;
  end: number;
  duration_s: number;
  length_m: number;
  avg_speed_kmh: number | null;
  p95_speed_kmh: number | null;
  start_lat: number;
  start_lon: number;
  end_lat: number;
  end_lon: number;
  bbox: [number, number, number, number];
  straightness: number | null;
}

/** Global aggregate statistics returned by `POST /tracks`. */
export interface TracksGlobalStats {
  tracks?: number;
  entities?: number;
  total_km?: number;
  median_length_m?: number;
  max_length_m?: number;
  median_duration_s?: number;
}

/** Response payload of `POST /tracks`. */
export interface TracksListResponse {
  columns: Record<string, string | null | undefined>;
  total: number;
  tracks: TrackSummaryRow[];
  stats: TracksGlobalStats;
}

/** Zone crossing event along a track geometry. */
export interface TrackZoneCrossing {
  zone: string;
  points: number;
  first: number;
  last: number;
}

/** Coordinate sample `[lat, lon, epoch]` returned by `POST /tracks/geometry`. */
export type TrackCoordTuple = [number, number, number];

/** Response payload of `POST /tracks/geometry`. */
export interface TrackGeometryResponse {
  track: TrackSummaryRow;
  coords: TrackCoordTuple[];
  zones: TrackZoneCrossing[];
}

/** Ranked similar track item returned by `POST /tracks/similar`. */
export interface SimilarTrackItem extends TrackSummaryRow {
  distance_m: number;
  coverage: number;
  similarity: number;
  reversed: boolean;
}

/** Response payload of `POST /tracks/similar`. */
export interface TrackSimilarResponse {
  reference: TrackSummaryRow;
  metric: SimilarityMetric;
  scale_m: number;
  results: SimilarTrackItem[];
}

/** Route cluster summary item returned by `POST /tracks/clusters`. */
export interface TrackClusterItem {
  cluster: number;
  size: number;
  representative: string;
  entities: number;
  mean_internal_m: number;
  members: string[];
}

/** Response payload of `POST /tracks/clusters`. */
export interface TrackClustersResponse {
  clusters: TrackClusterItem[];
  unclustered: number;
  analyzed?: number;
}

/** Map overlay trajectory entry rendered by `TracksMap3D`. */
export interface TrackOverlayItem {
  track_id: string;
  coords: TrackCoordTuple[];
  color: string;
  label?: string;
}
