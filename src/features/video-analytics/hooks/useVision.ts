import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { REVIEW_DETAIL_QUERY_KEY, REVIEW_TRACKS_QUERY_KEY } from "@/features/review";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import {
  VISION_ANALYSES_QUERY_KEY,
  VISION_STATUS_QUERY_KEY,
  visionService,
} from "../services/vision.service";
import type {
  AnalyzeVideoInput,
  ListAnalysesParams,
  RequestEvidenceInput,
  VisionConfig,
} from "../types/vision.types";

/** Queries `/vision` stats + active YOLO model config, polling every 4s while jobs run. */
export function useVisionOverview() {
  return useQuery({
    queryKey: VISION_STATUS_QUERY_KEY,
    queryFn: ({ signal }) => visionService.getStatus(signal),
    refetchInterval: (query) => (query.state.data?.pending ? 4_000 : false),
    staleTime: 15_000,
  });
}

/** Queries `/vision/analyses` with optional filters and polls while any analysis runs. */
export function useVisionAnalyses(params?: ListAnalysesParams, enabled = true) {
  return useQuery({
    queryKey: [...VISION_ANALYSES_QUERY_KEY, params ?? "all"],
    enabled,
    queryFn: ({ signal }) => visionService.listAnalyses(params, signal),
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      return list.some((a) => a.status === "queued" || a.status === "running")
        ? 2_500
        : false;
    },
    staleTime: 10_000,
  });
}

/** Queries `/vision/analyses/{aid}` with live polling while job is queued/running. */
export function useVisionAnalysis(aid?: string | null) {
  return useQuery({
    queryKey: [...VISION_ANALYSES_QUERY_KEY, "item", aid ?? null],
    enabled: Boolean(aid),
    queryFn: ({ signal }) => visionService.getAnalysis(aid as string, signal),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return !status || status === "queued" || status === "running" ? 2_500 : false;
    },
    staleTime: 0,
  });
}

/** Queries bounding boxes for a completed analysis (`status === "ok"`). */
export function useVisionDetections(analysisId?: string | null) {
  return useQuery({
    queryKey: [...VISION_ANALYSES_QUERY_KEY, "detections", analysisId ?? null],
    enabled: Boolean(analysisId),
    queryFn: ({ signal }) => visionService.getDetections(analysisId as string, signal),
    staleTime: 120_000,
  });
}

/** Admin mutation updating `/vision` YOLO inference parameters. */
export function useSaveVisionConfig() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (config: VisionConfig) => visionService.saveConfig(config),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VISION_STATUS_QUERY_KEY });
      toast.success("Configuración de videoanalítica guardada");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo guardar la configuración YOLO."));
    },
  });
}

/** Mutation triggering `/vision/analyze` on an NVR evidence clip or case video item. */
export function useAnalyzeVideo() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (input: AnalyzeVideoInput) => visionService.analyzeVideo(input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: VISION_STATUS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: VISION_ANALYSES_QUERY_KEY }),
      ]);
      toast.info("Análisis YOLO en cola");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo iniciar el análisis YOLO."));
    },
  });
}

/** Mutations for requesting, retrying, and removing NVR evidence clips tied to a track. */
export function useEvidenceActions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateReviewAndVision = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: REVIEW_DETAIL_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: REVIEW_TRACKS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: VISION_ANALYSES_QUERY_KEY }),
    ]);

  const request = useMutation({
    mutationFn: (input: RequestEvidenceInput) => visionService.requestEvidence(input),
    onSuccess: async () => {
      await invalidateReviewAndVision();
      toast.success("Rescate de video NVR puesto en cola");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo solicitar la evidencia NVR."));
    },
  });

  const retry = useMutation({
    mutationFn: (eid: string) => visionService.retryEvidence(eid),
    onSuccess: async () => {
      await invalidateReviewAndVision();
      toast.info("Reintento de descarga NVR en cola");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo reintentar la descarga."));
    },
  });

  const remove = useMutation({
    mutationFn: (eid: string) => visionService.deleteEvidence(eid),
    onSuccess: async () => {
      await invalidateReviewAndVision();
      toast.success("Evidencia eliminada");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo eliminar la evidencia."));
    },
  });

  return { request, retry, remove };
}
