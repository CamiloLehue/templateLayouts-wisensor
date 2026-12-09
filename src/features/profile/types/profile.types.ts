export interface TrustedDevice {
  id: string;
  name: string;
  token?: string;
  created_at?: number | null;
  last_used_at?: number | null;
  revoked?: boolean | number;
}

export interface AnalyzerManagedUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "operador" | "lector" | string;
  active: boolean;
  last_login_at?: number | null;
}

export interface AuthAccessLogEntry {
  at: number;
  email: string;
  method: string;
  ok: boolean;
  ip?: string | null;
}
