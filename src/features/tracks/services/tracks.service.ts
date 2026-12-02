import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  TrackBuildParams,
  TrackClusterParams,
  TrackClustersResponse,
  TrackDatasetOption,
  TrackGeometryParams,
  TrackGeometryResponse,
  TrackListParams,
  TrackSimilarParams,
  TrackSimilarResponse,
  TracksListResponse,
} from "../types/tracks.type";

/** Canonical TanStack Query cache key for workspace dataset options in tracks. */
export const TRACKS_DATASETS_KEY = ["tracks", "datasets"] as const;

function sanitizeBuildParams<T extends TrackBuildParams>(params: T): T {
  const clean = { ...params };
  if (clean.lat === "") delete clean.lat;
  if (clean.lon === "") delete clean.lon;
  if (clean.time === "") delete clean.time;
  if (clean.entity === "") delete clean.entity;
  if (clean.where === "") delete clean.where;
  return clean;
}

/** HTTP service client for `/tracks*` and `/workspace/datasets` endpoints. */
export const tracksService = {
  /**
   * Fetch available workspace datasets, returning `[]` gracefully if the
   * workspace endpoint is unavailable so manual dataset input remains usable.
   */
  async listDatasets(signal?: AbortSignal): Promise<TrackDatasetOption[]> {
    try {
      const data = await analyzerHttp.get<TrackDatasetOption[]>(
        "/workspace/datasets",
        signal ? { signal } : undefined,
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  },

  /** Reconstruct and summarize tracks for the given dataset and parameters. */
  list(
    params: TrackListParams,
    signal?: AbortSignal,
  ): Promise<TracksListResponse> {
    const clean = sanitizeBuildParams(params);
    if (clean.search === "") delete clean.search;
    return analyzerHttp.post<TracksListResponse>(
      "/tracks",
      {
        ...clean,
        limit: clean.limit ?? 1000,
      },
      signal ? { signal } : undefined,
    );
  },

  /** Fetch downsampled `[lat, lon, epoch]` coordinates and zone crossings for one track. */
  getGeometry(
    params: TrackGeometryParams,
    signal?: AbortSignal,
  ): Promise<TrackGeometryResponse> {
    return analyzerHttp.post<TrackGeometryResponse>(
      "/tracks/geometry",
      sanitizeBuildParams(params),
      signal ? { signal } : undefined,
    );
  },

  /** Rank tracks most similar to `params.track_id` using the requested metric. */
  findSimilar(params: TrackSimilarParams): Promise<TrackSimilarResponse> {
    const clean = sanitizeBuildParams(params);
    return analyzerHttp.post<TrackSimilarResponse>("/tracks/similar", {
      ...clean,
      metric: clean.metric ?? "dtw",
      top_k: clean.top_k ?? 15,
    });
  },

  /** Group recurring track trajectories into route clusters. */
  cluster(params: TrackClusterParams): Promise<TrackClustersResponse> {
    return analyzerHttp.post<TrackClustersResponse>(
      "/tracks/clusters",
      sanitizeBuildParams(params),
    );
  },
};
