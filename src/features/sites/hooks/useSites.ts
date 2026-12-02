import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  NVRS_QUERY_KEY,
  SITES_QUERY_KEY,
  siteDetailKey,
  siteProvenanceKey,
  sitesService,
} from "../services/sites.service";
import type {
  NvrOption,
  SiteDetail,
  SitePin,
  SiteProvenance,
  SiteSummary,
  SiteUpdateInput,
} from "../types/site.types";

/** Variables for `useUpdateSite`. */
export interface UpdateSiteVariables {
  siteId: number;
  payload: SiteUpdateInput;
}

/** Variables for `useRenameSite`. */
export interface RenameSiteVariables {
  siteId: number;
  name: string;
}

function invalidateSiteQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  siteId: number,
): Promise<void[]> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: SITES_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: siteDetailKey(siteId) }),
    queryClient.invalidateQueries({ queryKey: siteProvenanceKey(siteId) }),
  ]);
}

/** Query hook that fetches and caches the sorted sites summary list. */
export function useSitesList() {
  return useQuery<SiteSummary[]>({
    queryKey: SITES_QUERY_KEY,
    queryFn: ({ signal }) => sitesService.list(signal),
  });
}

/** Query hook that fetches and caches a single site's full configuration when `siteId` is set. */
export function useSiteDetail(siteId: number | null) {
  return useQuery<SiteDetail>({
    queryKey:
      siteId !== null ? siteDetailKey(siteId) : ["sites", "detail", "none"],
    queryFn: ({ signal }) => sitesService.getById(siteId as number, signal),
    enabled: siteId !== null,
  });
}

/** Query hook that fetches and caches provenance lineage for a site when enabled. */
export function useSiteProvenance(siteId: number, enabled = true) {
  return useQuery<SiteProvenance>({
    queryKey: siteProvenanceKey(siteId),
    queryFn: ({ signal }) => sitesService.getProvenance(siteId, signal),
    enabled: Number.isFinite(siteId) && enabled,
  });
}

/** Query hook that fetches available NVRs (falling back to `[]` if unavailable). */
export function useNvrsList() {
  return useQuery<NvrOption[]>({
    queryKey: NVRS_QUERY_KEY,
    queryFn: ({ signal }) => sitesService.listNvrs(signal),
  });
}

/** Mutation hook to update a site and invalidate site list + detail caches. */
export function useUpdateSite() {
  const queryClient = useQueryClient();
  return useMutation<SiteDetail, Error, UpdateSiteVariables>({
    mutationFn: ({ siteId, payload }) => sitesService.update(siteId, payload),
    onSuccess: (_data, { siteId }) =>
      invalidateSiteQueries(queryClient, siteId),
  });
}

/** Mutation hook to rename a site inline and invalidate site list + detail caches. */
export function useRenameSite() {
  const queryClient = useQueryClient();
  return useMutation<SiteDetail, Error, RenameSiteVariables>({
    mutationFn: ({ siteId, name }) => sitesService.rename(siteId, name),
    onSuccess: (_data, { siteId }) =>
      invalidateSiteQueries(queryClient, siteId),
  });
}

/** Mutation hook to estimate radar antenna position(s) and invalidate site caches. */
export function useEstimateRadar() {
  const queryClient = useQueryClient();
  return useMutation<SitePin[], Error, number>({
    mutationFn: (siteId) => sitesService.estimateRadar(siteId),
    onSuccess: (_data, siteId) => invalidateSiteQueries(queryClient, siteId),
  });
}
