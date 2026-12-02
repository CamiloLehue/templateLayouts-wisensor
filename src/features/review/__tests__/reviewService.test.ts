import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LABELS_SUMMARY_QUERY_KEY } from "@/features/classification";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  REVIEW_DETAIL_QUERY_KEY,
  REVIEW_TRACKS_QUERY_KEY,
  TAXONOMY_QUERY_KEY,
  reviewService,
} from "../services/review.service";
import {
  useBatchLabelTracks,
  useLabelTrack,
  useReviewTrackDetail,
  useReviewTracks,
  useSimilarReviewTracks,
  useTaxonomy,
  useUnlabelTrack,
} from "../hooks/useReview";
import type {
  ReviewSimilarResponse,
  ReviewTrackDetail,
  ReviewTracksResponse,
  TaxonomyResponse,
} from "../types/review.types";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  promise: vi.fn(),
  dismiss: vi.fn(),
  dismissAll: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      QueryClientProvider,
      { client: queryClient },
      children,
    );
  };
}

describe("reviewService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes canonical query keys", () => {
    expect(TAXONOMY_QUERY_KEY).toEqual(["review", "taxonomy"]);
    expect(REVIEW_TRACKS_QUERY_KEY).toEqual(["review", "tracks"]);
    expect(REVIEW_DETAIL_QUERY_KEY).toEqual(["review", "detail"]);
  });

  it("getTaxonomy() fetches GET /taxonomy with optional AbortSignal", async () => {
    const payload: TaxonomyResponse = {
      labels: [
        { id: "embarcacion", label: "Embarcación", color: "#3b82f6", key: "1" },
      ],
      radar_classes: ["boatSmall"],
      sorts: ["recientes"],
    };
    const controller = new AbortController();
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(payload);

    const res = await reviewService.getTaxonomy(controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/taxonomy", {
      signal: controller.signal,
    });
    expect(res).toEqual(payload);
  });

  it("queryTracks() posts normalized payload to POST /review/tracks", async () => {
    const response: ReviewTracksResponse = {
      total: 1,
      rows: [],
      summary: { by_source: { embarcacion: 1 }, labeled: 0 },
    };
    const controller = new AbortController();
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(response);

    const res = await reviewService.queryTracks(
      {
        site_id: 12,
        hours: 24,
        source_class: "",
        sort: "incertidumbre",
        unlabeled: true,
        min_points: 10,
        search: "  12-99  ",
      },
      controller.signal,
    );

    expect(postSpy).toHaveBeenCalledWith(
      "/review/tracks",
      expect.objectContaining({
        site_id: 12,
        hours: 24,
        source_class: null,
        sort: "incertidumbre",
        unlabeled: true,
        min_points: 10,
        search: "12-99",
        limit: 300,
      }),
      { signal: controller.signal },
    );
    expect(res).toEqual(response);
  });

  it("getTrackDetail() encodes trackKey and fetches GET /review/tracks/:key", async () => {
    const detail: ReviewTrackDetail = {
      track_key: "12-track/a",
      points: [],
    };
    const controller = new AbortController();
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(detail);

    const res = await reviewService.getTrackDetail(
      "12-track/a",
      controller.signal,
    );

    expect(getSpy).toHaveBeenCalledWith("/review/tracks/12-track%2Fa", {
      signal: controller.signal,
    });
    expect(res).toEqual(detail);
  });

  it("findSimilar() posts to /review/tracks/:key/similar with defaults", async () => {
    const similar: ReviewSimilarResponse = {
      reference: "12-100",
      results: [],
    };
    const controller = new AbortController();
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(similar);

    const res = await reviewService.findSimilar(
      "12-100",
      { k: 30, hours: 72, unlabeled_only: true },
      controller.signal,
    );

    expect(postSpy).toHaveBeenCalledWith(
      "/review/tracks/12-100/similar",
      { k: 30, hours: 72, unlabeled_only: true },
      { signal: controller.signal },
    );
    expect(res).toEqual(similar);
  });

  it("setLabel(), batchLabel(), and removeLabel() call /labels endpoints", async () => {
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce({ saved: 1, label: "embarcacion" })
      .mockResolvedValueOnce({ saved: 2, label: "persona" });
    const delSpy = vi
      .spyOn(analyzerHttp, "del")
      .mockResolvedValueOnce({ ok: true });

    const single = await reviewService.setLabel("12-100", "embarcacion");
    expect(postSpy).toHaveBeenNthCalledWith(1, "/labels", {
      track_key: "12-100",
      label: "embarcacion",
    });
    expect(single).toEqual({ saved: 1, label: "embarcacion" });

    const batch = await reviewService.batchLabel(
      ["12-100", "12-101"],
      "persona",
    );
    expect(postSpy).toHaveBeenNthCalledWith(2, "/labels", {
      track_keys: ["12-100", "12-101"],
      label: "persona",
    });
    expect(batch).toEqual({ saved: 2, label: "persona" });

    const removed = await reviewService.removeLabel("12-100");
    expect(delSpy).toHaveBeenCalledWith("/labels/12-100");
    expect(removed).toEqual({ ok: true });
  });
});

