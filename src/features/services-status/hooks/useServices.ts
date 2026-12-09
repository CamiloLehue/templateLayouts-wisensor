import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthSession } from "@/features/auth";
import {
  SYSTEM_SERVICES_QUERY_KEY,
  servicesStatusService,
} from "../services/servicesStatus.service";
import type {
  ServiceHealthColor,
  SystemServiceInfo,
  SystemServicesResponse,
} from "../types/servicesStatus.types";

export interface UseServicesOptions {
  /** Override automatic fetching (defaults to `isAuthenticated`). */
  enabled?: boolean;
  /** Polling interval in milliseconds (defaults to 30 000 ms; pass 0 to disable). */
  refetchIntervalMs?: number;
}

/**
 * Global hook providing live health (`green` / `yellow` / `red`), versions, and
 * diagnostics for all backend services (Python, PostgreSQL, DuckDB, MongoDB, ML, workers).
 * Usable anywhere in the app to render compact status dots or full service cards.
 */
export function useServices(options: UseServicesOptions = {}) {
  const { isAuthenticated } = useAuthSession();
  const queryClient = useQueryClient();
  const enabled = options.enabled ?? Boolean(isAuthenticated);
  const refetchInterval =
    options.refetchIntervalMs === 0 ? false : (options.refetchIntervalMs ?? 30_000);

  const query = useQuery<SystemServicesResponse>({
    queryKey: SYSTEM_SERVICES_QUERY_KEY,
    queryFn: ({ signal }) => servicesStatusService.getServices(false, signal),
    enabled,
    staleTime: 15_000,
    refetchInterval,
  });

  const services = useMemo(
    () => query.data?.services ?? [],
    [query.data?.services],
  );

  const byId = useMemo<Record<string, SystemServiceInfo>>(() => {
    const map: Record<string, SystemServiceInfo> = {};
    for (const svc of services) {
      map[svc.id] = svc;
    }
    return map;
  }, [services]);

  const getService = useCallback(
    (id: string): SystemServiceInfo | undefined => byId[id],
    [byId],
  );

  const getColor = useCallback(
    (id: string): ServiceHealthColor => byId[id]?.status ?? "yellow",
    [byId],
  );

  const refreshNow = useCallback(async () => {
    const fresh = await servicesStatusService.getServices(true);
    queryClient.setQueryData(SYSTEM_SERVICES_QUERY_KEY, fresh);
    return fresh;
  }, [queryClient]);

  const counts = query.data?.summary ?? {
    green: 0,
    yellow: 0,
    red: 0,
    total: 0,
    overall: "yellow" as ServiceHealthColor,
    checked_at: 0,
    ms: 0,
  };

  return {
    services,
    byId,
    summary: query.data?.summary ?? null,
    overall: counts.overall,
    counts: {
      green: counts.green,
      yellow: counts.yellow,
      red: counts.red,
      total: counts.total,
    },
    getService,
    getColor,
    refreshNow,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
