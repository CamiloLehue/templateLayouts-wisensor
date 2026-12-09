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
  | "recientes_servidor"
  | "plataforma_aislada";

export type PlatformInputKind = "http_poll" | "ws_radar" | "http_push";

export interface PlatformRuntimeState {
  connected: boolean;
  status: string;
  frames_rx: number;
  points_ingested: number;
  last_message_at: number | null;
  last_error: string | null;
  last_webhook_at: number | null;
  last_webhook_error: string | null;
  last_track_keys: string[];
}

export interface PlatformApiKeySummary {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  platform_id?: string | null;
  revoked?: boolean;
  created_at?: number | null;
  last_used_at?: number | null;
}

export interface PlatformCreatedKey {
  id: string;
  name: string;
  key: string;
  prefix: string;
  scopes: string[];
  platform_id?: string | null;
}

export interface PlatformPipelineRecord {
  id: string;
  slug: string;
  name: string;
  input_kind: PlatformInputKind;
  input_url_masked?: string | null;
  input_method: "GET" | "POST" | string;
  has_input_headers: boolean;
  has_input_body: boolean;
  input_json_path: string;
  input_format: string;
  poll_interval_s: number;
  default_site_id: number | null;
  channels: WsRadarChannel[];
  webhook_url_masked?: string | null;
  has_webhook_headers: boolean;
  alert_rule: TrackAlertRuleConfig;
  enabled: boolean;
  auto_predict: boolean;
  ingest_endpoint: string;
  output_endpoint: string;
  tracks_count: number;
  api_keys: PlatformApiKeySummary[];
  created_at?: number | null;
  updated_at?: number | null;
  runtime: PlatformRuntimeState;
  created_key?: PlatformCreatedKey;
}

export interface PlatformPipelineInput {
  name: string;
  slug?: string;
  input_kind: PlatformInputKind;
  input_url?: string;
  input_method?: "GET" | "POST";
  input_headers?: Record<string, string> | string;
  input_body?: string | Record<string, unknown>;
  input_json_path?: string;
  input_format?: string;
  poll_interval_s?: number;
  default_site_id?: number | null;
  channels?: WsRadarChannel[];
  webhook_url?: string;
  webhook_headers?: Record<string, string> | string;
  alert_rule?: TrackAlertRuleConfig;
  enabled?: boolean;
  auto_predict?: boolean;
  generate_key?: boolean;
}

export interface PlatformTestResult {
  ok: boolean;
  input_kind: PlatformInputKind;
  url_masked?: string;
  sample_count: number;
  sample_points: Array<Record<string, unknown>>;
  message?: string;
}

export interface PlatformOutputTrackItem extends V1ClassifiedTrackRecord {
  track_id?: string;
  codigo_centro?: number | null;
  estado_verificacion?: TrackVerificationStatus | string;
  categoria_final?: string | null;
  alerta_robo_sugerida: boolean;
  ultima_posicion?: {
    lat?: number | null;
    lon?: number | null;
    velocidad?: number | null;
    heading?: number | null;
    zona?: string | null;
    ts?: number | null;
  } | null;
  metricas?: {
    duracion?: number;
    distancia?: number;
  } | null;
  updated_at?: number | null;
}

export interface PlatformOutputResponse {
  platform: {
    id: string;
    slug: string;
    name: string;
    input_kind: PlatformInputKind;
  };
  generado_en: string;
  regla_alerta: TrackAlertRuleConfig;
  total: number;
  resultados: PlatformOutputTrackItem[];
}

export interface PlatformIngestResponse {
  received: number;
  inserted: number;
  skipped: number;
  tracks: string[];
  results?: PlatformOutputTrackItem[];
}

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
