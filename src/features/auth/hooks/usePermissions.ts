import { useMemo } from "react";
import { resolvePermissions } from "../services/auth.service";
import type { AuthPermissions } from "../types/auth.types";
import { useAuthSession, type UseAuthSessionOptions } from "./useAuthSession";

/**
 * Retorna los permisos efectivos memorizados a partir de la sesión activa de
 * BetterAuth y, opcionalmente, de la sesión del backend analizador.
 */
export function usePermissions(
  options?: UseAuthSessionOptions,
): AuthPermissions {
  const { betterUser, analyzerUser } = useAuthSession(options);

  return useMemo(
    () => resolvePermissions(betterUser, analyzerUser),
    [betterUser, analyzerUser],
  );
}
