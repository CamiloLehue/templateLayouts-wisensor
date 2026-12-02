import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Zone } from "@/features/zones";
import { zonesService } from "@/features/zones";

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
}));
import type {
  TrackClustersResponse,
  TrackDatasetOption,
  TrackGeometryResponse,
  TrackSimilarResponse,
  TracksListResponse,
  TrackSummaryRow,
} from "../types/tracks.type";

type MapEventHandler = (event?: unknown) => void;
type AnyFn = (...args: unknown[]) => unknown;

const mockMapState = vi.hoisted(() => {
  const listeners = new Map<string, Set<MapEventHandler>>();
  const mapInstance = {
    getSource: vi.fn<AnyFn>(),
    addSource: vi.fn<AnyFn>(),
    getLayer: vi.fn<AnyFn>(),
    addLayer: vi.fn<AnyFn>(),
    removeLayer: vi.fn<AnyFn>(),
    getTerrain: vi.fn<AnyFn>(() => null),
    setTerrain: vi.fn<AnyFn>(),
    queryRenderedFeatures: vi.fn<AnyFn>(() => []),
    fitBounds: vi.fn<AnyFn>(),
    isStyleLoaded: vi.fn<() => boolean>(() => true),
    on: vi.fn(
      (
        event: string,
        layerOrCb: string | MapEventHandler,
        cb?: MapEventHandler,
      ) => {
        const key =
          typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
        const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
        if (!handler) return;
        if (!listeners.has(key)) listeners.set(key, new Set());
        listeners.get(key)!.add(handler);
      },
    ),
    off: vi.fn(
      (
        event: string,
        layerOrCb: string | MapEventHandler,
        cb?: MapEventHandler,
      ) => {
        const key =
          typeof layerOrCb === "string" ? `${event}:${layerOrCb}` : event;
        const handler = typeof layerOrCb === "string" ? cb : layerOrCb;
        if (!handler) return;
        listeners.get(key)?.delete(handler);
      },
    ),
    resize: vi.fn<AnyFn>(),
    getCanvas: vi.fn(() => ({ style: { cursor: "" } })),
    easeTo: vi.fn<AnyFn>(),
    flyTo: vi.fn<AnyFn>(),
    zoomIn: vi.fn<AnyFn>(),
    zoomOut: vi.fn<AnyFn>(),
  };
  return {
    listeners,
    mapInstance,
    emit(event: string, payload?: unknown) {
      listeners.get(event)?.forEach((fn) => fn(payload));
    },
    reset() {
      listeners.clear();
      mapInstance.fitBounds.mockReset();
      mapInstance.setTerrain.mockReset();
      mapInstance.getTerrain.mockReset().mockReturnValue(null);
      mapInstance.isStyleLoaded.mockReset().mockReturnValue(true);
      mapInstance.on.mockClear();
      mapInstance.off.mockClear();
      mapInstance.queryRenderedFeatures.mockReset().mockReturnValue([]);
    },
  };
});

vi.mock("react-map-gl", () => {
  const MapRefWrapper = {
    getMap: () => mockMapState.mapInstance,
    resize: () => mockMapState.mapInstance.resize(),
    easeTo: (...args: unknown[]) => mockMapState.mapInstance.easeTo(...args),
    flyTo: (...args: unknown[]) => mockMapState.mapInstance.flyTo(...args),
    fitBounds: (...args: unknown[]) =>
      mockMapState.mapInstance.fitBounds(...args),
    zoomIn: (...args: unknown[]) => mockMapState.mapInstance.zoomIn(...args),
    zoomOut: (...args: unknown[]) => mockMapState.mapInstance.zoomOut(...args),
  };

  const ReactMapGL = React.forwardRef<
    typeof MapRefWrapper,
    { children?: React.ReactNode; onLoad?: () => void }
  >(({ children, onLoad }, ref) => {
    React.useImperativeHandle(ref, () => MapRefWrapper, []);
    React.useEffect(() => {
      onLoad?.();
    }, [onLoad]);
    return <div data-testid="mock-react-map-gl">{children}</div>;
  });
  ReactMapGL.displayName = "MockReactMapGL";

  const Source = ({
    id,
    type,
    data,
    children,
  }: {
    id?: string;
    type: string;
    data?: unknown;
    children?: React.ReactNode;
  }) => (
    <div
      data-testid={`source-${id ?? "unnamed"}`}
      data-source-id={id}
      data-source-type={type}
      data-geojson={JSON.stringify(data ?? null)}
    >
      {children}
    </div>
  );

  const Layer = ({
    id,
    type,
    paint,
  }: {
    id?: string;
    type: string;
    paint?: unknown;
  }) => (
    <div
      data-testid={`layer-${id ?? type}`}
      data-layer-id={id}
      data-layer-type={type}
      data-paint={JSON.stringify(paint ?? {})}
    />
  );

  return {
    default: ReactMapGL,
    Source,
    Layer,
    useMap: () => ({ current: MapRefWrapper }),
  };
});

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

