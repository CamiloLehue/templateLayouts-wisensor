export type ReportFormat = "pdf" | "xlsx" | "csv" | "zip";
export type ReportKind = "operativo" | "global" | "lote" | "dataset";
export type ReportJobStatus =
  | "queued"
  | "running"
  | "done"
  | "error"
  | "cancelled"
  | "pending";

export interface ReportFileInfo {
  size: number;
  path?: string;
}

export interface ReportJob {
  id: string;
  title: string;
  status: ReportJobStatus | string;
  dataset?: string | null;
  created_at?: number | null;
  started_at?: number | null;
  finished_at?: number | null;
  error?: string | null;
  progress?: {
    pct?: number;
    stage?: string;
    detail?: string;
    started?: number;
  } | null;
  timings?: {
    recoleccion?: number;
    figuras?: number;
    pdf?: number;
    xlsx?: number;
    csv?: number;
    total?: number;
    [k: string]: number | undefined;
  } | null;
  files?: Record<string, ReportFileInfo>;
  summary?: {
    kpis?: Array<{ label: string; text: string }>;
    tables?: Array<{ title: string; rows: number }>;
    errors?: Record<string, string>;
    operational?: {
      positions: number;
      high: number;
      medium: number;
    };
  } | null;
}

export interface ReportOptionsResponse {
  rows: number;
  large?: boolean;
  sections: Array<{
    key: string;
    label: string;
    available: boolean;
    reason?: string;
  }>;
}

export interface SystemInfoResponse {
  cpu?: number;
  duckdb?: {
    threads?: string;
    memory_limit?: string;
  };
  cache?: {
    entries: number;
    hits: number;
    saved_s: number;
  };
}
