import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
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
import Live from "../pages/Live";

const mockNavigate = vi.hoisted(() => vi.fn());
const mockFlyTo = vi.hoisted(() => vi.fn());
const mockFitBounds = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
const mockPerms = vi.hoisted(() => ({
  canMutate: true,
  isReadOnly: false,
}));
const mockRename = vi.hoisted(() => ({
  isPending: false,
  mutateAsync: vi.fn().mockResolvedValue({}),
}));

vi.mock("react-router", async () => {
  const actual =
    await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("@/features/auth", () => ({
  usePermissions: () => mockPerms,
  AnalyzerSessionBridge: () => null,
}));

vi.mock("@/features/sites", () => ({
  useRenameSite: () => mockRename,
  SiteInlineName: ({
    name,
    disabled,
  }: {
    name: string;
    disabled?: boolean;
  }) => (
    <span data-testid="site-inline-name" data-disabled={String(Boolean(disabled))}>
      {name}
    </span>
  ),
  SiteProvenanceModal: ({ siteId }: { siteId: number }) => (
    <button type="button">Origen #{siteId}</button>
  ),
}));

vi.mock("@/components/baseMap", async () => {
  const React = await import("react");
  const mockSource = { setData: vi.fn() };
  const fakeMap = {
    getZoom: () => 12,
    getBounds: () => ({
      getSouth: () => -44,
      getWest: () => -74,
      getNorth: () => -42,
      getEast: () => -72,
    }),
    flyTo: mockFlyTo,
    fitBounds: mockFitBounds,
    getSource: () => mockSource,
    on: vi.fn(),
    off: vi.fn(),
    getCanvas: () => ({ style: { cursor: "" } }),
  };

  return {
    BaseMap: ({
      children,
      onMapRef,
      enable3DTerrain,
    }: {
      children?: ReactNode;
      onMapRef?: (ref: unknown) => void;
      enable3DTerrain?: boolean;
    }) => {
      React.useEffect(() => {
        onMapRef?.({ getMap: () => fakeMap });
        return () => onMapRef?.(null);
      }, [onMapRef]);
      return (
        <div
          data-testid="mock-base-map"
          data-terrain={String(Boolean(enable3DTerrain))}
        >
          {children}
        </div>
      );
    },
    GeoJsonExtrusionLayer: ({
      zones,
      extrude,
    }: {
      zones: unknown[];
      extrude?: boolean;
    }) => (
      <div
        data-testid="mock-extrusion-layer"
        data-count={zones.length}
        data-extrude={String(Boolean(extrude))}
      />
    ),
    HeatmapLayer: ({ points }: { points: Array<{ lat: number; lon: number }> }) => (
      <div
        data-testid="mock-heatmap-layer"
        data-count={points.length}
      />
    ),
    TrackPath3DLayer: ({ tracks }: { tracks: unknown[] }) => (
      <div data-testid="mock-track-path-layer" data-count={tracks.length} />
    ),
    resolveMapInstance: () => fakeMap,
  };
});

vi.mock("react-map-gl", () => ({
  Marker: ({
    longitude,
    latitude,
    children,
  }: {
    longitude: number;
    latitude: number;
    children?: ReactNode;
  }) => (
    <div
      data-testid="mock-map-marker"
      data-lon={longitude}
      data-lat={latitude}
    >
      {children}
    </div>
  ),
  Popup: ({ children }: { children?: ReactNode }) => (
    <div data-testid="mock-map-popup">{children}</div>
  ),
  Source: ({ id, children }: { id: string; children?: ReactNode }) => (
    <div data-testid={`map-source-${id}`}>{children}</div>
  ),
  Layer: ({ id }: { id: string }) => <div data-testid={`map-layer-${id}`} />,
  useMap: () => ({ current: null }),
}));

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

const overviewMock: LiveOverviewResponse = {
  now: nowEpoch,
  sites: [
    {
      id: 10,
      name: "Centro Quellón",
      empresa: "Aquachile",
      artefactos: ["R-01"],
      models: ["Furuno"],
      lat: -43.1,
      lon: -73.6,
      last: nowEpoch - 12,
      status: "en_vivo",
      tracks_10m: 14,
      tracks_60m: 42,
      tracks_24h: 210,
      positions_10m: 380,
      relevant_10m: 6,
      nvr: true,
    },
    {
      id: 20,
      name: "Centro Chiloé Norte",
      empresa: "Marine",
      artefactos: ["R-02"],
      models: ["Simrad"],
      lat: -41.9,
      lon: -73.8,
      last: nowEpoch - 400,
      status: "retrasado",
      tracks_10m: 2,
      tracks_60m: 9,
      tracks_24h: 44,
      positions_10m: 45,
      relevant_10m: 1,
      nvr: false,
    },
  ],
  by_status: { en_vivo: 1, retrasado: 1, detenido: 0, sin_datos: 0 },
  totals: {
    tracks_10m: 16,
    tracks_60m: 51,
    positions_10m: 425,
    relevant_10m: 7,
  },
  series: {
    t: [nowEpoch - 120, nowEpoch - 60],
    positions: [200, 225],
    tracks: [8, 10],
  },
  classes: [
    {
      clase: "embarcacion",
      label: "Embarcación",
      color: "#22d3ee",
      n: 12,
    },
  ],
  sync: {
    enabled: true,
    interval_s: 30,
    lag_s: 1.5,
    last_ok: nowEpoch - 5,
    last_error: null,
    last_cycle: { tracks_touched: 16 },
  },
  ms: 18,
};

const alertsMock: AlertEventsResponse = {
  events: [
    {
      id: "ev-1",
      rule_name: "Ingreso nocturno",
      severity: "alta",
      status: "nueva",
      site_id: 10,
      site_name: "Centro Quellón",
      track_key: "10-303",
      clase: "persona",
      zone: "Módulo 1",
      lat: -43.1,
      lon: -73.6,
      t: nowEpoch - 45,
      details: { posiciones_dentro: 9 },
    },
  ],
  summary: {
    new: 1,
    new_by_severity: { alta: 1 },
    last_24h: 4,
    last_t: nowEpoch - 45,
  },
  engine: {
    running: true,
    watermark: nowEpoch - 10,
    last_eval: nowEpoch - 5,
    last_ms: 12,
    last_error: null,
    last_new: 1,
    rules_active: 3,
    evaluated_tracks: 16,
    tick_s: 15,
    lookback_s: 1800,
  },
};

const siteDetailMock: LiveSiteDetailResponse = {
  site: { id: 10, name: "Centro Quellón", empresa: "Aquachile" },
  now: nowEpoch,
  minutes: 10,
  trails: [
    {
      track_key: "10-303",
      clase: "persona",
      raw: "Persona",
      color: "#fb7185",
      pts: [
        [-43.1, -73.6],
        [-43.101, -73.602],
      ],
      ts: [0, 8],
      t0: nowEpoch - 20,
      t1: nowEpoch - 12,
      age_s: 12,
      speed: 1.8,
      heading: 110,
      n: 2,
      active: true,
    },
  ],
  heat: [[-43.1, -73.6, 15]],
  series: {
    t: [nowEpoch - 120, nowEpoch - 60],
    positions: [100, 120],
    tracks: [4, 6],
  },
  classes: [
    { clase: "persona", label: "Persona", color: "#fb7185", n: 6 },
  ],
  recent: [
    {
      track_key: "10-900",
      track_id: 900,
      t: nowEpoch - 95,
      clase: "embarcacion",
      raw: "Lancha",
      model: "Furuno",
      duracion: 180,
      distancia: 420,
    },
  ],
  zones: [
    {
      id: 7,
      site_id: 10,
      name: "Módulo 1",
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
  sync: overviewMock.sync,
  kpis: {
    active_now: 3,
    tracks_window: 14,
    relevant_window: 6,
    positions_window: 380,
    positions_last_min: 39,
    tracks_60m: 42,
    last_point: nowEpoch - 12,
    status: "en_vivo",
  },
  ms: 9,
};

function renderLive(initialEntry = "/live") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Live />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LivePage integration with Mapbox 3D, LiveSitePanel & Alerts", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPerms.canMutate = true;
    mockPerms.isReadOnly = false;
    vi.spyOn(liveService, "getOverview").mockResolvedValue(overviewMock);
    vi.spyOn(liveService, "getZones").mockResolvedValue({ zones: siteDetailMock.zones });
    vi.spyOn(liveService, "getAlertEvents").mockResolvedValue(alertsMock);
    vi.spyOn(liveService, "getSiteDetail").mockResolvedValue(siteDetailMock);
    vi.spyOn(liveService, "getTracks").mockResolvedValue({
      now: nowEpoch,
      minutes: 5,
      trails: siteDetailMock.trails,
      latest: nowEpoch - 12,
      sync: overviewMock.sync,
    });
    vi.spyOn(liveService, "getAlertMeta").mockResolvedValue({
      kinds: [],
      severities: ["baja", "media", "alta", "critica"],
      zone_categories: [],
      classes: [],
    });
    vi.spyOn(liveService, "listAlertRules").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    mockFlyTo.mockReset();
    mockFitBounds.mockReset();
    mockToast.info.mockReset();
    mockToast.error.mockReset();
  });

  it("renders TopBar live telemetry, KPI strip, Mapbox 3D layers, and radar cards", async () => {
    renderLive();

    expect(await screen.findByText("REPLICACIÓN OK")).toBeInTheDocument();
    expect(screen.getByText("Radares y sitios")).toBeInTheDocument();
    expect(screen.getAllByText("Centro Quellón").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Centro Chiloé Norte").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("mock-base-map")[0]).toHaveAttribute(
      "data-terrain",
      "true",
    );
    expect(screen.getAllByTestId("recharts-ComposedChart").length).toBeGreaterThanOrEqual(1);
  });

  it("filters sites via TopBar status chips and switches to Alertas tab", async () => {
    renderLive();

    await screen.findByText("REPLICACIÓN OK");

    fireEvent.click(screen.getByRole("button", { name: /Retrasado/i }));
    expect(screen.queryByText("Centro Quellón")).not.toBeInTheDocument();
    expect(screen.getAllByText("Centro Chiloé Norte").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Alertas nuevas/i }));
    expect(await screen.findByText("Ingreso nocturno")).toBeInTheDocument();
  });

  it("picks a radar to mount LiveSitePanel, change window, navigate to 360 and /revision", async () => {
    renderLive();

    const pickButton = await screen.findByRole("button", {
      name: /Inspeccionar Centro Quellón/i,
    });
    fireEvent.click(pickButton);

    await waitFor(() => {
      expect(mockFlyTo).toHaveBeenCalledWith(
        expect.objectContaining({ center: [-73.6, -43.1] }),
      );
    });

    expect(
      await screen.findByText(/Centro Quellón · actividad en vivo/i),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("mock-heatmap-layer")).toHaveAttribute(
      "data-count",
      "1",
    );

    fireEvent.click(screen.getByRole("button", { name: "30 min" }));
    await waitFor(() => {
      expect(liveService.getSiteDetail).toHaveBeenCalledWith(
        10,
        30,
        expect.any(AbortSignal),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Lancha/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/revision?track=10-900");

    fireEvent.click(screen.getByRole("button", { name: /Abrir en Centro 360/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/360?site=10&mode=vivo");
  });

  it("opens AlertRuleModal from Reglas button and enforces read-only when canMutate is false", async () => {
    mockPerms.canMutate = false;
    mockPerms.isReadOnly = true;

    renderLive("/live?tab=alertas");

    await screen.findByText("Ingreso nocturno");
    expect(
      screen.getByRole("button", { name: /Reconocer todas/i }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Reglas/i }));
    expect(
      await screen.findByText("Reglas de alerta por comportamiento"),
    ).toBeInTheDocument();
  });

  it("renders Live page with styled Bento KPI <article> tiles, 8/4 map+drawer Bento frame, and handles empty classes gracefully", async () => {
    vi.mocked(liveService.getOverview).mockResolvedValueOnce({
      ...overviewMock,
      sites: [],
      by_status: { en_vivo: 0, retrasado: 0, detenido: 0, sin_datos: 0 },
      totals: { tracks_10m: 0, tracks_60m: 0, positions_10m: 0, relevant_10m: 0 },
      classes: [],
    });

    renderLive();

    expect(await screen.findByText("REPLICACIÓN OK")).toBeInTheDocument();
    const articles = screen.getAllByRole("article");
    // 5 KPI Bento tiles + filter strip + map + drawer + 2 charts + detail = >= 8 semantic articles
    expect(articles.length).toBeGreaterThanOrEqual(8);
    expect(
      articles.some((el) => el.className.includes("lg:col-span-8")),
    ).toBe(true);
    expect(
      articles.some((el) => el.className.includes("lg:col-span-4")),
    ).toBe(true);
    const kpiTile = screen.getByRole("article", { name: "Radares en vivo" });
    expect(kpiTile).toHaveClass("p-3");
    expect(kpiTile).not.toHaveClass("p-4");
    expect(
      screen.getByText(/Sin clases registradas en la última hora/i),
    ).toBeInTheDocument();
  });
});