import { TracksPage } from "../pages/TracksPage";
import { tracksService } from "../services/tracks.service";

const sampleZone: Zone = {
  id: "z-1",
  name: "Puerto Sur",
  color: "#3b82f6",
  kind: "polygon",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [-73.02, -41.52],
        [-72.98, -41.52],
        [-72.98, -41.48],
        [-73.02, -41.48],
        [-73.02, -41.52],
      ],
    ],
  },
};

const trackA: TrackSummaryRow = {
  track_id: "NAV-01#0",
  entity: "NAV-01",
  segment: 0,
  points: 24,
  start: 1700000000,
  end: 1700001800,
  duration_s: 1800,
  length_m: 4250,
  avg_speed_kmh: 8.5,
  p95_speed_kmh: 11.2,
  start_lat: -41.51,
  start_lon: -73.01,
  end_lat: -41.49,
  end_lon: -72.99,
  bbox: [-73.01, -41.51, -72.99, -41.49],
  straightness: 0.91,
};

const trackB: TrackSummaryRow = {
  track_id: "NAV-02#0",
  entity: "NAV-02",
  segment: 0,
  points: 18,
  start: 1700000500,
  end: 1700001700,
  duration_s: 1200,
  length_m: 3100,
  avg_speed_kmh: 9.3,
  p95_speed_kmh: 12.0,
  start_lat: -41.52,
  start_lon: -73.02,
  end_lat: -41.5,
  end_lon: -73.0,
  bbox: [-73.02, -41.52, -73.0, -41.5],
  straightness: 0.87,
};

const sampleListResponse: TracksListResponse = {
  columns: { lat: "lat", lon: "lon", time: "ts", entity: "mmsi" },
  total: 2,
  tracks: [trackA, trackB],
  stats: {
    tracks: 2,
    entities: 2,
    total_km: 7.35,
    median_length_m: 3675,
    max_length_m: 4250,
    median_duration_s: 1500,
  },
};

const sampleGeomA: TrackGeometryResponse = {
  track: trackA,
  coords: [
    [-41.51, -73.01, 1700000000],
    [-41.5, -73.0, 1700000900],
    [-41.49, -72.99, 1700001800],
  ],
  zones: [
    { zone: "Puerto Sur", points: 12, first: 1700000000, last: 1700000900 },
    { zone: "Canal Norte", points: 6, first: 1700001200, last: 1700001800 },
  ],
};

const sampleGeomB: TrackGeometryResponse = {
  track: trackB,
  coords: [
    [-41.52, -73.02, 1700000500],
    [-41.5, -73.0, 1700001700],
  ],
  zones: [],
};

const datasetsFixture: TrackDatasetOption[] = [
  {
    name: "ais_sample",
    rows: 1500,
    columns: ["lat", "lon", "ts", "mmsi"],
    suggested: { lat: "lat", lon: "lon", time: "ts", entity: "mmsi" },
  },
];

