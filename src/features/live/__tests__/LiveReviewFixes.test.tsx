import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveService } from "../services/live.service";
import type {
  AlertEventsResponse,
  LiveOverviewResponse,
  LiveSiteDetailResponse,
} from "../types/live.types";
import { LivePage } from "../pages/Live";
import { LiveSitePanel } from "../components/LiveSitePanel";
import { LiveTracksLayer3D } from "../components/LiveTracksLayer3D";
import { useNowEpoch } from "../hooks/useLive";

const testCtx = vi.hoisted(() => ({
  listeners: new Map<string, Set<(...args: unknown[]) => void>>(),
  zoom: 12,
  styleLoaded: false,
  getSourceThrow: false,
  cursor: "pointer",
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
  perms: {
    canMutate: true,
    isReadOnly: false,
  },
  renameMutateAsync: vi.fn(),
  flyTo: vi.fn(),
  fitBounds: vi.fn(),
  sourceSetData: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => testCtx.toast,
}));

vi.mock("@/features/auth", () => ({
  usePermissions: () => testCtx.perms,
  AnalyzerSessionBridge: () => null,
}));

vi.mock("@/features/sites", () => ({
  useRenameSite: () => ({
    isPending: false,
    mutateAsync: testCtx.renameMutateAsync,
  }),
  SiteInlineName: ({
    siteId,
    name,
    disabled,
    onRename,
  }: {
    siteId: number;
    name: string;
    disabled?: boolean;
    onRename: (id: number, nextName: string) => Promise<unknown>;
  }) => (
    <button
      type="button"
      data-testid={`rename-trigger-${siteId}`}
      data-disabled={String(Boolean(disabled))}
      onClick={() => {
        void onRename(siteId, "Nuevo Nombre").catch(() => {});
      }}
    >
      {name}
    </button>
  ),
  SiteProvenanceModal: ({ siteId }: { siteId: number }) => (
    <button type="button">Origen #{siteId}</button>
  ),
}));

vi.mock("@/components/baseMap", async () => {
  const React = await import("react");
  const fakeMap = {
    getZoom: () => testCtx.zoom,
    getBounds: () => ({
      getSouth: () => -44,
      getWest: () => -74,
      getNorth: () => -42,
      getEast: () => -72,
    }),
    isStyleLoaded: () => testCtx.styleLoaded,
    flyTo: testCtx.flyTo,
    fitBounds: testCtx.fitBounds,
    getSource: () => {
      if (testCtx.getSourceThrow) {
        throw new TypeError("Cannot read properties of undefined (reading 'getOwnSource')");
      }
      return { setData: testCtx.sourceSetData };
    },
    on: (ev: string, fn: (...args: unknown[]) => void) => {
      if (!testCtx.listeners.has(ev)) testCtx.listeners.set(ev, new Set());
      testCtx.listeners.get(ev)!.add(fn);
    },
    off: (ev: string, fn: (...args: unknown[]) => void) => {
      testCtx.listeners.get(ev)?.delete(fn);
    },
    getCanvas: () => ({
      style: {
        get cursor() {
          return testCtx.cursor;
        },
        set cursor(val: string) {
          testCtx.cursor = val;
        },
      },
    }),
  };

  return {
    BaseMap: ({
      children,
      onMapRef,
    }: {
      children?: ReactNode;
      onMapRef?: (ref: unknown) => void;
    }) => {
      // Simulate real Mapbox async onLoad firing AFTER initial mount
      React.useEffect(() => {
        const timer = window.setTimeout(() => {
          onMapRef?.({ getMap: () => fakeMap });
        }, 15);
        return () => {
          window.clearTimeout(timer);
          onMapRef?.(null);
        };
      }, [onMapRef]);
      return <div data-testid="async-base-map">{children}</div>;
    },
    GeoJsonExtrusionLayer: () => <div data-testid="async-extrusion" />,
    HeatmapLayer: () => <div data-testid="async-heat" />,
    TrackPath3DLayer: () => <div data-testid="async-track-path" />,
    resolveMapInstance: (ref: { getMap?: () => unknown } | null | undefined) =>
      ref?.getMap?.() ?? ref ?? null,
  };
});

vi.mock("react-map-gl", async () => {
  const fakeMap = {
    isStyleLoaded: () => testCtx.styleLoaded,
    getSource: () => {
      if (testCtx.getSourceThrow) {
        throw new TypeError("Cannot read properties of undefined (reading 'getOwnSource')");
      }
      return { setData: testCtx.sourceSetData };
    },
    on: (ev: string, _layerOrFn: unknown, maybeFn?: (...args: unknown[]) => void) => {
      const fn = typeof _layerOrFn === "function" ? _layerOrFn : maybeFn;
      if (fn) {
        if (!testCtx.listeners.has(ev)) testCtx.listeners.set(ev, new Set());
        testCtx.listeners.get(ev)!.add(fn as (...args: unknown[]) => void);
      }
    },
    off: (ev: string, _layerOrFn: unknown, maybeFn?: (...args: unknown[]) => void) => {
      const fn = typeof _layerOrFn === "function" ? _layerOrFn : maybeFn;
      if (fn) {
        testCtx.listeners.get(ev)?.delete(fn as (...args: unknown[]) => void);
      }
    },
    getCanvas: () => ({
      style: {
        get cursor() {
          return testCtx.cursor;
        },
        set cursor(val: string) {
          testCtx.cursor = val;
        },
      },
    }),
  };

  return {
    Marker: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Popup: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Source: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Layer: () => null,
    useMap: () => ({ current: fakeMap }),
  };
});

