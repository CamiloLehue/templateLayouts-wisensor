import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { LABELS_SUMMARY_QUERY_KEY } from "@/features/classification";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  REVIEW_DETAIL_QUERY_KEY,
  REVIEW_TRACKS_QUERY_KEY,
  TAXONOMY_QUERY_KEY,
  reviewService,
} from "../services/review.service";
export { REVIEW_DETAIL_QUERY_KEY };
import type {
  ReviewDeleteLabelResponse,
  ReviewSetLabelResponse,
  ReviewSimilarParams,
  ReviewSimilarResponse,
  ReviewTrackDetail,
  ReviewTracksQuery,
  ReviewTracksResponse,
  TaxonomyResponse,
} from "../types/review.types";

/** Variables for `useLabelTrack`. */
export interface LabelTrackVariables {
  trackKey: string;
  label: string;
}

/** Variables for `useBatchLabelTracks`. */
export interface BatchLabelTracksVariables {
  trackKeys: string[];
  label: string;
}

/** Variables for `useSimilarReviewTracks`. */
export interface SimilarReviewTracksVariables {
  trackKey: string;
  params?: ReviewSimilarParams;
}

/** Normalize filter parameters to keep TanStack Query cache keys deterministic. */
export function normalizeReviewQuery(
  params: ReviewTracksQuery,
): ReviewTracksQuery {
  return {
    site_id: params.site_id ?? null,
    hours: params.hours ?? 24,
    ...(params.since !== undefined ? { since: params.since } : {}),
    ...(params.until !== undefined ? { until: params.until } : {}),
    source_class: params.source_class || null,
    ...(params.pred !== undefined ? { pred: params.pred } : {}),
    ...(params.behavior !== undefined ? { behavior: params.behavior } : {}),
    min_points: params.min_points ?? 10,
    unlabeled: params.unlabeled ?? true,
    ...(params.label !== undefined ? { label: params.label } : {}),
    sort: params.sort ?? "recientes",
    search: params.search?.trim() ?? "",
    limit: params.limit ?? 300,
    offset: params.offset ?? 0,
  };
}

function invalidateReviewCaches(
  queryClient: ReturnType<typeof useQueryClient>,
): Promise<void[]> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: REVIEW_TRACKS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: REVIEW_DETAIL_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: LABELS_SUMMARY_QUERY_KEY }),
  ]);
}

/** Query hook fetching the label taxonomy with a 5-minute stale window. */
export function useTaxonomy() {
  return useQuery<TaxonomyResponse>({
    queryKey: TAXONOMY_QUERY_KEY,
    queryFn: ({ signal }) => reviewService.getTaxonomy(signal),
    staleTime: 5 * 60_000,
  });
}

/** Query hook fetching the filtered review queue while keeping previous rows during filter updates. */
export function useReviewTracks(params: ReviewTracksQuery, enabled = true) {
  const normalized = normalizeReviewQuery(params);
  return useQuery<ReviewTracksResponse>({
    queryKey: [...REVIEW_TRACKS_QUERY_KEY, normalized],
    queryFn: ({ signal }) => reviewService.queryTracks(normalized, signal),
    enabled,
    gcTime: 2 * 60_000,
    structuralSharing: false,
    placeholderData: keepPreviousData,
  });
}

/** Query hook fetching full telemetry and assessment context for the selected track, polling pending NVR evidence. */
export function useReviewTrackDetail(trackKey: string | null) {
  return useQuery<ReviewTrackDetail>({
    queryKey: [...REVIEW_DETAIL_QUERY_KEY, trackKey ?? ""],
    queryFn: ({ signal }) => reviewService.getTrackDetail(trackKey!, signal),
    enabled: Boolean(trackKey),
    gcTime: 2 * 60_000,
    structuralSharing: false,
    refetchInterval: (query) => {
      const evs = query.state.data?.evidence ?? [];
      const hasPending = evs.some((ev) =>
        ["queued", "running", "downloading", "converting", "retry"].includes(
          ev.status,
        ),
      );
      return hasPending ? 3_000 : false;
    },
  });
}

/** Mutation hook searching behaviorally similar tracks for rapid batch review. */
export function useSimilarReviewTracks() {
  const toast = useToast();
  return useMutation<
    ReviewSimilarResponse,
    Error,
    SimilarReviewTracksVariables
  >({
    mutationFn: ({ trackKey, params }) => {
      const cleanKey = trackKey.trim();
      if (!cleanKey) {
        throw new Error("Seleccione un track válido para buscar similares.");
      }
      return reviewService.findSimilar(cleanKey, params);
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "No se pudieron buscar tracks similares."),
      );
    },
  });
}

/** Mutation hook assigning a ground-truth label to one track and refreshing review/ML caches. */
export function useLabelTrack() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation<ReviewSetLabelResponse, Error, LabelTrackVariables>({
    mutationFn: async ({ trackKey, label }) => {
      const cleanKey = trackKey.trim();
      const cleanLabel = label.trim();
      if (!cleanKey || !cleanLabel) {
        throw new Error("El track y la etiqueta son obligatorios.");
      }
      return reviewService.setLabel(cleanKey, cleanLabel);
    },
    onSuccess: (_data, variables) => {
      toast.success(`Etiquetado como ${variables.label}`);
      return invalidateReviewCaches(queryClient);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo guardar la etiqueta."));
    },
  });
}

/** Mutation hook assigning one label to multiple selected tracks and refreshing review/ML caches. */
export function useBatchLabelTracks() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation<ReviewSetLabelResponse, Error, BatchLabelTracksVariables>({
    mutationFn: async ({ trackKeys, label }) => {
      const cleanKeys = trackKeys.map((k) => k.trim()).filter(Boolean);
      const cleanLabel = label.trim();
      if (cleanKeys.length === 0 || !cleanLabel) {
        throw new Error(
          "Seleccione al menos un track y una etiqueta para etiquetar en lote.",
        );
      }
      return reviewService.batchLabel(cleanKeys, cleanLabel);
    },
    onSuccess: (data, variables) => {
      const count = data.saved || variables.trackKeys.length;
      toast.success(`${count} tracks etiquetados como ${variables.label}`);
      return invalidateReviewCaches(queryClient);
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "No se pudo etiquetar el lote de tracks."),
      );
    },
  });
}

/** Mutation hook removing a ground-truth label from a track and refreshing review/ML caches. */
export function useUnlabelTrack() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation<ReviewDeleteLabelResponse, Error, string>({
    mutationFn: async (trackKey) => {
      const cleanKey = trackKey.trim();
      if (!cleanKey) {
        throw new Error("El track es obligatorio para quitar su etiqueta.");
      }
      return reviewService.removeLabel(cleanKey);
    },
    onSuccess: () => {
      toast.success("Etiqueta eliminada");
      return invalidateReviewCaches(queryClient);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo quitar la etiqueta."));
    },
  });
}
