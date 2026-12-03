export interface NvrChannelMeta {
  channel: number;
  name?: string;
}

export interface NvrTestResponse {
  ok: boolean;
  ms?: number;
  error?: string;
  clock_offset_s?: number | null;
  device?: {
    deviceType?: string;
    type?: string;
    serialNumber?: string;
  };
  channels?: NvrChannelMeta[];
}

export interface NvrConfig {
  id: string;
  name: string;
  host: string;
  port: number;
  scheme: "http" | "https" | string;
  rtsp_port: number;
  username?: string | null;
  timezone?: string | null;
  method: "http" | "rtsp" | string;
  has_password?: boolean;
  metadata?: {
    tested_at?: number | null;
    clock_offset_s?: number | null;
    device?: {
      deviceType?: string;
      type?: string;
      serialNumber?: string;
    };
    channels?: NvrChannelMeta[];
  } | null;
}

export interface NvrInput {
  name: string;
  host: string;
  port: number;
  scheme: string;
  rtsp_port: number;
  username?: string;
  password?: string;
  timezone?: string;
  method: string;
}

export interface ApiKeySummary {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  created_at?: number;
  last_used_at?: number | null;
  revoked?: boolean | number;
}

export interface ApiKeysResponse {
  keys: ApiKeySummary[];
  scopes: Record<string, string>;
}

export interface CreatedApiKeyResponse extends ApiKeySummary {
  key: string;
}
