import { useMemo } from "react";
import { resolvePermissions } from "../services/auth.service";
import type { AuthPermissions } from "../types/auth.types";
import { useAuthIdentity, type UseAuthSessionOptions } from "./useAuthSession";

/**
 * Retorna los permisos efectivos memorizados a partir de `betterUser` y
 * `analyzerUser`, sin suscribirse al estado `analyzerSessionRequired`.
 */
export function usePermissions(
  options?: UseAuthSessionOptions,
): AuthPermissions {
  const { betterUser, analyzerUser } = useAuthIdentity(options);

  return useMemo(
    () => resolvePermissions(betterUser, analyzerUser),
    [betterUser, analyzerUser],
  );
}