vi.mock("recharts", () => {
  const stub =
    (name: string) =>
    ({ children }: { children?: ReactNode }) =>
      <div data-testid={`recharts-${name}`}>{children}</div>;
  return {
    ResponsiveContainer: stub("ResponsiveContainer"),
    ComposedChart: stub("ComposedChart"),
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
    Bar: () => null,
    Area: () => null,
  };
});

const nowEpoch = Math.floor(Date.now() / 1000);

const overviewData: LiveOverviewResponse = {
  now: nowEpoch,
  sites: [
    {
      id: 10,
      name: "Centro Quellón",
      empresa: "Aqua",
      artefactos: [],
      models: [],
      lat: -43.1,
      lon: -73.6,
      last: nowEpoch - 10,
      status: "en_vivo",
      tracks_10m: 5,
      tracks_60m: 15,
      tracks_24h: 80,
      positions_10m: 90,
      relevant_10m: 2,
      nvr: true,
    },
  ],
  by_status: { en_vivo: 1 },
  totals: {
    tracks_10m: 5,
    tracks_60m: 15,
    positions_10m: 90,
    relevant_10m: 2,
  },
  series: { t: [], positions: [], tracks: [] },
  classes: [],
  sync: {
    enabled: true,
    interval_s: 30,
    lag_s: 1,
    last_ok: nowEpoch - 5,
    last_error: null,
    last_cycle: { tracks_touched: 5 },
  },
  ms: 10,
};

const alertsData: AlertEventsResponse = {
  events: [],
  summary: { new: 0, new_by_severity: {}, last_24h: 0, last_t: null },
  engine: {
    running: true,
    watermark: nowEpoch,
    last_eval: nowEpoch,
    last_ms: 5,
    last_error: null,
    last_new: 0,
    rules_active: 1,
    evaluated_tracks: 5,
    tick_s: 15,
    lookback_s: 1800,
  },
};