describe("useReview hooks", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    queryClient.clear();
  });

  it("useTaxonomy() and useReviewTracks() + useReviewTrackDetail() fetch and cache data", async () => {
    vi.spyOn(reviewService, "getTaxonomy").mockResolvedValueOnce({
      labels: [{ id: "persona", label: "Persona", color: "#ef4444", key: "2" }],
      radar_classes: ["person"],
      sorts: ["recientes"],
    });
    vi.spyOn(reviewService, "queryTracks").mockResolvedValueOnce({
      total: 1,
      rows: [
        {
          track_key: "12-100",
          site_id: 12,
          n_points: 15,
          t_start: 1700000000,
          t_end: 1700000100,
          duration_s: 100,
        },
      ],
      summary: { by_source: { persona: 1 }, labeled: 0 },
    });
    vi.spyOn(reviewService, "getTrackDetail").mockResolvedValueOnce({
      track_key: "12-100",
      points: [],
    });

    const wrapper = createWrapper(queryClient);
    const taxHook = renderHook(() => useTaxonomy(), { wrapper });
    const listHook = renderHook(
      () => useReviewTracks({ hours: 24, unlabeled: true }),
      { wrapper },
    );
    const detailHook = renderHook(() => useReviewTrackDetail("12-100"), {
      wrapper,
    });
    const disabledDetail = renderHook(() => useReviewTrackDetail(null), {
      wrapper,
    });

    await waitFor(() => expect(taxHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(listHook.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detailHook.result.current.isSuccess).toBe(true));

    expect(taxHook.result.current.data?.labels[0].id).toBe("persona");
    expect(listHook.result.current.data?.rows[0].track_key).toBe("12-100");
    expect(detailHook.result.current.data?.track_key).toBe("12-100");
    expect(disabledDetail.result.current.fetchStatus).toBe("idle");
  });

  it("useLabelTrack(), useBatchLabelTracks(), and useUnlabelTrack() validate inputs, notify toast, and invalidate all 3 query keys", async () => {
    const invalidateSpy = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue();

    vi.spyOn(reviewService, "setLabel").mockResolvedValueOnce({
      saved: 1,
      label: "embarcacion",
    });
    vi.spyOn(reviewService, "batchLabel").mockResolvedValueOnce({
      saved: 2,
      label: "boya",
    });
    vi.spyOn(reviewService, "removeLabel").mockResolvedValueOnce({
      ok: true,
    });

    const wrapper = createWrapper(queryClient);
    const labelHook = renderHook(() => useLabelTrack(), { wrapper });
    const batchHook = renderHook(() => useBatchLabelTracks(), { wrapper });
    const unlabelHook = renderHook(() => useUnlabelTrack(), { wrapper });
    const similarHook = renderHook(() => useSimilarReviewTracks(), { wrapper });

    // Validation failure for empty trackKey or label
    await expect(
      labelHook.result.current.mutateAsync({ trackKey: " ", label: "boya" }),
    ).rejects.toThrow();
    expect(mockToast.error).toHaveBeenCalled();

    await act(async () => {
      await labelHook.result.current.mutateAsync({
        trackKey: "12-100",
        label: "embarcacion",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_TRACKS_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_DETAIL_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: LABELS_SUMMARY_QUERY_KEY,
    });
    expect(mockToast.success).toHaveBeenCalled();

    invalidateSpy.mockClear();
    await act(async () => {
      await batchHook.result.current.mutateAsync({
        trackKeys: ["12-100", "12-101"],
        label: "boya",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_TRACKS_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_DETAIL_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: LABELS_SUMMARY_QUERY_KEY,
    });

    invalidateSpy.mockClear();
    await act(async () => {
      await unlabelHook.result.current.mutateAsync("12-100");
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_TRACKS_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REVIEW_DETAIL_QUERY_KEY,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: LABELS_SUMMARY_QUERY_KEY,
    });

    vi.spyOn(reviewService, "findSimilar").mockResolvedValueOnce({
      reference: "12-100",
      results: [],
    });
    await act(async () => {
      const sim = await similarHook.result.current.mutateAsync({
        trackKey: "12-100",
      });
      expect(sim.reference).toBe("12-100");
    });
  });
});
