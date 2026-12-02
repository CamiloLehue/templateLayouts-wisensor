import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  HOME_OVERVIEW_QUERY_KEY,
  REPO_COVERAGE_QUERY_KEY,
  homeService,
  readCachedOverview,
  writeCachedOverview,
} from "../services/home.service";
import { useCoverageActions, useHomeOverview } from "../hooks/useHome";
import type { HomeOverviewResponse } from "../types/home.types";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

const sampleOverview: HomeOverviewResponse = {
  now: Math.floor(Date.now() / 1000),
  tracks: 120,
  tracks_prev: 100,
  tracks_last_hour: 18,
  sites_active: 5,
  sites_quiet: 1,
  classes: { persona: 24, embarcacion: 78, boya: 18 },
  by_hour: [{ h: 10, n: 18, persona: 4, embarcacion: 11 }],
  top_sites: [
    {
      site_id: 10,
      name: "Centro Quellón",
      tracks: 45,
      persona: 10,
      embarcacion: 30,
      last: 1700000100,
    },
  ],
  alerts: { new: 2, last_24h: 6 },
  alerts_today: { total: 4, recent: [] },
  replica: { lag_s: 3.2, last_ok: 1700000090, error: null },
};

function makeWrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("homeService & useHome hooks", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("caches and expires home overview in localStorage safely", () => {
    expect(readCachedOverview()).toBeUndefined();

    writeCachedOverview(sampleOverview);
    expect(readCachedOverview()?.tracks).toBe(120);

    // Expired (> 6 hours old) is discarded
    localStorage.setItem(
      "wa.home.cache",
      JSON.stringify({ ...sampleOverview, now: 100 }),
    );
    expect(readCachedOverview()).toBeUndefined();
  });

  it("polls /home cleanly and updates query cache", async () => {
    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockResolvedValue(sampleOverview);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { result } = renderHook(() => useHomeOverview(), {
      wrapper: makeWrapper(qc),
    });

    await waitFor(() => expect(result.current.data?.tracks).toBe(120));
    expect(pollSpy).toHaveBeenCalledWith("/home", {
      signal: expect.any(AbortSignal),
    });
    expect(qc.getQueryData(HOME_OVERVIEW_QUERY_KEY)).toBeDefined();
  });

  it("awaits coverage cache invalidation on audit, complete, and cancel mutations", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi
      .spyOn(qc, "invalidateQueries")
      .mockResolvedValue();
    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockResolvedValue({ verdict: "ok", days: [] });
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValue({ ok: true });

    await homeService.getCoverage(true);
    expect(pollSpy).toHaveBeenCalledWith("/repo/coverage", {
      params: { refresh: true },
      signal: undefined,
    });

    const { result } = renderHook(() => useCoverageActions(), {
      wrapper: makeWrapper(qc),
    });

    await act(async () => {
      await result.current.audit.mutateAsync();
      await result.current.complete.mutateAsync();
      await result.current.cancel.mutateAsync();
    });

    expect(postSpy).toHaveBeenCalledWith("/repo/coverage/audit");
    expect(postSpy).toHaveBeenCalledWith("/repo/coverage/complete");
    expect(postSpy).toHaveBeenCalledWith("/repo/import/cancel");
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: REPO_COVERAGE_QUERY_KEY,
    });
  });
});
