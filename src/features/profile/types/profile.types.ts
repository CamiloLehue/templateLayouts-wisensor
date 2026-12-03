export interface TrustedDevice {
  id: string;
  name: string;
  token?: string;
  created_at?: number | null;
  last_used_at?: number | null;
  revoked?: boolean | number;
}

export interface VoiceFeaturesSample {
  mfcc_mean?: number[];
  mfcc_std?: number[];
  pitch_hz?: number;
  voiced_s: number;
  frames?: number;
}

export interface BiometricLivenessSample {
  mouth_motion: number;
  face_frames: number;
}

export interface BiometricChallengeResponse {
  challenge_id: string;
  phrase: string;
  seconds?: number;
}

export interface BiometricVerifyResult {
  face?: { ok: boolean; match?: number; distance?: number; enrolled?: boolean; threshold?: number };
  voice?: { ok: boolean; match?: number; z?: number; pitch_hz?: number; pitch_ref_hz?: number; enrolled?: boolean; threshold?: number };
  phrase?: { ok: boolean; checked?: boolean; score?: number; heard?: string };
  liveness?: { ok: boolean; mouth_motion?: number; threshold?: number; face_frames?: number };
  user?: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

export interface AnalyzerManagedUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "operador" | "lector" | string;
  active: boolean;
  face_enrolled?: boolean;
  voice_enrolled?: boolean;
  last_login_at?: number | null;
}

export interface BiometricThresholdsConfig {
  face_max_dist: number;
  voice_max_z: number;
  phrase_min: number;
  mouth_motion_min: number;
  require_voice: boolean;
  require_liveness: boolean;
}

export interface AuthAccessLogEntry {
  at: number;
  email: string;
  method: string;
  ok: boolean;
  ip?: string | null;
  detail?: {
    face?: { match?: number | null };
    voice?: { match?: number | null };
  } | null;
}
