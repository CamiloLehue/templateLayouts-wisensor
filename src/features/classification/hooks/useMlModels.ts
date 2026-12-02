import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LABELS_SUMMARY_QUERY_KEY,
  ML_MODELS_QUERY_KEY,
  ML_RELIABILITY_QUERY_KEY,
  mlModelService,
} from "../services/mlModel.service";
import type {
  LabelsSummaryResponse,
  MlModelDetailResponse,
  MlModelsListResponse,
  MlPredictResponse,
  MlReliabilityResponse,
  MlTrainPayload,
  MlTrainResponse,
} from "../types/classification.types";

/** Query hook returning label counts grouped by class. */
export function useLabelsSummary() {
  return useQuery<LabelsSummaryResponse>({
    queryKey: LABELS_SUMMARY_QUERY_KEY,
    queryFn: ({ signal }) => mlModelService.getLabelsSummary(signal),
  });
}

/** Query hook listing trained ML models and the active model ID. */
export function useMlModelsList() {
  return useQuery<MlModelsListResponse>({
    queryKey: ML_MODELS_QUERY_KEY,
    queryFn: ({ signal }) => mlModelService.listModels(signal),
  });
}

/** Query hook fetching detailed metrics for one ML model. */
export function useMlModelDetail(modelId: string | null) {
  return useQuery<MlModelDetailResponse>({
    queryKey: ["ml", "model", modelId] as const,
    enabled: Boolean(modelId),
    queryFn: ({ signal }) => mlModelService.getModelDetail(modelId!, signal),
  });
}

/** Query hook returning longitudinal ML vs. radar reliability statistics. */
export function useMlReliability() {
  return useQuery<MlReliabilityResponse>({
    queryKey: ML_RELIABILITY_QUERY_KEY,
    queryFn: ({ signal }) => mlModelService.getReliability(signal),
  });
}

/** Mutation hook to train a new ML model and invalidate model/label queries. */
export function useTrainMlModel() {
  const queryClient = useQueryClient();
  return useMutation<MlTrainResponse, Error, MlTrainPayload>({
    mutationFn: (payload) => mlModelService.train(payload),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ML_MODELS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ML_RELIABILITY_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: LABELS_SUMMARY_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["ml", "model"] }),
      ]),
  });
}

/** Mutation hook to activate a trained ML model and refresh model/reliability caches. */
export function useActivateMlModel() {
  const queryClient = useQueryClient();
  return useMutation<{ ok?: boolean }, Error, string>({
    mutationFn: (modelId) => mlModelService.activate(modelId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ML_MODELS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ML_RELIABILITY_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["ml", "model"] }),
      ]),
  });
}

/** Mutation hook to delete a trained ML model and refresh model/reliability caches. */
export function useRemoveMlModel() {
  const queryClient = useQueryClient();
  return useMutation<{ ok?: boolean }, Error, string>({
    mutationFn: (modelId) => mlModelService.remove(modelId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ML_MODELS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ML_RELIABILITY_QUERY_KEY }),
      ]),
  });
}

/** Mutation hook to reclassify recent tracks with the active ML model. */
export function usePredictMl() {
  return useMutation<MlPredictResponse, Error, number>({
    mutationFn: (hours) => mlModelService.predict(hours),
  });
}
