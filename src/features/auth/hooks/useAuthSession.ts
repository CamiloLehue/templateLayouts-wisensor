import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBetterAuth, useBetterSession } from "@/libs/better-auth";
import { ANALYZER_AUTH_QUERY_KEY, authService } from "../services/auth.service";
import type {
  AnalyzerUser,
  BetterAuthExtendedUser,
} from "../types/auth.types";

export interface UseAuthSessionOptions {
  /**
   * Consulta automáticamente `GET /api/auth/me` con el JWT de BetterAuth cuando el
   * usuario está autenticado (por defecto `true`).
   */
  checkAnalyzerSession?: boolean;
}

export interface UseAuthIdentityResult {
  betterUser: BetterAuthExtendedUser | null;
  analyzerUser: AnalyzerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface UseAuthSessionResult extends UseAuthIdentityResult {
  signOut: () => Promise<void>;
}

/**
 * Lee la identidad unificada desde BetterAuth (`betterUser`) y su perfil de
 * dominio en `analyzer-back` (`:8000` vía `/api/auth/me`).
 */
export function useAuthIdentity(
  options: UseAuthSessionOptions = {},
): UseAuthIdentityResult {
  const checkAnalyzerSession = options.checkAnalyzerSession ?? true;
  const { user: rawBetterUser, isAuthenticated, isLoading: betterLoading } =
    useBetterSession();
  const betterUser =
    (rawBetterUser as BetterAuthExtendedUser | null | undefined) ?? null;

  const meQuery = useQuery<AnalyzerUser | null>({
    queryKey: ANALYZER_AUTH_QUERY_KEY,
    queryFn: ({ signal }) => authService.me(signal),
    enabled: isAuthenticated && checkAnalyzerSession,
    retry: false,
    staleTime: 60_000,
  });

  const analyzerUser = isAuthenticated ? (meQuery.data ?? null) : null;
  const isLoading =
    betterLoading ||
    (isAuthenticated && checkAnalyzerSession && meQuery.isLoading);

  return {
    betterUser,
    analyzerUser,
    isAuthenticated,
    isLoading,
  };
}

/**
 * Hook unificado de sesión BetterAuth contra `analyzer-back` (`:8000`).
 * No requiere autenticación secundaria.
 */
export function useAuthSession(
  options: UseAuthSessionOptions = {},
): UseAuthSessionResult {
  const identity = useAuthIdentity(options);
  const { signOut: betterSignOut } = useBetterAuth();
  const queryClient = useQueryClient();

  const signOut = useCallback(async () => {
    queryClient.removeQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
    await betterSignOut();
  }, [betterSignOut, queryClient]);

  return {
    ...identity,
    signOut,
  };
}
