import React from "react";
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
import type { AuthPermissions } from "@/features/auth";
import type { SiteSummary } from "@/features/sites";
import { sitesService } from "@/features/sites";
import { reviewService } from "../services/review.service";
import { ReviewPage } from "../pages/ReviewPage";
import { TrackDetail } from "../components/TrackDetail";
import type {
  ReviewSimilarResponse,
  ReviewTrackDetail,
  ReviewTracksResponse,
  TaxonomyResponse,
} from "../types/review.types";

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
    mapInstance,
    reset() {
      listeners.clear();
      mapInstance.fitBounds.mockReset();
      mapInstance.setTerrain.mockReset();
      mapInstance.getTerrain.mockReset().mockReturnValue(null);
      mapInstance.isStyleLoaded.mockReset().mockReturnValue(true);
      mapInstance.getSource.mockReset();
      mapInstance.addSource.mockReset();
      mapInstance.getLayer.mockReset();
      mapInstance.addLayer.mockReset();
      mapInstance.removeLayer.mockReset();
      mapInstance.on.mockClear();
      mapInstance.off.mockClear();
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
    data,
    children,
  }: {
    id: string;
    data?: unknown;
    children?: React.ReactNode;
  }) => (
    <div
      data-testid={`map-source-${id}`}
      data-geojson={data ? JSON.stringify(data) : ""}
    >
      {children}
    </div>
  );

  const Layer = ({ id, type }: { id: string; type: string }) => (
    <div data-testid={`map-layer-${id}`} data-layer-type={type} />
  );

  return {
    __esModule: true,
    default: ReactMapGL,
    Source,
    Layer,
    useMap: () => ({ current: MapRefWrapper }),
  };
});

const mockSearchParamsState = vi.hoisted(() => ({
  current: new URLSearchParams(),
  setSpy: vi.fn(),
}));

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useSearchParams: () => {
      const setSearchParams = (
        next:
          | URLSearchParams
          | ((prev: URLSearchParams) => URLSearchParams),
      ) => {
        const resolved =
          typeof next === "function"
            ? next(new URLSearchParams(mockSearchParamsState.current))
            : next;
        mockSearchParamsState.current = resolved;
        mockSearchParamsState.setSpy(resolved.toString());
      };
      return [mockSearchParamsState.current, setSearchParams] as const;
    },
  };
});

const mockPermissionsState = vi.hoisted<{ current: AuthPermissions }>(() => ({
  current: {
    role: "admin",
    isSuperAdmin: false,
    isAdmin: true,
    isReadOnly: false,
    canMutate: true,
  },
}));

vi.mock("@/features/auth", () => ({
  usePermissions: () => mockPermissionsState.current,
  AnalyzerSessionBridge: () => null,
}));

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

vi.mock("@/features/classification", () => ({
  LABELS_SUMMARY_QUERY_KEY: ["labels", "summary"],
  TrackClassCheck: ({ trackKey }: { trackKey: string }) => (
    <div data-testid="mock-track-class-check" data-track-key={trackKey}>
      TrackClassCheck {trackKey}
    </div>
  ),
}));

vi.mock("@/features/sites", async () => {
  const actual =
    await vi.importActual<typeof import("@/features/sites")>("@/features/sites");
  return {
    ...actual,
    SiteProvenanceModal: ({
      siteId,
      siteName,
    }: {
      siteId: number;
      siteName?: string;
    }) => (
      <button type="button" data-testid="mock-site-provenance">
        Origen {siteId} {siteName}
      </button>
    ),
  };
});

const TAXONOMY_FIXTURE: TaxonomyResponse = {
  labels: [
    { id: "embarcacion", label: "Embarcación", color: "#3b82f6", key: "1" },
    { id: "persona", label: "Persona", color: "#ef4444", key: "2" },
    { id: "boya", label: "Boya", color: "#f59e0b", key: "3" },
  ],
  radar_classes: ["boatSmall", "person", "immobile"],
  sorts: ["recientes", "incertidumbre"],
};

const SITES_FIXTURE: SiteSummary[] = [
  { id: 10, name: "Centro Chiloé", tracks_24h: 45 },
  { id: 20, name: "Centro Aysén", tracks_24h: 12 },
];

