import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PANORAMA_QUERY_KEY, panoramaService } from "../services/panorama.service";
import type { PanoramaQueryParams } from "../types/panorama.types";

/** Queries `/insights` with period/site keys and 60s background refresh. */
export function usePanoramaOverview({ days, siteId = null }: PanoramaQueryParams) {
  return useQuery({
    queryKey: [...PANORAMA_QUERY_KEY, days, siteId ?? "all"],
    queryFn: ({ signal }) => panoramaService.getOverview({ days, siteId, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    staleTime: 25_000,
    gcTime: 2 * 60_000,
    structuralSharing: false,
  });
}
