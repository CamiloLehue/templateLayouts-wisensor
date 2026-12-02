import { analyzerHttp } from "@/services/analyzerHttp";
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

/** TanStack Query cache key for the domain taxonomy (`GET /taxonomy`). */
export const TAXONOMY_QUERY_KEY = ["review", "taxonomy"] as const;

/** TanStack Query cache key prefix for prioritized review queues (`POST /review/tracks`). */
export const REVIEW_TRACKS_QUERY_KEY = ["review", "tracks"] as const;

/** TanStack Query cache key prefix for single track detail payloads (`GET /review/tracks/:key`). */
export const REVIEW_DETAIL_QUERY_KEY = ["review", "detail"] as const;

function buildReviewTracksPayload(
  params: ReviewTracksQuery,
): ReviewTracksQuery {
  const trimmedSearch = params.search?.trim();
  return {
    site_id: params.site_id ?? null,
    hours: params.hours ?? 24,
    ...(params.since !== undefined ? { since: params.since } : {}),
    ...(params.until !== undefined ? { until: params.until } : {}),
    source_class: params.source_class ? params.source_class : null,
    ...(params.pred !== undefined ? { pred: params.pred } : {}),
    ...(params.behavior !== undefined ? { behavior: params.behavior } : {}),
    min_points: params.min_points ?? 10,
    unlabeled: params.unlabeled ?? true,
    ...(params.label !== undefined ? { label: params.label } : {}),
    sort: params.sort ?? "recientes",
    search: trimmedSearch || null,
    limit: params.limit ?? 300,
    ...(params.offset !== undefined ? { offset: params.offset } : {}),
  };
}

/**
 * Typed HTTP service for track review, taxonomy lookup, behavioral similarity,
 * and human ground-truth labeling.
 */
export const reviewService = {
  /** Fetch the domain label taxonomy, radar classes, and supported sort keys. */
  getTaxonomy(signal?: AbortSignal): Promise<TaxonomyResponse> {
    return analyzerHttp.get<TaxonomyResponse>("/taxonomy", { signal });
  },

  /** Query prioritized tracks for review (`POST /review/tracks`). */
  queryTracks(
    params: ReviewTracksQuery,
    signal?: AbortSignal,
  ): Promise<ReviewTracksResponse> {
    return analyzerHttp.post<ReviewTracksResponse>(
      "/review/tracks",
      buildReviewTracksPayload(params),
      { signal },
    );
  },

  /** Fetch full track points, features, prediction, zones, and metadata. */
  getTrackDetail(
    trackKey: string,
    signal?: AbortSignal,
  ): Promise<ReviewTrackDetail> {
    return analyzerHttp.get<ReviewTrackDetail>(
      `/review/tracks/${encodeURIComponent(trackKey)}`,
      { signal },
    );
  },

  /** Search behaviorally similar tracks in the standardized feature space. */
  findSimilar(
    trackKey: string,
    payload?: ReviewSimilarParams,
    signal?: AbortSignal,
  ): Promise<ReviewSimilarResponse> {
    const body: ReviewSimilarParams = {
      k: payload?.k ?? 30,
      hours: payload?.hours ?? 72,
      unlabeled_only: payload?.unlabeled_only ?? true,
      ...(payload?.same_site !== undefined
        ? { same_site: payload.same_site }
        : {}),
    };
    return analyzerHttp.post<ReviewSimilarResponse>(
      `/review/tracks/${encodeURIComponent(trackKey)}/similar`,
      body,
      { signal },
    );
  },

  /** Assign a ground-truth label to a single track (`POST /labels`). */
  setLabel(trackKey: string, label: string): Promise<ReviewSetLabelResponse> {
    return analyzerHttp.post<ReviewSetLabelResponse>("/labels", {
      track_key: trackKey,
      label,
    });
  },

  /** Assign a ground-truth label to a batch of tracks (`POST /labels`). */
  batchLabel(
    trackKeys: string[],
    label: string,
  ): Promise<ReviewSetLabelResponse> {
    return analyzerHttp.post<ReviewSetLabelResponse>("/labels", {
      track_keys: trackKeys,
      label,
    });
  },

  /** Remove the ground-truth label from a track (`DELETE /labels/:key`). */
  removeLabel(trackKey: string): Promise<ReviewDeleteLabelResponse> {
    return analyzerHttp.del<ReviewDeleteLabelResponse>(
      `/labels/${encodeURIComponent(trackKey)}`,
    );
  },
};
