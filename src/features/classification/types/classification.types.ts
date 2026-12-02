/** Radar track classification labels supported by ClassCheck. */
export type RadarClassKey = "persona" | "boya" | "embarcacion";

/** Supported ClassCheck comparison pairs (or all three classes). */
export type ClassPairKey =
  | "persona-boya"
  | "embarcacion-boya"
  | "embarcacion-persona"
  | "todas";

/** Pair selector value used by autonomous TrackClassCheck cards. */
export type TrackPairSelection = ClassPairKey | "auto";

/** Lookback windows (in days) supported by ClassCheck. */
export type ClassCheckWindowDays = 1 | 3 | 7 | 14 | 30;

/** Feature category group returned by ClassCheck. */
export type FeatureGroup = "Movimiento" | "Señal" | (string & {});

/** Radar model availability summary returned by `GET /classcheck/models`. */
export interface ClassCheckModelOption {
  model: string;
  persona: number;
  boya: number;
  embarcacion: number;
  [key: string]: string | number;
}

/** Quartile statistics for a feature or age bin. */
export interface FeatureStat {
  q25: number | null;
  q50: number | null;
  q75: number | null;
}

/** Feature distribution and discriminative power returned by `GET /classcheck/overview`. */
export interface ClassCheckFeature {
  key: string;
  label: string;
  unit: string;
  group: FeatureGroup;
  auc: number | null;
  power: number | null;
  edges: number[];
  density: Record<string, number[]>;
  stats: Record<string, FeatureStat>;
}

/** Per-age-bin quartile arrays for one metric. */
export interface AgeCurveSeriesMetric {
  q25: (number | null)[];
  q50: (number | null)[];
  q75: (number | null)[];
}

/** Class-level age-evolution curves keyed by metric name. */
export interface AgeCurveClassData {
  age: number[];
  snr?: AgeCurveSeriesMetric;
  rcs_instantaneo?: AgeCurveSeriesMetric;
  velocidad?: AgeCurveSeriesMetric;
  tasa_giro?: AgeCurveSeriesMetric;
  varianza_doppler?: AgeCurveSeriesMetric;
  rango?: AgeCurveSeriesMetric;
  [key: string]: number[] | AgeCurveSeriesMetric | undefined;
}

/** Holdout validation summary for ClassCheck profiles. */
export interface ClassCheckValidation {
  kind?: string;
  auc: number | null;
  accuracy: number | null;
  n_holdout: number;
}

/** Consistency matrix and score histograms from `GET /classcheck/overview`. */
export interface ClassCheckConsistency {
  matrix: Record<string, Record<string, number | null>>;
  p_hist?: Record<string, number[]>;
  own_hist: Record<string, number[]>;
  threshold: number;
}

/** Suspect track whose observed behavior diverges from its source label. */
export interface SuspectTrackItem {
  track_key: string;
  site_name: string;
  t: number;
  n: number;
  behaves: RadarClassKey | (string & {});
  p_behaves?: number;
  p_persona?: number;
}

/** Successful ClassCheck overview payload. */
export interface ClassCheckOverviewSuccess {
  ok: true;
  model: string;
  pair: ClassPairKey;
  days: number;
  classes: RadarClassKey[];
  counts: Record<string, number>;
  features_used: string[];
  features: ClassCheckFeature[];
  validation: ClassCheckValidation;
  consistency: ClassCheckConsistency;
  age_curves: Record<string, AgeCurveClassData>;
  suspects: Record<string, SuspectTrackItem[]>;
  ms: number;
  age_s?: number | null;
}

/** Unavailable ClassCheck overview payload (e.g., insufficient samples). */
export interface ClassCheckOverviewError {
  ok: false;
  reason: string;
}

/** Response returned by `GET /classcheck/overview`. */
export type ClassCheckOverviewResponse =
  | ClassCheckOverviewSuccess
  | ClassCheckOverviewError;

/** Query parameters for `GET /classcheck/overview`. */
export interface ClassCheckOverviewParams {
  model: string;
  days: number;
  pair: ClassPairKey;
}

/** Single feature log-likelihood ratio contribution in a track verdict. */
export interface TrackContribution {
  key: string;
  label: string;
  unit: string;
  group: string;
  value: number | null;
  llr: number;
  persona?: FeatureStat;
  boya?: FeatureStat;
  embarcacion?: FeatureStat;
  [classKey: string]: string | number | null | FeatureStat | undefined;
}

/** Historical class share within the vicinity of a track. */
export interface TrackRecurrenceShare {
  clase: string;
  share: number;
  count?: number;
}

/** Local spatial recurrence context around a track. */
export interface TrackRecurrence {
  tracks: number;
  radius_m: number;
  days: number;
  by_class: TrackRecurrenceShare[];
}

/** Verdict classification state for a track assessment. */
export type TrackVerdictStatus =
  | "consistente"
  | "inconsistente"
  | "ambiguo"
  | "fuera";

/** Successful verdict breakdown inside a track assessment. */
export interface TrackVerdictSuccess {
  ok: true;
  status: TrackVerdictStatus;
  claimed?: string | null;
  behaves_like: string;
  p?: Record<string, number>;
  p_persona?: number;
  p_boya?: number;
  threshold?: number;
  axis?: [string, string];
  detail_disagrees?: boolean;
  contributions: TrackContribution[];
  counts: Record<string, number>;
  validation: ClassCheckValidation;
}

