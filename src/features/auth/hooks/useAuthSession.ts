import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBetterAuth, useBetterSession } from "@/libs/better-auth";
import { ANALYZER_AUTH_QUERY_KEY, authService } from "../services/auth.service";
import type {
  AnalyzerLoginPayload,
  AnalyzerUser,
  BetterAuthExtendedUser,
} from "../types/auth.types";
import {
  clearAnalyzerSessionRequired as clearSharedAnalyzerSessionRequired,
  useAnalyzerSessionRequired,
} from "./analyzerSessionStore";

/** Opciones de configuración para `useAuthSession`. */
export interface UseAuthSessionOptions {
  /** Consulta `GET /auth/me` al backend analizador cuando hay sesión BetterAuth. */
  checkAnalyzerSession?: boolean;
}

/** Estado base de identidad compartida entre `useAuthSession` y `usePermissions`. */
export interface AuthIdentityState {
  betterUser: BetterAuthExtendedUser | null;
  analyzerUser: AnalyzerUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

/** Estado y acciones combinadas de BetterAuth y el backend analizador. */
export interface UseAuthSessionReturn extends AuthIdentityState {
  analyzerSessionRequired: boolean;
  clearAnalyzerSessionRequired: () => void;
  loginAnalyzer: (payload: AnalyzerLoginPayload) => Promise<AnalyzerUser>;
  isLoggingInAnalyzer: boolean;
  signOut: () => Promise<void>;
}

/**
 * Lee las identidades activas de BetterAuth y del backend analizador (`:8090`)
 * sin suscribirse al estado puente `analyzerSessionRequired`.
 */
export function useAuthIdentity(
  options: UseAuthSessionOptions = {},
): AuthIdentityState {
  const { user, isAuthenticated, isLoading: isBetterLoading } =
    useBetterSession();
  const checkAnalyzerSession = options.checkAnalyzerSession ?? false;

  const analyzerQuery = useQuery<AnalyzerUser>({
    queryKey: ANALYZER_AUTH_QUERY_KEY,
    queryFn: ({ signal }) => authService.me(signal),
    enabled: isAuthenticated && checkAnalyzerSession,
    retry: false,
  });

  return {
    betterUser: (user as BetterAuthExtendedUser | null) ?? null,
    analyzerUser: analyzerQuery.data ?? null,
    isAuthenticated,
    isLoading: isBetterLoading || analyzerQuery.isLoading,
  };
}

/**
 * Coordina la sesión principal de BetterAuth con la sesión secundaria del
 * backend analizador (`:8090`) y comparte el estado reactivo `401` entre consumidores.
 */
export function useAuthSession(
  options: UseAuthSessionOptions = {},
): UseAuthSessionReturn {
  const { betterUser, analyzerUser, isAuthenticated, isLoading } =
    useAuthIdentity(options);
  const { signOut: betterSignOut } = useBetterAuth();
  const queryClient = useQueryClient();
  const analyzerSessionRequired = useAnalyzerSessionRequired();

  const clearAnalyzerSessionRequired = useCallback(() => {
    clearSharedAnalyzerSessionRequired();
  }, []);

  const loginMutation = useMutation({
    mutationFn: (payload: AnalyzerLoginPayload) => authService.login(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(ANALYZER_AUTH_QUERY_KEY, user);
      clearSharedAnalyzerSessionRequired();
    },
  });

  const signOut = useCallback(async () => {
    await authService.logout().catch(() => {});
    queryClient.removeQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
    clearSharedAnalyzerSessionRequired();
    await betterSignOut();
  }, [betterSignOut, queryClient]);

  return {
    betterUser,
    analyzerUser,
    isAuthenticated,
    isLoading,
    analyzerSessionRequired,
    clearAnalyzerSessionRequired,
    loginAnalyzer: loginMutation.mutateAsync,
    isLoggingInAnalyzer: loginMutation.isPending,
    signOut,
  };
}
