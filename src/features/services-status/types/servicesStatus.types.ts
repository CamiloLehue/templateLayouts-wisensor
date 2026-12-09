export type ServiceHealthColor = "green" | "yellow" | "red";

export type ServiceCategory = "runtime" | "database" | "ingestion" | "ai" | "worker" | string;

export interface SystemServiceInfo {
  id: string;
  name: string;
  category: ServiceCategory;
  status: ServiceHealthColor;
  version: string;
  summary: string;
  latency_ms: number | null;
  details: Record<string, unknown>;
}

export interface SystemServicesSummary {
  green: number;
  yellow: number;
  red: number;
  total: number;
  overall: ServiceHealthColor;
  checked_at: number;
  ms: number;
}

export interface SystemServicesResponse {
  summary: SystemServicesSummary;
  services: SystemServiceInfo[];
}
