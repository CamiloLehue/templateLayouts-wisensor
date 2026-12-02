import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  CLASS_LABEL,
  CLASS_PAIRS,
  CLASS_PALETTE,
  CLASS_PLURAL,
  GROUP_COLORS,
  SUSPECT_TEXT,
  classesOf,
} from "../libs/classCheckConstants";
import { classCheckService } from "../services/classCheck.service";
import {
  LABELS_SUMMARY_QUERY_KEY,
  ML_MODELS_QUERY_KEY,
  ML_RELIABILITY_QUERY_KEY,
  mlModelService,
} from "../services/mlModel.service";
import {
  useActivateMlModel,
  useRemoveMlModel,
  useTrainMlModel,
} from "../hooks/useMlModels";
import type {
  ClassCheckModelOption,
  ClassCheckOverviewResponse,
  LabelsSummaryResponse,
  MlModelDetailResponse,
  MlModelsListResponse,
  MlReliabilityResponse,
  TrackAssessmentResponse,
} from "../types/classification.types";

describe("classCheckConstants", () => {
  it("defines exact palette colors, pairs, labels, and classesOf fallback", () => {
    expect(CLASS_PALETTE.persona).toBe("#fb7185");
    expect(CLASS_PALETTE.boya).toBe("#fbbf24");
    expect(CLASS_PALETTE.embarcacion).toBe("#22d3ee");
    expect(CLASS_PALETTE.track).toBe("#f8fafc");
    expect(GROUP_COLORS).toEqual({ Movimiento: "#38bdf8", Señal: "#a78bfa" });
    expect(CLASS_LABEL.persona).toBe("Persona");
    expect(CLASS_PLURAL.embarcacion).toBe("embarcaciones");
    expect(CLASS_PAIRS).toHaveLength(4);
    expect(classesOf("embarcacion-boya")).toEqual(["embarcacion", "boya"]);
    expect(classesOf("todas")).toEqual(["persona", "embarcacion", "boya"]);
    expect(classesOf("desconocido")).toEqual(["persona", "boya"]);
    expect(SUSPECT_TEXT.persona_como_boya).toContain("falsas alarmas");
  });
});

