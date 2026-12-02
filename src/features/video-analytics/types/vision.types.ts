export type VisionVerdictId =
  | "confirmado"
  | "otra_clase"
  | "sin_deteccion"
  | "objeto_visible"
  | "consistente_sin_objeto"
  | "sin_objeto";

export interface VisionConfig {
  fps: number;
  imgsz: number;
  conf: number;
  max_frames: number;
  auto_evidence: boolean;
  auto_case_videos: boolean;
}

export interface VisionModelInfo {
  path?: string;
  available?: boolean;
  description?: string;
  version?: string;
  classes?: string[];
  size?: number;
  license?: string;
}

export interface VisionStatusResponse {
  total: number;
  ok: number;
  pending: number;
  errors: number;
  by_verdict: Record<string, number>;
  with_object?: Record<string, number>;
  tracks_verified: number;
  checkable: number;
  confirmed: number;
  confirmation_rate: number | null;
  frames: number;
  ms_per_frame: number | null;
  config?: VisionConfig;
  model?: VisionModelInfo;
  verdict_names?: Record<string, string>;
}

export interface VisionKeyframe {
  file: string;
  class: string;
  t: number;
}

export interface VisionSummaryClassStats {
  frames: number;
  presence_s: number;
  max_count: number;
}

export interface VisionAnalysisResult {
  verdict?: VisionVerdictId | string;
  expected?: string | null;
  expected_source?: string | null;
  detected?: string[];
  frames?: number;
  fps?: number;
  ms_per_frame?: number;
  seconds?: number;
  summary?: Record<string, VisionSummaryClassStats>;
  keyframes?: VisionKeyframe[];
  video?: {
    width?: number;
    height?: number;
    duration_s?: number;
  };
}

export interface VisionAnalysis {
  id: string;
  source_type: "evidence" | "case_item" | string;
  source_id: string;
  track_key?: string | null;
  case_id?: string | null;
  status: "queued" | "running" | "ok" | "error" | string;
  error?: string | null;
  created_at?: number;
  result?: VisionAnalysisResult | null;
}

/** Tuple format: `[time_s, class_name, confidence, x1_norm, y1_norm, x2_norm, y2_norm]`. */
export type VisionDetectionBox = [
  number,
  string,
  number,
  number,
  number,
  number,
  number,
];

export interface VisionDetectionsResponse {
  detections: VisionDetectionBox[];
}

export interface ListAnalysesParams {
  source_type?: string;
  source_id?: string;
  track_key?: string;
  case_id?: string;
}

export interface AnalyzeVideoInput {
  source_type: "evidence" | "case_item";
  source_id: string;
  force?: boolean;
  params?: Partial<VisionConfig>;
}

export interface RequestEvidenceInput {
  track_key: string;
  pre_s: number;
  post_s: number;
}