function renderTracksPage(
  queryClient: QueryClient,
  initialEntry = "/tracks",
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <TracksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TracksPage & TracksMap3D integration", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockMapState.reset();
    vi.spyOn(zonesService, "list").mockResolvedValue([sampleZone]);
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
    Object.values(mockToast).forEach((fn) => fn.mockReset());
  });

  it("auto-loads tracks from ?dataset= search param and renders 6 StatCardWidget KPIs and DataTableWidget", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    const listSpy = vi
      .spyOn(tracksService, "list")
      .mockResolvedValue(sampleListResponse);

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: "ais_sample",
          max_gap_s: 900,
          min_points: 5,
          limit: 1000,
        }),
        expect.any(AbortSignal),
      );
    });

    expect(await screen.findByText("Tracks")).toBeInTheDocument();
    expect(screen.getByText("Entidades")).toBeInTheDocument();
    expect(screen.getByText("Recorrido total")).toBeInTheDocument();
    expect(screen.getByText("Longitud mediana")).toBeInTheDocument();
    expect(screen.getByText("Más largo")).toBeInTheDocument();
    expect(screen.getByText("Duración mediana")).toBeInTheDocument();

    expect(screen.getByText("NAV-01#0")).toBeInTheDocument();
    expect(screen.getByText("NAV-02#0")).toBeInTheDocument();
    expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalled();
  });

  it("supports manual dataset entry when /workspace/datasets returns []", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue([]);
    const listSpy = vi
      .spyOn(tracksService, "list")
      .mockResolvedValue(sampleListResponse);

    renderTracksPage(queryClient);

    const datasetInput = await screen.findByLabelText(/dataset/i);
    expect(datasetInput.tagName).toBe("INPUT");

    fireEvent.change(datasetInput, { target: { value: "manual_ais" } });
    expect(screen.getByLabelText(/latitud/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/longitud/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /construir tracks/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        expect.objectContaining({ dataset: "manual_ais" }),
        expect.any(AbortSignal),
      );
    });

    expect(await screen.findByText("NAV-01#0")).toBeInTheDocument();
  });

  it("loads geometry, active white track + start/end markers, and zone sequence on row click, aborting stale requests", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    vi.spyOn(tracksService, "list").mockResolvedValue(sampleListResponse);

    let firstSignal: AbortSignal | undefined;
    const geomSpy = vi
      .spyOn(tracksService, "getGeometry")
      .mockImplementation(async (params, signal) => {
        if (params.track_id === "NAV-01#0") {
          firstSignal = signal;
          return new Promise<TrackGeometryResponse>((resolve) => {
            setTimeout(() => resolve(sampleGeomA), 60);
          });
        }
        return sampleGeomB;
      });

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");

    const rowA = (await screen.findByText("NAV-01#0")).closest("tr")!;
    const rowB = screen.getByText("NAV-02#0").closest("tr")!;

    fireEvent.click(rowA);
    fireEvent.click(rowB);

    await waitFor(() => {
      expect(geomSpy).toHaveBeenCalledTimes(2);
    });
    expect(firstSignal?.aborted).toBe(true);

    // Click row A cleanly now to inspect active layers and zone sequence
    geomSpy.mockResolvedValueOnce(sampleGeomA);
    fireEvent.click(rowA);

    expect(await screen.findByText(/secuencia de zonas/i)).toBeInTheDocument();
    expect(screen.getByText(/Puerto Sur/)).toBeInTheDocument();
    expect(screen.getByText(/Canal Norte/)).toBeInTheDocument();

    const activeSource = screen.getByTestId("source-track-active-source");
    const activeGeoJson = JSON.parse(
      activeSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection;
    expect(activeGeoJson.features).toHaveLength(1);
    expect(activeGeoJson.features[0]?.properties?.color).toBe("#ffffff");
    // [lat, lon] from /tracks/geometry converted to [lon, lat] for Mapbox
    expect(
      (activeGeoJson.features[0]?.geometry as GeoJSON.LineString)
        .coordinates[0],
    ).toEqual([-73.01, -41.51]);

    const startLayer = screen.getByTestId("layer-track-endpoint-start-layer");
    const endLayer = screen.getByTestId("layer-track-endpoint-end-layer");
    expect(startLayer.getAttribute("data-paint")).toContain("#10b981");
    expect(endLayer.getAttribute("data-paint")).toContain("#ef4444");
  });

  it("finds similar tracks, loads top 6 geometries via Promise.all, renders overlays, and activates Similares tab", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    vi.spyOn(tracksService, "list").mockResolvedValue(sampleListResponse);
    const geomSpy = vi
      .spyOn(tracksService, "getGeometry")
      .mockResolvedValueOnce(sampleGeomA)
      .mockResolvedValue(sampleGeomB);

    const similarItems = Array.from({ length: 7 }, (_, i) => ({
      ...trackB,
      track_id: `SIM-${i + 1}#0`,
      entity: `SIM-${i + 1}`,
      distance_m: 120 + i * 30,
      coverage: 0.88,
      similarity: 0.91 - i * 0.05,
      reversed: i === 1,
    }));
    const simResponse: TrackSimilarResponse = {
      reference: trackA,
      metric: "frechet",
      scale_m: 500,
      results: similarItems,
    };
    const simSpy = vi
      .spyOn(tracksService, "findSimilar")
      .mockResolvedValueOnce(simResponse);

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");

    const rowA = (await screen.findByText("NAV-01#0")).closest("tr")!;
    fireEvent.click(rowA);
    await screen.findByText(/secuencia de zonas/i);

    fireEvent.change(screen.getByLabelText(/métrica de similitud/i), {
      target: { value: "frechet" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /buscar similares al seleccionado/i }),
    );

    await waitFor(() => {
      expect(simSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: "ais_sample",
          track_id: "NAV-01#0",
          metric: "frechet",
        }),
      );
    });

    // 1 call for initial track selection + 6 calls for top 6 similar tracks
    await waitFor(() => {
      expect(geomSpy).toHaveBeenCalledTimes(7);
    });

    expect(
      await screen.findByRole("button", { name: /similares a NAV-01#0/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("SIM-1#0")).toBeInTheDocument();

    const overlaysSource = screen.getByTestId("source-tracks-overlays-source");
    const overlaysGeoJson = JSON.parse(
      overlaysSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection;
    expect(overlaysGeoJson.features).toHaveLength(6);
  });

  it("clusters routes, loads top 10 representative geometries, and activates Rutas tab", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    vi.spyOn(tracksService, "list").mockResolvedValue(sampleListResponse);
    const geomSpy = vi
      .spyOn(tracksService, "getGeometry")
      .mockResolvedValue(sampleGeomB);

    const clusterResponse: TrackClustersResponse = {
      clusters: [
        {
          cluster: 1,
          size: 5,
          representative: "NAV-01#0",
          entities: 4,
          mean_internal_m: 180,
          members: ["NAV-01#0", "NAV-02#0"],
        },
        {
          cluster: 2,
          size: 3,
          representative: "NAV-02#0",
          entities: 2,
          mean_internal_m: 220,
          members: ["NAV-02#0"],
        },
      ],
      unclustered: 0,
    };
    const clusterSpy = vi
      .spyOn(tracksService, "cluster")
      .mockResolvedValueOnce(clusterResponse);

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");
    await screen.findByText("NAV-01#0");

    fireEvent.click(screen.getByRole("button", { name: /agrupar rutas/i }));

    await waitFor(() => {
      expect(clusterSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: "ais_sample",
          threshold_m: 1000,
        }),
      );
    });

    await waitFor(() => {
      expect(geomSpy).toHaveBeenCalledTimes(2);
    });

    expect(
      await screen.findByRole("button", { name: /rutas \(2\)/i }),
    ).toBeInTheDocument();

    const overlaysSource = screen.getByTestId("source-tracks-overlays-source");
    const overlaysGeoJson = JSON.parse(
      overlaysSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection;
    expect(overlaysGeoJson.features).toHaveLength(2);
  });

  it("toggles 3D/2D mode on TracksMap3D and searches by entity", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    const listSpy = vi
      .spyOn(tracksService, "list")
      .mockResolvedValue(sampleListResponse);

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");
    await screen.findByText("NAV-01#0");

    const toggleBtn = screen.getByRole("button", { name: /modo 3d/i });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("layer-zones-extrusion-layer")).toHaveAttribute(
      "data-layer-type",
      "fill-extrusion",
    );

    fireEvent.click(toggleBtn);
    expect(screen.getByRole("button", { name: /modo 2d/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("layer-zones-extrusion-layer")).toHaveAttribute(
      "data-layer-type",
      "fill",
    );

    const searchInput = screen.getByPlaceholderText(/buscar entidad/i);
    fireEvent.change(searchInput, { target: { value: "NAV-02" } });
    fireEvent.click(screen.getByRole("button", { name: /^buscar$/i }));

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "NAV-02" }),
        expect.any(AbortSignal),
      );
    });

    // Verify table wrapper contains rows
    const table = screen.getByRole("table");
    expect(within(table).getByText("NAV-01#0")).toBeInTheDocument();
  });

  it("preserves Similares tab and overlays when clicking an overlay track on TracksMap3D", async () => {
    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(datasetsFixture);
    vi.spyOn(tracksService, "list").mockResolvedValue(sampleListResponse);

    const simTrack1: TrackSummaryRow = {
      ...trackB,
      track_id: "SIM-1#0",
      entity: "SIM-1",
    };
    const geomSim1: TrackGeometryResponse = {
      track: simTrack1,
      coords: [
        [-41.53, -73.03, 1700000600],
        [-41.51, -73.01, 1700001600],
      ],
      zones: [{ zone: "Zona Overlay", points: 4, first: 1700000600, last: 1700001600 }],
    };

    vi.spyOn(tracksService, "getGeometry").mockImplementation(async (params) => {
      if (params.track_id === "SIM-1#0") return geomSim1;
      if (params.track_id === "NAV-01#0") return sampleGeomA;
      return sampleGeomB;
    });

    vi.spyOn(tracksService, "findSimilar").mockResolvedValueOnce({
      reference: trackA,
      metric: "dtw",
      scale_m: 500,
      results: [
        {
          ...simTrack1,
          distance_m: 140,
          coverage: 0.9,
          similarity: 0.92,
          reversed: false,
        },
      ],
    });

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");

    const rowA = (await screen.findByText("NAV-01#0")).closest("tr")!;
    fireEvent.click(rowA);
    await screen.findByText(/secuencia de zonas/i);

    fireEvent.click(
      screen.getByRole("button", { name: /buscar similares al seleccionado/i }),
    );

    expect(
      await screen.findByRole("button", { name: /similares a NAV-01#0/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("SIM-1#0")).toBeInTheDocument();

    // Simulate clicking the overlay track SIM-1#0 directly on TracksMap3D
    mockMapState.mapInstance.queryRenderedFeatures.mockReturnValueOnce([
      {
        layer: { id: "tracks-overlays-layer" },
        properties: { key: "SIM-1#0" },
      },
    ]);
    mockMapState.emit("click", { point: { x: 12, y: 18 } });

    expect(await screen.findByText(/Zona Overlay/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /similares a NAV-01#0/i }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("SIM-1#0")).toBeInTheDocument();

    const overlaysSource = screen.getByTestId("source-tracks-overlays-source");
    const overlaysGeoJson = JSON.parse(
      overlaysSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection;
    expect(overlaysGeoJson.features).toHaveLength(1);
  });

  it("cancels and ignores pending findSimilar/cluster overlay Promise.all fetches when changing dataset", async () => {
    const twoDatasets: TrackDatasetOption[] = [
      ...datasetsFixture,
      {
        name: "ais_other",
        rows: 800,
        columns: ["lat", "lon", "ts", "mmsi"],
        suggested: { lat: "lat", lon: "lon", time: "ts", entity: "mmsi" },
      },
    ];
    const otherTrack: TrackSummaryRow = {
      ...trackB,
      track_id: "OTHER-9#0",
      entity: "OTHER-9",
    };

    vi.spyOn(tracksService, "listDatasets").mockResolvedValue(twoDatasets);
    vi.spyOn(tracksService, "list").mockImplementation(async (params) => {
      if (params.dataset === "ais_other") {
        return {
          ...sampleListResponse,
          total: 1,
          tracks: [otherTrack],
        };
      }
      return sampleListResponse;
    });

    let resolveClusterOverlay!: (value: TrackGeometryResponse) => void;
    const pendingOverlaySignals: Array<AbortSignal | undefined> = [];

    vi.spyOn(tracksService, "getGeometry").mockImplementation(
      (params, signal) => {
        if (params.dataset === "ais_sample" && params.track_id === "NAV-02#0") {
          pendingOverlaySignals.push(signal);
          return new Promise<TrackGeometryResponse>((resolve) => {
            resolveClusterOverlay = resolve;
          });
        }
        return Promise.resolve(sampleGeomA);
      },
    );

    vi.spyOn(tracksService, "cluster").mockResolvedValueOnce({
      clusters: [
        {
          cluster: 1,
          size: 3,
          representative: "NAV-02#0",
          entities: 2,
          mean_internal_m: 150,
          members: ["NAV-02#0"],
        },
      ],
      unclustered: 0,
    });

    renderTracksPage(queryClient, "/tracks?dataset=ais_sample");
    await screen.findByText("NAV-01#0");

    // Start clustering, which leaves Promise.all overlay fetch pending
    fireEvent.click(screen.getByRole("button", { name: /agrupar rutas/i }));

    await waitFor(() => {
      expect(pendingOverlaySignals).toHaveLength(1);
    });
    expect(pendingOverlaySignals[0]).toBeInstanceOf(AbortSignal);
    expect(pendingOverlaySignals[0]?.aborted).toBe(false);

    // Switch dataset while overlay Promise.all is still pending
    fireEvent.change(screen.getByLabelText(/dataset/i), {
      target: { value: "ais_other" },
    });

    expect(pendingOverlaySignals[0]?.aborted).toBe(true);
    expect(await screen.findByText("OTHER-9#0")).toBeInTheDocument();

    // Resolve the stale overlay promise late (simulating delayed response)
    resolveClusterOverlay(sampleGeomB);
    await waitFor(() => {
      expect(screen.getByText("OTHER-9#0")).toBeInTheDocument();
    });

    // Stale cluster overlays/tab must NOT overwrite the new dataset state or trigger error toast
    expect(
      screen.queryByRole("button", { name: /rutas \(1\)/i }),
    ).not.toBeInTheDocument();
    const overlaysSource = screen.getByTestId("source-tracks-overlays-source");
    const overlaysGeoJson = JSON.parse(
      overlaysSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection;
    expect(overlaysGeoJson.features).toHaveLength(0);
    expect(mockToast.error).not.toHaveBeenCalled();
  });
});
