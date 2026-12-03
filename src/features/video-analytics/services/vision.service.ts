import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  AnalyzeVideoInput,
  ListAnalysesParams,
  RequestEvidenceInput,
  VisionAnalysis,
  VisionConfig,
  VisionDetectionsResponse,
  VisionStatusResponse,
} from "../types/vision.types";

export const VISION_STATUS_QUERY_KEY = ["vision", "status"] as const;
export const VISION_ANALYSES_QUERY_KEY = ["vision", "analyses"] as const;

/** HTTP client for YOLO video analytics (`/vision*`) and NVR rescue (`/evidence*`). */
export const visionService = {
  getStatus(signal?: AbortSignal): Promise<VisionStatusResponse> {
    return analyzerHttp.get<VisionStatusResponse>("/vision", { signal });
  },

  saveConfig(config: VisionConfig): Promise<VisionConfig> {
    return analyzerHttp.put<VisionConfig>("/vision", config);
  },

  listAnalyses(
    params?: ListAnalysesParams,
    signal?: AbortSignal,
  ): Promise<VisionAnalysis[]> {
    const clean: Record<string, string> = {};
    if (params?.source_type) clean.source_type = params.source_type;
    if (params?.source_id) clean.source_id = params.source_id;
    if (params?.track_key) clean.track_key = params.track_key;
    if (params?.case_id) clean.case_id = params.case_id;
    return analyzerHttp.get<VisionAnalysis[]>("/vision/analyses", {
      params: Object.keys(clean).length ? clean : undefined,
      signal,
    });
  },

  getAnalysis(aid: string, signal?: AbortSignal): Promise<VisionAnalysis> {
    return analyzerHttp.get<VisionAnalysis>(`/vision/analyses/${encodeURIComponent(aid)}`, {
      signal,
    });
  },

  analyzeVideo(input: AnalyzeVideoInput): Promise<VisionAnalysis> {
    return analyzerHttp.post<VisionAnalysis>("/vision/analyze", input);
  },

  getDetections(
    aid: string,
    signal?: AbortSignal,
  ): Promise<VisionDetectionsResponse> {
    return analyzerHttp.get<VisionDetectionsResponse>(
      `/vision/analyses/${encodeURIComponent(aid)}/detections`,
      { signal },
    );
  },

  requestEvidence(
    input: RequestEvidenceInput,
  ): Promise<Array<{ id: string; status: string }>> {
    return analyzerHttp.post<Array<{ id: string; status: string }>>(
      "/evidence",
      input,
    );
  },

  retryEvidence(eid: string): Promise<unknown> {
    return analyzerHttp.post(`/evidence/${encodeURIComponent(eid)}/retry`);
  },

  deleteEvidence(eid: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(`/evidence/${encodeURIComponent(eid)}`);
  },

  async downloadEvidenceVideo(eid: string): Promise<void> {
    const { blob, filename } = await analyzerHttp.downloadBlob(
      `/evidence/${encodeURIComponent(eid)}/video`,
    );
    if (typeof window !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename ?? `evidencia_${eid}.mp4`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    }
  },
};