describe("classCheckService", () => {
  beforeEach(() => {
    classCheckService.clearTrackCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    classCheckService.clearTrackCache();
  });

  it("getModels() calls GET /classcheck/models?days=... with optional signal", async () => {
    const models: ClassCheckModelOption[] = [
      { model: "Navtech W300", persona: 120, boya: 240, embarcacion: 80 },
    ];
    const controller = new AbortController();
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(models);

    const res = await classCheckService.getModels(7, controller.signal);
    expect(getSpy).toHaveBeenCalledWith("/classcheck/models?days=7", {
      signal: controller.signal,
    });
    expect(res).toEqual(models);
  });

  it("getOverview() calls GET /classcheck/overview with params and optional signal", async () => {
    const overview: ClassCheckOverviewResponse = {
      ok: false,
      reason: "Sin muestras",
    };
    const controller = new AbortController();
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(overview);

    const res = await classCheckService.getOverview(
      { model: "Navtech W300", days: 3, pair: "persona-boya" },
      controller.signal,
    );
    expect(getSpy).toHaveBeenCalledWith("/classcheck/overview", {
      params: { model: "Navtech W300", days: 3, pair: "persona-boya" },
      signal: controller.signal,
    });
    expect(res).toEqual(overview);
  });

  it("prefetchOverview() calls analyzerHttp.poll silently and ignores failures", async () => {
    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockRejectedValueOnce(new Error("Network error"));

    await expect(
      classCheckService.prefetchOverview({
        model: "Navtech W300",
        days: 3,
        pair: "todas",
      }),
    ).resolves.toBeUndefined();

    expect(pollSpy).toHaveBeenCalledWith("/classcheck/overview", {
      params: { model: "Navtech W300", days: 3, pair: "todas" },
    });
  });

  it("getTrackAssessment() caches within 110_000ms TTL, expires after TTL, and invalidates on error or abort", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const sampleAssessment = (trackKey: string): TrackAssessmentResponse => ({
      track_key: trackKey,
      pair: "persona-boya",
      days: 3,
      model: "Navtech W300",
      points: 24,
      ms: 14,
      verdict: null,
    });

    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockResolvedValueOnce(sampleAssessment("T-1"))
      .mockResolvedValueOnce(sampleAssessment("T-1"))
      .mockRejectedValueOnce(new DOMException("Aborted", "AbortError"))
      .mockResolvedValueOnce(sampleAssessment("T-ERR"));

    // First call hits network
    const first = await classCheckService.getTrackAssessment("T-1", 3, "persona-boya");
    expect(first.track_key).toBe("T-1");
    expect(pollSpy).toHaveBeenCalledTimes(1);
    expect(pollSpy).toHaveBeenNthCalledWith(1, "/classcheck/track/T-1", {
      params: { days: 3, pair: "persona-boya" },
    });

    // Second call within TTL hits cache
    vi.advanceTimersByTime(60_000);
    const second = await classCheckService.getTrackAssessment("T-1", 3, "persona-boya");
    expect(second).toEqual(first);
    expect(pollSpy).toHaveBeenCalledTimes(1);

    // After 110_000ms TTL expires, hits network again
    vi.advanceTimersByTime(50_001);
    await classCheckService.getTrackAssessment("T-1", 3, "persona-boya");
    expect(pollSpy).toHaveBeenCalledTimes(2);

    // Error / abort removes key from cache so subsequent call retries
    const controller = new AbortController();
    await expect(
      classCheckService.getTrackAssessment(
        "T-ERR",
        3,
        "persona-boya",
        controller.signal,
      ),
    ).rejects.toThrow();
    await expect(
      classCheckService.getTrackAssessment("T-ERR", 3, "persona-boya"),
    ).resolves.toMatchObject({ track_key: "T-ERR" });
    expect(pollSpy).toHaveBeenCalledTimes(4);
  });

  it("getTrackAssessment() evicts oldest entry when exceeding 200 cached entries", async () => {
    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockImplementation(async (path: string) => ({
        track_key: path.replace("/classcheck/track/", ""),
        pair: "persona-boya",
        days: 3,
        model: "M1",
        points: 10,
        ms: 5,
      }));

    for (let i = 0; i <= 200; i += 1) {
      await classCheckService.getTrackAssessment(`TRK-${i}`, 3, "persona-boya");
    }
    expect(pollSpy).toHaveBeenCalledTimes(201);

    // TRK-1 should still be cached, while TRK-0 was evicted
    await classCheckService.getTrackAssessment("TRK-1", 3, "persona-boya");
    expect(pollSpy).toHaveBeenCalledTimes(201);

    await classCheckService.getTrackAssessment("TRK-0", 3, "persona-boya");
    expect(pollSpy).toHaveBeenCalledTimes(202);
  });

  it("getTrackAssessment() isolates caller AbortSignal without poisoning or deleting healthy cache entries", async () => {
    let resolveFetch!: (val: TrackAssessmentResponse) => void;
    const pollSpy = vi.spyOn(analyzerHttp, "poll").mockImplementationOnce(
      () =>
        new Promise<TrackAssessmentResponse>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const controllerA = new AbortController();
    const controllerB = new AbortController();
    const promiseA = classCheckService.getTrackAssessment(
      "T-SHARED",
      3,
      "persona-boya",
      controllerA.signal,
    );
    const promiseB = classCheckService.getTrackAssessment(
      "T-SHARED",
      3,
      "persona-boya",
      controllerB.signal,
    );
    expect(pollSpy).toHaveBeenCalledTimes(1);

    controllerA.abort();
    await expect(promiseA).rejects.toMatchObject({ name: "AbortError" });

    const payload: TrackAssessmentResponse = {
      track_key: "T-SHARED",
      pair: "persona-boya",
      days: 3,
      model: "Navtech W300",
      points: 18,
      ms: 9,
      verdict: null,
    };
    resolveFetch(payload);
    await expect(promiseB).resolves.toEqual(payload);

    // Already-aborted signal must reject immediately without deleting the cached entry
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      classCheckService.getTrackAssessment(
        "T-SHARED",
        3,
        "persona-boya",
        preAborted.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });

    // Subsequent normal call still hits cache (poll called only once total)
    await expect(
      classCheckService.getTrackAssessment("T-SHARED", 3, "persona-boya"),
    ).resolves.toEqual(payload);
    expect(pollSpy).toHaveBeenCalledTimes(1);
  });
});

