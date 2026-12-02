import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  LabelsSummaryResponse,
  MlModelDetailResponse,
  MlModelsListResponse,
  MlPredictResponse,
  MlReliabilityResponse,
  MlTrainPayload,
  MlTrainResponse,
} from "../types/classification.types";

/** Canonical TanStack Query key for `/ml/models`. */
export const ML_MODELS_QUERY_KEY = ["ml", "models"] as const;

/** Canonical TanStack Query key for `/ml/reliability`. */
export const ML_RELIABILITY_QUERY_KEY = ["ml", "reliability"] as const;

/** Canonical TanStack Query key for `/labels`. */
export const LABELS_SUMMARY_QUERY_KEY = ["labels", "summary"] as const;

/** HTTP client for `/labels` and `/ml/*` endpoints. */
export const mlModelService = {
  /** Fetch validated human label counts grouped by class. */
  getLabelsSummary(signal?: AbortSignal): Promise<LabelsSummaryResponse> {
    return analyzerHttp.get<LabelsSummaryResponse>(
      "/labels",
      signal ? { signal } : undefined,
    );
  },

  /** List trained ML models and the currently active model ID. */
  listModels(signal?: AbortSignal): Promise<MlModelsListResponse> {
    return analyzerHttp.get<MlModelsListResponse>(
      "/ml/models",
      signal ? { signal } : undefined,
    );
  },

  /** Fetch detailed cross-validation metrics and confusion matrix for one model. */
  getModelDetail(
    modelId: string,
    signal?: AbortSignal,
  ): Promise<MlModelDetailResponse> {
    return analyzerHttp.get<MlModelDetailResponse>(
      `/ml/models/${encodeURIComponent(modelId)}`,
      signal ? { signal } : undefined,
    );
  },

  /** Fetch longitudinal model reliability and source confusion metrics. */
  getReliability(signal?: AbortSignal): Promise<MlReliabilityResponse> {
    return analyzerHttp.get<MlReliabilityResponse>(
      "/ml/reliability",
      signal ? { signal } : undefined,
    );
  },

  /** Train a new ML classifier from validated labels. */
  train(payload: MlTrainPayload): Promise<MlTrainResponse> {
    return analyzerHttp.post<MlTrainResponse>("/ml/train", payload);
  },

  /** Promote a trained ML model to active status. */
  activate(modelId: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.post<{ ok?: boolean }>(
      `/ml/models/${encodeURIComponent(modelId)}/activate`,
    );
  },

  /** Delete a trained ML model by ID. */
  remove(modelId: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(
      `/ml/models/${encodeURIComponent(modelId)}`,
    );
  },

  /** Reclassify recent tracks from the last `hours` using the active ML model. */
  predict(hours: number): Promise<MlPredictResponse> {
    return analyzerHttp.post<MlPredictResponse>("/ml/predict", { hours });
  },
};
