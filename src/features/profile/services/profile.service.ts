import { analyzerHttp } from "@/services/analyzerHttp";
import type { AnalyzerUser } from "@/features/auth";
import type {
  AnalyzerManagedUser,
  AuthAccessLogEntry,
  TrustedDevice,
} from "../types/profile.types";

const TRUSTED_DEVICE_KEY = "wa_trusted_device_token";

export const PROFILE_DEVICES_KEY = ["profile", "devices"] as const;
export const PROFILE_USERS_KEY = ["profile", "users"] as const;
export const PROFILE_LOG_KEY = ["profile", "log"] as const;

export function getTrustedDeviceToken(): string | null {
  try {
    return localStorage.getItem(TRUSTED_DEVICE_KEY);
  } catch {
    return null;
  }
}

export function setTrustedDeviceToken(token: string | null | undefined): void {
  try {
    if (token) {
      localStorage.setItem(TRUSTED_DEVICE_KEY, token);
    } else {
      localStorage.removeItem(TRUSTED_DEVICE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/** HTTP client for user profile, password, trusted devices, and user administration. */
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
    payload: Partial<AnalyzerManagedUser> & { password?: string },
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
};
