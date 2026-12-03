import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  VISION_ANALYSES_QUERY_KEY,
  VISION_STATUS_QUERY_KEY,
  visionService,
} from "../services/vision.service";
import {
  useAnalyzeVideo,
  useEvidenceActions,
  useSaveVisionConfig,
  useVisionOverview,
} from "../hooks/useVision";
import type { VisionStatusResponse } from "../types/vision.types";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

const sampleStatus: VisionStatusResponse = {
  total: 12,
  ok: 10,
  pending: 1,
  errors: 1,
  by_verdict: { confirmado: 7, sin_deteccion: 3 },
  with_object: { persona: 4, embarcacion: 6 },
  tracks_verified: 9,
  checkable: 8,
  confirmed: 7,
  confirmation_rate: 0.875,
  frames: 420,
  ms_per_frame: 32.5,
  config: {
    fps: 2,
    imgsz: 640,
    conf: 0.35,
    max_frames: 600,
    auto_evidence: true,
    auto_case_videos: true,
  },
  model: {
    path: "/models/yolo11n.onnx",
    available: true,
    version: "11n",
    classes: ["persona", "embarcacion"],
    size: 11534336,
    license: "AGPL-3.0",
  },
};

function makeWrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("visionService & useVision hooks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("calls /vision/* and /evidence/* endpoints with exact contracts", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue(sampleStatus);
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue(sampleStatus.config);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({ id: "a1", status: "queued" });
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({ ok: true });

    await visionService.getStatus();
    expect(getSpy).toHaveBeenCalledWith("/vision", { signal: undefined });

    await visionService.saveConfig(sampleStatus.config!);
    expect(putSpy).toHaveBeenCalledWith("/vision", sampleStatus.config);

    getSpy.mockResolvedValueOnce([]);
    await visionService.listAnalyses({ track_key: "10-55" });
    expect(getSpy).toHaveBeenLastCalledWith("/vision/analyses", {
      params: { track_key: "10-55" },
      signal: undefined,
    });

    await visionService.analyzeVideo({ source_type: "evidence", source_id: "ev-1", force: true });
    expect(postSpy).toHaveBeenCalledWith("/vision/analyze", {
      source_type: "evidence",
      source_id: "ev-1",
      force: true,
    });

    postSpy.mockResolvedValueOnce([{ id: "ev-1", status: "queued" }]);
    const evList = await visionService.requestEvidence({ track_key: "10-55", pre_s: 12, post_s: 15 });
    expect(Array.isArray(evList)).toBe(true);
    expect(postSpy).toHaveBeenLastCalledWith("/evidence", {
      track_key: "10-55",
      pre_s: 12,
      post_s: 15,
    });

    await visionService.retryEvidence("ev-1");
    expect(postSpy).toHaveBeenLastCalledWith("/evidence/ev-1/retry");

    await visionService.deleteEvidence("ev-1");
    expect(delSpy).toHaveBeenCalledWith("/evidence/ev-1");
  });

  it("loads overview and awaits cache invalidation across vision & evidence mutations", async () => {
    vi.spyOn(analyzerHttp, "get").mockResolvedValue(sampleStatus);
    vi.spyOn(analyzerHttp, "put").mockResolvedValue(sampleStatus.config);
    vi.spyOn(analyzerHttp, "post").mockResolvedValue({ id: "ev-2", status: "queued" });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();

    const { result: statusHook } = renderHook(() => useVisionOverview(), {
      wrapper: makeWrapper(qc),
    });
    await waitFor(() => expect(statusHook.current.data?.ok).toBe(10));

    const { result: saveHook } = renderHook(() => useSaveVisionConfig(), {
      wrapper: makeWrapper(qc),
    });
    const { result: analyzeHook } = renderHook(() => useAnalyzeVideo(), {
      wrapper: makeWrapper(qc),
    });
    const { result: evidenceHook } = renderHook(() => useEvidenceActions(), {
      wrapper: makeWrapper(qc),
    });

    await act(async () => {
      await saveHook.current.mutateAsync(sampleStatus.config!);
      await analyzeHook.current.mutateAsync({
        source_type: "evidence",
        source_id: "ev-1",
      });
      await evidenceHook.current.request.mutateAsync({
        track_key: "10-55",
        pre_s: 10,
        post_s: 10,
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: VISION_STATUS_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: VISION_ANALYSES_QUERY_KEY,
    });
  });
});