/** Unavailable verdict explanation inside a track assessment. */
export interface TrackVerdictError {
  ok: false;
  reason: string;
}

/** Union of valid or unavailable verdicts for a track. */
export type TrackVerdict = TrackVerdictSuccess | TrackVerdictError;

/** Metadata describing one signal time-series row. */
export interface TrackSeriesMetaItem {
  key: string;
  label: string;
  unit?: string;
}

/** Track telemetry series keyed by metric and indexed by `age`. */
export interface TrackSeriesData {
  age: number[];
  t0?: number;
  [metricKey: string]: number | (number | null)[] | undefined;
}

/** Response returned by `GET /classcheck/track/{trackKey}`. */
export interface TrackAssessmentResponse {
  track_key: string;
  pair: string;
  days: number;
  model: string;
  classes?: RadarClassKey[];
  clase_fuente?: string | null;
  clase_detalle?: string | null;
  points: number;
  ms: number;
  cached?: boolean;
  verdict?: TrackVerdict | null;
  recurrence?: TrackRecurrence | null;
  series?: TrackSeriesData;
  series_meta?: TrackSeriesMetaItem[];
  age_curves?: Record<string, AgeCurveClassData>;
}

/** Aggregate label counts returned by `GET /labels`. */
export interface LabelsSummaryData {
  total: number;
  by_label: Record<string, number>;
}

/** Response returned by `GET /labels`. */
export interface LabelsSummaryResponse {
  summary: LabelsSummaryData;
}

/** High-confidence threshold metrics for a trained ML model. */
export interface MlHighConfidence {
  reached?: boolean;
  threshold?: number;
  target?: number;
  accuracy: number | null;
  coverage: number | null;
}

/** Summary row returned by `GET /ml/models`. */
export interface MlModelSummary {
  id: string;
  created_at: number;
  active: boolean | number;
  n_samples: number;
  classes: string[];
  accuracy: number | null;
  macro_f1: number | null;
  high_confidence?: MlHighConfidence | null;
}

/** Response returned by `GET /ml/models`. */
export interface MlModelsListResponse {
  models: MlModelSummary[];
  active: string | null;
}

/** Point on the threshold vs. accuracy/coverage trade-off curve. */
export interface MlThresholdPoint {
  threshold: number;
  accuracy: number | null;
  coverage: number;
}

/** Feature importance item for a trained ML model. */
export interface MlFeatureImportance {
  feature: string;
  importance: number;
}

/** Per-class precision, recall, F1, and support metrics. */
export interface MlPerClassMetric {
  label: string;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  support: number;
}

/** Confusion matrix for model cross-validation. */
export interface MlConfusionMatrix {
  labels: string[];
  matrix: number[][];
}

/** False-positive filtering effectiveness above the confidence threshold. */
export interface MlFalsePositiveStats {
  filtered: number;
  total_fp: number;
  precision: number | null;
  recall: number | null;
}

/** Detailed metrics block inside `MlModelDetailResponse`. */
export interface MlModelMetrics {
  accuracy?: number | null;
  macro_f1?: number | null;
  high_confidence?: MlHighConfidence | null;
  source_accuracy_on_labels?: number | null;
  false_positive?: MlFalsePositiveStats | null;
  dropped_classes?: Record<string, number>;
  threshold_curve?: MlThresholdPoint[];
  importance?: MlFeatureImportance[];
  per_class?: MlPerClassMetric[];
  confusion?: MlConfusionMatrix;
}

/** Detailed model payload returned by `GET /ml/models/{modelId}`. */
export interface MlModelDetailResponse {
  id: string;
  created_at: number;
  active: boolean | number;
  metrics?: MlModelMetrics;
}

/** Request payload for `POST /ml/train`. */
export interface MlTrainPayload {
  target_precision: number;
  use_source: boolean;
  use_site: boolean;
  activate: boolean;
}

/** Response returned by `POST /ml/train`. */
export interface MlTrainResponse {
  id: string;
  activated: boolean;
}

/** Response returned by `POST /ml/predict`. */
export interface MlPredictResponse {
  predicted: number;
  seconds: number;
}

/** Weekly accuracy comparison row returned inside `MlReliabilityResponse`. */
export interface MlReliabilityWeeklyRow {
  week: string;
  labels: number;
  source_accuracy: number | null;
  model_accuracy: number | null;
  fp_share: number | null;
}

/** Site accuracy comparison row returned inside `MlReliabilityResponse`. */
export interface MlReliabilitySiteRow {
  site: string;
  labels: number;
  source_accuracy: number | null;
  fp_share: number | null;
}

/** Radar source vs. human label confusion matrix. */
export interface MlSourceConfusion {
  rows: string[];
  cols: string[];
  matrix: number[][];
}

/** Response returned by `GET /ml/reliability`. */
export interface MlReliabilityResponse {
  total: number;
  weekly: MlReliabilityWeeklyRow[];
  sites: MlReliabilitySiteRow[];
  source_confusion?: MlSourceConfusion | null;
}
