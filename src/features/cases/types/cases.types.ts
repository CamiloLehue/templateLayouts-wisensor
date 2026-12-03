import type { VisionAnalysis } from "@/features/video-analytics";

export type CaseStatus = "abierto" | "en_analisis" | "cerrado" | "archivado";
export type CasePriority = "baja" | "media" | "alta" | "critica";

export interface CaseSummary {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  status: CaseStatus | string;
  priority: CasePriority | string;
  since?: number | null;
  until?: number | null;
  site_ids?: number[];
  tags?: string[];
  items?: number;
  updated_at?: number;
}

export interface CaseListResponse {
  cases: CaseSummary[];
  statuses?: string[];
  priorities?: string[];
}

export interface CaseSearchHit {
  case_id: string;
  case: string;
  type: "caso" | string;
  kind?: string;
  name?: string;
  snippet?: string;
}

export interface CaseItem {
  id: string;
  case_id: string;
  kind:
    | "video"
    | "evidence"
    | "audio"
    | "image"
    | "document"
    | "note"
    | "track"
    | "other"
    | "report"
    | string;
  kind_name?: string;
  name: string;
  ref?: string;
  mime?: string | null;
  size?: number | null;
  rel_path?: string | null;
  sha256?: string | null;
  has_text?: boolean;
  notes?: string | null;
  event_ts?: number | null;
  uploaded_by?: string | null;
  created_at?: number;
  meta?: Record<string, unknown> & {
    has_thumb?: boolean;
    duration_s?: number;
    lat?: number;
    lon?: number;
  };
  analysis?: VisionAnalysis | null;
}

export interface CaseDetail extends Omit<CaseSummary, "items"> {
  items: CaseItem[];
  by_kind: Record<string, number>;
  total_bytes?: number;
  custody_entries?: number;
}

export interface CaseInput {
  title: string;
  description?: string;
  priority?: string;
  status?: string;
  site_ids?: number[];
  since?: number | null;
  until?: number | null;
  tags?: string[];
  import_radar?: boolean;
}

export interface CaseTimelineEvent {
  id: string;
  lane: "elementos" | "radar" | "alertas" | "video" | "videoanalitica" | string;
  kind?: string;
  t: number;
  end?: number | null;
  title: string;
  dated?: boolean;
}

export interface CaseTimelineResponse {
  range: [number, number];
  full: [number, number];
  counts: {
    radar: number;
    alertas: number;
    correlaciones: number;
  };
  events: CaseTimelineEvent[];
}

export interface CustodyLogEntry {
  seq: number;
  at: number;
  action: string;
  actor: string;
  ip: string;
  hash: string;
  details?: Record<string, unknown>;
}

export interface CustodyVerifyResult {
  chain_ok: boolean;
  entries: number;
  broken_at?: number;
  files_ok: number;
  files: number;
  files_bad: Array<{ id: string; name: string; missing?: boolean }>;
  seal: string;
  checked_at: number;
}
