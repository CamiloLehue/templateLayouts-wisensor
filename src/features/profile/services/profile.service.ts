import { analyzerHttp } from "@/services/analyzerHttp";
import type { AnalyzerUser } from "@/features/auth";
import type {
  AuthAccessLogEntry,
  BiometricChallengeResponse,
  BiometricLivenessSample,
  BiometricThresholdsConfig,
  BiometricVerifyResult,
  AnalyzerManagedUser,
  TrustedDevice,
  VoiceFeaturesSample,
} from "../types/profile.types";

export const PROFILE_DEVICES_KEY = ["profile", "devices"] as const;
export const PROFILE_USERS_KEY = ["profile", "users"] as const;
export const PROFILE_THRESHOLDS_KEY = ["profile", "thresholds"] as const;
export const PROFILE_LOG_KEY = ["profile", "log"] as const;

/** HTTP client for user profile, password, trusted devices, biometrics, and admin thresholds. */
export const profileService = {
  updateName(name: string): Promise<AnalyzerUser> {
    return analyzerHttp.put<AnalyzerUser>("/auth/me", { name });
  },

  changePassword(current: string, nextPassword: string): Promise<{ ok: boolean }> {
    return analyzerHttp.post<{ ok: boolean }>("/auth/password", {
      current,
      new: nextPassword,
    });
  },

  listDevices(signal?: AbortSignal): Promise<TrustedDevice[]> {
    return analyzerHttp.get<TrustedDevice[]>(
      "/auth/devices",
      signal ? { signal } : undefined,
    );
  },

  trustDevice(name?: string): Promise<{ id: string; token: string }> {
    return analyzerHttp.post<{ id: string; token: string }>("/auth/devices", {
      name,
    });
  },

  revokeDevice(id: string): Promise<{ ok: boolean }> {
    return analyzerHttp.del<{ ok: boolean }>(
      `/auth/devices/${encodeURIComponent(id)}`,
    );
  },

  newChallenge(): Promise<BiometricChallengeResponse> {
    return analyzerHttp.post<BiometricChallengeResponse>("/auth/challenge");
  },

  identifyFace(
    deviceToken: string,
    descriptor: number[],
  ): Promise<{ known_device: boolean; name?: string | null; face?: BiometricVerifyResult["face"] }> {
    return analyzerHttp.post("/auth/identify", {
      device_token: deviceToken,
      descriptor,
    });
  },

  loginBiometric(payload: {
    device_token: string;
    challenge_id: string;
    descriptor: number[];
    voice: VoiceFeaturesSample | null;
    transcript: string | null;
    speech_supported: boolean;
    liveness: BiometricLivenessSample;
  }): Promise<{ ok: boolean; metrics: BiometricVerifyResult; user?: AnalyzerUser }> {
    return analyzerHttp.post("/auth/biometric", payload);
  },

  enrollFace(descriptors: number[][]): Promise<{ ok: boolean }> {
    return analyzerHttp.post<{ ok: boolean }>("/auth/enroll/face", {
      descriptors,
    });
  },

  enrollVoice(samples: VoiceFeaturesSample[]): Promise<{ ok: boolean }> {
    return analyzerHttp.post<{ ok: boolean }>("/auth/enroll/voice", {
      samples,
    });
  },

  verifySample(
    descriptor: number[] | null,
    voice: VoiceFeaturesSample | null,
  ): Promise<BiometricVerifyResult> {
    return analyzerHttp.post<BiometricVerifyResult>("/auth/verify-sample", {
      descriptor,
      voice,
    });
  },

  clearBiometrics(opts?: { face?: boolean; voice?: boolean }): Promise<AnalyzerUser> {
    return analyzerHttp.post<AnalyzerUser>("/auth/clear-biometrics", {
      face: opts?.face ?? true,
      voice: opts?.voice ?? true,
    });
  },

  listUsers(signal?: AbortSignal): Promise<AnalyzerManagedUser[]> {
    return analyzerHttp.get<AnalyzerManagedUser[]>(
      "/auth/users",
      signal ? { signal } : undefined,
    );
  },

  createUser(payload: {
    email: string;
    password: string;
    name: string;
    role: string;
  }): Promise<AnalyzerManagedUser> {
    return analyzerHttp.post<AnalyzerManagedUser>("/auth/users", payload);
  },

  updateUser(
    uid: string,
    payload: Partial<AnalyzerManagedUser> & {
      password?: string;
      clear_face?: boolean;
      clear_voice?: boolean;
    },
  ): Promise<AnalyzerManagedUser> {
    return analyzerHttp.put<AnalyzerManagedUser>(
      `/auth/users/${encodeURIComponent(uid)}`,
      payload,
    );
  },

  getAuthLog(signal?: AbortSignal): Promise<AuthAccessLogEntry[]> {
    return analyzerHttp.get<AuthAccessLogEntry[]>(
      "/auth/log",
      signal ? { signal } : undefined,
    );
  },

  getThresholds(signal?: AbortSignal): Promise<BiometricThresholdsConfig> {
    return analyzerHttp.get<BiometricThresholdsConfig>(
      "/auth/thresholds",
      signal ? { signal } : undefined,
    );
  },

  saveThresholds(
    thresholds: Partial<BiometricThresholdsConfig>,
  ): Promise<BiometricThresholdsConfig> {
    return analyzerHttp.put<BiometricThresholdsConfig>(
      "/auth/thresholds",
      thresholds,
    );
  },
};