const siteDetailData: LiveSiteDetailResponse = {
  site: { id: 10, name: "Centro Quellón", empresa: "Aqua" },
  now: nowEpoch,
  minutes: 10,
  trails: [
    {
      track_key: "10-1",
      clase: "persona",
      color: "#fb7185",
      pts: [
        [-43.1, -73.6],
        [-43.101, -73.601],
      ],
      ts: [0, 5],
      t0: nowEpoch - 15,
      t1: nowEpoch - 10,
      speed: 1.5,
      heading: 90,
      n: 2,
      active: true,
    },
  ],
  heat: [[-43.1, -73.6, 5]],
  series: { t: [], positions: [], tracks: [] },
  classes: [],
  recent: [],
  zones: [
    {
      id: 1,
      site_id: 10,
      name: "Módulo",
      category: "MODULO",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-73.61, -43.11],
            [-73.59, -43.11],
            [-73.59, -43.09],
            [-73.61, -43.09],
            [-73.61, -43.11],
          ],
        ],
      },
    },
  ],
  sync: overviewData.sync,
  kpis: {
    active_now: 1,
    tracks_window: 1,
    relevant_window: 1,
    positions_window: 10,
    positions_last_min: 5,
    tracks_60m: 3,
    last_point: nowEpoch - 10,
    status: "en_vivo",
  },
  ms: 6,
};

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Phase 4 Review Fix Reproductions", () => {
  beforeEach(() => {
    localStorage.clear();
    testCtx.listeners.clear();
    testCtx.zoom = 12;
    testCtx.styleLoaded = false;
    testCtx.getSourceThrow = false;
    testCtx.cursor = "pointer";
    testCtx.perms.canMutate = true;
    testCtx.perms.isReadOnly = false;
    testCtx.renameMutateAsync.mockReset();
    testCtx.flyTo.mockReset();
    testCtx.fitBounds.mockReset();
    testCtx.sourceSetData.mockReset();
    testCtx.toast.error.mockReset();
    testCtx.toast.success.mockReset();

    vi.spyOn(liveService, "getOverview").mockResolvedValue(overviewData);
    vi.spyOn(liveService, "getZones").mockResolvedValue({ zones: [] });
    vi.spyOn(liveService, "getAlertEvents").mockResolvedValue(alertsData);
    vi.spyOn(liveService, "getSiteDetail").mockResolvedValue(siteDetailData);
    vi.spyOn(liveService, "getTracks").mockResolvedValue({
      now: nowEpoch,
      minutes: 5,
      trails: siteDetailData.trails,
      latest: nowEpoch - 10,
      sync: overviewData.sync,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("Critical #1a: LivePage attaches moveend/zoomend and runs initial fitBounds even when BaseMap.onMapRef resolves async", async () => {
    wrap(<LivePage />);

    await waitFor(
      () => {
        expect(testCtx.listeners.get("moveend")?.size ?? 0).toBeGreaterThan(0);
        expect(testCtx.listeners.get("zoomend")?.size ?? 0).toBeGreaterThan(0);
        expect(testCtx.fitBounds).toHaveBeenCalled();
      },
      { timeout: 1500 },
    );

    await act(async () => {
      for (const fn of testCtx.listeners.get("zoomend") ?? []) {
        fn();
      }
    });

    await waitFor(() => {
      expect(liveService.getTracks).toHaveBeenCalled();
    });
  });

  it("Critical #1b: LiveSitePanel executes initial fitBounds after async BaseMap.onMapRef", async () => {
    wrap(<LiveSitePanel siteId={10} />);

    expect(await screen.findByTestId("async-base-map")).toBeInTheDocument();

    await waitFor(
      () => {
        expect(testCtx.fitBounds).toHaveBeenCalled();
      },
      { timeout: 1500 },
    );
  });

  it("Important #1 & #2: uses valid Tailwind tokens and handles handleRenameSite error toast + canMutate guard", async () => {
    testCtx.renameMutateAsync.mockRejectedValueOnce(new Error("Sin permiso de edición"));

    const { container } = wrap(<LivePage />);
    const renameBtn = await screen.findByTestId("rename-trigger-10");

    // No invalid brand-400 / brand-500 tokens anywhere in rendered DOM
    expect(container.innerHTML).not.toMatch(/brand-[3-9]\d\d/);

    fireEvent.click(renameBtn);
    await waitFor(() => {
      expect(testCtx.toast.error).toHaveBeenCalledWith("Sin permiso de edición");
    });

    // When canMutate is false on mount, handleRenameSite blocks mutation even if invoked programmatically
    cleanup();
    testCtx.perms.canMutate = false;
    testCtx.perms.isReadOnly = true;
    wrap(<LivePage />);
    const roRenameBtn = await screen.findByTestId("rename-trigger-10");
    expect(roRenameBtn).toHaveAttribute("data-disabled", "true");
    fireEvent.click(roRenameBtn);
    expect(testCtx.renameMutateAsync).toHaveBeenCalledTimes(1);
  });

  it("Important #3: LiveTracksLayer3D skips map.getSource while isStyleLoaded() is false and resets canvas cursor on unmount", async () => {
    testCtx.styleLoaded = false;
    testCtx.getSourceThrow = true;

    let rafCb: FrameRequestCallback | null = null;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCb = cb;
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const { unmount } = render(
      <LiveTracksLayer3D
        trails={siteDetailData.trails}
        latest={nowEpoch - 10}
      />,
    );

    expect(rafCb).not.toBeNull();
    // Should NOT throw even though getSourceThrow=true because isStyleLoaded() is false
    expect(() => rafCb!(250)).not.toThrow();
    expect(testCtx.sourceSetData).not.toHaveBeenCalled();

    // Even if style flips loaded later and getSource throws unexpectedly during teardown, rAF must not crash
    testCtx.styleLoaded = true;
    expect(() => rafCb!(500)).not.toThrow();

    unmount();
    expect(testCtx.cursor).toBe("");
  });

  it("Perf: shares one interval per cadence across multiple useNowEpoch consumers and cleans up", () => {
    const setIntSpy = vi.spyOn(window, "setInterval");
    const clearIntSpy = vi.spyOn(window, "clearInterval");
    function ClockConsumer() {
      const now = useNowEpoch(15_000);
      return <span>{Math.floor(now)}</span>;
    }

    const { unmount } = render(
      <>
        <ClockConsumer />
        <ClockConsumer />
        <ClockConsumer />
        <ClockConsumer />
      </>,
    );

    const calls15s = setIntSpy.mock.calls.filter(([, ms]) => ms === 15_000);
    expect(calls15s).toHaveLength(1);

    unmount();
    expect(clearIntSpy).toHaveBeenCalled();
  });

  it("Perf: LiveTracksLayer3D skips setData ticks while hidden or with empty trails", () => {
    testCtx.styleLoaded = true;
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const origHidden = Object.getOwnPropertyDescriptor(document, "hidden");
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    try {
      const { rerender } = render(
        <LiveTracksLayer3D trails={siteDetailData.trails} latest={nowEpoch - 10} />,
      );
      rafCallbacks[rafCallbacks.length - 1]?.(250);
      expect(testCtx.sourceSetData).not.toHaveBeenCalled();

      // Even when visible, empty trails should not push GeoJSON updates every rAF tick
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      rerender(<LiveTracksLayer3D trails={[]} latest={null} />);
      testCtx.sourceSetData.mockClear();
      rafCallbacks[rafCallbacks.length - 1]?.(500);
      rafCallbacks[rafCallbacks.length - 1]?.(750);
      expect(testCtx.sourceSetData).not.toHaveBeenCalled();
    } finally {
      if (origHidden) {
        Object.defineProperty(document, "hidden", origHidden);
      } else {
        delete (document as { hidden?: boolean }).hidden;
      }
    }
  });
});
