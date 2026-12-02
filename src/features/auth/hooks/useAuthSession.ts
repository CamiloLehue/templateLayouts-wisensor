import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBetterAuth, useBetterSession } from "@/libs/better-auth";
import { onUnauthorized } from "@/services/analyzerHttp";
import { ANALYZER_AUTH_QUERY_KEY, authService } from "../services/auth.service";
import type {
  AnalyzerLoginPayload,
  AnalyzerUser,
  BetterAuthExtendedUser,
} from "../types/auth.types";

/** Opciones de configuración para `useAuthSession`. */
export interface UseAuthSessionOptions {
  /** Consulta `GET /auth/me` al backend analizador cuando hay sesión BetterAuth. */
  checkAnalyzerSession?: boolean;
}

/** Estado y acciones combinadas de BetterAuth y el backend analizador. */
export interface UseAuthSessionReturn {
  betterUser: BetterAuthExtendedUser | null;
  analyzerUser: AnalyzerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  analyzerSessionRequired: boolean;
  clearAnalyzerSessionRequired: () => void;
  loginAnalyzer: (payload: AnalyzerLoginPayload) => Promise<AnalyzerUser>;
  isLoggingInAnalyzer: boolean;
  signOut: () => Promise<void>;
}

/**
 * Coordina la sesión principal de BetterAuth con la sesión secundaria del
 * backend analizador (`:8090`) y escucha respuestas `401` globales.
 */
export function useAuthSession(
  options: UseAuthSessionOptions = {},
): UseAuthSessionReturn {
  const { user, isAuthenticated, isLoading: isBetterLoading } =
    useBetterSession();
  const betterAuth = useBetterAuth();
  const queryClient = useQueryClient();
  const [analyzerSessionRequired, setAnalyzerSessionRequired] = useState(false);

  const checkAnalyzerSession = options.checkAnalyzerSession ?? false;

  const analyzerQuery = useQuery<AnalyzerUser>({
    queryKey: ANALYZER_AUTH_QUERY_KEY,
    queryFn: ({ signal }) => authService.me(signal),
    enabled: isAuthenticated && checkAnalyzerSession,
    retry: false,
  });

  useEffect(() => {
    return onUnauthorized(() => {
      setAnalyzerSessionRequired(true);
    });
  }, []);

  const clearAnalyzerSessionRequired = useCallback(() => {
    setAnalyzerSessionRequired(false);
  }, []);

  const loginMutation = useMutation({
    mutationFn: (payload: AnalyzerLoginPayload) => authService.login(payload),
    onSuccess: (analyzerUser) => {
      queryClient.setQueryData(ANALYZER_AUTH_QUERY_KEY, analyzerUser);
      setAnalyzerSessionRequired(false);
    },
  });

  const signOut = useCallback(async () => {
    await authService.logout().catch(() => {});
    queryClient.removeQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
    setAnalyzerSessionRequired(false);
    await betterAuth.signOut();
  }, [betterAuth, queryClient]);

  return {
    betterUser: (user as BetterAuthExtendedUser | null) ?? null,
    analyzerUser: analyzerQuery.data ?? null,
    isAuthenticated,
    isLoading: isBetterLoading || analyzerQuery.isLoading,
    analyzerSessionRequired,
    clearAnalyzerSessionRequired,
    loginAnalyzer: loginMutation.mutateAsync,
    isLoggingInAnalyzer: loginMutation.isPending,
    signOut,
  };
}
