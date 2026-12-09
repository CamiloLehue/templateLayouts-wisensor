export type TrackOutputInputMode =
  | "classify_points"
  | "classify_tracks"
  | "detections"
  | "track_get"
  | "ws_radar";

export type WsRadarChannel = "magosRadar" | "nanoRadar" | "spotter";
export type WsRadarTargetAction = "classify" | "detections";
export type WsRadarLiveStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export interface WsRadarParseResult {
  points: Array<Record<string, unknown>>;
  trackIds: string[];
  excludedSkipped: number;
  byChannel: Record<WsRadarChannel, number>;
}

export interface WsRadarBufferedTrackSummary {
  trackId: string;
  pointCount: number;
  lastTimestampIso: string;
  lastSourceClass: string | null;
  lastZone: string | null;
}

export interface WsServerStreamRuntime {
  connected: boolean;
  status: string;
  frames_rx: number;
  points_ingested: number;
  last_message_at: number | null;
  last_error: string | null;
  last_track_keys: string[];
}

export interface WsServerStreamRecord {
  id: string;
  name: string;
  url_masked: string;
  has_token: boolean;
  default_site_id: number | null;
  channels: WsRadarChannel[];
  enabled: boolean;
  auto_predict: boolean;
  created_at?: number | null;
  updated_at?: number | null;
  runtime: WsServerStreamRuntime;
}

export interface WsServerStreamInput {
  name: string;
  url?: string;
  default_site_id?: number | null;
  channels?: WsRadarChannel[];
  enabled?: boolean;
  auto_predict?: boolean;
}

export interface WsServerStreamTestResult {
  ok: boolean;
  url_masked: string;
  sample_count: number;
  sample_points: Array<Record<string, unknown>>;
}

export type TrackOutputFormatMode = "nativo_v1" | "alerta_normalizada";

export type TrackOutputIntakeChannel = "http" | "ws";

export type TrackOutputExecutionMode = "api_real" | "simulado";

export type TrackOutputLiveSource =
  | TrackOutputExecutionMode
  | "recientes_servidor";

export type TrackFlowPhase = "idle" | "running" | "success" | "error";

export type TrackVerificationStatus =
  | "validado"
  | "confiable"
  | "revisar"
  | "sin_modelo";

export interface TrackAlertRuleConfig {
  categorias: string[];
  solo_confiables_o_validados: boolean;
}

export interface V1ClassifyTracksPayload {
  tracks: string[];
}

export interface V1ClassifyPointsPayload {
  points: Array<Record<string, unknown>>;
}

export interface V1DetectionsPayload {
  points: Array<Record<string, unknown>>;
  classify?: boolean;
}

export interface V1TrackPrediction {
  class: string;
  confidence: number;
  margin?: number;
  reliable?: boolean;
  probs?: Record<string, number>;
  model_id?: string;
  predicted_at?: number;
}

export interface V1TrackEvidence {
  id: string;
  status?: string;
  channel?: number;
  video?: string;
}

export interface V1ClassifiedTrackRecord {
  track_key: string;
  final_class?: string | null;
  class?: string | null;
  status?: TrackVerificationStatus | string;
  confidence?: number;
  reliable?: boolean;
  probs?: Record<string, number>;
  prediction?: V1TrackPrediction | null;
  validated?: {
    label: string;
    notes?: string | null;
    at?: number;
  } | null;
  source?: {
    raw?: string | null;
    normalized?: string | null;
  } | null;
  evidence?: V1TrackEvidence[];
}

export interface V1ClassifyResponse {
  results: V1ClassifiedTrackRecord[];
}

export interface V1DetectionsResponse {
  received: number;
  inserted: number;
  tracks: number;
  results?: V1ClassifiedTrackRecord[];
}

export interface NormalizedTrackOutputItem {
  evento_id: string;
  centro_id: number | null;
  track_key: string;
  clase_fuente: string | null;
  categoria_final: string | null;
  estado_verificacion: TrackVerificationStatus | string;
  confianza_pct: number | null;
  margin: number | null;
  probs: Record<string, number> | null;
  model_id: string | null;
  alerta_robo_sugerida: boolean;
  evidencia_video_url: string | null;
  timestamp_iso: string;
}

export interface NormalizedTrackOutputEnvelope {
  generado_en: string;
  modo_ejecucion: TrackOutputExecutionMode;
  fuente_endpoint: string;
  regla_alerta: TrackAlertRuleConfig;
  ingesta?: {
    recibidos: number;
    insertados: number;
    tracks: number;
  };
  total: number;
  resultados: NormalizedTrackOutputItem[];
}

export interface IntegrationSnippets {
  endpoint: string;
  method: "POST" | "GET";
  requiredScope: "read" | "ingest";
  curl: string;
  typescript: string;
  python: string;
}

export interface TrackOutputRunResult {
  raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
  normalized: NormalizedTrackOutputEnvelope;
}