describe("mlModelService & useMlModels", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls all /labels and /ml/* endpoints with expected methods and paths", async () => {
    const labelsRes: LabelsSummaryResponse = { summary: { total: 20, by_label: { persona: 12, boya: 8 } } };
    const listRes: MlModelsListResponse = { models: [], active: null };
    const detailRes: MlModelDetailResponse = { id: "m/1", created_at: 1700000000, active: true };
    const relRes: MlReliabilityResponse = { total: 0, weekly: [], sites: [] };

    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(labelsRes)
      .mockResolvedValueOnce(listRes)
      .mockResolvedValueOnce(detailRes)
      .mockResolvedValueOnce(relRes);
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce({ id: "m2", activated: true })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ predicted: 45, seconds: 1.2 });
    const delSpy = vi
      .spyOn(analyzerHttp, "del")
      .mockResolvedValueOnce({ ok: true });

    const controller = new AbortController();
    expect(await mlModelService.getLabelsSummary(controller.signal)).toEqual(labelsRes);
    expect(await mlModelService.listModels(controller.signal)).toEqual(listRes);
    expect(await mlModelService.getModelDetail("m/1", controller.signal)).toEqual(detailRes);
    expect(await mlModelService.getReliability(controller.signal)).toEqual(relRes);

    expect(getSpy).toHaveBeenNthCalledWith(1, "/labels", { signal: controller.signal });
    expect(getSpy).toHaveBeenNthCalledWith(2, "/ml/models", { signal: controller.signal });
    expect(getSpy).toHaveBeenNthCalledWith(3, "/ml/models/m%2F1", { signal: controller.signal });
    expect(getSpy).toHaveBeenNthCalledWith(4, "/ml/reliability", { signal: controller.signal });

    await mlModelService.train({
      target_precision: 0.95,
      use_source: true,
      use_site: false,
      activate: true,
    });
    await mlModelService.activate("m/1");
    await mlModelService.predict(24);
    await mlModelService.remove("m/1");

    expect(postSpy).toHaveBeenNthCalledWith(1, "/ml/train", {
      target_precision: 0.95,
      use_source: true,
      use_site: false,
      activate: true,
    });
    expect(postSpy).toHaveBeenNthCalledWith(2, "/ml/models/m%2F1/activate");
    expect(postSpy).toHaveBeenNthCalledWith(3, "/ml/predict", { hours: 24 });
    expect(delSpy).toHaveBeenCalledWith("/ml/models/m%2F1");
  });

  it("invalidates ML models, reliability, and labels queries on train/activate/remove success", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue(undefined);

    vi.spyOn(mlModelService, "train").mockResolvedValueOnce({
      id: "m-new",
      activated: true,
    });
    vi.spyOn(mlModelService, "activate").mockResolvedValueOnce({ ok: true });
    vi.spyOn(mlModelService, "remove").mockResolvedValueOnce({ ok: true });

    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children);

    const { result: trainHook } = renderHook(() => useTrainMlModel(), { wrapper });
    const { result: activateHook } = renderHook(() => useActivateMlModel(), { wrapper });
    const { result: removeHook } = renderHook(() => useRemoveMlModel(), { wrapper });

    await act(async () => {
      await trainHook.current.mutateAsync({
        target_precision: 0.95,
        use_source: true,
        use_site: false,
        activate: true,
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_MODELS_QUERY_KEY });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_RELIABILITY_QUERY_KEY });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: LABELS_SUMMARY_QUERY_KEY });
    });

    invalidateSpy.mockClear();

    await act(async () => {
      await activateHook.current.mutateAsync("m-new");
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_MODELS_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_RELIABILITY_QUERY_KEY });

    invalidateSpy.mockClear();

    await act(async () => {
      await removeHook.current.mutateAsync("m-new");
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_MODELS_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ML_RELIABILITY_QUERY_KEY });
  });
});
