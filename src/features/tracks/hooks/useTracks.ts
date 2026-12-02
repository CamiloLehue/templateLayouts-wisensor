import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { TRACKS_DATASETS_KEY, tracksService } from "../services/tracks.service";
import type {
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

/** Return `true` when `error` represents a cancelled `AbortController` request. */
export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

/** Query hook that fetches workspace datasets with graceful `[]` fallback. */
export function useTrackDatasets() {
  return useQuery<TrackDatasetOption[]>({
    queryKey: TRACKS_DATASETS_KEY,
    queryFn: ({ signal }) => tracksService.listDatasets(signal),
  });
}

/** Mutation hook to build and list tracks, aborting any superseded in-flight request. */
export function useBuildTracks() {
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  return useMutation<TracksListResponse, Error, TrackListParams>({
    mutationFn: (params) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      return tracksService.list(params, controller.signal);
    },
  });
}

/**
 * Mutation hook to load a track's geometry and zone crossings with automatic
 * `AbortSignal` cancellation when switching tracks rapidly.
 */
export function useTrackGeometry() {
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const mutation = useMutation<
    TrackGeometryResponse,
    Error,
    TrackGeometryParams
  >({
    mutationFn: (params) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      return tracksService.getGeometry(params, controller.signal);
    },
  });

  return {
    ...mutation,
    abort: () => abortRef.current?.abort(),
  };
}

/** Mutation hook to find tracks similar to a reference trajectory. */
export function useFindSimilarTracks() {
  return useMutation<TrackSimilarResponse, Error, TrackSimilarParams>({
    mutationFn: (params) => tracksService.findSimilar(params),
  });
}

/** Mutation hook to cluster recurring trajectories into routes. */
export function useClusterTracks() {
  return useMutation<TrackClustersResponse, Error, TrackClusterParams>({
    mutationFn: (params) => tracksService.cluster(params),
  });
}
