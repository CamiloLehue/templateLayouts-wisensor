import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  AnalyzerUser,
  AuthPermissions,
  BetterAuthExtendedUser,
} from "../types/auth.types";

/** Clave TanStack Query para el perfil activo del backend unificado (`GET /auth/me`). */
export const ANALYZER_AUTH_QUERY_KEY = ["analyzer-auth", "me"] as const;

/** Cliente de identidad unificada del backend (`analyzer-back` :8000). */
export const authService = {
  /** Obtiene el usuario autenticado vía BetterAuth (`GET /api/auth/me`). */
  async me(signal?: AbortSignal): Promise<AnalyzerUser> {
    const res = await analyzerHttp.get<{ user: AnalyzerUser }>("/auth/me", {
      signal,
    });
    return res.user;
  },
};

/**
 * Resuelve los permisos efectivos combinando la sesión de BetterAuth y la del
 * backend analizador. El rol `"lector"` del backend analizador prevalece siempre
 * como salvaguarda de solo lectura.
 */
export function resolvePermissions(
  betterUser: BetterAuthExtendedUser | null | undefined,
  analyzerUser: AnalyzerUser | null | undefined,
): AuthPermissions {
  if (!betterUser && !analyzerUser) {
    return {
      role: null,
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: false,
      canMutate: false,
    };
  }

  if (analyzerUser?.role === "lector") {
    return {
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    };
  }

  const isSuperAdmin = Boolean(
    betterUser?.role === "superadmin" ||
      betterUser?.is_superuser === true ||
      betterUser?.type_client === 3,
  );

  const isAdmin = Boolean(
    isSuperAdmin ||
      betterUser?.role === "admin" ||
      betterUser?.type_client === 2 ||
      analyzerUser?.role === "admin",
  );

  const role =
    analyzerUser?.role ??
    betterUser?.role ??
    (isSuperAdmin ? "superadmin" : isAdmin ? "admin" : "cliente");

  const isReadOnly = role === "lector" && !isAdmin;
  const canMutate = Boolean(betterUser || analyzerUser) && !isReadOnly;

  return {
    role,
    isSuperAdmin,
    isAdmin,
    isReadOnly,
    canMutate,
  };
}