const TRACKS_FIXTURE: ReviewTracksResponse = {
  total: 2,
  summary: {
    by_source: { embarcacion: 1, persona: 1 },
    labeled: 0,
    reliable: 1,
  },
  rows: [
    {
      track_key: "10-101",
      site_id: 10,
      centro: "Centro Chiloé",
      n_points: 18,
      t_start: 1700000000,
      t_end: 1700000180,
      duration_s: 180,
      speed_mean: 2.4,
      clase_fuente: "embarcacion",
      pred: "embarcacion",
      conf: 0.91,
      reliable: true,
    },
    {
      track_key: "10-102",
      site_id: 10,
      centro: "Centro Chiloé",
      n_points: 24,
      t_start: 1700000200,
      t_end: 1700000440,
      duration_s: 240,
      speed_mean: 0.8,
      clase_fuente: "persona",
      pred: "boya",
      conf: 0.55,
      reliable: false,
    },
  ],
};

function makeDetail(trackKey: string): ReviewTrackDetail {
  return {
    track_key: trackKey,
    site_id: 10,
    site: {
      id: 10,
      name: "Centro Chiloé",
      zones: [
        {
          id: "z-mod-1",
          name: "Módulo Norte",
          category: "MODULO",
          kind: "polygon",
          color: "#ef4444",
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-73.1, -42.1],
                [-73.09, -42.1],
                [-73.09, -42.09],
                [-73.1, -42.09],
                [-73.1, -42.1],
              ],
            ],
          },
        },
      ],
    },
    header: {
      track_id: trackKey.split("-")[1],
      centro: "Centro Chiloé",
      clasificacion: "boatSmall",
      model: "Navtech W300",
    },
    points: [
      { t: 1700000000, lat: -42.1, lon: -73.1, velocidad: 1.2 },
      { t: 1700000060, lat: -42.095, lon: -73.095, velocidad: 2.6 },
      { t: 1700000120, lat: -42.092, lon: -73.092, velocidad: 4.1 },
    ],
    points_total: 3,
    features: {
      t_start: 1700000000,
      t_end: 1700000120,
      duration_s: 120,
      path_m: 450,
      displacement_m: 390,
      straightness: 0.87,
      speed_mean: 2.6,
      speed_max: 4.1,
      clase_fuente: "embarcacion",
    },
    prediction: {
      pred: "embarcacion",
      conf: 0.91,
      reliable: true,
      probs: { embarcacion: 0.91, boya: 0.09 },
    },
    radar_mean: { boatSmall: 0.88, bird: 0.12 },
    zones: [
      {
        zone_id: "z-mod-1",
        zone: "Módulo Norte",
        points: 2,
        first: 1700000000,
        last: 1700000060,
        dwell_s: 60,
      },
    ],
    label: null,
  };
}

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ReviewPage & TrackDetail", () => {
  beforeEach(() => {
    mockMapState.reset();
    mockSearchParamsState.current = new URLSearchParams();
    mockSearchParamsState.setSpy.mockReset();
    mockPermissionsState.current = {
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    };
    mockToast.success.mockReset();
    mockToast.error.mockReset();

    vi.spyOn(sitesService, "list").mockResolvedValue(SITES_FIXTURE);
    vi.spyOn(reviewService, "getTaxonomy").mockResolvedValue(TAXONOMY_FIXTURE);
    vi.spyOn(reviewService, "queryTracks").mockResolvedValue(TRACKS_FIXTURE);
    vi.spyOn(reviewService, "getTrackDetail").mockImplementation(async (key) =>
      makeDetail(key),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("preselects track from ?track= query param, renders ReviewMap3D, SpeedProfile, and TrackClassCheck", async () => {
    mockSearchParamsState.current = new URLSearchParams("track=10-102");

    renderWithQuery(<ReviewPage />);

    await waitFor(() => {
      expect(reviewService.getTrackDetail).toHaveBeenCalledWith(
        "10-102",
        expect.any(AbortSignal),
      );
    });

    const classCheck = await screen.findByTestId("mock-track-class-check");
    expect(classCheck).toHaveAttribute("data-track-key", "10-102");

    // ReviewMap3D mounts BaseMap, GeoJsonExtrusionLayer, and TrackPath3DLayer + fitBounds
    expect(screen.getByTestId("mock-react-map-gl")).toBeInTheDocument();
    expect(
      screen.getByTestId("map-source-review-zones-source"),
    ).toBeInTheDocument();
    const trackSource = screen.getByTestId("map-source-review-track-source");
    expect(trackSource).toBeInTheDocument();
    const trackGeoJson = JSON.parse(
      trackSource.getAttribute("data-geojson") || "{}",
    ) as GeoJSON.FeatureCollection<GeoJSON.LineString>;
    expect(trackGeoJson.features.length).toBeGreaterThan(0);
    expect(trackGeoJson.features[0].geometry.coordinates[0]).toEqual([
      -73.1, -42.1,
    ]);
    expect(mockMapState.mapInstance.fitBounds).toHaveBeenCalledWith(
      [
        [-73.1, -42.1],
        [-73.092, -42.092],
      ],
      expect.objectContaining({ padding: 48 }),
    );

    // SpeedProfile SVG rendered with threshold line
    expect(screen.getByTestId("review-speed-profile")).toBeInTheDocument();
    expect(screen.getByTestId("mock-site-provenance")).toBeInTheDocument();
  });

  it("handles row selection, ArrowDown, Escape, number shortcuts, and search param sync", async () => {
    const setLabelSpy = vi
      .spyOn(reviewService, "setLabel")
      .mockResolvedValue({ saved: 1, label: "embarcacion" });

    renderWithQuery(<ReviewPage />);

    // Auto-selects first row 10-101
    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-101",
      );
    });

    // Click row 10-102 and verify URL ?track= sync
    fireEvent.click(screen.getByText("10-102"));
    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-102",
      );
    });
    expect(mockSearchParamsState.setSpy).toHaveBeenCalledWith("track=10-102");

    // Typing "1" inside search input must NOT trigger labeling shortcut
    const searchInput = screen.getByPlaceholderText("Buscar track…");
    fireEvent.keyDown(searchInput, { key: "1" });
    expect(setLabelSpy).not.toHaveBeenCalled();

    // Pressing "1" outside inputs labels selected track (10-102) as embarcacion
    fireEvent.keyDown(window, { key: "1" });
    await waitFor(() => {
      expect(setLabelSpy).toHaveBeenCalledWith("10-102", "embarcacion");
    });

    // Pressing Escape clears selected track and removes ?track= param
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("mock-track-class-check"),
      ).not.toBeInTheDocument();
    });
    expect(mockSearchParamsState.setSpy).toHaveBeenLastCalledWith("");

    // Pressing ArrowDown selects first track again and syncs ?track=
    fireEvent.keyDown(window, { key: "ArrowDown" });
    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-101",
      );
    });
    expect(mockSearchParamsState.setSpy).toHaveBeenLastCalledWith(
      "track=10-101",
    );
  });

  it("blocks labeling buttons, batch actions, and number shortcuts when canMutate === false", async () => {
    mockPermissionsState.current = {
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    };
    const setLabelSpy = vi.spyOn(reviewService, "setLabel");

    renderWithQuery(<ReviewPage />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-101",
      );
    });

    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
    expect(
      screen.getByText(/su rol no permite asignar ni quitar etiquetas/i),
    ).toBeInTheDocument();
    const labelBtn = screen.getByRole("button", { name: /Embarcación/i });
    expect(labelBtn).toBeDisabled();

    // Select a row and verify batch labeling button is also disabled
    fireEvent.click(screen.getByLabelText("Seleccionar track 10-101"));
    expect(
      screen.getByRole("button", { name: /Etiquetar seleccionados/i }),
    ).toBeDisabled();

    fireEvent.keyDown(window, { key: "1" });
    expect(setLabelSpy).not.toHaveBeenCalled();
  });

  it("supports multi-select batch labeling and similar tracks jump + Fase 6 extensible slots", async () => {
    const batchSpy = vi
      .spyOn(reviewService, "batchLabel")
      .mockResolvedValue({ saved: 2, label: "persona" });
    const similarSpy = vi
      .spyOn(reviewService, "findSimilar")
      .mockResolvedValue({
        reference: "10-101",
        results: [
          {
            track_key: "10-102",
            n_points: 24,
            clase_fuente: "persona",
            distance: 0.42,
            t_start: 1700000200,
          },
        ],
      } satisfies ReviewSimilarResponse);

    renderWithQuery(<ReviewPage />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toBeInTheDocument();
    });

    // Select both rows via row checkboxes
    const row1Cb = screen.getByLabelText("Seleccionar track 10-101");
    const row2Cb = screen.getByLabelText("Seleccionar track 10-102");
    fireEvent.click(row1Cb);
    fireEvent.click(row2Cb);

    const batchSelect = screen.getByLabelText("Etiqueta para lote");
    fireEvent.change(batchSelect, { target: { value: "persona" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Etiquetar seleccionados/i }),
    );

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(["10-101", "10-102"], "persona");
    });

    // Search similar and jump to 10-102
    fireEvent.click(screen.getByRole("button", { name: /Buscar similares/i }));
    await waitFor(() => {
      expect(similarSpy).toHaveBeenCalledWith("10-101", {
        k: 30,
        hours: 72,
        unlabeled_only: true,
      });
    });

    const jumpBtn = await screen.findByRole("button", {
      name: /Abrir 10-102/i,
    });
    fireEvent.click(jumpBtn);
    await waitFor(() => {
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-102",
      );
    });
    expect(mockSearchParamsState.setSpy).toHaveBeenLastCalledWith(
      "track=10-102",
    );

    // Direct TrackDetail render with Fase 6 extensible slots
    const onOpenAddToCase = vi.fn();
    cleanup();
    renderWithQuery(
      <TrackDetail
        trackKey="10-101"
        labels={TAXONOMY_FIXTURE.labels}
        canMutate
        onLabel={vi.fn()}
        onSelectTrack={vi.fn()}
        renderEvidenceSlot={(track) => (
          <div data-testid="fase6-evidence-slot">
            Evidencia de {track.track_key}
          </div>
        )}
        onOpenAddToCase={onOpenAddToCase}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("fase6-evidence-slot")).toHaveTextContent(
        "Evidencia de 10-101",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Agregar a caso/i }));
    expect(onOpenAddToCase).toHaveBeenCalledWith("10-101");
  });

  it("supports Quitar etiqueta, Track column sorting, smooth min_points editing, and safe error handling on failed mutations", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (event: PromiseRejectionEvent) => {
      unhandled.push(event.reason);
    };
    window.addEventListener("unhandledrejection", onUnhandled);

    try {
      vi.spyOn(reviewService, "getTrackDetail").mockImplementation(
        async (key) => ({
          ...makeDetail(key),
          label: { track_key: key, label: "embarcacion" },
        }),
      );
      const removeSpy = vi
        .spyOn(reviewService, "removeLabel")
        .mockResolvedValue({ ok: true });
      vi.spyOn(reviewService, "setLabel").mockRejectedValueOnce(
        new Error("Error al guardar"),
      );
      vi.spyOn(reviewService, "findSimilar").mockRejectedValueOnce(
        new Error("Fallo de similitud"),
      );

      renderWithQuery(<ReviewPage />);

      await waitFor(() => {
        expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
          "data-track-key",
          "10-101",
        );
      });

      // min_points input can be cleared mid-edit without snapping to "1", and clamps on blur
      const minPtsInput = screen.getByLabelText(
        "Mínimo de puntos",
      ) as HTMLInputElement;
      fireEvent.change(minPtsInput, { target: { value: "" } });
      expect(minPtsInput.value).toBe("");
      fireEvent.change(minPtsInput, { target: { value: "25" } });
      expect(minPtsInput.value).toBe("25");
      fireEvent.blur(minPtsInput);
      expect(minPtsInput.value).toBe("25");

      // Track header sorts on track_key (clicking twice switches asc -> desc: 10-102 first)
      const trackHeader = screen.getByRole("columnheader", { name: /^Track/i });
      fireEvent.click(trackHeader);
      fireEvent.click(trackHeader);
      const firstRowCode = screen
        .getAllByRole("row")[1]
        ?.querySelector("code")?.textContent;
      expect(firstRowCode).toBe("10-102");

      // Quitar etiqueta invokes removeLabel
      fireEvent.click(
        screen.getByRole("button", { name: /Quitar etiqueta/i }),
      );
      await waitFor(() => {
        expect(removeSpy).toHaveBeenCalledWith("10-101");
      });

      // Failed label mutation triggers toast.error without advancing or unhandled rejection
      fireEvent.click(screen.getByRole("button", { name: /Persona/i }));
      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith("Error al guardar");
      });
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-101",
      );

      // Failed similar mutation triggers toast.error without unhandled rejection
      fireEvent.click(
        screen.getByRole("button", { name: /Buscar similares/i }),
      );
      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith("Fallo de similitud");
      });

      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unhandled).toHaveLength(0);
    } finally {
      window.removeEventListener("unhandledrejection", onUnhandled);
    }
  });

  it("ignores global shortcuts including Escape when an aria-modal dialog is open", async () => {
    renderWithQuery(<ReviewPage />);

    expect(await screen.findByTestId("mock-track-class-check")).toHaveAttribute(
      "data-track-key",
      "10-101",
    );

    const modalEl = document.createElement("div");
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    document.body.appendChild(modalEl);

    try {
      fireEvent.keyDown(window, { key: "Escape" });
      fireEvent.keyDown(window, { key: "ArrowDown" });
      expect(screen.getByTestId("mock-track-class-check")).toHaveAttribute(
        "data-track-key",
        "10-101",
      );
      expect(mockSearchParamsState.setSpy).not.toHaveBeenCalled();
    } finally {
      modalEl.remove();
    }
  });
});
