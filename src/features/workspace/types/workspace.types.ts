export interface SuggestedSemanticColumns {
  lat?: string | null;
  lon?: string | null;
  time?: string | null;
  entity?: string | null;
  key?: string | null;
  speed?: string | null;
  heading?: string | null;
  altitude?: string | null;
  site?: string | null;
  [k: string]: string | null | undefined;
}

export interface WorkspaceColumnProfile {
  name: string;
  type: string;
  semantic?: string[];
  non_null?: number;
  nulls?: number;
  distinct?: number;
  uniqueness?: number;
  min?: unknown;
  max?: unknown;
  samples?: string[];
}

export interface WorkspaceDatasetItem {
  name: string;
  rows?: number;
  imported_at?: number | null;
  source?: {
    type?: string;
    connection?: string;
    engine?: string;
    object?: string;
    filename?: string;
    op?: string;
  } | null;
  columns?: Array<{ name: string; type: string }>;
  suggested?: SuggestedSemanticColumns | null;
  profile?: {
    suggested?: SuggestedSemanticColumns | null;
    columns?: WorkspaceColumnProfile[];
  } | null;
}

export interface WorkspaceRowsResponse {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  total: number;
}

export interface WorkspaceSqlResponse {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  truncated?: boolean;
}

export interface GeoColumnsSelection {
  lat?: string;
  lon?: string;
  time?: string;
  entity?: string;
}

export interface GeoDensityResponse {
  points: number;
  cell_deg: number;
  cells: Array<[number, number, number]>;
  extent?: {
    min_lat: number;
    max_lat: number;
    min_lon: number;
    max_lon: number;
  } | null;
}

export interface GeoSampleResponse {
  points: Array<{
    lat: number;
    lon: number;
    entity?: string | null;
    t?: number | null;
  }>;
}

export interface GeoZoneSummaryRow {
  zone: string;
  kind?: string;
  color?: string;
  area_km2?: number | null;
  points: number;
  entities: number;
  visits: number;
  avg_dwell_s?: number | null;
  median_dwell_s?: number | null;
  max_dwell_s?: number | null;
  first_seen?: number | null;
  last_seen?: number | null;
  hourly?: number[];
  top_entities?: Array<{
    entity: string;
    visits: number;
    points: number;
    dwell_s: number;
  }>;
}

export interface GeoZonesAnalysisResponse {
  points_total: number;
  points_in_any_zone: number;
  entities_total: number;
  visits_total: number;
  has_time?: boolean;
  saved?: {
    tagged_dataset: string;
    visits_dataset: string;
  } | null;
  zones: GeoZoneSummaryRow[];
  transitions: Array<{
    from: string;
    to: string;
    count: number;
    entities: number;
    avg_transit_s: number;
    median_transit_s: number;
  }>;
  visits: Array<{
    zone: string;
    entity: string;
    entry: number | string;
    exit: number | string;
    dwell_s?: number | null;
    points: number;
  }>;
}

export interface RelationsGraphNode {
  id: string;
  source?: string | null;
  rows?: number | null;
}

export interface RelationsGraphEdge {
  source: string;
  target: string;
  score: number;
  label: string;
  kind: string;
}

export interface RelationCandidate {
  left_dataset: string;
  left_column: string;
  right_dataset: string;
  right_column: string;
  kind: string;
  score: number;
  containment_left: number;
  containment_right: number;
  name_similarity: number;
  shared_values: number;
  examples?: string[];
}

export interface DiscoverRelationsResponse {
  columns_analyzed: number;
  graph: {
    nodes: RelationsGraphNode[];
    edges: RelationsGraphEdge[];
  };
  relations: RelationCandidate[];
}

export interface CorrelateResponse {
  pairs_total: number;
  best_match_per_entity_a?: Array<{
    ent_a: string;
    ent_b: string;
    confidence: number;
    coverage_a: number;
    matches: number;
    avg_distance_m: number;
    avg_time_diff_s: number;
    first_t?: number | null;
    overlap_s?: number | null;
  }>;
  pairs: Array<{
    ent_a: string;
    ent_b: string;
    confidence: number;
    matches: number;
    points_a: number;
    points_b: number;
    avg_distance_m: number;
  }>;
}

export interface ZoneColumnsDetectResponse {
  geometry?: string | null;
  geometry_candidates: string[];
  name?: string | null;
  color?: string | null;
  key?: string | null;
  group?: string | null;
  category?: string | null;
  name_template?: string | null;
}

export interface ZonesFromDatasetResponse {
  parsed: number;
  failed: number;
  failed_keys?: unknown[];
  saved?: number;
  preview?: Array<{
    name: string;
    color?: string;
    type: string;
    vertices?: number | null;
  }>;
}
