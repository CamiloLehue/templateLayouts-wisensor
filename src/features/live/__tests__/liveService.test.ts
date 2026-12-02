import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  buildLivePlaybackFeatureCollections,
  formatDetailChips,
  formatRelativeAgo,
} from "../libs/liveHelpers";
import {
  ALERT_RULES_KEY,
  LIVE_OVERVIEW_KEY,
  liveService,
} from "../services/live.service";
import {
  useAckAlertEvent,
  useAckAllAlerts,
  useCreateAlertRule,
  useDeleteAlertRule,
  useLiveOverview,
  useUpdateAlertRule,
} from "../hooks/useLive";
import type { LiveTrailItem } from "../types/live.types";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function makeWrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
}

describe("liveHelpers & liveService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockToast.info.mockReset();
  });

  it("formats relative ages and alert detail chips consistently", () => {
    const now = 1_700_000_600;
    expect(formatRelativeAgo(null, now)).toBe("—");
    expect(formatRelativeAgo(now - 24, now)).toBe("24 s");
    expect(formatRelativeAgo(now - 195, now)).toBe("3 min 15 s");
    expect(formatRelativeAgo(now - 7500, now)).toBe("2 h 5 min");

    expect(
      formatDetailChips({
        permanencia_s: 145,
        velocidad_max_ms: 8.4,
        distancia_zona_m: 12,
        unknown_key: 99,
        rectitud: null,
      }),
    ).toEqual(["permanencia 145 s", "vel. máx. 8,4 m/s", "a la zona 12 m"]);
  });

  it("interpolates live track playback positions in [lon, lat] order and highlights hot alerts", () => {
    const trails: LiveTrailItem[] = [
      {
        track_key: "1-99",
        site_id: 1,
        clase: "embarcacion",
        raw: "Lancha",
        color: "#22d3ee",
        pts: [
          [-42.0, -73.0],
          [-42.1, -73.2],
        ],
        ts: [0, 10],
        t0: 1000,
        t1: 1010,
        speed: 4.5,
        heading: 90,
        n: 2,
      },
      {
        track_key: "1-old",
        site_id: 1,
        clase: "persona",
        color: "#fb7185",
        pts: [
          [-42.5, -73.5],
          [-42.51, -73.51],
        ],
        ts: [0, 5],
        t0: 700,
        t1: 705,
        speed: 1.1,
        heading: 45,
        n: 2,
      },
    ];

    const result = buildLivePlaybackFeatureCollections(
      trails,
      1005,
      90,
      new Set(["1-99"]),
    );

    expect(result.activeCount).toBe(1);
    expect(result.lines.features).toHaveLength(1);
    expect(result.heads.features).toHaveLength(1);
    // [lat, lon] interpolated halfway between [-42.0, -73.0] and [-42.1, -73.2] -> GeoJSON [lon, lat]
    expect(result.heads.features[0].geometry.coordinates[0]).toBeCloseTo(-73.1, 4);
    expect(result.heads.features[0].geometry.coordinates[1]).toBeCloseTo(-42.05, 4);
    expect(result.heads.features[0].properties.isHot).toBe(true);
    expect(result.heads.features[0].properties.bearing).toBe(90);
    expect(result.lines.features[0].geometry.coordinates).toEqual([
      [-73, -42],
      [-73.1, -42.05],
    ]);
  });

  it("uses silent analyzerHttp.poll with AbortSignal for periodic live/alert endpoints", async () => {
    const controller = new AbortController();
    const pollSpy = vi
      .spyOn(analyzerHttp, "poll")
      .mockResolvedValue({ ok: true } as never);

    await liveService.getOverview(controller.signal);
    expect(pollSpy).toHaveBeenCalledWith("/live/overview", {
      signal: controller.signal,
    });

    await liveService.getSiteDetail(42, 30, controller.signal);
    expect(pollSpy).toHaveBeenCalledWith("/live/site/42", {
      params: { minutes: 30 },
      signal: controller.signal,
    });

    await liveService.getTracks(
      { south: -43, west: -74, north: -41, east: -72 },
      5,
      controller.signal,
    );
    expect(pollSpy).toHaveBeenCalledWith("/live/tracks", {
      params: { south: -43, west: -74, north: -41, east: -72, minutes: 5 },
      signal: controller.signal,
    });

    await liveService.getAlertEvents(
      { since: 1000, status: "nueva", siteId: 42, limit: 150 },
      controller.signal,
    );
    expect(pollSpy).toHaveBeenCalledWith("/alerts/events", {
      params: { since: 1000, status: "nueva", site_id: 42, limit: 150 },
      signal: controller.signal,
    });
  });

  it("awaits cache invalidation on alert ack and rule CRUD mutations", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue();

    vi.spyOn(analyzerHttp, "post").mockResolvedValue({
      id: "ev-1",
      updated: 4,
      name: "Nueva regla",
    } as never);
    vi.spyOn(analyzerHttp, "put").mockResolvedValue({
      id: "r-1",
      name: "Editada",
    } as never);
    vi.spyOn(analyzerHttp, "del").mockResolvedValue({ ok: true });

    const wrapper = makeWrapper(queryClient);

    const { result: ackHook } = renderHook(() => useAckAlertEvent(), {
      wrapper,
    });
    await act(async () => {
      await ackHook.current.mutateAsync({
        eventId: "ev-1",
        status: "reconocida",
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["alerts", "events"],
    });

    const { result: ackAllHook } = renderHook(() => useAckAllAlerts(), {
      wrapper,
    });
    await act(async () => {
      await ackAllHook.current.mutateAsync({ status: "reconocida" });
    });
    expect(mockToast.success).toHaveBeenCalledWith("4 alertas reconocidas");

    const { result: createHook } = renderHook(() => useCreateAlertRule(), {
      wrapper,
    });
    await act(async () => {
      await createHook.current.mutateAsync({
        name: "Nueva regla",
        kind: "ingreso_zona",
        severity: "alta",
        enabled: true,
        site_ids: [],
        classes: ["persona"],
        zone_categories: ["MODULO"],
        params: { min_points: 5 },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ALERT_RULES_KEY });

    const { result: updateHook } = renderHook(() => useUpdateAlertRule(), {
      wrapper,
    });
    await act(async () => {
      await updateHook.current.mutateAsync({
        ruleId: "r-1",
        payload: { enabled: false },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ALERT_RULES_KEY });

    const { result: delHook } = renderHook(() => useDeleteAlertRule(), {
      wrapper,
    });
    await act(async () => {
      await delHook.current.mutateAsync("r-1");
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ALERT_RULES_KEY });

    vi.spyOn(analyzerHttp, "poll").mockResolvedValue({
      now: 1700000000,
      sites: [],
      by_status: {},
      totals: {
        tracks_10m: 0,
        tracks_60m: 0,
        positions_10m: 0,
        relevant_10m: 0,
      },
      series: { t: [], positions: [], tracks: [] },
      classes: [],
      sync: {
        enabled: true,
        interval_s: 30,
        lag_s: 2,
        last_ok: 1699999990,
        last_error: null,
        last_cycle: { tracks_touched: 0 },
      },
      ms: 4,
    });

    const { result: ovHook } = renderHook(() => useLiveOverview(), { wrapper });
    await waitFor(() => expect(ovHook.current.data?.ms).toBe(4));
    expect(queryClient.getQueryData(LIVE_OVERVIEW_KEY)).toBeDefined();
  });
});
