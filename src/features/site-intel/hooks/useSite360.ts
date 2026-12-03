import { useMutation, useQuery } from "@tanstack/react-query";
import {
  SITE360_DETAIL_QUERY_KEY,
  SITE360_SITES_QUERY_KEY,
  siteIntelService,
} from "../services/siteIntel.service";
import type { Site360QueryArgs } from "../types/siteIntel.types";

const LIGHT_PERIODS = new Set(["24h", "hoy", "custom"]);

/** Queries all active sites available for Centro 360. */
export function useSite360Sites() {
  return useQuery({
    queryKey: SITE360_SITES_QUERY_KEY,
    queryFn: ({ signal }) => siteIntelService.listSites(signal),
    staleTime: 30_000,
  });
}

/**
 * Queries `/site360/{siteId}` with progressive `lite=1 -> full` enrichment on
 * multi-day periods so summary KPIs appear immediately while skipping redundant full
 * fetches when warm cache already returned `partial: false`.
 */
export function useSite360Overview({
  siteId,
  period,
  since,
  until,
}: Omit<Site360QueryArgs, "siteId"> & { siteId: number | null }) {
  const validRange =
    period !== "custom" || (since !== undefined && until !== undefined && until > since);
  const needsProgressive = Boolean(siteId) && validRange && !LIGHT_PERIODS.has(period);

  const liteQuery = useQuery({
    queryKey: [...SITE360_DETAIL_QUERY_KEY, siteId, period, since ?? null, until ?? null, "lite"],
    enabled: needsProgressive,
    queryFn: ({ signal }) =>
      siteIntelService.getOverview({
        siteId: siteId as number,
        period,
        since,
        until,
        lite: true,
        withMap: true,
        signal,
      }),
    staleTime: 60_000,
    gcTime: 2 * 60_000,
    structuralSharing: false,
    retry: false,
  });

  const liteNeedsFull = liteQuery.isError || Boolean(liteQuery.data?.partial);
  const fullEnabled =
    Boolean(siteId) &&
    validRange &&
    (!needsProgressive || (liteQuery.isFetched && liteNeedsFull));

  const fullQuery = useQuery({
    queryKey: [...SITE360_DETAIL_QUERY_KEY, siteId, period, since ?? null, until ?? null, "full"],
    enabled: fullEnabled,
    queryFn: ({ signal }) =>
      siteIntelService.getOverview({
        siteId: siteId as number,
        period,
        since,
        until,
        lite: false,
        withMap: true,
        signal,
      }),
    staleTime: 60_000,
    gcTime: 2 * 60_000,
    structuralSharing: false,
  });

  const data = fullQuery.data ?? (needsProgressive ? liteQuery.data : undefined);

  return {
    data,
    isLoading: (liteQuery.isLoading || fullQuery.isLoading) && !data,
    isEnriching: Boolean(data?.partial) && fullQuery.isFetching,
    isError: fullQuery.isError || (!data && liteQuery.isError),
    error: fullQuery.error ?? liteQuery.error,
    refetch: fullQuery.refetch,
  };
}

/** On-demand sensor comparison mutation for arbitrary co-located site IDs. */
export function useSensorComparison() {
  return useMutation({
    mutationFn: ({
      siteIds,
      period,
      since,
      until,
    }: {
      siteIds: number[];
      period: string;
      since?: number;
      until?: number;
    }) => siteIntelService.compareSensors(siteIds, period, since, until),
  });
}
